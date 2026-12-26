/** Starts the server. Settings come from the environment; see the README. */

import { createServer } from 'node:http';
import { join } from 'node:path';
import { type Options, createApp } from './app.ts';
import { Files } from './files.ts';
import { Store } from './store.ts';

const root = join(import.meta.dirname, '..');
const developing = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? 7777);
const proxy = process.env.PROXY ?? 'none';
if (proxy !== 'none' && proxy !== 'forwarded' && proxy !== 'cloudflare') {
  throw new Error(`PROXY must be none, forwarded or cloudflare, not "${proxy}".`);
}
const { MOVED_FROM, MOVED_TO } = process.env;
if (!MOVED_FROM !== !MOVED_TO || (MOVED_FROM && MOVED_FROM === MOVED_TO)) {
  throw new Error('MOVED_FROM and MOVED_TO go together, and must be two different host names.');
}
const moved = MOVED_FROM && MOVED_TO ? { from: MOVED_FROM.toLowerCase(), to: MOVED_TO } : undefined;

const store = new Store(join(process.env.DATA_DIR ?? join(root, 'data'), 'scores.db'));
const options: Options = { store, files: new Files(developing ? '' : join(root, 'dist')), proxy, moved };

const server = createServer((request, response) => void answer(request, response));
let answer: ReturnType<typeof createApp>['handle'];
let endAll: () => void;

if (developing) {
  const { createServer: createVite } = await import('vite');
  const { readFile } = await import('node:fs/promises');
  const vite = await createVite({ root, appType: 'custom', server: { middlewareMode: true, hmr: { server } } });
  options.renderPage = async (url) => vite.transformIndexHtml(url, await readFile(join(root, 'index.html'), 'utf8'));
  const app = createApp(options);
  endAll = () => app.hub.endAll();
  answer = async (request, response) => {
    const { url = '/' } = request;
    if (url.startsWith('/api/') || url === '/healthz') return app.handle(request, response);
    vite.middlewares(request, response, () => void app.handle(request, response));
  };
} else {
  if (!options.files.page) throw new Error('The app has not been built yet. Run "npm run build" first.');
  const app = createApp(options);
  endAll = () => app.hub.endAll();
  answer = app.handle;
}

// Longer than the proxies in front keep idle connections, so they never reuse one that is closing.
server.keepAliveTimeout = 95_000;
server.headersTimeout = 100_000;
server.listen(port, () => console.log(`Flip 7 Scorekeeper is on http://localhost:${port}`));

const HOUR = 60 * 60 * 1000;
store.tidy(Date.now());
setInterval(() => store.tidy(Date.now()), HOUR).unref();

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    endAll();
    server.close(() => {
      store.close();
      process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
