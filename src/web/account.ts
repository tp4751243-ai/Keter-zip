/**
 * The app's link to the web site's server (only when the app is served by
 * the site: the server puts <meta name="th-web"> in /app/index.html).
 * Account and credits, usage events, feedback, problem reports, buying
 * credits. In the desktop build and in tests none of this runs.
 */

export interface WebAccount {
  id: string;
  email: string;
  name: string;
  credits: number;
  isAdmin: boolean;
  plan: 'free' | 'paid';
  unlockedBooks: { key: string; name: string; at: string }[];
  siteEnv: string;
}

/** a meta tag the server puts in the app page; tests and the desktop app have none */
const meta = (name: string): string | null => {
  try {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
    return document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null;
  } catch {
    return null;
  }
};

export const isWebSite = (): boolean => meta('th-web') !== null;

export const siteEnv = (): string => meta('th-env') || '';

let account: WebAccount | null = null;
const listeners = new Set<(a: WebAccount | null) => void>();

export function onAccountChange(fn: (a: WebAccount | null) => void): () => void {
  listeners.add(fn);
  fn(account);
  return () => listeners.delete(fn);
}

export const currentAccount = () => account;

export async function webApi<T = any>(path: string, body?: unknown, method?: string): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  let data: any = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (res.status === 401 && isWebSite()) {
    // the session ended: back to the landing page to log in again
    window.location.href = '/?login=1&next=' + encodeURIComponent('/app/');
  }
  return { ok: res.ok, status: res.status, data };
}

export async function refreshAccount(open = false): Promise<WebAccount | null> {
  if (!isWebSite()) return null;
  const r = await webApi<WebAccount>('/api/me' + (open ? '?open=1' : ''));
  account = r.ok ? r.data : null;
  listeners.forEach(fn => fn(account));
  return account;
}

export function trackEvent(kind: string, detail: Record<string, unknown> = {}): void {
  if (!isWebSite()) return;
  webApi('/api/events', { kind, detail }).catch(() => undefined);
}

export async function sendFeedback(topic: string, body: string, email?: string): Promise<boolean> {
  if (!isWebSite()) return false;
  const r = await webApi('/api/messages', { topic, body, email, source: 'app' });
  return r.ok;
}

export async function startCheckout(provider: 'stripe' | 'paypal', plan: 'single' | 'bundle'): Promise<string | null> {
  const r = await webApi<{ url?: string; error?: string }>(`/api/checkout/${provider}`, { plan });
  if (r.ok && r.data.url) {
    window.location.href = r.data.url;
    return null;
  }
  return r.data.error ?? 'CHECKOUT_FAILED';
}

export async function logout(): Promise<void> {
  await webApi('/api/auth/logout', {});
  window.location.href = '/';
}

let reported = 0;
/** Problem reports to the site's admin page (a few per session at most). */
export function installErrorReporting(version: string): void {
  if (!isWebSite()) return;
  const send = (message: unknown, stack?: unknown) => {
    if (reported++ >= 10) return;
    const msg = String((message as any)?.message ?? message ?? '').slice(0, 900);
    if (!msg || /ResizeObserver loop/.test(msg)) return;
    fetch('/api/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ message: 'App: ' + msg, stack: String(stack ?? (message as any)?.stack ?? '').slice(0, 5000), url: location.href, version }),
    }).catch(() => undefined);
  };
  window.addEventListener('error', e => send(e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', e => send(e.reason, e.reason?.stack));
  (window as any).__thReportError = send;
}

/** For error boundaries and caught failures worth knowing about. */
export function reportError(err: unknown): void {
  (globalThis as any).__thReportError?.(err);
}
