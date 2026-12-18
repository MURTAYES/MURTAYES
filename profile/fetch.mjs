import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = resolve(ROOT, 'profile/config.json');
const OUT_PATH = resolve(ROOT, 'profile/data/github.json');

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping fetch and keeping existing/sample data.');
  process.exit(0);
}

const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
const username = config.username;

const QUERY = `
query($login: String!, $cursor: String) {
  user(login: $login) {
    followers { totalCount }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(
      first: 100
      after: $cursor
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphql(variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({ query: QUERY, variables }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${json.errors.map((e) => e.message).join('; ')}`);
  }
  return json.data.user;
}

let cursor = null;
let user = null;
const allRepos = [];

do {
  const page = await graphql({ login: username, cursor });
  if (!page) throw new Error(`GitHub user "${username}" not found.`);
  if (!user) user = page;
  allRepos.push(...page.repositories.nodes);
  cursor = page.repositories.pageInfo.hasNextPage ? page.repositories.pageInfo.endCursor : null;
} while (cursor);

let stars = 0;
const langMap = new Map();

for (const repo of allRepos) {
  stars += repo.stargazerCount;
  for (const edge of repo.languages.edges) {
    const prev = langMap.get(edge.node.name) ?? { name: edge.node.name, color: edge.node.color || '#888888', size: 0 };
    prev.size += edge.size;
    langMap.set(edge.node.name, prev);
  }
}

const languages = [...langMap.values()].sort((a, b) => b.size - a.size);
const contrib = user.contributionsCollection;

const output = {
  fetchedAt: new Date().toISOString(),
  username,
  stats: {
    commits: contrib.totalCommitContributions + contrib.restrictedContributionsCount,
    prs: contrib.totalPullRequestContributions,
    issues: contrib.totalIssueContributions,
    stars,
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  calendar: contrib.contributionCalendar,
  languages,
};

await mkdir(dirname(OUT_PATH), { recursive: true });
await writeFile(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
console.log(`Saved GitHub data for ${username} to profile/data/github.json`);
