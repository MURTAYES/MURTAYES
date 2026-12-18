import * as si from 'simple-icons';

const ALIASES = {
  'next.js': 'siNextdotjs',
  nextjs: 'siNextdotjs',
  'node.js': 'siNodedotjs',
  nodejs: 'siNodedotjs',
  'tailwind css': 'siTailwindcss',
  tailwindcss: 'siTailwindcss',
  'three.js': 'siThreedotjs',
  threejs: 'siThreedotjs',
  'c++': 'siCplusplus',
  cpp: 'siCplusplus',
  'c#': 'siSharp',
  email: 'siGmail',
  mail: 'siGmail',
  postgresql: 'siPostgresql',
  postgres: 'siPostgresql',
  typescript: 'siTypescript',
  javascript: 'siJavascript',
  python: 'siPython',
  rust: 'siRust',
  react: 'siReact',
  express: 'siExpress',
  mongodb: 'siMongodb',
  prisma: 'siPrisma',
  tensorflow: 'siTensorflow',
  pytorch: 'siPytorch',
  docker: 'siDocker',
  git: 'siGit',
  github: 'siGithub',
  instagram: 'siInstagram',
  linux: 'siLinux',
  mysql: 'siMysql',
  firebase: 'siFirebase',
  kafka: 'siApachekafka',
  php: 'siPhp',
  postman: 'siPostman',
  html: 'siHtml5',
  css: 'siCss',
};

const LINE_ICONS = {
  linkedin: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><line x1="8" y1="11" x2="8" y2="16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="7.5" r="1" fill="currentColor"/><path d="M12 16v-5m0 2a2.5 2.5 0 0 1 5 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  email: `<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 7l9 6 9-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  java: `<path d="M8 17h8M6 13h10a2 2 0 0 1 0 4H6m3-8c0-2 2-2 2-4m3 4c0-2 2-2 2-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  default: `<rect x="4" y="4" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="13" width="7" height="7" rx="1.5" fill="currentColor"/>`,
};

export function renderIcon(name, { x = 0, y = 0, size = 24, color = '#000' } = {}) {
  const key = String(name || '').trim().toLowerCase();
  const siKey = ALIASES[key] || `si${key.replace(/[^a-z0-9]/g, '').replace(/^./, (c) => c.toUpperCase())}`;
  const icon = si[siKey];

  if (icon?.path) {
    const scale = size / 24;
    return `<g transform="translate(${x},${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  const lineKey = key === 'email' || key === 'mail' ? 'email' : LINE_ICONS[key] ? key : 'default';
  const scale = size / 24;
  const markup = LINE_ICONS[lineKey].replace(/currentColor/g, color);
  return `<g transform="translate(${x},${y}) scale(${scale.toFixed(4)})">${markup}</g>`;
}

// 5x7 pixel font (each char is 7 rows of 5 bits)
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

export function pixelTextGrid(text) {
  const chars = String(text || '').toUpperCase().split('');
  const cols = chars.length * 6 - 1;
  const rows = 7;
  const grid = Array.from({ length: rows }, () => Array(cols).fill(false));
  chars.forEach((ch, idx) => {
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] === '1') {
          grid[r][idx * 6 + c] = true;
        }
      }
    }
  });
  return { grid, rows, cols };
}
