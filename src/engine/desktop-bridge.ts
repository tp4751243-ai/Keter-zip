/**
 * v0.10.57 — typed access to `window.keterDesktop` (electron/preload.cjs).
 * In a browser (dev server, tests) there is no bridge and every helper
 * here reports that, so callers fall back to the web APIs.
 */
export type CloseAnswer = 'close' | 'pending' | 'cancel';

export interface UpdateInfo {
  current: string;
  latest: string | null;
  available: boolean;
  notes: string;
  url: string | null;
  publishedAt: string | null;
  error?: string;
}

export type UpdateProgress =
  | { stage: 'downloading'; percent: number }
  | { stage: 'ready' }
  | { stage: 'error'; message: string };

export interface KeterDesktopBridge {
  isDesktop: true;
  platform: string;
  saveProjectAs?: (o: { defaultName: string; data: string }) => Promise<{ canceled: boolean; name?: string; error?: string }>;
  saveProject?: (o: { data: string }) => Promise<{ saved: boolean; name?: string; error?: string }>;
  openProject?: () => Promise<{ canceled: boolean; name?: string; data?: string }>;
  forgetProjectFile?: () => Promise<boolean>;
  rememberProjectFile?: (projectId: string) => Promise<boolean>;
  adoptProjectFile?: (projectId: string) => Promise<{ adopted: boolean; name?: string }>;
  adoptPickedProjectFile?: (file: File) => Promise<{ adopted: boolean; name?: string }>;
  onCloseRequested?: (cb: () => void) => () => void;
  replyClose?: (answer: CloseAnswer) => void;
  quit?: () => void;
  appVersion?: () => Promise<string>;
  checkForUpdate?: () => Promise<UpdateInfo>;
  installUpdate?: () => Promise<{ started: boolean; error?: string }>;
  onUpdateProgress?: (cb: (p: UpdateProgress) => void) => () => void;
  /** v0.10.61 — MCP (AI agents): see electron/mcp-bridge.cjs. */
  setMcpEnabled?: (on: boolean) => Promise<{ enabled: boolean; command?: string }>;
  onMcpRequest?: (cb: (req: { id: number; tool: string; args: unknown }) => void) => () => void;
  replyMcp?: (reply: { id: number; ok: boolean; result?: unknown; error?: string }) => void;
}

export function desktopBridge(): KeterDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { keterDesktop?: KeterDesktopBridge }).keterDesktop;
  return b && b.isDesktop === true ? b : null;
}

/** base64 of a Blob, for the bridge (IPC carries strings). */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
