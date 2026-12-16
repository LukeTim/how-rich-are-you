#!/usr/bin/env node
/**
 * Minimal static file server for local use (ES modules can't load from file://).
 *
 *   npm start            -> http://localhost:8080
 *   PORT=3000 npm start
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/** Maps a URL path to a file inside ROOT, or null if it would escape it. */
function resolvePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const relative = normalize(decoded === '/' ? '/index.html' : decoded);
  const absolute = join(ROOT, relative);
  return absolute.startsWith(ROOT + sep) ? absolute : null;
}

const server = createServer(async (request, response) => {
  const path = resolvePath(request.url ?? '/');
  try {
    if (!path || !(await stat(path)).isFile()) throw new Error('not found');
    response.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extname(path)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    createReadStream(path).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
});

server.listen(PORT, () => console.log(`How rich are you? → http://localhost:${PORT}`));
