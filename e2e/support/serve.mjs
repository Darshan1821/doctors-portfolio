// Serves the e2e build like Firebase Hosting: files, folder index.html, else
// index.csr.html, with the headers from firebase.json. The CSP also allows the
// local emulators and Worker (production never talks to localhost).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = path.resolve(process.argv[2]);
const port = Number(process.argv[3] ?? 4310);
const firebase = JSON.parse(
  fs.readFileSync(new URL('../../firebase.json', import.meta.url), 'utf8'),
);
const main = firebase.hosting.find((h) => h.target === 'main');
const headers = Object.fromEntries(
  main.headers.find((h) => h.source === '**').headers.map((h) => [h.key, h.value]),
);
const local =
  'http://localhost:8080 http://127.0.0.1:8080 http://localhost:9099 http://127.0.0.1:9099 http://localhost:8787';
headers['Content-Security-Policy'] = headers['Content-Security-Policy']
  .replace('connect-src ', `connect-src ${local} `)
  .replace('frame-src ', 'frame-src http://127.0.0.1:9099 http://localhost:9099 ')
  .replace('; upgrade-insecure-requests', '');
delete headers['Strict-Transport-Security'];

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
};

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, url);
    if (!file.startsWith(root)) return res.writeHead(400).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory())
      file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) file = path.join(root, 'index.csr.html');
    res.writeHead(200, {
      ...headers,
      'content-type': types[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`e2e site on http://localhost:${port}`));
