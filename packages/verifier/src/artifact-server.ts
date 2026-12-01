import { createReadStream } from 'node:fs';
import { lstat, realpath } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.htm', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json'], ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.ico', 'image/x-icon'],
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.webp', 'image/webp'], ['.gif', 'image/gif'], ['.avif', 'image/avif'],
  ['.woff', 'font/woff'], ['.woff2', 'font/woff2'], ['.ttf', 'font/ttf'], ['.otf', 'font/otf'],
  ['.mp4', 'video/mp4'], ['.webm', 'video/webm'], ['.mp3', 'audio/mpeg'], ['.ogg', 'audio/ogg'],
  ['.wasm', 'application/wasm'], ['.txt', 'text/plain; charset=utf-8'], ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'], ['.webmanifest', 'application/manifest+json'],
]);

function inside(root: string, target: string): boolean {
  const fromRoot = relative(root, target);
  return !fromRoot.startsWith('..') && !isAbsolute(fromRoot);
}

class AccessDenied extends Error {}

async function fileInside(root: string, decodedPath: string) {
  // Backslashes, NUL and alternate data streams are excluded before filesystem lookup.
  if (/[\\\0:]/.test(decodedPath)) throw new AccessDenied('Invalid static path');
  const lexical = resolve(root, '.' + decodedPath);
  if (!inside(root, lexical)) throw new AccessDenied('Path escapes artifact root');

  // Inspect each path segment without following links out of the supplied tree.
  let path = root;
  for (const segment of relative(root, lexical).split(/[\\/]/).filter(Boolean)) {
    path = join(path, segment);
    if ((await lstat(path)).isSymbolicLink()) throw new AccessDenied('Artifact links are not served');
  }
  if ((await lstat(path)).isDirectory()) path = join(path, 'index.html');
  const info = await lstat(path);
  if (info.isSymbolicLink()) throw new AccessDenied('Artifact links are not served');
  const canonical = await realpath(path);
  if (!inside(root, canonical)) throw new AccessDenied('Resolved path escapes artifact root');
  if (!info.isFile()) throw Object.assign(new Error('Expected a static file'), { code: 'ENOENT' });
  return { path: canonical, size: info.size };
}

function parseRange(value: string, size: number): [start: number, end: number] | undefined {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(value) ?? [];
  if ((!first && !last) || !size) return undefined;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end) return [start, end];
}

export async function startArtifactServer(artifactDir: string, blockRequest: (url: string) => void) {
  if (!(await lstat(artifactDir)).isDirectory()) throw new Error('Artifact path is not a local directory: ' + artifactDir);
  const root = await realpath(artifactDir);
  // Require the actual entry before allocating Chromium or listening.
  try {
    await fileInside(root, '/index.html');
  } catch (error) {
    throw new Error('Could not read artifact index.html in ' + root, { cause: error });
  }
  let host: string;
  async function respond(request: IncomingMessage, response: ServerResponse) {
    const url = request.url ?? '';
    if (request.headers.host !== host || !url.startsWith('/') || url.startsWith('//')) {
      blockRequest(url);
      response.writeHead(403).end();
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const path = decodeURIComponent(url.split('?')[0]!);
      const file = await fileInside(root, path);
      const rangeHeader = request.headers.range;
      const range = rangeHeader === undefined ? undefined : parseRange(rangeHeader, file.size);
      if (rangeHeader && !range) {
        response.writeHead(416, { 'Content-Range': 'bytes */' + file.size }).end();
        return;
      }
      const headers: Record<string, string | number> = {
        'Content-Type': contentTypes.get(extname(file.path).toLowerCase()) ?? 'application/octet-stream',
        'Content-Length': range ? range[1] - range[0] + 1 : file.size,
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes',
      };
      if (range) headers['Content-Range'] = 'bytes ' + range[0] + '-' + range[1] + '/' + file.size;
      response.writeHead(range ? 206 : 200, headers);
      if (request.method === 'HEAD') response.end();
      else await pipeline(createReadStream(file.path, range ? { start: range[0], end: range[1] } : {}), response);
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      const missing = typeof error === 'object' && error !== null && 'code' in error &&
        (error.code === 'ENOENT' || error.code === 'ENOTDIR');
      response.writeHead(error instanceof AccessDenied ? 403 : error instanceof URIError ? 400 : missing ? 404 : 500).end();
    }
  }
  const server = createServer((request, response) => { void respond(request, response); });
  // Chromium also uses this server as a non-forwarding proxy for destinations outside its artifact origin.
  server.on('connect', (request, socket) => {
    blockRequest('https://' + request.url);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  });
  server.on('upgrade', (request, socket) => {
    if (request.url && !request.url.startsWith('/')) blockRequest(request.url);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  });
  await new Promise<void>((ready, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); ready(); });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No loopback address assigned to artifact server');
  host = '127.0.0.1:' + address.port;
  return {
    origin: 'http://' + host,
    host,
    async close() {
      await new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      });
    },
  };
}
