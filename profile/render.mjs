import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { embedFontCss, esc, getTheme, wrapSvg } from './lib/theme.mjs';
import { pixelTextGrid, renderIcon } from './lib/icons.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = resolve(ROOT, 'profile/config.json');
const DATA_PATH = resolve(ROOT, 'profile/data/github.json');
const CARDS_DIR = resolve(ROOT, 'profile/cards');
const README_PATH = resolve(ROOT, 'README.md');

const CYCLE = '12s';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shortHash(text) {
  return createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function wrapLines(text, maxChars, maxLines = 2) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  const usedWords = lines.join(' ').split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    lines[lines.length - 1] = lines[lines.length - 1].slice(0, maxChars - 3) + '...';
  }
  return lines;
}

function buildSampleData(username) {
  const rand = seededRand(4242);
  const weeks = [];
  const end = new Date('2026-12-18T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7);
  const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

  let total = 0;
  const cursor = new Date(start);
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      if (cursor > end) break;
      const inStreak = w >= 24 && w <= 27;
      const r = rand();
      const count = inStreak ? Math.floor(2 + r * 6) : r < 0.38 ? 0 : Math.floor(r * 7);
      const lvlIdx = count === 0 ? 0 : Math.min(4, Math.ceil(count / 2));
      total += count;
      days.push({
        date: cursor.toISOString().slice(0, 10),
        contributionCount: count,
        contributionLevel: levels[lvlIdx],
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    username,
    stats: { commits: 412, prs: 28, issues: 19, stars: 14, repos: 11, followers: 24 },
    calendar: { totalContributions: total, weeks },
    languages: [
      { name: 'TypeScript', color: '#3178C6', size: 42000 },
      { name: 'Rust', color: '#DEA584', size: 24000 },
      { name: 'JavaScript', color: '#F1E05A', size: 19000 },
      { name: 'Python', color: '#3572A5', size: 9000 },
      { name: 'C', color: '#555555', size: 6000 },
    ],
  };
}

function computeStreaks(calendar) {
  const days = (calendar?.weeks || []).flatMap((w) => w.contributionDays || []);
  let longest = { len: 0, start: '', end: '', indices: new Set() };
  let curLen = 0;
  let curStart = 0;

  for (let i = 0; i < days.length; i++) {
    if (days[i].contributionCount > 0) {
      if (curLen === 0) curStart = i;
      curLen++;
      if (curLen > longest.len) {
        const indices = new Set();
        for (let k = curStart; k <= i; k++) indices.add(k);
        longest = { len: curLen, start: days[curStart].date, end: days[i].date, indices };
      }
    } else {
      curLen = 0;
    }
  }

  let current = { len: 0, start: '', end: '' };
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) idx--;
  if (idx >= 0 && days[idx].contributionCount > 0) {
    const endDate = days[idx].date;
    let startDate = endDate;
    let len = 0;
    while (idx >= 0 && days[idx].contributionCount > 0) {
      startDate = days[idx].date;
      len++;
      idx--;
    }
    current = { len, start: startDate, end: endDate };
  }

  return { days, longest, current };
}

async function loadPortraitGrid(config) {
  const photoPath = resolve(ROOT, config.photo || 'profile/avatar.png');
  const size = 40;
  if (!existsSync(photoPath)) {
    // Fallback geometric pattern if no photo exists
    return Array.from({ length: size * size }, (_, i) => {
      const r = Math.floor(i / size);
      const c = i % size;
      const dist = Math.hypot(r - 19.5, c - 19.5);
      return dist < 15 ? Math.max(1, Math.min(7, Math.round(8 - dist / 2.2))) : 0;
    });
  }

  const meta = await sharp(photoPath).metadata();
  const crop = config.photoCrop || { x: 0.1, y: 0.05, size: 0.8 };
  const base = Math.min(meta.width || 400, meta.height || 400);
  const cropSize = Math.max(40, Math.round(base * (crop.size ?? 0.8)));
  const left = Math.max(0, Math.min((meta.width || base) - cropSize, Math.round((meta.width || base) * (crop.x ?? 0.1))));
  const top = Math.max(0, Math.min((meta.height || base) - cropSize, Math.round((meta.height || base) * (crop.y ?? 0.05))));

  const { data } = await sharp(photoPath)
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(size, size, { fit: 'cover' })
    .greyscale()
    .normalize()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample top-row / corner pixels to detect plain background luminance
  let borderSum = 0;
  let borderCount = 0;
  for (let i = 0; i < size; i++) {
    borderSum += data[i];
    borderCount += 1;
  }
  const bgLum = borderSum / borderCount;

  // Map each pixel to 0 (plain background) or 1..7 (lightest=1 to darkest=7)
  return Array.from(data, (lum) => {
    if (bgLum > 215 && Math.abs(lum - bgLum) < 16) return 0;
    if (bgLum < 35 && Math.abs(lum - bgLum) < 14) return 0;
    const norm = Math.max(0, Math.min(1, 1 - lum / 255));
    return Math.max(1, Math.min(7, Math.ceil(norm * 7)));
  });
}

async function renderHeader(config, portrait, theme) {
  const W = 1280;
  const H = 420;
  const rects = [];

  // Left: 40x40 portrait grid (340x340 at x=40, y=40)
  const cell = 7;
  const gap = 1.5;
  const ox = 40;
  const oy = 40;
  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const level = portrait[r * 40 + c];
      // Flip shades between light and dark so highlights/shadows always read as a face
      const shadeIdx = level === 0 ? 0 : theme.isDark ? 8 - level : level;
      const fill = theme.shades7[shadeIdx];
      const delay = ((r + c) * 0.022).toFixed(3);
      rects.push(
        `<rect class="sq" style="animation-delay:${delay}s" x="${(ox + c * (cell + gap)).toFixed(1)}" y="${(oy + r * (cell + gap)).toFixed(1)}" width="${cell}" height="${cell}" rx="1.8" fill="${fill}"/>`
      );
    }
  }

  // Right: 5x7 pixel font on a grid of squares
  const { grid, rows, cols } = pixelTextGrid(config.headerName || config.username);
  const padX = 2;
  const padY = 2;
  const gCols = cols + padX * 2;
  const gRows = rows + padY * 2;
  const gx = 428;
  const gy = 62;
  const sq = Math.min(14, Math.floor((810 - (gCols - 1) * 3) / gCols));
  const gGap = 3;
  const rand = seededRand(1337);

  const bgSquares = [];
  const nameSquares = [];
  for (let r = 0; r < gRows; r++) {
    for (let c = 0; c < gCols; c++) {
      const x = gx + c * (sq + gGap);
      const y = gy + r * (sq + gGap);
      const nr = r - padY;
      const nc = c - padX;
      const isName = nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc];
      const bgDelay = (c * 0.018 + r * 0.02).toFixed(3);
      bgSquares.push(
        `<rect class="sq" style="animation-delay:${bgDelay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${theme.squares[0]}"/>`
      );
      if (isName) {
        const nDelay = (0.4 + nc * 0.032).toFixed(3);
        const sweepDelay = (1.8 + nc * 0.035).toFixed(3);
        nameSquares.push(
          `<rect class="name-sq" style="animation-delay:${nDelay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${theme.accent}"/>` +
            `<rect class="sweep-sq" style="animation-delay:${sweepDelay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${theme.isDark ? '#FFFFFF' : '#FFE4E1'}"/>`
        );
      }
    }
  }

  const role = config.role || '';
  const location = config.location || '';
  const textY = gy + gRows * (sq + gGap) + 46;
  const body = `
    ${rects.join('\n    ')}
    ${bgSquares.join('\n    ')}
    ${nameSquares.join('\n    ')}
    <g class="meta">
      <text x="${gx}" y="${textY}" font-size="20" font-weight="400" fill="${theme.text}">${esc(role)}</text>
      <rect x="${gx}" y="${textY + 26}" width="10" height="10" rx="2" fill="${theme.accent}"/>
      <text x="${gx + 20}" y="${textY + 36}" font-size="16" font-weight="700" fill="${theme.muted}">${esc(location)}</text>
    </g>
  `;

  const css = `
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.35); }
      14%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes namePop {
      0%, 6% { opacity: 0; transform: scale(0.4); }
      18%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes sweep {
      0%, 20% { opacity: 0; }
      28% { opacity: 0.42; }
      38%, 100% { opacity: 0; }
    }
    @keyframes fadeUp {
      0%, 8% { opacity: 0; transform: translateY(6px); }
      20%, 84% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(6px); }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: sqPop ${CYCLE} ease-out infinite both; }
    .name-sq { transform-box: fill-box; transform-origin: center; animation: namePop ${CYCLE} ease-out infinite both; }
    .sweep-sq { opacity: 0; animation: sweep ${CYCLE} ease-in-out infinite both; }
    .meta { animation: fadeUp ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(role + location, { bold: true });
  return wrapSvg({ width: W, height: H, title: `${config.headerName} — GitHub Profile Header`, css, body, theme, fontCss });
}

async function renderAbout(config, theme) {
  const W = 1280;
  const H = 280;
  const commits = (config.about || []).slice(0, 4);
  const startY = 86;
  const rowH = 46;
  const lineX = 48;

  const branchSquares = [];
  for (let i = 0; i < 16; i++) {
    const sy = startY + i * 10;
    if (sy > startY + (commits.length - 1) * rowH) break;
    branchSquares.push(
      `<rect class="branch-sq" style="animation-delay:${(0.15 + i * 0.05).toFixed(2)}s" x="${lineX - 2}" y="${sy}" width="4" height="7" rx="1" fill="${theme.squares[2]}"/>`
    );
  }

  let chars = '$ git log --graph --oneline (HEAD -> main)';
  const rows = commits.map((c, idx) => {
    const y = startY + idx * rowH;
    const hash = shortHash(c.message + c.date);
    const isHead = idx === 0;
    const headTag = isHead ? ' (HEAD -> main)' : '';
    chars += hash + c.message + c.date + headTag;
    const delay = (0.25 + idx * 0.28).toFixed(2);
    return `
      <g class="commit-row" style="animation-delay:${delay}s">
        <rect x="${lineX - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="${isHead ? theme.accent : theme.squares[3]}"/>
        <text x="80" y="${y + 5}" font-size="16" font-weight="700" fill="${theme.accent}">${hash}</text>
        <text x="168" y="${y + 5}" font-size="16" fill="${theme.text}">${esc(c.message)}${
          isHead ? `<tspan fill="${theme.accent}" font-weight="700"> (HEAD -&gt; main)</tspan>` : ''
        }</text>
        <text x="${W - 44}" y="${y + 5}" font-size="14" text-anchor="end" fill="${theme.muted}">${esc(c.date)}</text>
      </g>
    `;
  });

  const body = `
    <rect x="36" y="28" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="58" y="39" font-size="15" font-weight="700" fill="${theme.muted}">$ git log --graph --oneline</text>
    ${branchSquares.join('\n    ')}
    ${rows.join('\n    ')}
  `;

  const css = `
    @keyframes popIn {
      0%, 4% { opacity: 0; transform: translateX(-8px); }
      16%, 85% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(-8px); }
    }
    @keyframes drawDown {
      0%, 2% { opacity: 0; transform: scaleY(0); }
      12%, 85% { opacity: 1; transform: scaleY(1); }
      94%, 100% { opacity: 0; transform: scaleY(0); }
    }
    .commit-row { animation: popIn ${CYCLE} ease-out infinite both; }
    .branch-sq { transform-box: fill-box; transform-origin: top; animation: drawDown ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'About — git log', css, body, theme, fontCss });
}

async function renderStack(config, theme) {
  const W = 1280;
  const tools = (config.stack || []).slice(0, 16);
  const rowsCount = Math.max(1, Math.ceil(tools.length / 8));
  const H = rowsCount === 1 ? 200 : 326;
  const tileW = 138;
  const tileH = 108;
  const gap = 14;
  const startX = 40;
  const startY = 72;

  let chars = 'STACK tools 0123456789';
  const tiles = tools.map((tool, i) => {
    const r = Math.floor(i / 8);
    const c = i % 8;
    const x = startX + c * (tileW + gap);
    const y = startY + r * (tileH + gap);
    const delay = (0.1 + i * 0.08).toFixed(2);
    chars += tool;
    const iconSvg = renderIcon(tool, { x: x + tileW / 2 - 17, y: y + 18, size: 34, color: theme.accent });
    return `
      <g class="tile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${theme.tileBg}" stroke="${theme.border}" stroke-width="1.2"/>
        ${iconSvg}
        <text x="${x + tileW / 2}" y="${y + 84}" font-size="13" font-weight="700" text-anchor="middle" fill="${theme.text}">${esc(tool)}</text>
      </g>
    `;
  });

  const body = `
    <rect x="36" y="28" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="58" y="39" font-size="15" font-weight="700" fill="${theme.muted}">STACK</text>
    <text x="${W - 40}" y="39" font-size="14" text-anchor="end" fill="${theme.muted}">${tools.length} tools</text>
    ${tiles.join('\n    ')}
  `;

  const css = `
    @keyframes flipIn {
      0%, 2% { opacity: 0; transform: scaleX(0.15) scaleY(0.85); }
      14%, 85% { opacity: 1; transform: scaleX(1) scaleY(1); }
      94%, 100% { opacity: 0; transform: scaleX(0.15) scaleY(0.85); }
    }
    .tile { transform-box: fill-box; transform-origin: center; animation: flipIn ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'Tech Stack', css, body, theme, fontCss });
}

async function renderStats(data, theme) {
  const W = 630;
  const H = 340;
  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos },
  ];

  const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(m.value + 1)));
  const maxBlocks = 10;
  const blockW = 64;
  const blockH = 14;
  const blockGap = 4;
  const baseY = 276;
  const colGap = 106;
  const startX = 68;

  let chars = 'STATS Sample data';
  const towers = metrics.map((m, ci) => {
    const blocks = m.value <= 0 ? 1 : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks)));
    const x = startX + ci * colGap;
    const valStr = String(m.value);
    chars += m.label + valStr;

    const stack = [];
    for (let b = 0; b < blocks; b++) {
      const y = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
      const delay = (0.1 + ci * 0.14 + b * 0.05).toFixed(2);
      stack.push(
        `<rect class="drop-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.squares[shadeIdx]}"/>`
      );
    }
    const topY = baseY - blocks * (blockH + blockGap) - 10;
    const numDelay = (0.2 + ci * 0.14 + blocks * 0.05).toFixed(2);
    return `
      ${stack.join('\n      ')}
      <text class="num" style="animation-delay:${numDelay}s" x="${x + blockW / 2}" y="${topY}" font-size="16" font-weight="700" text-anchor="middle" fill="${theme.text}">${valStr}</text>
      <text x="${x + blockW / 2}" y="${baseY + 24}" font-size="13" text-anchor="middle" fill="${theme.muted}">${m.label}</text>
    `;
  });

  const sampleBadge = data.isSample
    ? `<rect x="${W - 134}" y="22" width="98" height="22" rx="4" fill="${theme.tileBg}" stroke="${theme.border}"/><text x="${W - 85}" y="37" font-size="11" text-anchor="middle" fill="${theme.muted}">Sample data</text>`
    : '';

  const body = `
    <rect x="30" y="26" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="52" y="37" font-size="15" font-weight="700" fill="${theme.muted}">STATS</text>
    ${sampleBadge}
    ${towers.join('\n    ')}
  `;

  const css = `
    @keyframes dropIn {
      0%, 2% { opacity: 0; transform: translateY(-28px); }
      14%, 85% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(-28px); }
    }
    @keyframes fadeNum {
      0%, 8% { opacity: 0; }
      18%, 85% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    .drop-sq { animation: dropIn ${CYCLE} cubic-bezier(0.2, 0.9, 0.3, 1.05) infinite both; }
    .num { animation: fadeNum ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'GitHub Stats', css, body, theme, fontCss });
}

async function renderLanguages(data, theme) {
  const W = 630;
  const H = 340;
  const langs = data.languages || [];
  const totalSize = langs.reduce((s, l) => s + l.size, 0) || 1;

  // Top 4 languages + Other, allocated across 100 squares (1% each)
  const top = langs.slice(0, 4).map((l) => ({
    name: l.name,
    pct: Math.max(1, Math.round((l.size / totalSize) * 100)),
  }));
  const used = top.reduce((s, l) => s + l.pct, 0);
  if (langs.length > 4 && used < 100) {
    top.push({ name: 'Other', pct: 100 - used });
  } else if (top.length > 0 && used !== 100) {
    top[0].pct += 100 - used;
  }

  const palette = theme.isDark
    ? [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], theme.muted]
    : [theme.squares[3], theme.squares[4], theme.squares[2], theme.squares[1], theme.muted];

  const cells = [];
  top.forEach((l, li) => {
    for (let k = 0; k < l.pct && cells.length < 100; k++) {
      cells.push(palette[li % palette.length]);
    }
  });
  while (cells.length < 100) cells.push(theme.squares[0]);

  const gx = 36;
  const gy = 74;
  const sq = 19;
  const gap = 3.5;
  const gridRects = cells.map((color, idx) => {
    const r = Math.floor(idx / 10);
    const c = idx % 10;
    const delay = (0.05 + idx * 0.018).toFixed(3);
    return `<rect class="sq" style="animation-delay:${delay}s" x="${(gx + c * (sq + gap)).toFixed(1)}" y="${(gy + r * (sq + gap)).toFixed(1)}" width="${sq}" height="${sq}" rx="3" fill="${color}"/>`;
  });

  let chars = 'LANGUAGES Sample data %';
  const legend = top.map((l, idx) => {
    const ly = 98 + idx * 40;
    const color = palette[idx % palette.length];
    const pctStr = `${l.pct}%`;
    chars += l.name + pctStr;
    return `
      <g class="leg" style="animation-delay:${(0.2 + idx * 0.12).toFixed(2)}s">
        <rect x="308" y="${ly - 12}" width="14" height="14" rx="3" fill="${color}"/>
        <text x="334" y="${ly}" font-size="15" font-weight="700" fill="${theme.text}">${esc(l.name)}</text>
        <text x="${W - 36}" y="${ly}" font-size="15" text-anchor="end" fill="${theme.muted}">${pctStr}</text>
      </g>
    `;
  });

  const sampleBadge = data.isSample
    ? `<rect x="${W - 134}" y="22" width="98" height="22" rx="4" fill="${theme.tileBg}" stroke="${theme.border}"/><text x="${W - 85}" y="37" font-size="11" text-anchor="middle" fill="${theme.muted}">Sample data</text>`
    : '';

  const body = `
    <rect x="30" y="26" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="52" y="37" font-size="15" font-weight="700" fill="${theme.muted}">LANGUAGES</text>
    ${sampleBadge}
    ${gridRects.join('\n    ')}
    ${legend.join('\n    ')}
  `;

  const css = `
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.3); }
      14%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes legIn {
      0%, 4% { opacity: 0; transform: translateX(8px); }
      16%, 85% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(8px); }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: sqPop ${CYCLE} ease-out infinite both; }
    .leg { animation: legIn ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'Top Languages', css, body, theme, fontCss });
}

async function renderStreak(data, theme) {
  const W = 1280;
  const H = 290;
  const { days, longest, current } = computeStreaks(data.calendar);
  const levelMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

  const weeks = data.calendar?.weeks || [];
  const gx = 38;
  const gy = 74;
  const sq = 13;
  const gap = 3.5;

  let dayIdx = 0;
  let streakStep = 0;
  const gridRects = [];
  for (let w = 0; w < weeks.length; w++) {
    const wDays = weeks[w].contributionDays || [];
    for (let d = 0; d < wDays.length; d++) {
      const lvl = levelMap[wDays[d].contributionLevel] ?? 0;
      const x = (gx + w * (sq + gap)).toFixed(1);
      const y = (gy + d * (sq + gap)).toFixed(1);
      const delay = (w * 0.014).toFixed(3);
      gridRects.push(
        `<rect class="sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${theme.squares[lvl]}"/>`
      );
      if (longest.indices.has(dayIdx)) {
        const sDelay = (1.1 + streakStep * 0.05).toFixed(2);
        streakStep++;
        gridRects.push(
          `<rect class="streak-sq" style="animation-delay:${sDelay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${theme.accent}" stroke="${theme.bg}" stroke-width="1"/>`
        );
      }
      dayIdx++;
    }
  }

  const rx = 950;
  const totalStr = String(data.calendar?.totalContributions ?? 0);
  const curStr = `${current.len} days`;
  const curDates = current.len > 0 ? `${current.start} -> ${current.end}` : 'No active streak';
  const longStr = `${longest.len} days`;
  const longDates = longest.len > 0 ? `${longest.start} -> ${longest.end}` : '—';

  const chars = `STREAK Sample data Total Contributions Current Streak Longest Streak ${totalStr} ${curStr} ${curDates} ${longStr} ${longDates}`;

  const sampleBadge = data.isSample
    ? `<rect x="${W - 138}" y="22" width="98" height="22" rx="4" fill="${theme.tileBg}" stroke="${theme.border}"/><text x="${W - 89}" y="37" font-size="11" text-anchor="middle" fill="${theme.muted}">Sample data</text>`
    : '';

  const body = `
    <rect x="36" y="26" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="58" y="37" font-size="15" font-weight="700" fill="${theme.muted}">STREAK</text>
    ${sampleBadge}
    ${gridRects.join('\n    ')}
    <g class="stats-panel">
      <text x="${rx}" y="92" font-size="13" fill="${theme.muted}">Total Contributions</text>
      <text x="${rx}" y="118" font-size="24" font-weight="700" fill="${theme.text}">${esc(totalStr)}</text>

      <text x="${rx}" y="160" font-size="13" fill="${theme.muted}">Current Streak</text>
      <text x="${rx}" y="184" font-size="20" font-weight="700" fill="${theme.text}">${esc(curStr)}</text>
      <text x="${rx}" y="202" font-size="12" fill="${theme.muted}">${esc(curDates)}</text>

      <text x="${rx}" y="238" font-size="13" fill="${theme.muted}">Longest Streak</text>
      <text x="${rx}" y="262" font-size="20" font-weight="700" fill="${theme.accent}">${esc(longStr)}</text>
      <text x="${rx}" y="278" font-size="12" fill="${theme.muted}">${esc(longDates)}</text>
    </g>
  `;

  const css = `
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.35); }
      14%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes streakLit {
      0%, 10% { opacity: 0; transform: scale(0.5); }
      22%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.5); }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: sqPop ${CYCLE} ease-out infinite both; }
    .streak-sq { transform-box: fill-box; transform-origin: center; animation: streakLit ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'Contribution Streak', css, body, theme, fontCss });
}

async function renderProjectsHeading(config, theme) {
  const W = 1280;
  const H = 72;
  const count = (config.projects || []).length;
  const sub = `${count} selected repositories`;
  const chars = `PROJECTS ${sub}`;
  const bar = Array.from({ length: 6 }, (_, i) => {
    const x = W - 128 + i * 16;
    return `<rect class="sq" style="animation-delay:${(i * 0.08).toFixed(2)}s" x="${x}" y="30" width="11" height="11" rx="2.5" fill="${theme.squares[Math.min(4, i % 5)]}"/>`;
  }).join('\n    ');

  const body = `
    <rect x="36" y="30" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="58" y="41" font-size="16" font-weight="700" fill="${theme.text}">PROJECTS</text>
    <text x="158" y="41" font-size="14" fill="${theme.muted}">${esc(sub)}</text>
    ${bar}
  `;
  const css = `
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      14%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: sqPop ${CYCLE} ease-out infinite both; }
  `;
  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'Projects Heading', css, body, theme, fontCss });
}

async function renderProjectCard(project, index, theme) {
  const W = 630;
  const H = 220;
  const descLines = wrapLines(project.description, 52, 2);
  const tags = (project.tags || []).slice(0, 3);
  let chars = `${project.name} ${descLines.join(' ')} ${project.language} ${tags.join(' ')} ->`;

  let tagX = 186;
  const tagEls = tags.map((t, ti) => {
    const tw = t.length * 8 + 20;
    const el = `
      <g class="tag" style="animation-delay:${(0.35 + ti * 0.1).toFixed(2)}s">
        <rect x="${tagX}" y="162" width="${tw}" height="26" rx="5" fill="${theme.tileBg}" stroke="${theme.border}"/>
        <text x="${tagX + tw / 2}" y="179" font-size="12" text-anchor="middle" fill="${theme.muted}">${esc(t)}</text>
      </g>
    `;
    tagX += tw + 10;
    return el;
  });

  const accentSquares = Array.from({ length: 4 }, (_, i) => {
    const delay = (0.08 * (index + i)).toFixed(2);
    return `<rect class="sq" style="animation-delay:${delay}s" x="${W - 88 + i * 15}" y="30" width="10" height="10" rx="2" fill="${theme.squares[i + 1]}"/>`;
  }).join('\n    ');

  const body = `
    <g class="card-in" style="animation-delay:${(index * 0.12).toFixed(2)}s">
      <rect x="30" y="29" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
      <text x="52" y="41" font-size="20" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
      ${accentSquares}
      <text x="30" y="88" font-size="15" fill="${theme.muted}">${esc(descLines[0] || '')}</text>
      <text x="30" y="112" font-size="15" fill="${theme.muted}">${esc(descLines[1] || '')}</text>
      <rect x="30" y="169" width="12" height="12" rx="3" fill="${theme.accent}"/>
      <text x="50" y="180" font-size="14" font-weight="700" fill="${theme.text}">${esc(project.language)}</text>
      ${tagEls.join('\n      ')}
    </g>
  `;

  const css = `
    @keyframes slideIn {
      0%, 2% { opacity: 0; transform: translateY(8px); }
      14%, 85% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(8px); }
    }
    @keyframes sqPop {
      0%, 4% { opacity: 0; transform: scale(0.3); }
      16%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .card-in { animation: slideIn ${CYCLE} ease-out infinite both; }
    .sq, .tag { transform-box: fill-box; transform-origin: center; animation: sqPop ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(chars, { bold: true });
  return wrapSvg({ width: W, height: H, title: `Project: ${project.name}`, css, body, theme, fontCss });
}

async function renderLinkCard(link, index, theme) {
  const W = 305;
  const H = 84;
  const delay = (0.1 + index * 0.12).toFixed(2);
  const iconSvg = renderIcon(link.icon || link.label, { x: 26, y: 26, size: 30, color: theme.accent });

  const body = `
    <g class="btn" style="animation-delay:${delay}s">
      ${iconSvg}
      <text x="72" y="48" font-size="18" font-weight="700" fill="${theme.text}">${esc(link.label)}</text>
      <rect x="${W - 34}" y="36" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    </g>
  `;

  const css = `
    @keyframes popBtn {
      0%, 2% { opacity: 0; transform: scale(0.92); }
      14%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.92); }
    }
    .btn { transform-box: fill-box; transform-origin: center; animation: popBtn ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(link.label, { bold: true });
  return wrapSvg({ width: W, height: H, title: `Link: ${link.label}`, css, body, theme, fontCss });
}

async function renderFooter(theme) {
  const W = 1280;
  const H = 110;
  const cmd = '$ git push origin main';
  const done = 'Everything up-to-date';
  const bars = 30;
  const barX = 320;
  const sq = 16;
  const gap = 5;

  const squares = Array.from({ length: bars }, (_, i) => {
    const shade = theme.squares[Math.min(4, 1 + Math.floor((i / bars) * 4))];
    const delay = (0.1 + i * 0.045).toFixed(2);
    return `<rect class="bar-sq" style="animation-delay:${delay}s" x="${barX + i * (sq + gap)}" y="46" width="${sq}" height="${sq}" rx="3" fill="${shade}"/>`;
  }).join('\n    ');

  const body = `
    <rect x="36" y="48" width="12" height="12" rx="2.5" fill="${theme.accent}"/>
    <text x="58" y="59" font-size="16" font-weight="700" fill="${theme.text}">${cmd}</text>
    ${squares}
    <text class="done" x="${W - 40}" y="59" font-size="16" font-weight="700" text-anchor="end" fill="${theme.accent}">${done}</text>
  `;

  const css = `
    @keyframes fillSq {
      0%, 2% { opacity: 0.12; transform: scale(0.6); }
      10%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.12; transform: scale(0.6); }
    }
    @keyframes showDone {
      0%, 14% { opacity: 0; }
      20%, 85% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    .bar-sq { transform-box: fill-box; transform-origin: center; animation: fillSq ${CYCLE} ease-out infinite both; }
    .done { animation: showDone ${CYCLE} ease-out infinite both; }
  `;

  const fontCss = await embedFontCss(cmd + done, { bold: true });
  return wrapSvg({ width: W, height: H, title: 'Footer — git push origin main', css, body, theme, fontCss });
}

function pictureTag(name, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img src="profile/cards/${name}-light.svg" alt="${esc(alt)}" width="${width}"></picture>`;
}

function buildReadme(config, hasRealData) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectPairs = [];
  for (let i = 0; i < projects.length; i += 2) {
    const a = projects[i];
    const b = projects[i + 1];
    const linkA = `<a href="${esc(a.url)}">${pictureTag(`project-${i + 1}`, `${a.name} — ${a.description}`, '49%')}</a>`;
    const linkB = b ? ` <a href="${esc(b.url)}">${pictureTag(`project-${i + 2}`, `${b.name} — ${b.description}`, '49%')}</a>` : '';
    projectPairs.push(`<p align="center">\n  ${linkA}${linkB}\n</p>`);
  }

  const linkRow = links
    .map((l, i) => `  <a href="${esc(l.url)}">${pictureTag(`link-${i + 1}`, `${l.label} link`, '23%')}</a>`)
    .join('\n');

  const streakSection = hasRealData
    ? `\n<p align="center">\n  ${pictureTag('streak', 'Contribution Streak', '100%')}\n</p>\n`
    : '';

  return `<p align="center">
  ${pictureTag('header', `${config.headerName} — ${config.role}`, '100%')}
</p>

<p align="center">
  ${pictureTag('about', 'About — git log', '100%')}
</p>

<p align="center">
  ${pictureTag('stack', 'Tech Stack', '100%')}
</p>
${streakSection}
<p align="center">
  ${pictureTag('projects-heading', 'Projects', '100%')}
</p>

${projectPairs.join('\n\n')}

<p align="center">
${linkRow}
</p>

<p align="center">
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const hasRealData = existsSync(DATA_PATH);
  const data = hasRealData ? { ...JSON.parse(await readFile(DATA_PATH, 'utf8')), isSample: false } : null;

  const portrait = await loadPortraitGrid(config);
  await mkdir(CARDS_DIR, { recursive: true });

  for (const mode of ['light', 'dark']) {
    const theme = getTheme(mode, config.accent || 'red');
    const outputs = [
      ['header', await renderHeader(config, portrait, theme)],
      ['about', await renderAbout(config, theme)],
      ['stack', await renderStack(config, theme)],
      ...(hasRealData ? [['streak', await renderStreak(data, theme)]] : []),
      ['projects-heading', await renderProjectsHeading(config, theme)],
      ...(await Promise.all((config.projects || []).slice(0, 4).map(async (p, i) => [`project-${i + 1}`, await renderProjectCard(p, i, theme)]))),
      ...(await Promise.all((config.links || []).slice(0, 4).map(async (l, i) => [`link-${i + 1}`, await renderLinkCard(l, i, theme)]))),
      ['footer', await renderFooter(theme)],
    ];

    await Promise.all(
      outputs.map(([name, svg]) => writeFile(resolve(CARDS_DIR, `${name}-${mode}.svg`), svg, 'utf8'))
    );
  }

  await writeFile(README_PATH, buildReadme(config, hasRealData), 'utf8');
  console.log(`Rendered SVG cards to profile/cards/ (${hasRealData ? 'live GitHub data' : 'no fake stats/streak'}) and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
