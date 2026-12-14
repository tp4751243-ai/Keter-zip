/**
 * `npm run desktop:build` — the protected production installer.
 *
 *   1. renderer: `vite build` with KETER_PROTECT=1 (obfuscated, no source maps)
 *   2. main + preload: scripts/protect/build-electron.mjs (bundled,
 *      obfuscated, main compiled to V8 bytecode)
 *   3. leak check on what will be packaged (scripts/protect/verify-build.mjs)
 *   4. electron-builder — the `electronFuses` in package.json are flipped and
 *      the ASAR integrity hash embedded BEFORE any code signing, so a
 *      signature added later stays valid
 *   5. the same leak check on the packaged app.asar
 *
 * Nothing here runs for `npm run dev`, `npm run desktop:dev` or
 * `npm run desktop:start` — those use the readable sources.
 *
 * Usage:
 *   node scripts/protect/build-desktop.mjs                 Windows x64 NSIS installer (default)
 *   node scripts/protect/build-desktop.mjs --linux-dir     unpacked Linux app (local testing)
 *   add --no-bytecode to skip the V8 bytecode step
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const linuxDir = args.includes('--linux-dir');
const noBytecode = args.includes('--no-bytecode');
const target = linuxDir ? 'linux-x64' : 'win32-x64';
const builderArgs = linuxDir ? ['--linux', 'dir', '--x64'] : ['--win', 'nsis', '--x64'];

function run(cmd, cmdArgs, env = {}) {
  console.log(`\n[desktop:build] ${cmd} ${cmdArgs.join(' ')}`);
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`[desktop:build] failed: ${cmd} ${cmdArgs.join(' ')}`);
    process.exit(r.status ?? 1);
  }
}

fs.rmSync(path.join(ROOT, 'dist'), { recursive: true, force: true });
run('npx', ['vite', 'build'], { KETER_PROTECT: '1' });
run('node', ['scripts/protect/build-electron.mjs', `--target=${target}`, ...(noBytecode ? ['--no-bytecode'] : [])]);
run('node', ['scripts/protect/verify-build.mjs', '--sources']);
run('npx', ['electron-builder', ...builderArgs, '--publish', 'never']);
run('node', ['scripts/protect/verify-build.mjs', '--asar']);
console.log('\n[desktop:build] protected build ready in release/');
