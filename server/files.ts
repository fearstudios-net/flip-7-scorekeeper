/** The built app, read into memory once and compressed ahead of time. */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSED = new Set(['.html', '.js', '.css', '.svg', '.webmanifest', '.txt']);

interface File {
  body: Buffer;
  br: Buffer | null;
  gzip: Buffer | null;
  type: string;
  cache: string;
}

export class Files {
  #files = new Map<string, File>();
  /** The page every address in the app starts from. */
  page = '';
  /** Changes with every build, so open phones can notice a new version. */
  build = 'dev';

  constructor(folder: string) {
    if (!existsSync(folder)) return;
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = join(entry.parentPath, entry.name);
      const url = `/${relative(folder, path).replaceAll('\\', '/')}`;
      const extension = extname(entry.name);
      const body = readFileSync(path);
      const compress = COMPRESSED.has(extension);
      this.#files.set(url, {
        body,
        br: compress ? brotliCompressSync(body) : null,
        gzip: compress ? gzipSync(body) : null,
        type: TYPES[extension] ?? 'application/octet-stream',
        cache: url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      });
    }
    this.page = this.#files.get('/index.html')?.body.toString('utf8') ?? '';
    this.build = createHash('sha256').update(this.page).digest('hex').slice(0, 12);
    this.#files.delete('/index.html');
  }

  /** Answers a request for a file. Returns false if there is no such file. */
  send(url: string, request: IncomingMessage, response: ServerResponse): boolean {
    const file = this.#files.get(url);
    if (!file) return false;
    const accepts = String(request.headers['accept-encoding'] ?? '');
    const encoding = file.br && /\bbr\b/.test(accepts) ? 'br' : file.gzip && /\bgzip\b/.test(accepts) ? 'gzip' : null;
    const body = encoding === 'br' ? file.br! : encoding === 'gzip' ? file.gzip! : file.body;
    response.writeHead(200, {
      'content-type': file.type,
      'content-length': body.length,
      'cache-control': file.cache,
      'x-content-type-options': 'nosniff',
      vary: 'accept-encoding',
      ...(encoding && { 'content-encoding': encoding }),
    });
    response.end(request.method === 'HEAD' ? undefined : body);
    return true;
  }
}
