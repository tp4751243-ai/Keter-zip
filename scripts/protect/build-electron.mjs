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

// main
const mainJs = obfuscate(await bundle('main.cjs'));
if (!wantBytecode) {
  fs.writeFileSync(path.join(OUT, 'main.cjs'), mainJs);
  console.log('[protect] main: obfuscated JS (no bytecode)');
} else {
  const bytenode = require('bytenode');
  const tmp = path.join(OUT, 'main.bundle.cjs');
  fs.writeFileSync(tmp, mainJs);
  // compiled INSIDE an Electron main process: on Electron >= 42 bytecode made
  // under ELECTRON_RUN_AS_NODE has a different snapshot checksum and aborts.
  await bytenode.compileFile({
    filename: tmp,
    output: path.join(OUT, 'main.jsc'),
    electronMain: true,
    electronPath: require('electron'),
  });
  fs.rmSync(tmp);
  // the loader: in a CI self-test run a load failure is logged and exits
  // (instead of Electron's "JavaScript error" box, which waits for a click)
  fs.writeFileSync(
    path.join(OUT, 'main.cjs'),
    `'use strict';
try {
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
  console.log(`[protect] main: V8 bytecode for ${target} (${fs.statSync(path.join(OUT, 'main.jsc')).size} bytes)`);
}
console.log('[protect] preload: obfuscated JS');
