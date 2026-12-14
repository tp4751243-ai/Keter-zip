# Desktop build protection

The protection applies **only** to the installer built by `npm run desktop:build`
(and by CI). The sources in this repository are never changed by it, and the
development workflow is unchanged.

| You want to… | Run |
|---|---|
| work on the app in the browser | `npm run desktop:dev` (Vite dev server) |
| work on it as a desktop app (DevTools on) | `npm run desktop:dev`, then in a 2nd terminal `npm run desktop:start` |
| run the desktop app from source against `dist/` | `npx vite build`, then `npx electron .` (DevTools allowed) |
| build the protected Windows installer | `npm run desktop:build` (on Windows x64 — see bytecode below) |
| build a protected unpacked Linux app to test | `npm run desktop:build:linux-dir` |

## What the protected build does

1. **Renderer** (`vite build` with `KETER_PROTECT=1`, `scripts/protect/obfuscate-plugin.ts`):
   no source maps; Keter's own chunks are obfuscated (names mangled, string
   literals moved to a shuffled string table). The layout worker gets the
   renaming only — a string table there made page layout 3× slower.
2. **Main + preload** (`scripts/protect/build-electron.mjs`): bundled and
   minified with esbuild, obfuscated (string table + control-flow flattening);
   the main process is compiled to **V8 bytecode** (`out-electron/main.jsc`).
   The sandboxed preload cannot load bytecode, so it ships obfuscated.
3. **Leak check** (`scripts/protect/verify-build.mjs`): fails the build on any
   `.map` file, `sourceMappingURL`, readable Electron/TypeScript source, `.env`
   file, or anything shaped like an API key / private key / token — before
   packaging (`dist/`, `out-electron/`) and after (inside `app.asar`).
4. **Electron fuses + ASAR integrity** (`build.electronFuses` in
   `package.json`): electron-builder flips the fuses and embeds the
   `app.asar` header hash in the `.exe` right after packing and **before** it
   signs anything, so a code signature added later stays valid.
   - `runAsNode` off · `enableNodeOptionsEnvironmentVariable` off ·
     `enableNodeCliInspectArguments` off · `enableEmbeddedAsarIntegrityValidation` on ·
     `onlyLoadAppFromAsar` on · `enableCookieEncryption` on
5. **Runtime** (`electron/main.cjs`): `contextIsolation`, `sandbox`, no Node
   in the page or workers, no `<webview>`; DevTools only when running from
   source; `KETER_DEV` ignored by an installed copy; navigation away from the
   app's page blocked; only the permissions the app uses (`fileSystem`,
   `local-fonts`, `clipboard-sanitized-write`) granted; every IPC call must
   come from the app's own page and has its arguments checked.

## V8 bytecode caveat

A `.jsc` file runs only on the **same Electron version, OS and CPU type** it
was compiled on, and on Electron ≥ 42 it must be compiled inside a real
Electron main process (bytenode's `electronMain` mode — `ELECTRON_RUN_AS_NODE`
bytecode aborts at load). So the Windows x64 installer must be built on
Windows x64 — the CI runner does that. `build-electron.mjs` refuses to compile
for another target; a macOS or ARM build would need its own build machine.
`--no-bytecode` ships the obfuscated JavaScript instead.

Before packaging, `build-electron.mjs` runs the compiled main file in a real
Electron process (the self-test). If it does not load, the build ships the
obfuscated JavaScript instead and prints a CI warning, so an installer is
never broken. **On Windows with Electron 45 this is what happens today:**
the bytecode header there carries a content hash where bytenode expects the
source length (`RangeError: Invalid string length` when loading), so the
Windows installer's main process ships obfuscated, not as bytecode. The main
process holds no secrets (file dialogs, the font scan, printing), so the
loss is small; the check retries bytecode on every build, so a future
Electron/bytenode that fixes it is picked up automatically.

## Verifying a build

CI runs `node scripts/protect/verify-packaged.mjs` after packaging: the
packaged app must pass its self-test (`--keter-self-test`), the fuses must read
back as configured, and copies of the app with one byte changed in `app.asar`
(inside `main.jsc`, and inside the archive header) must refuse to start.

By hand, on Windows (PowerShell, after `npm run desktop:build`):

```powershell
# 1. what is inside app.asar — no .map files, no electron\main.cjs source, no src\
npx @electron/asar list "release\win-unpacked\resources\app.asar"

# 2. leak check (source maps, readable sources, secrets) on the packaged archive
npm run desktop:verify

# 3. extract and look: main is bytecode, the page code is obfuscated
npx @electron/asar extract "release\win-unpacked\resources\app.asar" "$env:TEMP\keter-asar"
Get-ChildItem "$env:TEMP\keter-asar\out-electron"
Select-String -Path "$env:TEMP\keter-asar\dist\assets\*.js" -Pattern "sourceMappingURL"   # no output expected

# 4. fuses
npx @electron/fuses read --app "release\win-unpacked\Keter Typesetter.exe"

# 5. tamper test: change one byte of app.asar in a copy, the copy must refuse to start
Copy-Item -Recurse "release\win-unpacked" "$env:TEMP\keter-tampered"
$f = "$env:TEMP\keter-tampered\resources\app.asar"
# byte 40 is inside the archive header, whose hash is checked at every start
$b = [IO.File]::ReadAllBytes($f); $b[40] = $b[40] -bxor 1; [IO.File]::WriteAllBytes($f, $b)
& "$env:TEMP\keter-tampered\Keter Typesetter.exe"   # expected: it exits at once (integrity failure)

# or all of it at once
node scripts/protect/verify-packaged.mjs
```

## Limits — read this

- **The GitHub repository is public.** Everything above protects the
  installer only; anyone can read the full source on GitHub. To keep the code
  private, make the repository private (Settings → General → Danger Zone →
  Change visibility). Releases of a private repository are private too, so
  publish the installer somewhere else (a website, a download service).
- Obfuscation slows a reader down; it does not stop a determined one. Logic
  that must stay secret belongs on a server.
- **Licensing** (`src/engine/license-engine.ts`) is still client-only: the
  activation state lives in `localStorage` with a non-secret checksum and can
  be edited. Real enforcement needs a licensing server that signs activation
  tokens with an Ed25519 private key (kept on the server), with the app
  embedding only the public key and verifying the signature — the contract is
  already described in that file.
- The user's own Gemini API key is stored in `localStorage` on their machine
  and sent straight to Google; that is acceptable because it is their key.
  `VITE_GEMINI_API_KEY` is only read by the dev server, so a key set while
  building can no longer end up inside the installer.
