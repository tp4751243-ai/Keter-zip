/**
 * v0.10.89 — "saving a document should find its own location" (the user's
 * notes on 0.10.85, item 11). Loads electron/main.cjs with a stub Electron
 * and drives the project-file handlers: a picked file, a book reopened from
 * the recent list / last session, and what must be refused.
 *
 *   node scripts/training/project-file-test.cjs
 */
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ipc-'));
const handlers = {};
let saveDialogPath = null;
const noop = () => {};
const appStub = { getPath: () => tmp, whenReady: () => new Promise(noop), on: noop, isPackaged: true, getVersion: () => '0', requestSingleInstanceLock: () => true, quit: noop, setAppUserModelId: noop, commandLine: { appendSwitch: noop } };
const stub = {
  app: appStub,
  BrowserWindow: function () {}, Menu: { setApplicationMenu: noop, buildFromTemplate: () => ({}) }, net: {}, shell: {},
  dialog: { showSaveDialog: async () => ({ canceled: false, filePath: saveDialogPath }), showOpenDialog: async () => ({ canceled: true }) },
  ipcMain: { handle: (n, f) => (handlers[n] = f), on: noop },
};
const orig = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? stub : orig.call(this, req, ...rest); };
process.env.NODE_ENV = 'production';
const MAIN = path.resolve('electron/main.cjs');
require(MAIN);
const distIndex = path.join(path.dirname(MAIN), '..', 'dist', 'index.html');
const ev = { senderFrame: { parent: null, url: require('node:url').pathToFileURL(distIndex).href } };
const evil = { senderFrame: { parent: null, url: 'https://evil.example/' } };
(async () => {
  let fails = 0;
  const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails++; };
  // need a main window for save-as
  const bookA = path.join(tmp, 'A.keter'), bookB = path.join(tmp, 'B.keter');
  fs.writeFileSync(bookA, 'a0'); fs.writeFileSync(bookB, 'b0');
  // save-as requires mainWindow; skip it — adopt the picked A, remember it as book-a
  let r = await handlers['keter:project-adopt-path'](ev, bookA);
  ok('a picked .keter file becomes the save target', r.adopted && r.name === 'A.keter');
  ok('remember ties it to the book id', await handlers['keter:project-remember'](ev, 'book-a'));
  r = await handlers['keter:project-save'](ev, { data: Buffer.from('a1').toString('base64') });
  ok('Ctrl+S writes the picked file', r.saved && fs.readFileSync(bookA, 'utf8') === 'a1');
  await handlers['keter:project-adopt-path'](ev, bookB);
  await handlers['keter:project-remember'](ev, 'book-b');
  await handlers['keter:project-forget'](ev);
  r = await handlers['keter:project-save'](ev, { data: Buffer.from('x').toString('base64') });
  ok('after forget nothing is written', !r.saved);
  r = await handlers['keter:project-adopt'](ev, 'book-a');
  ok('reopening book A (recent / last session) targets A again', r.adopted && r.name === 'A.keter');
  await handlers['keter:project-save'](ev, { data: Buffer.from('a2').toString('base64') });
  ok('… and saves to A, not B', fs.readFileSync(bookA, 'utf8') === 'a2' && fs.readFileSync(bookB, 'utf8') === 'b0');
  r = await handlers['keter:project-adopt'](ev, 'unknown-book');
  ok('an unknown book adopts nothing', !r.adopted);
  ok('a path that is not a .keter file is refused', !(await handlers['keter:project-adopt-path'](ev, path.join(tmp, 'project-files.json'))).adopted);
  ok('a relative path is refused', !(await handlers['keter:project-adopt-path'](ev, 'A.keter')).adopted);
  ok('a missing file is refused', !(await handlers['keter:project-adopt-path'](ev, path.join(tmp, 'C.keter'))).adopted);
  ok('another page cannot adopt', !(await handlers['keter:project-adopt-path'](evil, bookA)).adopted && !(await handlers['keter:project-adopt'](evil, 'book-a')).adopted);
  fs.unlinkSync(bookB);
  ok('a book whose file was deleted adopts nothing', !(await handlers['keter:project-adopt'](ev, 'book-b')).adopted);
  const map = JSON.parse(fs.readFileSync(path.join(tmp, 'project-files.json'), 'utf8'));
  ok('the map is kept in userData', map['book-a'] === bookA);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
