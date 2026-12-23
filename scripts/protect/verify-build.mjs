/**
 * Leak check for the protected desktop build. Fails (exit 1) when the
 * build would ship something readable it should not:
 *   - source maps (*.map files or sourceMappingURL comments)
 *   - the readable Electron sources (electron/main.cjs, electron/preload.cjs)
 *   - TypeScript sources (src/…)
 *   - anything that looks like a secret (API keys, private keys, tokens)
 *   - tell-tale names of the engine's internals (a sign obfuscation did not run)
 *
 *   --sources  check dist/ and out-electron/ (before packaging)
 *   --asar     check release/<platform>-unpacked/resources/app.asar (after)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const mode = process.argv.includes('--asar') ? 'asar' : 'sources';

const SECRET_PATTERNS = [
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['OpenAI-style key', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['Anthropic key', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
];
// Readable identifiers from Keter's own source that must not survive the
// protected build as plain text (string literals that stay are fine).
const SOURCE_TELLTALES = ['ipcMain.handle(', 'contextBridge.exposeInMainWorld(', 'function parseFontFamilyName'];

const problems = [];
const files = [];

if (mode === 'sources') {
  const walk = dir => {
    if (!fs.existsSync(dir)) return problems.push(`missing ${path.relative(ROOT, dir)}/ — build it first`);
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else files.push({ name: path.relative(ROOT, full).replace(/\\/g, '/'), read: () => fs.readFileSync(full) });
    }
  };
  walk(path.join(ROOT, 'dist'));
  walk(path.join(ROOT, 'out-electron'));
} else {
  const asar = require('@electron/asar');
  const release = path.join(ROOT, 'release');
  const unpacked = fs.existsSync(release) ? fs.readdirSync(release).find(d => d.endsWith('-unpacked')) : undefined;
  const archive = unpacked && path.join(release, unpacked, 'resources', 'app.asar');
  if (!archive || !fs.existsSync(archive)) {
    console.error('[verify] no release/*-unpacked/resources/app.asar — package first');
    process.exit(1);
  }
  for (const name of asar.listPackage(archive, { isPack: false })) {
    const rel = name.replace(/^[\\/]+/, '').replace(/\\/g, '/');
    // @electron/asar splits paths on the OS separator: on Windows a
    // "dist/x.js" lookup finds nothing, so use native separators here
    const native = rel.split('/').join(path.sep);
    let stat;
    try {
      stat = asar.statFile(archive, native);
    } catch (err) {
      problems.push(`cannot read ${rel} from app.asar: ${err.message}`);
      continue;
    }
    if (!stat || 'files' in stat || stat.link) continue;
    files.push({ name: rel, read: () => asar.extractFile(archive, native) });
  }
  console.log(`[verify] ${archive}: ${files.length} files`);
  // the archive must hold the app: a near-empty listing means the walk failed
  if (files.length < 10) problems.push(`only ${files.length} files read from app.asar — listing failed?`);
}

const TEXT = /\.(c?js|mjs|json|html|css|txt|md)$/i;
for (const f of files) {
  if (f.name.endsWith('.map')) problems.push(`source map shipped: ${f.name}`);
  if (/(^|\/)electron\/(main|preload)\.cjs$/.test(f.name)) problems.push(`readable Electron source shipped: ${f.name}`);
  if (/(^|\/)src\/.*\.(tsx?|jsx?)$/.test(f.name)) problems.push(`TypeScript source shipped: ${f.name}`);
  if (/(^|\/)\.env(\.|$)/.test(f.name)) problems.push(`env file shipped: ${f.name}`);
  if (!TEXT.test(f.name)) continue;
  const text = f.read().toString('utf8');
  // third-party packages are scanned for secrets only
  const own = !f.name.includes('node_modules/');
  if (own && /sourceMappingURL=/.test(text)) problems.push(`sourceMappingURL in ${f.name}`);
  // embedded images (the bundled cover designs are data URLs): their base64
  // is picture data, not readable text, and by chance can spell a key's
  // shape ("AIza…") — scan everything around them, not inside them
  const scanned = text.replace(/data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+/g, 'data:image');
  for (const [label, re] of SECRET_PATTERNS) if (re.test(scanned)) problems.push(`${label} in ${f.name}`);
  if (own && /\.(c?js|mjs)$/.test(f.name)) {
    for (const t of SOURCE_TELLTALES) if (text.includes(t)) problems.push(`readable source ("${t}") in ${f.name} — obfuscation did not run?`);
  }
}

if (problems.length) {
  console.error(`[verify] ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log(`[verify] ${mode}: OK — ${files.length} files, no source maps, no readable sources, no secrets`);
