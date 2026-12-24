/**
 * Start the web site. Production (Render): `npm run start:web` after
 * `npm run build:web`. Development: `npm run dev` (the app is served live
 * by Vite under /app/; without Supabase settings, accounts are kept in a
 * local file under .data/).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { createStore } from './store.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
// bundled to dist-server/main.mjs or run from server/main.ts: the repo root is one up either way
const rootDir = path.resolve(here, '..');
const isDev = process.argv.includes('--dev');
const portArg = process.argv.find(a => a.startsWith('--port='));
const port = Number(portArg?.slice(7)) || Number(process.env.PORT) || 3000;
const version = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')).version as string; } catch { return '0.0.0'; }
})();

async function main() {
  const store = createStore();
  let viteMiddleware;
  if (isDev) {
    const { createServer } = await import('vite');
    const vite = await createServer({ root: rootDir, base: '/app/', server: { middlewareMode: true }, appType: 'spa' });
    viteMiddleware = vite.middlewares;
  }
  const app = createApp({ store, rootDir, viteMiddleware, version });
  app.listen(port, '0.0.0.0', () => {
    console.log(`Tzurat HaDaf ${version} (${process.env.SITE_ENV || 'test'}, ${store.kind} store) on http://0.0.0.0:${port}`);
  });
}

main().catch(err => {
  console.error('Failed to start:', err);
  process.exit(1);
});
