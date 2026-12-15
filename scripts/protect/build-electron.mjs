/**
 * Production build of the Electron main + preload scripts → out-electron/.
 *
 *   electron/main.cjs    → bundle (esbuild, minified) → obfuscate → V8 bytecode
 *                          out-electron/main.jsc + a 2-line loader main.cjs
 *   electron/preload.cjs → bundle (esbuild, minified) → obfuscate
 *                          out-electron/preload.cjs (a sandboxed preload cannot
 *                          load bytecode: it has no `vm`/`fs`)
 *
 * The sources in electron/ are never changed — `electron .` keeps running
 * them as they are, and you keep editing them as before.
 *
 * BYTECODE CAVEAT: a .jsc file only runs on the same Electron version AND
 * the same OS + CPU type it was compiled on. So the Windows x64 installer's
 * bytecode must be compiled on Windows x64 (the CI runner does that). This
 * script refuses to compile for a different target than the machine it
 * runs on; pass --no-bytecode to ship the obfuscated JS instead.
 *
 * Usage: node scripts/protect/build-electron.mjs --target=win32-x64 [--no-bytecode]
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'out-electron');

const args = process.argv.slice(2);
const target = (args.find(a => a.startsWith('--target=')) ?? `--target=${process.platform}-${process.arch}`).slice(9);
const host = `${process.platform}-${process.arch}`;
const wantBytecode = !args.includes('--no-bytecode');
if (wantBytecode && target !== host) {
  console.error(
    `[protect] V8 bytecode must be compiled on the platform it runs on: target ${target}, this machine ${host}.\n` +
      `          Build on a ${target} machine (CI does), or pass --no-bytecode.`,
  );
  process.exit(1);
}

const JavaScriptObfuscator = require('javascript-obfuscator');
const OBFUSCATE = {
  compact: true,
  simplify: true,
  target: 'node',
  sourceMap: false,
  identifierNamesGenerator: 'mangled-shuffled',
  renameGlobals: false,
  stringArray: true,
  stringArrayThreshold: 1,
  stringArrayEncoding: ['base64'],
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayIndexShift: true,
  stringArrayWrappersCount: 2,
  controlFlowFlattening: true, // main/preload are tiny and not hot: no cost
  controlFlowFlatteningThreshold: 0.5,
  deadCodeInjection: false,
  selfDefending: false,
  unicodeEscapeSequence: false,
};

async function bundle(entry) {
  const result = await build({
    entryPoints: [path.join(ROOT, 'electron', entry)],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    minify: true,
    legalComments: 'none',
    sourcemap: false,
    logLevel: 'warning',
  });
  return result.outputFiles[0].text;
}

const obfuscate = (code, extra = {}) => JavaScriptObfuscator.obfuscate(code, { ...OBFUSCATE, ...extra }).getObfuscatedCode();

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// preload — sandboxed: plain (obfuscated) JS
fs.writeFileSync(path.join(OUT, 'preload.cjs'), obfuscate(await bundle('preload.cjs'), { target: 'browser-no-eval' }));

// v0.10.61 — the MCP bridge (and the MCP SDK it uses): its own minified
// bundle, loaded by main only for `--mcp` or when AI agents are turned on.
{
  const r = await build({
    entryPoints: [path.join(ROOT, 'electron', 'mcp-bridge.cjs')],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    minify: true,
    legalComments: 'none',
    sourcemap: false,
    logLevel: 'warning',
  });
  fs.writeFileSync(path.join(OUT, 'mcp-bridge.cjs'), r.outputFiles[0].text);
}

// main
const mainJs = obfuscate(await bundle('main.cjs'));
if (!wantBytecode) {
  fs.writeFileSync(path.join(OUT, 'main.cjs'), mainJs);
  console.log('[protect] main: obfuscated JS (no bytecode)');
} else {
  // The bytecode is loaded (by bytenode) against a blank placeholder string of
  // the same length as the source, so V8 must check the code cache against the
  // source LENGTH only. V8 15.6.75.95+ (Electron >= 45.7) hashes the source
  // text with SHA-256 by default and rejects the placeholder; this flag
  // restores the length check. It is set both here (compile) and in the
  // loader (run), so the flag hash agrees too.
  const V8_FLAGS = ['--no-lazy', '--no-flush-bytecode', '--no-code-cache-source-hash-sha256'];
  const wrapped = require('node:module').wrap(mainJs);
  const jscPath = path.join(OUT, 'main.jsc');
  // compiled INSIDE an Electron main process: on Electron >= 42 bytecode made
  // under ELECTRON_RUN_AS_NODE has a different snapshot checksum and aborts.
  await compileInElectronMain(wrapped, jscPath, V8_FLAGS);
  const field = fs.readFileSync(jscPath).readUInt32LE(8);
  if (field !== wrapped.length) {
    // A future V8 changed the source check again: the loader could never
    // accept this file, so fall back below with a clear reason.
    console.warn(`[protect] source hash field ${field} is not the source length ${wrapped.length}`);
  }
  // the loader: in a CI self-test run a load failure is logged and exits
  // (instead of Electron's "JavaScript error" box, which waits for a click)
  fs.writeFileSync(
    path.join(OUT, 'main.cjs'),
    `'use strict';
try {
  const v8 = require('v8');
  for (const f of ${JSON.stringify(V8_FLAGS)}) v8.setFlagsFromString(f);
  require('bytenode');
  require('./main.jsc');
} catch (err) {
  if (process.argv.includes('--keter-self-test')) {
    try {
      require('fs').appendFileSync(require('path').join(require('os').tmpdir(), 'keter-self-test.log'), 'LOADER ' + ((err && err.stack) || err) + '\\n');
    } catch (_) {}
    process.exit(4);
  }
  throw err;
}
`,
  );
  const jsc = fs.readFileSync(path.join(OUT, 'main.jsc'));
  console.log(
    `[protect] main: V8 bytecode for ${target} (${jsc.length} bytes; header ${jsc.subarray(0, 16).toString('hex')}; ` +
      `source hash field ${jsc.readUInt32LE(8)}, obfuscated JS ${mainJs.length} chars)`,
  );
  // Prove it loads: run the real loader + bytecode in an Electron main
  // process (the unpackaged one from node_modules) with the self-test,
  // against the dist/ built a moment ago. If the bytecode cannot be loaded
  // on this machine, ship the obfuscated JS instead of a broken installer.
  const check = await selfTestFromSource();
  if (check.ok) {
    console.log('[protect] main: bytecode loads and the self-test passes');
  } else {
    const msg = `V8 bytecode did not load on ${host} (${check.why}) — shipping the obfuscated main.js instead`;
    console.warn(`[protect] WARNING ${msg}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Main process bytecode::${msg}`);
    fs.rmSync(path.join(OUT, 'main.jsc'), { force: true });
    fs.writeFileSync(path.join(OUT, 'main.cjs'), mainJs);
  }
}

async function compileInElectronMain(code, outFile, flags) {
  const os = await import('node:os');
  const { spawn } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keter-jsc-'));
  const inFile = path.join(dir, 'input.js');
  const tmpOut = path.join(dir, 'output.jsc');
  const script = path.join(dir, 'compile.cjs');
  fs.writeFileSync(inFile, code);
  fs.writeFileSync(
    script,
    `const { app } = require('electron');
const fs = require('fs'), vm = require('vm'), v8 = require('v8');
for (const f of ${JSON.stringify(flags)}) v8.setFlagsFromString(f);
app.disableHardwareAcceleration();
app.whenReady().then(() => {
  try {
    const s = new vm.Script(fs.readFileSync(${JSON.stringify(inFile)}, 'utf8'), { produceCachedData: true });
    fs.writeFileSync(${JSON.stringify(tmpOut)}, s.createCachedData());
    app.exit(0);
  } catch (err) {
    process.stderr.write(String((err && err.stack) || err) + '\\n');
    app.exit(1);
  }
});
`,
  );
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  try {
    await new Promise((resolve, reject) => {
      let err = '';
      const child = spawn(require('electron'), ['--no-sandbox', script], { env, stdio: ['ignore', 'ignore', 'pipe'] });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', d => (err += d));
      child.on('error', reject);
      child.on('close', c =>
        c === 0 && fs.existsSync(tmpOut) ? resolve() : reject(new Error(`bytecode compile failed (exit ${c}): ${err.slice(-1500)}`)),
      );
    });
    fs.copyFileSync(tmpOut, outFile);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function selfTestFromSource() {
  const os = await import('node:os');
  const { spawn } = await import('node:child_process');
  const log = path.join(os.tmpdir(), 'keter-self-test.log');
  fs.rmSync(log, { force: true });
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) return { ok: false, why: 'dist/index.html missing — build the renderer first' };
  return new Promise(resolve => {
    const args = [path.join(OUT, 'main.cjs'), '--keter-self-test', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])];
    const env = { ...process.env };
    delete env.KETER_DEV;
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(require('electron'), args, { stdio: 'ignore', env });
    const timer = setTimeout(() => {
      child.kill();
      finish('timeout');
    }, 120000);
    const finish = code => {
      clearTimeout(timer);
      const text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim() : '';
      resolve(code === 0 ? { ok: true } : { ok: false, why: `exit ${code}; ${text.split('\n').slice(0, 3).join(' | ').slice(0, 600)}` });
    };
    child.on('exit', code => finish(code));
    child.on('error', err => finish(`spawn error ${err.message}`));
  });
}
console.log('[protect] preload: obfuscated JS');
