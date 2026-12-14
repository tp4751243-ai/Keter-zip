/**
 * `npm run desktop:start` — run the desktop app from the readable sources
 * against the Vite dev server (start that first: `npm run desktop:dev`).
 * DevTools open automatically. Nothing here is obfuscated or fused.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const child = spawn(require('electron'), [ROOT], { stdio: 'inherit', env: { ...process.env, KETER_DEV: '1' } });
child.on('exit', code => process.exit(code ?? 0));
