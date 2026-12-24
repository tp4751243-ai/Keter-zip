/**
 * Keter Typesetter — Electron desktop shell.
 *
 * Loads the Vite production build (dist/index.html) from disk, so the app
 * runs as a real Windows program with no browser and no local web server.
 * In development (KETER_DEV=1) it loads the Vite dev server instead.
 *
 * Security: no Node integration in the renderer, context isolation on,
 * the renderer sandboxed, and only the small, explicit API in preload.cjs
 * is exposed to the page. Every IPC message is checked: it must come from
 * the app's own page, and its arguments are type- and size-checked.
 *
 * Production builds (`npm run desktop:build`) bundle, obfuscate and compile
 * this file to V8 bytecode — see scripts/protect/. This source file stays
 * as it is; `electron .` runs it directly.
 */
const { app, BrowserWindow, dialog, ipcMain, Menu, net, shell } = require('electron');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { fileURLToPath } = require('node:url');

// v0.10.83 — the program is called צורה now (product name "Tzura"). The
// saved projects, recent list, settings and licence live in the folder of
// the old name; keep using it, so nothing is lost on the update.
try {
  app.setPath('userData', path.join(app.getPath('appData'), 'Keter Typesetter'));
} catch {
  /* the default folder */
}

// The dev server is only ever used from a source checkout (`electron .`):
// an installed copy ignores KETER_DEV, so nobody can point it at another
// page by setting an environment variable.
const isDev = !app.isPackaged && process.env.KETER_DEV === '1';
// DevTools: available when running from source, never in the installed app.
const allowDevTools = !app.isPackaged;
const DEV_ORIGINS = ['http://127.0.0.1:3000', 'http://localhost:3000'];
const APP_DIST_DIR = path.join(__dirname, '..', 'dist');
// `--keter-self-test`: load the page, check the bridge works, exit 0/3.
// Used by CI to prove the packaged, fused, integrity-checked app starts.
const selfTest = process.argv.includes('--keter-self-test');
// v0.10.61 (client item 43) — `Keter.exe --mcp`: no window, an MCP server on
// stdin/stdout that forwards to the running Keter (see mcp-bridge.cjs).
const mcpMode = process.argv.includes('--mcp');
// Loaded as its own file (out-electron/mcp-bridge.cjs in the installed app)
// so the MCP SDK is not bundled into the main bytecode.
const loadMcpBridge = () => require(path.join(__dirname, 'mcp-bridge.cjs'));
/** self-test only: each startup step goes to <temp>/keter-self-test.log (CI prints it on failure) */
function selfLog(msg) {
  if (!selfTest) return;
  try {
    require('node:fs').appendFileSync(path.join(os.tmpdir(), 'keter-self-test.log'), `${new Date().toISOString()} ${msg}\n`);
  } catch {
    // logging must never break the app
  }
}
selfLog(`main started (electron ${process.versions.electron}, packaged ${app.isPackaged})`);
let mainWindow = null;

/** Is this URL the app's own page (the built dist, or the dev server)? */
function isAppUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  if (isDev) return DEV_ORIGINS.some(o => url === o || url.startsWith(o + '/'));
  if (!url.startsWith('file:')) return false;
  try {
    const p = path.resolve(fileURLToPath(url.split('#')[0].split('?')[0]));
    const root = path.resolve(APP_DIST_DIR) + path.sep;
    return process.platform === 'win32' ? p.toLowerCase().startsWith(root.toLowerCase()) : p.startsWith(root);
  } catch {
    return false;
  }
}

/** IPC may only come from the main frame of the app's own page. */
function trustedSender(event) {
  const frame = event.senderFrame;
  return !!frame && !frame.parent && isAppUrl(frame.url);
}

const isShortString = (v, max = 1024) => typeof v === 'string' && v.length <= max;
const MAX_SAVE_CHARS = 1024 * 1024 * 1024; // 1 GB of text/base64 per save

function cleanFilters(filters) {
  if (!Array.isArray(filters)) return undefined;
  return filters.slice(0, 20).flatMap(f => {
    if (!f || !isShortString(f.name, 100) || !Array.isArray(f.extensions)) return [];
    const extensions = f.extensions.filter(e => typeof e === 'string' && /^[\w*.-]{1,16}$/.test(e)).slice(0, 20);
    return extensions.length ? [{ name: f.name, extensions }] : [];
  });
}

// Electron permissions the app actually uses; everything else is refused.
//   fileSystem  — the File System Access pickers (open/save a project)
//   local-fonts — window.queryLocalFonts (installed Hebrew fonts)
//   clipboard-sanitized-write — copy buttons
const ALLOWED_PERMISSIONS = new Set(['fileSystem', 'local-fonts', 'clipboard-sanitized-write']);

app.on('web-contents-created', (_event, contents) => {
  // no <webview>, no navigating away from the app's own page
  contents.on('will-attach-webview', e => e.preventDefault());
  contents.on('will-navigate', (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  contents.on('will-redirect', (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  if (!allowDevTools) {
    contents.on('devtools-opened', () => contents.closeDevTools());
  }
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    title: 'צורה',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#F4F2ED',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: allowDevTools,
    },
  });

  const ses = mainWindow.webContents.session;
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(ALLOWED_PERMISSIONS.has(permission) && isAppUrl(details?.requestingUrl ?? wc.getURL()));
  });
  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    if (!ALLOWED_PERMISSIONS.has(permission)) return false;
    const origin = String(requestingOrigin ?? '').replace(/\/+$/, '');
    return isDev ? DEV_ORIGINS.includes(origin) : origin === 'file:' || origin === 'file:/' || origin === 'null' || origin === '';
  });

  // Open http(s) links in the user's browser instead of inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'deny' };
  });

  if (isDev) {
    mainWindow.loadURL('http://127.0.0.1:3000').catch(() => {
      mainWindow.loadURL('http://localhost:3000');
    });
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(APP_DIST_DIR, 'index.html'));
  }

  if (selfTest) runSelfTest(mainWindow);

  // Closing the window: the page decides (unsaved changes → its own
  // Save / Don't save / Cancel dialog). Before v0.10.57 the page blocked
  // the close with `beforeunload`, which Electron honours SILENTLY — the X
  // button did nothing and the app had to be killed from Task Manager.
  // If the page does not answer within a few seconds (busy or hung), the
  // window closes anyway: the app must always be closable.
  mainWindow.on('close', e => {
    if (allowWindowClose || selfTest) return;
    e.preventDefault();
    if (closeRequestPending) return;
    closeRequestPending = true;
    try {
      mainWindow.webContents.send('keter:close-requested');
    } catch {
      forceCloseWindow();
      return;
    }
    clearTimeout(closeAnswerTimer);
    closeAnswerTimer = setTimeout(forceCloseWindow, 4000);
  });
  // A `beforeunload` that still blocks must never trap the user.
  mainWindow.webContents.on('will-prevent-unload', e => e.preventDefault());

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

let allowWindowClose = false;
let closeRequestPending = false;
let closeAnswerTimer = null;
function forceCloseWindow() {
  clearTimeout(closeAnswerTimer);
  allowWindowClose = true;
  closeRequestPending = false;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
}

// The page's answer to 'keter:close-requested':
//   'close'   — close now (saved, or the user chose not to save)
//   'pending' — the page is asking the user; wait (no timeout)
//   'cancel'  — the user chose to keep working
ipcMain.on('keter:close-reply', (event, answer) => {
  if (!trustedSender(event)) return;
  if (answer === 'close') return forceCloseWindow();
  if (answer === 'pending') return clearTimeout(closeAnswerTimer);
  if (answer === 'cancel') {
    clearTimeout(closeAnswerTimer);
    closeRequestPending = false;
  }
});
// File > Exit from the page: the same path as the X button.
ipcMain.on('keter:request-quit', event => {
  if (!trustedSender(event) || !mainWindow) return;
  mainWindow.close();
});

// --- The open project's file (Ctrl+S saves to it without a dialog) ---------
// The path stays here in the main process: the page only learns the file
// NAME, and can only write to the file the user picked in a dialog.
let currentProjectPath = null;
const KETER_FILTERS = [{ name: 'Keter project', extensions: ['keter'] }];

ipcMain.handle('keter:project-save-as', async (event, options) => {
  if (!trustedSender(event) || !mainWindow) return { canceled: true };
  const { defaultName, data } = options && typeof options === 'object' ? options : {};
  if (typeof data !== 'string' || data.length > MAX_SAVE_CHARS) return { canceled: true };
  const name = isShortString(defaultName, 200) ? defaultName : 'project.keter';
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: currentProjectPath ? path.join(path.dirname(currentProjectPath), name) : name,
    filters: KETER_FILTERS,
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = /\.keter$/i.test(result.filePath) ? result.filePath : `${result.filePath}.keter`;
  try {
    await fs.writeFile(filePath, Buffer.from(data, 'base64'));
  } catch (err) {
    // v0.10.94 — a folder without write permission, a full disk, a file
    // open in another program: say so (the page showed nothing and waited)
    return { canceled: true, error: String(err && err.code ? err.code : err) };
  }
  currentProjectPath = filePath;
  return { canceled: false, name: path.basename(filePath) };
});

ipcMain.handle('keter:project-save', async (event, options) => {
  if (!trustedSender(event)) return { saved: false };
  const data = options && typeof options === 'object' ? options.data : undefined;
  if (!currentProjectPath || typeof data !== 'string' || data.length > MAX_SAVE_CHARS) return { saved: false };
  // write next to the file, then replace it: a failed write never leaves
  // a half-written project behind
  const tmp = `${currentProjectPath}.saving`;
  try {
    await fs.writeFile(tmp, Buffer.from(data, 'base64'));
    await fs.rename(tmp, currentProjectPath);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    return { saved: false, error: String(err && err.code ? err.code : err) };
  }
  return { saved: true, name: path.basename(currentProjectPath) };
});

ipcMain.handle('keter:project-open', async event => {
  if (!trustedSender(event) || !mainWindow) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Keter project', extensions: ['keter', 'json'] }],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const filePath = result.filePaths[0];
  const data = await fs.readFile(filePath);
  currentProjectPath = /\.keter$/i.test(filePath) ? filePath : null; // a .json is "save as" next time
  return { canceled: false, name: path.basename(filePath), data: data.toString('base64') };
});

// v0.10.89 — each book's own file, by the book's id (userData/project-files.json),
// so a book reopened from the recent list or the last session saves back to
// it. Paths never reach the page.
const PROJECT_FILES_MAX = 60;
const projectFilesJson = () => path.join(app.getPath('userData'), 'project-files.json');
async function readProjectFiles() {
  try {
    const j = JSON.parse(await fs.readFile(projectFilesJson(), 'utf8'));
    return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  } catch {
    return {};
  }
}
async function isKeterFile(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p) || !/\.keter$/i.test(p)) return false;
  try {
    return (await fs.stat(p)).isFile();
  } catch {
    return false;
  }
}
ipcMain.handle('keter:project-remember', async (event, projectId) => {
  if (!trustedSender(event) || !currentProjectPath || !isShortString(projectId, 200) || !projectId) return false;
  const map = await readProjectFiles();
  delete map[projectId];
  map[projectId] = currentProjectPath;
  const keys = Object.keys(map);
  for (const k of keys.slice(0, Math.max(0, keys.length - PROJECT_FILES_MAX))) delete map[k];
  try {
    await fs.writeFile(projectFilesJson(), JSON.stringify(map), 'utf8');
  } catch {
    return false;
  }
  return true;
});
ipcMain.handle('keter:project-adopt', async (event, projectId) => {
  if (!trustedSender(event) || !isShortString(projectId, 200) || !projectId) return { adopted: false };
  const p = (await readProjectFiles())[projectId];
  if (!(await isKeterFile(p))) return { adopted: false };
  currentProjectPath = p;
  return { adopted: true, name: path.basename(p) };
});
// a file the user picked in a file input (the preload reads its path from
// the File object itself; the page cannot name one)
ipcMain.handle('keter:project-adopt-path', async (event, filePath) => {
  if (!trustedSender(event) || !isShortString(filePath, 4096) || !(await isKeterFile(filePath))) return { adopted: false };
  currentProjectPath = filePath;
  return { adopted: true, name: path.basename(filePath) };
});

ipcMain.handle('keter:project-forget', async event => {
  if (!trustedSender(event)) return false;
  currentProjectPath = null;
  return true;
});

// --- File dialogs / saving (used by the app through window.keterDesktop) ---

function runSelfTest(win) {
  selfLog('window created, waiting for the page');
  const fail = why => {
    selfLog(`FAIL ${why}`);
    process.stderr.write(`KETER_SELF_TEST_FAIL ${why}\n`);
    app.exit(3);
  };
  const timer = setTimeout(() => fail('timeout'), 60000);
  win.webContents.once('did-fail-load', (_e, code, desc) => fail(`load ${code} ${desc}`));
  win.webContents.once('render-process-gone', (_e, d) => fail(`renderer ${d.reason}`));
  win.webContents.once('did-finish-load', async () => {
    selfLog(`page loaded: ${win.webContents.getURL()}`);
    try {
      await new Promise(r => setTimeout(r, 4000));
      const ok = await win.webContents.executeJavaScript(
        `(async () => !!window.keterDesktop && window.keterDesktop.isDesktop === true && Array.isArray(await window.keterDesktop.listSystemFontFiles()) && document.getElementById('root') && document.getElementById('root').childElementCount > 0)()`,
      );
      clearTimeout(timer);
      if (!ok) return fail('page or bridge not ready');
      selfLog('OK');
      process.stdout.write('KETER_SELF_TEST_OK\n');
      app.exit(0);
    } catch (err) {
      fail(String(err && err.message ? err.message : err));
    }
  });
}

ipcMain.handle('keter:save-file', async (event, options) => {
  if (!trustedSender(event) || !mainWindow) return { canceled: true };
  const { defaultPath, data, encoding } = options && typeof options === 'object' ? options : {};
  if (defaultPath !== undefined && !isShortString(defaultPath)) return { canceled: true };
  if (encoding !== undefined && encoding !== 'base64' && encoding !== 'utf8') return { canceled: true };
  if (data !== undefined && data !== null && (typeof data !== 'string' || data.length > MAX_SAVE_CHARS)) return { canceled: true };
  const result = await dialog.showSaveDialog(mainWindow, { defaultPath });
  if (result.canceled || !result.filePath) return { canceled: true };
  const buffer = encoding === 'base64' ? Buffer.from(data, 'base64') : Buffer.from(String(data ?? ''), 'utf8');
  await fs.writeFile(result.filePath, buffer);
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('keter:open-file', async (event, options) => {
  if (!trustedSender(event) || !mainWindow) return { canceled: true };
  const filters = cleanFilters(options && typeof options === 'object' ? options.filters : undefined);
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: filters && filters.length ? filters : [{ name: 'All files', extensions: ['*'] }],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const filePath = result.filePaths[0];
  const data = await fs.readFile(filePath);
  return { canceled: false, filePath, name: path.basename(filePath), data: data.toString('base64') };
});

// --- System font directory scan (v0.6.0 Part A — §1) ----------------------
// Read-only listing of the platform's well-known font folders. The
// renderer passes NO path (nothing arbitrary is ever read): the handler
// only ever looks in these fixed directories, only lists font files, and
// only returns family names parsed from each file's `name` table — never
// a shell, never a path the page chose.
// v0.10.42 — the fonts are loaded automatically (no upload): a second
// handler hands over the bytes of ONE file the last scan found, looked up
// by its file name in that scan's own list. The page still never names a
// path, so nothing outside the scanned font folders can be read.

function parseFontFamilyName(buffer) {
  if (!buffer || buffer.length < 12) return null;
  // TrueType Collections ('ttcf') hold several fonts; use the first one.
  let base = 0;
  if (buffer.toString('ascii', 0, 4) === 'ttcf') {
    if (buffer.length < 16) return null;
    const numFonts = buffer.readUInt32BE(8);
    if (numFonts < 1) return null;
    base = buffer.readUInt32BE(12);
    if (base + 12 > buffer.length) return null;
  }
  const numTables = buffer.readUInt16BE(base + 4);
  let nameOffset = -1;
  for (let i = 0; i < numTables; i++) {
    const off = base + 12 + i * 16;
    if (off + 16 > buffer.length) break;
    if (buffer.toString('ascii', off, off + 4) === 'name') {
      nameOffset = buffer.readUInt32BE(off + 8);
      break;
    }
  }
  if (nameOffset < 0 || nameOffset + 6 > buffer.length) return null;
  const format = buffer.readUInt16BE(nameOffset);
  if (format !== 0 && format !== 1) return null;
  const count = buffer.readUInt16BE(nameOffset + 2);
  const stringOffset = buffer.readUInt16BE(nameOffset + 4);
  const storageBase = nameOffset + stringOffset;
  const records = [];
  for (let i = 0; i < count; i++) {
    const rOff = nameOffset + 6 + i * 12;
    if (rOff + 12 > buffer.length) break;
    records.push({
      platformID: buffer.readUInt16BE(rOff),
      encodingID: buffer.readUInt16BE(rOff + 2),
      languageID: buffer.readUInt16BE(rOff + 4),
      nameID: buffer.readUInt16BE(rOff + 6),
      length: buffer.readUInt16BE(rOff + 8),
      offset: buffer.readUInt16BE(rOff + 10),
    });
  }
  const decode = rec => {
    const start = storageBase + rec.offset;
    const end = start + rec.length;
    if (start < 0 || end > buffer.length) return '';
    const slice = buffer.subarray(start, end);
    if (rec.platformID === 3 || rec.platformID === 0) {
      // UTF-16BE.
      let s = '';
      for (let j = 0; j + 1 < slice.length; j += 2) s += String.fromCharCode(slice.readUInt16BE(j));
      return s;
    }
    return slice.toString('latin1');
  };
  const pick = nameID => {
    const cands = records.filter(r => r.nameID === nameID);
    const pref =
      cands.find(r => r.platformID === 3 && r.encodingID === 1 && r.languageID === 0x409) ||
      cands.find(r => r.platformID === 3 && r.encodingID === 1) ||
      cands.find(r => r.platformID === 0) ||
      cands.find(r => r.platformID === 1) ||
      cands[0];
    return pref ? decode(pref).trim() : '';
  };
  const family = pick(16) || pick(1);
  if (!family) return null;
  return { family, fullName: pick(4) || family, postScriptName: pick(6) || '', subfamily: pick(17) || pick(2) || '' };
}

/** Best-effort family name from a WOFF/WOFF2 file name (no name table). */
function familyFromFileName(fileName) {
  const base = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = base
    .replace(/(Regular|Bold|Italic|Light|Medium|SemiBold|ExtraBold|Black|Thin|Oblique)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || base;
}

/** v0.10.42 — lower-cased file name → full path, from the last scan only. */
let scannedFontPaths = new Map();
const MAX_FONT_BYTES = 60 * 1024 * 1024;

async function listSystemFontFiles() {
  const paths = new Map();
  const home = os.homedir();
  const winRoot = process.env.SystemRoot || 'C:\\Windows';
  const dirs =
    process.platform === 'win32'
      ? [
          path.join(winRoot, 'Fonts'),
          path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Microsoft', 'Windows', 'Fonts'),
        ]
      : process.platform === 'darwin'
        ? ['/Library/Fonts', path.join(home, 'Library', 'Fonts'), '/System/Library/Fonts']
        : [
            '/usr/share/fonts',
            '/usr/local/share/fonts',
            path.join(home, '.fonts'),
            path.join(home, '.local', 'share', 'fonts'),
          ];
  const exts = new Set(['.ttf', '.otf', '.ttc', '.woff', '.woff2']);
  const out = [];
  const seen = new Set();
  for (const dir of dirs) {
    if (out.length >= 3000) break;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (out.length >= 3000) break;
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!exts.has(ext)) continue;
      const key = ent.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const full = path.join(dir, ent.name);
      try {
        const stat = await fs.stat(full);
        if (!stat.isFile() || stat.size > MAX_FONT_BYTES) continue;
      } catch {
        continue;
      }
      if (ext === '.woff' || ext === '.woff2') {
        out.push({ family: familyFromFileName(ent.name), fileName: ent.name, format: ext.slice(1) });
        paths.set(key, full);
        continue;
      }
      try {
        const buf = await fs.readFile(full);
        const parsed = parseFontFamilyName(buf);
        if (parsed) {
          out.push({ ...parsed, fileName: ent.name, format: ext.slice(1) });
          paths.set(key, full);
        }
      } catch {
        // Unreadable or malformed font file — skip it, keep scanning.
      }
    }
  }
  scannedFontPaths = paths;
  return out;
}

/**
 * v0.10.42 — the bytes of one scanned font file. Accepts only a bare file
 * name (no separators, no "..") that the last scan listed; anything else
 * returns null. File names with spaces or non-Latin letters are fine: they
 * are looked up, never parsed into a path.
 */
async function readSystemFontFile(fileName) {
  if (typeof fileName !== 'string' || !fileName || fileName.length > 260) return null;
  if (fileName !== path.basename(fileName) || fileName.includes('/') || fileName.includes('\\') || fileName === '..') return null;
  if (scannedFontPaths.size === 0) await listSystemFontFiles();
  const full = scannedFontPaths.get(fileName.toLowerCase());
  if (!full) return null;
  try {
    const stat = await fs.stat(full);
    if (!stat.isFile() || stat.size > MAX_FONT_BYTES) return null;
    const buf = await fs.readFile(full);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } catch {
    return null;
  }
}

ipcMain.handle('keter:list-system-fonts', async event => (trustedSender(event) ? listSystemFontFiles() : []));
ipcMain.handle('keter:read-system-font', async (event, fileName) => (trustedSender(event) ? readSystemFontFile(fileName) : null));

// Print the current page to PDF using Electron's own Chromium (no extra
// Playwright/Chromium install needed in the packaged app).
ipcMain.handle('keter:print-pdf', async (event, options) => {
  if (!trustedSender(event) || !mainWindow) return { canceled: true };
  const defaultPath = options && typeof options === 'object' ? options.defaultPath : undefined;
  if (defaultPath !== undefined && !isShortString(defaultPath)) return { canceled: true };
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultPath || 'keter-page.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const data = await mainWindow.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  await fs.writeFile(result.filePath, data);
  return { canceled: false, filePath: result.filePath };
});

if (selfTest) {
  process.on('uncaughtException', err => {
    selfLog(`uncaught exception: ${err && err.stack ? err.stack : err}`);
    app.exit(5);
  });
}

// --- Updates from GitHub Releases (v0.10.57) --------------------------------
// The app asks GitHub for the latest release of its repository, shows its
// notes, and on request downloads the installer, checks it against the
// release's SHA512SUMS.txt, and runs it silently; the installer restarts
// Keter on the new version (--force-run). Only assets of this repository's
// releases on github.com are ever downloaded.
const UPDATE_REPO = 'tp4751243-ai/Keter-zip';
const RELEASES_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
const ASSET_PREFIX = `https://github.com/${UPDATE_REPO}/releases/download/`;
let latestRelease = null;

function versionParts(v) {
  return String(v || '')
    .replace(/^v/i, '')
    .split(/[.-]/)
    .slice(0, 3)
    .map(n => parseInt(n, 10) || 0);
}
function isNewer(a, b) {
  const x = versionParts(a);
  const y = versionParts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

ipcMain.handle('keter:app-version', event => (trustedSender(event) ? app.getVersion() : ''));

ipcMain.handle('keter:check-update', async event => {
  const current = app.getVersion();
  const empty = { current, latest: null, available: false, notes: '', url: null, publishedAt: null };
  if (!trustedSender(event)) return empty;
  try {
    const res = await net.fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Keter-Typesetter-Updater' } });
    if (!res.ok) return { ...empty, error: `GitHub ${res.status}` };
    const rel = await res.json();
    const latest = String(rel.tag_name || '').replace(/^v/i, '');
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const installer = assets.find(a => /\.exe$/i.test(a.name) && /setup/i.test(a.name));
    const sums = assets.find(a => a.name === 'SHA512SUMS.txt');
    latestRelease =
      installer && typeof installer.browser_download_url === 'string' && installer.browser_download_url.startsWith(ASSET_PREFIX)
        ? { version: latest, installer, sums }
        : null;
    return {
      current,
      latest,
      available: !!latestRelease && process.platform === 'win32' && isNewer(latest, current),
      notes: String(rel.body || '').slice(0, 20000),
      url: typeof rel.html_url === 'string' ? rel.html_url : null,
      publishedAt: rel.published_at || null,
    };
  } catch (err) {
    return { ...empty, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('keter:install-update', async event => {
  if (!trustedSender(event) || !mainWindow) return { started: false, error: 'not allowed' };
  if (process.platform !== 'win32') return { started: false, error: 'updates install on Windows only' };
  const rel = latestRelease;
  if (!rel || !isNewer(rel.version, app.getVersion())) return { started: false, error: 'no newer version' };
  const send = p => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send('keter:update-progress', p);
  try {
    const crypto = require('node:crypto');
    const target = path.join(os.tmpdir(), `Keter-Typesetter-Setup-${rel.version}.exe`);
    const res = await net.fetch(rel.installer.browser_download_url, { headers: { 'User-Agent': 'Keter-Typesetter-Updater' } });
    if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`);
    const total = Number(res.headers.get('content-length')) || rel.installer.size || 0;
    const hash = crypto.createHash('sha512');
    const out = require('node:fs').createWriteStream(target);
    let got = 0;
    let lastPct = -1;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      hash.update(value);
      if (!out.write(Buffer.from(value))) await new Promise(r => out.once('drain', r));
      const pct = total ? Math.floor((got / total) * 100) : 0;
      if (pct !== lastPct) {
        lastPct = pct;
        send({ stage: 'downloading', percent: pct });
      }
    }
    await new Promise((resolve, reject) => out.end(err => (err ? reject(err) : resolve())));
    if (rel.sums && typeof rel.sums.browser_download_url === 'string' && rel.sums.browser_download_url.startsWith(ASSET_PREFIX)) {
      const sumsRes = await net.fetch(rel.sums.browser_download_url, { headers: { 'User-Agent': 'Keter-Typesetter-Updater' } });
      const text = sumsRes.ok ? await sumsRes.text() : '';
      const digest = hash.digest('hex');
      if (!text.toLowerCase().includes(digest)) throw new Error('the downloaded installer does not match the release checksum');
    } else {
      throw new Error('the release has no SHA512SUMS.txt — not installing an unverified file');
    }
    send({ stage: 'ready' });
    // silent install into the same folder, then the installer starts Keter
    const { spawn } = require('node:child_process');
    spawn(target, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => {
      allowWindowClose = true;
      app.quit();
    }, 800);
    return { started: true };
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    send({ stage: 'error', message });
    return { started: false, error: message };
  }
});

// ---- MCP bridge (the running app's side) ----
const mcpPending = new Map();
let mcpSeq = 0;
function forwardMcpToPage(tool, args) {
  return new Promise((resolve, reject) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      reject(new Error('The Keter window is not open.'));
      return;
    }
    const id = ++mcpSeq;
    // an AI index over a long book can take minutes
    const timer = setTimeout(() => {
      mcpPending.delete(id);
      reject(new Error('Keter did not answer in time.'));
    }, 15 * 60 * 1000);
    mcpPending.set(id, { resolve, reject, timer });
    mainWindow.webContents.send('keter:mcp-request', { id, tool, args });
  });
}
let mcpHost = null;
ipcMain.on('keter:mcp-response', (event, msg) => {
  if (!trustedSender(event) || !msg || typeof msg !== 'object') return;
  const p = mcpPending.get(msg.id);
  if (!p) return;
  mcpPending.delete(msg.id);
  clearTimeout(p.timer);
  if (msg.ok) p.resolve(msg.result);
  else p.reject(new Error(isShortString(msg.error, 4000) ? msg.error : 'error'));
});
ipcMain.handle('keter:mcp-set-enabled', async (event, on) => {
  if (!trustedSender(event)) return { enabled: false };
  if (!mcpHost) mcpHost = loadMcpBridge().createBridgeHost({ userDataDir: app.getPath('userData'), forward: forwardMcpToPage });
  try {
    if (on === true) await mcpHost.enable();
    else mcpHost.disable();
  } catch {
    return { enabled: false, command: process.execPath };
  }
  // the client config needs the path of this program (installed apps only
  // run from their own folder, so it is the same path every time)
  return { enabled: mcpHost.isEnabled(), command: process.execPath };
});
app.on('will-quit', () => {
  if (mcpHost) mcpHost.disable();
});

app.whenReady().then(() => {
  selfLog('app ready');
  if (mcpMode) {
    // stdout is the MCP protocol: no window, nothing else printed
    if (app.dock) app.dock.hide();
    loadMcpBridge().runMcpStdio({ userDataDir: app.getPath('userData'), version: app.getVersion() })
      .catch(err => {
        try {
          process.stderr.write(`keter --mcp: ${(err && err.message) || err}\n`);
        } catch {
          // nothing to report to
        }
      })
      .finally(() => app.exit(0));
    return;
  }
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
