import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FONT_400_PATH = resolve(ROOT, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
const FONT_700_PATH = resolve(ROOT, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2');

let font400Buf = null;
let font700Buf = null;

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PRESET_HUES = {
  red: null, // uses exact spec palette
  blue: 215,
  green: 145,
  purple: 268,
  amber: 35,
  teal: 175,
  pink: 335,
};

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const c = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0').toUpperCase();
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}

function build7Shades(levels5) {
  // 7 non-empty shades from levels5[1..4], plus levels5[0] as empty
  return [
    levels5[0],
    levels5[1],
    lerpHex(levels5[1], levels5[2], 0.5),
    levels5[2],
    lerpHex(levels5[2], levels5[3], 0.5),
    levels5[3],
    lerpHex(levels5[3], levels5[4], 0.5),
    levels5[4],
  ];
}

export function getTheme(mode, accent = 'red') {
  const isDark = mode === 'dark';
  const hue = PRESET_HUES[String(accent).toLowerCase()];

  if (accent === 'green') {
    const squares = isDark
      ? ['#161B22', '#0E4429', '#006D32', '#26A641', '#39D353']
      : ['#EBEDF0', '#9BE9A8', '#40C463', '#30A14E', '#216E39'];
    return {
      mode,
      isDark,
      bg: isDark ? '#0D1117' : '#FFFFFF',
      border: isDark ? '#30363D' : '#D0D7DE',
      tileBg: isDark ? '#161B22' : '#F6F8FA',
      text: isDark ? '#E6EDF3' : '#1F2328',
      muted: isDark ? '#8B949E' : '#656D76',
      accent: isDark ? '#39D353' : '#2DA44E',
      accentSoft: isDark ? '#26A641' : '#40C463',
      squares,
      shades7: build7Shades(squares),
    };
  }

  if (accent === 'red' || hue === null) {
    const squares = isDark
      ? ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E']
      : ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'];
    return {
      mode,
      isDark,
      bg: isDark ? '#140A0B' : '#FBF3EC',
      border: isDark ? '#2E1A1C' : '#EAD3CC',
      tileBg: isDark ? '#1D0F10' : '#F5E9E2',
      text: isDark ? '#FBF3EC' : '#1E0B0C',
      muted: isDark ? '#A98F8B' : '#7A5E5A',
      accent: isDark ? '#FF5A5E' : '#E1141A',
      accentSoft: isDark ? '#E1141A' : '#F08A80',
      squares,
      shades7: build7Shades(squares),
    };
  }

  const h = typeof hue === 'number' ? hue : 215;
  const squares = isDark
    ? [
        hslToHex(h, 30, 11),
        hslToHex(h, 65, 22),
        hslToHex(h, 75, 36),
        hslToHex(h, 85, 50),
        hslToHex(h, 95, 66),
      ]
    : [
        hslToHex(h, 25, 91),
        hslToHex(h, 75, 84),
        hslToHex(h, 80, 70),
        hslToHex(h, 85, 50),
        hslToHex(h, 88, 34),
      ];
  return {
    mode,
    isDark,
    bg: isDark ? hslToHex(h, 24, 6) : hslToHex(h, 45, 96),
    border: isDark ? hslToHex(h, 22, 14) : hslToHex(h, 30, 86),
    tileBg: isDark ? hslToHex(h, 24, 9) : hslToHex(h, 35, 92),
    text: isDark ? hslToHex(h, 45, 96) : hslToHex(h, 30, 8),
    muted: isDark ? hslToHex(h, 14, 60) : hslToHex(h, 16, 42),
    accent: isDark ? squares[4] : squares[3],
    accentSoft: isDark ? squares[3] : squares[2],
    squares,
    shades7: build7Shades(squares),
  };
}

export async function embedFontCss(chars, { bold = false } = {}) {
  if (!font400Buf) font400Buf = await readFile(FONT_400_PATH);
  const unique = [...new Set(chars + ' ')].join('');
  const sub400 = await subsetFont(font400Buf, unique, { targetFormat: 'woff2' });
  let css = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${sub400.toString('base64')}) format('woff2');}`;
  if (bold) {
    if (!font700Buf) font700Buf = await readFile(FONT_700_PATH);
    const sub700 = await subsetFont(font700Buf, unique, { targetFormat: 'woff2' });
    css += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;src:url(data:font/woff2;base64,${sub700.toString('base64')}) format('woff2');}`;
  }
  return css;
}

export function wrapSvg({ width, height, title, css, body, theme, fontCss }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
${fontCss}
text { font-family: 'JetBrains Mono', monospace; }
.card-bg { fill: ${theme.bg}; stroke: ${theme.border}; stroke-width: 1.5; }
${css}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
</style>
<rect class="card-bg" x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="12"/>
${body}
</svg>
`;
}
