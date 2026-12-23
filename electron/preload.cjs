/**
 * Keter Typesetter — preload bridge.
 * Exposes only a small, explicit desktop API to the React app as
 * window.keterDesktop. The page gets no direct Node / Electron access.
 */
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('keterDesktop', {
  isDesktop: true,
  platform: process.platform,

  /** Save text (or base64 data) to a file the user picks. */
  saveFile: (options) => ipcRenderer.invoke('keter:save-file', options),

  /** Open a file the user picks; returns its contents as base64. */
  openFile: (options) => ipcRenderer.invoke('keter:open-file', options),

  /** Print the current page to a PDF the user picks. */
  printToPdf: (options) => ipcRenderer.invoke('keter:print-pdf', options || {}),

  /**
   * v0.6.0 Part A (§1) — list the family names of the fonts installed in
   * the system font directories (names only; no file contents). The main
   * process reads only the fixed well-known font folders and takes no
   * path from the page, so there is no arbitrary file access here.
   */
  listSystemFontFiles: () => ipcRenderer.invoke('keter:list-system-fonts'),

  /**
   * v0.10.42 — the bytes of one font file the scan listed (by its file
   * name, never a path), so installed fonts embed in the PDF without an
   * upload. Returns null for any name the scan did not list.
   */
  readSystemFont: (fileName) => ipcRenderer.invoke('keter:read-system-font', fileName),

  /**
   * v0.10.57 — the project file. The main process remembers the file the
   * user opened or saved; `saveProject` writes to it with no dialog
   * (Ctrl+S). The page never sees or names a path.
   */
  saveProjectAs: (options) => ipcRenderer.invoke('keter:project-save-as', options),
  saveProject: (options) => ipcRenderer.invoke('keter:project-save', options),
  openProject: () => ipcRenderer.invoke('keter:project-open'),
  forgetProjectFile: () => ipcRenderer.invoke('keter:project-forget'),
  /**
   * v0.10.89 — "saving should find its own place": a book opened from the
   * home screen's file list, the recent books or the last session saves
   * back to its own file. `rememberProjectFile(id)` ties the book's id to
   * the file now open (the main process keeps the path); `adoptProjectFile(id)`
   * makes that file the save target again when the book is reopened;
   * `adoptPickedProjectFile(file)` does it for a file the user just picked
   * in a file input. Only a file name ever comes back.
   */
  rememberProjectFile: (projectId) => ipcRenderer.invoke('keter:project-remember', projectId),
  adoptProjectFile: (projectId) => ipcRenderer.invoke('keter:project-adopt', projectId),
  adoptPickedProjectFile: (file) => {
    let p = '';
    try {
      p = webUtils.getPathForFile(file) || '';
    } catch {
      p = '';
    }
    return p ? ipcRenderer.invoke('keter:project-adopt-path', p) : Promise.resolve({ adopted: false });
  },

  /**
   * v0.10.57 — closing the window. `onCloseRequested(cb)` runs cb when the
   * user closes the window; the page answers with `replyClose('close' |
   * 'pending' | 'cancel')`. `quit()` = File > Exit.
   */
  onCloseRequested: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = () => cb();
    ipcRenderer.on('keter:close-requested', listener);
    return () => ipcRenderer.removeListener('keter:close-requested', listener);
  },
  replyClose: (answer) => ipcRenderer.send('keter:close-reply', answer),
  quit: () => ipcRenderer.send('keter:request-quit'),

  /**
   * v0.10.61 — MCP (AI agents). `setMcpEnabled(true)` opens the local,
   * token-protected channel `Keter.exe --mcp` connects to; requests arrive
   * through `onMcpRequest` and are answered with `replyMcp`.
   */
  setMcpEnabled: (on) => ipcRenderer.invoke('keter:mcp-set-enabled', on === true),
  onMcpRequest: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, req) => cb(req);
    ipcRenderer.on('keter:mcp-request', listener);
    return () => ipcRenderer.removeListener('keter:mcp-request', listener);
  },
  replyMcp: (reply) => ipcRenderer.send('keter:mcp-response', reply),

  /** v0.10.57 — updates from the GitHub releases of this app. */
  appVersion: () => ipcRenderer.invoke('keter:app-version'),
  checkForUpdate: () => ipcRenderer.invoke('keter:check-update'),
  installUpdate: () => ipcRenderer.invoke('keter:install-update'),
  onUpdateProgress: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, p) => cb(p);
    ipcRenderer.on('keter:update-progress', listener);
    return () => ipcRenderer.removeListener('keter:update-progress', listener);
  },
});
