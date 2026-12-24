/**
 * Tiny static server for local testing and the Chromium smoke test.
 * (Service workers need http(s); localhost counts as a secure context.)
 *
 *   node scripts/serve.mjs [port] [dir] [base]
 *   node scripts/serve.mjs 8788 _site /Promille-Pilot/   → like GitHub Pages
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || 8788);
const root = resolve(web, process.argv[3] || 'dist');
const base = `/${(process.argv[4] || '').replace(/^\/|\/$/g, '')}/`.replace('//', '/');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith(base)) {
    res.writeHead(404).end('not found');
    return;
  }
  path = path.slice(base.length - 1);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root) || !existsSync(file)) {
    res.writeHead(404).end('not found');
    return;
  }
  if (statSync(file).isDirectory()) {
    res.writeHead(301, { location: `${base}${path.slice(1)}/` }).end();
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(port, () => console.log(`serving ${root} at http://localhost:${port}${base}`));
