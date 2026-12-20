import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { attach } from './attach';

/** Servidor único: entrega o jogo pronto e roda a partida na mesma porta. */
const root = resolve(import.meta.dirname, '../dist'), port = Number(process.env.PORT ?? 3000);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' };

// Tudo fica na memória desde o começo. Só o que está nesta lista pode ser pedido.
const files = new Map<string, { body: Buffer; zip: Buffer | null; type: string; cache: string }>();
for (const e of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const path = join(e.parentPath, e.name), url = '/' + relative(root, path).split(sep).join('/'), body = readFileSync(path), ext = extname(e.name);
  files.set(url, { body, zip: /\.(html|js|css|svg|json)$/.test(ext) ? gzipSync(body) : null, type: TYPES[ext] ?? 'application/octet-stream', cache: url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : ext === '.html' ? 'no-cache' : 'public, max-age=3600' });
}
if (!files.has('/index.html')) throw new Error(`Jogo não encontrado em ${root}. Rode "npm run build" antes.`);

const http = createServer((req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  if (game.conta(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  if (url === '/estado') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(game.status()); return; }
  const f = files.get(url === '/' ? '/index.html' : url);
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Não encontrado'); return; }
  const zip = f.zip && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')) ? f.zip : null, body = zip ?? f.body;
  res.writeHead(200, { 'content-type': f.type, 'content-length': body.length, 'cache-control': f.cache, 'x-content-type-options': 'nosniff', vary: 'accept-encoding', ...(zip ? { 'content-encoding': 'gzip' } : {}) });
  res.end(req.method === 'HEAD' ? undefined : body);
});
const game = attach(http, undefined, true);
http.listen(port, '0.0.0.0', () => console.log(`Bichos no Ar no ar, na porta ${port}`));
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { game.close(); http.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
