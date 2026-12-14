/**
 * Runtime checks on the packaged app (release/<platform>-unpacked):
 *
 *   1. the untouched app starts and passes its self-test (`--keter-self-test`
 *      → exit 0): bytecode, sandboxed preload, ASAR-only loading all work
 *   2. the fuses read back as configured
 *   3. (Windows/macOS — where Electron checks ASAR integrity) a copy of the
 *      app with ONE byte changed in app.asar refuses to start:
 *        a. a byte inside a file (out-electron/main.jsc)
 *        b. a byte inside the archive header
 *
 * Usage: node scripts/protect/verify-packaged.mjs
 */
import { spawn } from 'node:child_process';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const asar = require('@electron/asar');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const release = path.join(ROOT, 'release');
const unpackedName = fs.readdirSync(release).find(d => d.endsWith('-unpacked'));
if (!unpackedName) {
  console.error('[verify-packaged] no release/*-unpacked — package first');
  process.exit(1);
}
const unpacked = path.join(release, unpackedName);
const isWin = process.platform === 'win32';
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
// electron-builder names the program after productName on Windows/macOS and
// after executableName (default: the package name) on Linux
const exeName = [isWin ? `${pkg.build?.productName ?? pkg.name}.exe` : pkg.build?.executableName ?? pkg.name].find(f =>
  fs.existsSync(path.join(unpacked, f)),
);
if (!exeName) {
  console.error('[verify-packaged] no app executable in ' + unpacked);
  process.exit(1);
}

function launch(dir, label) {
  return new Promise(resolve => {
    const exe = path.join(dir, exeName);
    const args = ['--keter-self-test', ...(isWin ? [] : ['--no-sandbox'])];
    const child = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ELECTRON_ENABLE_LOGGING: '1' } });
    let out = '';
    child.stdout.on('data', d => (out += d));
    child.stderr.on('data', d => (out += d));
    const timer = setTimeout(() => {
      child.kill();
      resolve({ code: 'timeout', ok: false, out });
    }, 90000);
    child.on('exit', code => {
      clearTimeout(timer);
      resolve({ code, ok: code === 0, out });
    });
    child.on('error', err => {
      clearTimeout(timer);
      resolve({ code: 'spawn-error', ok: false, out: String(err) });
    });
    console.log(`[verify-packaged] started ${label}`);
  });
}

let failed = false;
const fail = msg => {
  console.error('[verify-packaged] FAIL ' + msg);
  failed = true;
};

// 1. untouched app (it logs its startup steps to keter-self-test.log in the temp folder)
const selfTestLog = path.join(os.tmpdir(), 'keter-self-test.log');
fs.rmSync(selfTestLog, { force: true });
const good = await launch(unpacked, 'untouched app');
if (good.ok) console.log('[verify-packaged] untouched app: self-test OK');
else {
  const log = fs.existsSync(selfTestLog) ? fs.readFileSync(selfTestLog, 'utf8') : '(no keter-self-test.log — the main process never started)';
  fail(`untouched app did not pass its self-test (exit ${good.code})\n--- output ---\n${good.out.slice(-3000)}\n--- keter-self-test.log ---\n${log.slice(-3000)}`);
}

// 2. fuses — read through the library (no shell: the exe name has a space)
const { getCurrentFuseWire, FuseV1Options } = require('@electron/fuses');
const wire = await getCurrentFuseWire(path.join(unpacked, exeName));
const ENABLED = 49;
for (const [name, want] of [
  ['RunAsNode', false],
  ['EnableNodeOptionsEnvironmentVariable', false],
  ['EnableNodeCliInspectArguments', false],
  ['EnableEmbeddedAsarIntegrityValidation', true],
  ['OnlyLoadAppFromAsar', true],
  ['EnableCookieEncryption', true],
]) {
  const on = wire[FuseV1Options[name]] === ENABLED;
  if (on !== want) fail(`fuse ${name} is ${on ? 'enabled' : 'disabled'}, expected ${want ? 'enabled' : 'disabled'}`);
}
if (!failed) console.log('[verify-packaged] fuses: OK');

// 3. tamper tests
if (!isWin && process.platform !== 'darwin') {
  console.log('[verify-packaged] ASAR integrity is checked by Electron on Windows and macOS only — tamper test skipped here');
} else {
  const archiveRel = path.join('resources', 'app.asar');
  const { headerSize, header } = asar.getRawHeader(path.join(unpacked, archiveRel));
  const dataStart = 8 + headerSize;
  // the main-process file: bytecode, or the obfuscated JS when the bytecode
  // could not be loaded on the build machine (see build-electron.mjs)
  const mainFiles = header.files['out-electron'].files;
  const mainName = mainFiles['main.jsc'] ? 'main.jsc' : 'main.cjs';
  const entry = mainFiles[mainName];
  const cases = [
    [`a byte inside out-electron/${mainName}`, dataStart + Number(entry.offset) + Math.floor(entry.size / 2)],
    ['a byte inside the archive header', 16 + Math.floor(headerSize / 2)],
  ];
  for (const [what, offset] of cases) {
    const dir = path.join(release, `tampered-${Date.now()}`);
    fs.cpSync(unpacked, dir, { recursive: true });
    const file = path.join(dir, archiveRel);
    const fd = fs.openSync(file, 'r+');
    const b = Buffer.alloc(1);
    fs.readSync(fd, b, 0, 1, offset);
    // keep header JSON valid-looking: swap a letter/digit for another one
    b[0] = b[0] === 0x61 ? 0x62 : b[0] === 0x30 ? 0x31 : b[0] ^ 0x01;
    fs.writeSync(fd, b, 0, 1, offset);
    fs.closeSync(fd);
    const r = await launch(dir, `app with ${what} changed`);
    if (r.ok) fail(`the app STARTED although ${what} was changed — integrity validation is not working`);
    else console.log(`[verify-packaged] ${what} changed → app refused to run (exit ${r.code}): OK`);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (failed) process.exit(1);
console.log('[verify-packaged] all checks passed');
