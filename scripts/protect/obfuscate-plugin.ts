/**
 * Production-only code protection for the renderer and its layout worker.
 *
 * Active only when KETER_PROTECT=1 (set by `npm run desktop:build`); a plain
 * `vite build`, `npm run dev` and the training gates never see it.
 *
 * Runs in `renderChunk`, on each chunk before minification. Only
 * chunks that contain Keter's own code (`/src/`) are touched — third-party
 * libraries (html2canvas, DOMPurify, …) are left as they are.
 *
 * The settings are deliberately "light": names are mangled and string
 * literals (the Hebrew rule tables, messages, setting keys) move into an
 * encoded string table. Control-flow flattening, dead-code injection and
 * self-defending code are OFF — on a 5 MB layout engine they make page
 * layout several times slower and can break under strict mode.
 */
import type { Plugin } from 'vite';
import JavaScriptObfuscator from 'javascript-obfuscator';

const OBFUSCATOR_OPTIONS = {
  compact: true,
  simplify: true,
  target: 'browser',
  sourceMap: false,
  identifierNamesGenerator: 'mangled-shuffled',
  renameGlobals: false,
  renameProperties: false,
  transformObjectKeys: false,
  stringArray: true,
  stringArrayThreshold: 0.75,
  stringArrayEncoding: [],
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayIndexShift: false,
  stringArrayWrappersCount: 0,
  stringArrayWrappersType: 'variable',
  splitStrings: false,
  numbersToExpressions: false,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  selfDefending: false,
  debugProtection: false,
  disableConsoleOutput: false,
  unicodeEscapeSequence: false,
  ignoreImports: true,
} as const;

/**
 * The layout worker runs the typesetting loops (millions of string compares
 * such as `role === 'source'`). A string table turns each into a function
 * call: measured on a 63-page Gemara, layout went from 9 s to 12 s (27 s
 * with base64 encoding). The worker gets the renaming only.
 */
const WORKER_OVERRIDES = {
  stringArray: false,
} as const;

export function keterObfuscatePlugin(label: string): Plugin {
  return {
    name: `keter-obfuscate-${label}`,
    apply: 'build',
    enforce: 'post',
    // Before minification: the obfuscator mis-renames the self-reference
    // inside the minifier's named class expressions (`x = class e { … e.f() }`)
    // — on the plain chunk the classes are still ordinary declarations.
    renderChunk(code, chunk) {
      if (process.env.KETER_PROTECT !== '1') return null;
      const ownCode = Object.keys(chunk.modules).some(id => id.replace(/\\/g, '/').includes('/src/'));
      if (!ownCode) return null;
      const t0 = Date.now();
      const options = label === 'worker' ? { ...OBFUSCATOR_OPTIONS, ...WORKER_OVERRIDES } : OBFUSCATOR_OPTIONS;
      const result = JavaScriptObfuscator.obfuscate(code, options as never);
      this.info(`obfuscated ${label}:${chunk.fileName} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      return { code: result.getObfuscatedCode(), map: null };
    },
    generateBundle(_options, bundle) {
      if (process.env.KETER_PROTECT !== '1') return;
      // never ship a source map in a protected build
      for (const name of Object.keys(bundle)) if (name.endsWith('.map')) delete bundle[name];
    },
  };
}
