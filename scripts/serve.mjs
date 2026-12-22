// Serve a pasta out/ sob o caminho base, como o GitHub Pages faz.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const BASE = '/pedidos-online-painel';
const root = resolve('out');
const port = Number(process.env.PORT ?? 4313);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.woff2': 'font/woff2',
};

function send(response, status, file) {
  response.writeHead(status, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname === BASE) {
    response.writeHead(301, { Location: `${BASE}/${url.search}` }).end();
    return;
  }

  let file = null;
  if (url.pathname.startsWith(`${BASE}/`)) {
    let candidate = join(root, decodeURIComponent(url.pathname.slice(BASE.length)));
    if (candidate === root || candidate.startsWith(root + sep)) {
      if (existsSync(candidate) && statSync(candidate).isDirectory()) {
        if (!url.pathname.endsWith('/')) {
          response.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
          return;
        }
        candidate = join(candidate, 'index.html');
      }
      if (existsSync(candidate) && statSync(candidate).isFile()) file = candidate;
    }
  }

  if (file) send(response, 200, file);
  else send(response, 404, join(root, '404.html'));
}).listen(port, () => {
  console.log(`http://localhost:${port}${BASE}/`);
});
