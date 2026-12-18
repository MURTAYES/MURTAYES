import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CARDS_DIR = resolve(ROOT, 'profile/cards');

const files = (await readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg')).sort();
assert.ok(files.length >= 26, `Expected >= 26 SVG files (13 cards x 2 modes), got ${files.length}`);

for (const file of files) {
  const svg = await readFile(resolve(CARDS_DIR, file), 'utf8');
  assert.ok(svg.startsWith('<svg '), `${file}: missing <svg> root`);
  assert.ok(svg.trimEnd().endsWith('</svg>'), `${file}: missing closing </svg>`);
  assert.ok(/viewBox="0 0 \d+ \d+"/.test(svg), `${file}: missing viewBox`);
  assert.ok(svg.includes('data:font/woff2;base64,'), `${file}: missing embedded base64 JetBrains Mono font`);
  assert.ok(svg.includes('prefers-reduced-motion: reduce'), `${file}: missing prefers-reduced-motion rule`);
  assert.ok(!/<script/i.test(svg), `${file}: must not contain <script>`);
  assert.ok(!/<image[^>]+https?:/i.test(svg), `${file}: must not reference external images`);

  // Check balanced tags for <svg>, <g>, <text>, <style>, <title>
  for (const tag of ['svg', 'g', 'text', 'style', 'title']) {
    const opens = (svg.match(new RegExp(`<${tag}(?:\\s|>)`, 'g')) || []).length;
    const closes = (svg.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    assert.equal(opens, closes, `${file}: unbalanced <${tag}> tags (${opens} vs ${closes})`);
  }
}

const readme = await readFile(resolve(ROOT, 'README.md'), 'utf8');
assert.ok(readme.includes('(prefers-color-scheme: dark)'), 'README.md missing dark mode <source>');
assert.ok(readme.includes('(prefers-color-scheme: light)'), 'README.md missing light mode <source>');
assert.ok(readme.includes('width="100%"'), 'README.md missing 100% width cards');
assert.ok(readme.includes('width="49%"'), 'README.md missing 49% width cards');
assert.ok(readme.includes('width="23%"'), 'README.md missing 23% width link buttons');
assert.ok(!readme.includes('profile/cards/stats-'), 'README.md should not include stats card');
assert.ok(!readme.includes('profile/cards/languages-'), 'README.md should not include languages card');
assert.ok(!readme.includes('profile/cards/streak-'), 'README.md should not include streak card');

console.log(`OK: Validated ${files.length} SVG cards and README.md`);
