import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4321);

function renderPreviewHtml(readmeHtml) {
  const toMode = (mode) =>
    readmeHtml.replace(/<picture>[\s\S]*?<img ([^>]+)><\/picture>/g, (_, attrs) => {
      const fixed = attrs.replace(/-(light|dark)\.svg/g, `-${mode}.svg`);
      return `<img ${fixed}>`;
    });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>MURTAYES — GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0d1117; color: #e6edf3; }
    header { position: sticky; top: 0; z-index: 10; display: flex; justify-content: space-between; align-items: center; padding: 12px 24px; background: #161b22; border-bottom: 1px solid #30363d; }
    .tabs { display: flex; gap: 8px; }
    button { padding: 6px 14px; border-radius: 6px; border: 1px solid #30363d; background: #21262d; color: #e6edf3; cursor: pointer; font-weight: 600; }
    button.active { background: #2DA44E; border-color: #2DA44E; color: #fff; }
    .panes { display: grid; grid-template-columns: 1fr; gap: 32px; padding: 28px 20px; justify-items: center; }
    .panes.side { grid-template-columns: repeat(auto-fit, minmax(920px, 1fr)); }
    .readme-wrap { width: 100%; max-width: 896px; padding: 32px; border-radius: 8px; border: 1px solid #d0d7de; }
    .readme-wrap.light { background: #ffffff; color: #1f2328; }
    .readme-wrap.dark { background: #0d1117; color: #e6edf3; border-color: #30363d; }
    .readme-wrap p { margin: 0 0 12px; }
    .readme-wrap img { max-width: 100%; height: auto; vertical-align: middle; }
    .label { font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.65; margin-bottom: 14px; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header>
    <div><strong>MURTAYES</strong> — GitHub Profile Preview (896px README width)</div>
    <div class="tabs">
      <button id="btn-both" class="active" onclick="setMode('both')">Light + Dark</button>
      <button id="btn-light" onclick="setMode('light')">Light</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark</button>
    </div>
  </header>
  <main id="panes" class="panes">
    <section id="pane-light" class="readme-wrap light">
      <div class="label">Light Mode</div>
      ${toMode('light')}
    </section>
    <section id="pane-dark" class="readme-wrap dark">
      <div class="label">Dark Mode</div>
      ${toMode('dark')}
    </section>
  </main>
  <script>
    function setMode(m) {
      document.querySelectorAll('header button').forEach(b => b.classList.remove('active'));
      document.getElementById('btn-' + m).classList.add('active');
      document.getElementById('pane-light').classList.toggle('hidden', m === 'dark');
      document.getElementById('pane-dark').classList.toggle('hidden', m === 'light');
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const readme = await readFile(resolve(ROOT, 'README.md'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderPreviewHtml(readme));
      return;
    }
    if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
      const file = resolve(ROOT, urlPath.slice(1));
      const svg = await readFile(file, 'utf8');
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(svg);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://localhost:${PORT}`);
});
