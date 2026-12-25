/**
 * Data + auth layer for the web site.
 *
 * Two backends with one interface:
 *  - SupabaseStore: production. Auth through Supabase Auth (GoTrue REST),
 *    data through PostgREST with the service-role key (server only; every
 *    table has row-level security on and no policies, so the browser can
 *    never read them directly). Schema: server/supabase/schema.sql.
 *  - LocalStore: when SUPABASE_URL is not set (local development and the
 *    automated tests). One JSON file, scrypt-hashed passwords.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AuthUser { id: string; email: string; name?: string }
export interface Session { access_token: string; refresh_token: string; expires_in: number; user: AuthUser }
export interface SignUpResult { user?: AuthUser; session?: Session; needsConfirm?: boolean }

export interface Query {
  eq?: Record<string, string | number | boolean | null>;
  /** created_at >= this ISO time */
  since?: string;
  /** case-insensitive substring over these columns (OR) */
  search?: { q: string; cols: string[] };
  order?: string;
  desc?: boolean;
  limit?: number;
  offset?: number;
}

export interface PurchaseInput {
  user_id: string;
  email?: string;
  provider: 'stripe' | 'paypal' | 'admin';
  provider_ref: string;
  provider_payment?: string;
  plan: string;
  credits: number;
  amount_cents: number;
  currency: string;
  status: string;
}

export interface UnlockResult { ok: boolean; already: boolean; credits: number }

export class AuthError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export interface Store {
  kind: 'local' | 'supabase';
  signUp(email: string, password: string, name: string, redirectTo?: string): Promise<SignUpResult>;
  signIn(email: string, password: string): Promise<Session>;
  verify(accessToken: string): Promise<AuthUser | null>;
  refresh(refreshToken: string): Promise<Session | null>;
  signOut(accessToken: string): Promise<void>;
  recover(email: string, redirectTo: string): Promise<void>;
  setPassword(accessToken: string, password: string): Promise<void>;
  deleteAuthUser(id: string): Promise<void>;

  select<T = any>(table: string, q?: Query): Promise<T[]>;
  insert<T = any>(table: string, row: Record<string, unknown>): Promise<T>;
  update(table: string, id: string, patch: Record<string, unknown>): Promise<void>;
  remove(table: string, id: string): Promise<void>;
  ensureProfile(user: AuthUser): Promise<any>;
  adjustCredits(userId: string, delta: number): Promise<number | null>;
  unlockBook(userId: string, bookKey: string, bookName: string, pages: number, words: number): Promise<UnlockResult>;
  recordPurchase(p: PurchaseInput): Promise<{ inserted: boolean; credits: number | null }>;
  ping(): Promise<boolean>;
}

export const TABLES = ['profiles', 'purchases', 'unlocks', 'exports', 'events', 'reviews', 'messages', 'errors'] as const;

const normEmail = (e: string) => String(e || '').trim().toLowerCase();

// ───────────────────────────── Supabase ─────────────────────────────

/**
 * Supabase has two kinds of API key. The older ones (anon, service_role) are
 * JWTs and go in both `apikey` and `Authorization: Bearer`. The newer ones
 * (sb_publishable_…, sb_secret_…) go in `apikey` only: Supabase refuses them
 * as a Bearer token. A logged-in person's own token is always a Bearer token.
 */
export function keyHeaders(key: string, bearer?: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key };
  if (bearer) h.Authorization = `Bearer ${bearer}`;
  else if (!key.startsWith('sb_')) h.Authorization = `Bearer ${key}`;
  return h;
}

export class SupabaseStore implements Store {
  kind = 'supabase' as const;
  constructor(private url: string, private anonKey: string, private serviceKey: string) {
    this.url = url.replace(/\/+$/, '');
  }

  private async auth(pathname: string, init: RequestInit & { bearer?: string; service?: boolean } = {}) {
    const key = init.service ? this.serviceKey : this.anonKey;
    const res = await fetch(this.url + '/auth/v1' + pathname, {
      ...init,
      headers: {
        ...keyHeaders(key, init.bearer),
        'Content-Type': 'application/json',
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    const text = await res.text();
    let body: any = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { message: text }; }
    if (!res.ok) {
      const msg = body?.msg || body?.error_description || body?.message || body?.error || `auth ${res.status}`;
      throw new AuthError(String(msg), res.status);
    }
    return body;
  }

  private toSession(b: any): Session {
    return {
      access_token: b.access_token,
      refresh_token: b.refresh_token,
      expires_in: Number(b.expires_in) || 3600,
      user: { id: b.user.id, email: b.user.email, name: b.user.user_metadata?.name },
    };
  }

  async signUp(email: string, password: string, name: string, redirectTo?: string): Promise<SignUpResult> {
    const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const b = await this.auth('/signup' + qs, {
      method: 'POST',
      body: JSON.stringify({ email: normEmail(email), password, data: { name } }),
    });
    if (b?.access_token) return { session: this.toSession(b), user: this.toSession(b).user };
    const u = b?.user ?? b;
    // Supabase answers an existing, confirmed address with a user that has
    // no identities (so as not to reveal it): tell the person to log in.
    if (u && Array.isArray(u.identities) && u.identities.length === 0) {
      throw new AuthError('EMAIL_EXISTS', 400);
    }
    return { needsConfirm: true, user: u?.id ? { id: u.id, email: u.email, name } : undefined };
  }

  async signIn(email: string, password: string): Promise<Session> {
    const b = await this.auth('/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email: normEmail(email), password }),
    });
    return this.toSession(b);
  }

  async verify(accessToken: string): Promise<AuthUser | null> {
    try {
      const u = await this.auth('/user', { bearer: accessToken });
      return u?.id ? { id: u.id, email: u.email, name: u.user_metadata?.name } : null;
    } catch {
      return null;
    }
  }

  async refresh(refreshToken: string): Promise<Session | null> {
    try {
      const b = await this.auth('/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      return this.toSession(b);
    } catch {
      return null;
    }
  }

  async signOut(accessToken: string) {
    await this.auth('/logout', { method: 'POST', bearer: accessToken }).catch(() => undefined);
  }

  async recover(email: string, redirectTo: string) {
    await this.auth(`/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: 'POST',
      body: JSON.stringify({ email: normEmail(email) }),
    });
  }

  async setPassword(accessToken: string, password: string) {
    await this.auth('/user', { method: 'PUT', bearer: accessToken, body: JSON.stringify({ password }) });
  }

  async deleteAuthUser(id: string) {
    await this.auth(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', service: true });
  }

  private async rest(pathname: string, init: RequestInit = {}, prefer?: string) {
    const res = await fetch(this.url + '/rest/v1/' + pathname, {
      ...init,
      headers: {
        ...keyHeaders(this.serviceKey),
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
      },
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`database ${res.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  }

  private qs(q: Query = {}) {
    const p = new URLSearchParams();
    p.set('select', '*');
    for (const [k, v] of Object.entries(q.eq ?? {})) p.set(k, v === null ? 'is.null' : `eq.${v}`);
    if (q.since) p.set('created_at', `gte.${q.since}`);
    if (q.search?.q) {
      const s = q.search.q.replace(/[,()*]/g, ' ').trim();
      if (s) p.set('or', `(${q.search.cols.map(c => `${c}.ilike.*${s}*`).join(',')})`);
    }
    p.set('order', `${q.order ?? 'created_at'}.${q.desc === false ? 'asc' : 'desc'}`);
    p.set('limit', String(Math.min(q.limit ?? 1000, 10000)));
    if (q.offset) p.set('offset', String(q.offset));
    return p.toString();
  }

  async select<T>(table: string, q?: Query): Promise<T[]> {
    return (await this.rest(`${table}?${this.qs(q)}`)) ?? [];
  }

  async insert<T>(table: string, row: Record<string, unknown>): Promise<T> {
    const out = await this.rest(table, { method: 'POST', body: JSON.stringify(row) }, 'return=representation');
    return Array.isArray(out) ? out[0] : out;
  }

  async update(table: string, id: string, patch: Record<string, unknown>) {
    await this.rest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  }

  async remove(table: string, id: string) {
    await this.rest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async ensureProfile(user: AuthUser) {
    const rows = await this.select('profiles', { eq: { id: user.id }, limit: 1 });
    if (rows[0]) return rows[0];
    await this.rest('profiles', {
      method: 'POST',
      body: JSON.stringify({ id: user.id, email: normEmail(user.email), name: user.name ?? '' }),
    }, 'resolution=ignore-duplicates,return=minimal');
    return (await this.select('profiles', { eq: { id: user.id }, limit: 1 }))[0];
  }

  async adjustCredits(userId: string, delta: number) {
    const out = await this.rest('rpc/adjust_credits', {
      method: 'POST',
      body: JSON.stringify({ p_user: userId, p_delta: Math.trunc(delta) }),
    });
    return out === null ? null : Number(out);
  }

  async unlockBook(userId: string, bookKey: string, bookName: string, pages: number, words: number) {
    const out = await this.rest('rpc/unlock_book', {
      method: 'POST',
      body: JSON.stringify({ p_user: userId, p_key: bookKey, p_name: bookName, p_pages: pages, p_words: words }),
    });
    const r = Array.isArray(out) ? out[0] : out;
    return { ok: !!r?.ok, already: !!r?.already, credits: Number(r?.credits ?? 0) };
  }

  async recordPurchase(p: PurchaseInput) {
    const out = await this.rest('rpc/record_purchase', {
      method: 'POST',
      body: JSON.stringify({
        p_user: p.user_id, p_email: p.email ?? '', p_provider: p.provider, p_ref: p.provider_ref,
        p_payment: p.provider_payment ?? '', p_plan: p.plan, p_credits: p.credits,
        p_amount: p.amount_cents, p_currency: p.currency, p_status: p.status,
      }),
    });
    const r = Array.isArray(out) ? out[0] : out;
    return { inserted: !!r?.inserted, credits: r?.credits == null ? null : Number(r.credits) };
  }

  async ping() {
    try { await this.rest('profiles?select=id&limit=1'); return true; } catch { return false; }
  }
}

// ───────────────────────────── Local (dev / tests) ─────────────────────────────

interface LocalDb {
  auth: Record<string, { id: string; email: string; name: string; salt: string; hash: string; created_at: string }>;
  sessions: Record<string, { user_id: string; exp: number }>;
  refresh: Record<string, { user_id: string }>;
  tables: Record<string, any[]>;
}

/** column defaults from schema.sql (Postgres fills these in itself) */
const LOCAL_DEFAULTS: Record<string, Record<string, unknown>> = {
  purchases: { email: '', provider_payment: '', amount_cents: 0, currency: 'usd', status: 'paid' },
  unlocks: { book_name: '', pages: 0, words: 0 },
  exports: { email: '', book_key: '', book_name: '', watermarked: true, pages: 0, words: 0 },
  events: { email: '', detail: {} },
  reviews: { name: '', email: '', role: '', rating: 5, status: 'pending', featured: false, admin_reply: '', admin_reaction: '' },
  messages: { name: '', email: '', topic: '', source: 'site', status: 'new', admin_reply: '' },
  errors: { email: '', stack: '', url: '', user_agent: '', app_version: '', resolved: false },
};

export class LocalStore implements Store {
  kind = 'local' as const;
  private db: LocalDb;
  /** the last password-reset / confirmation link (shown in the server log; read by tests) */
  lastMailLink = '';

  constructor(private file: string) {
    let db: LocalDb | null = null;
    try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
    this.db = db ?? { auth: {}, sessions: {}, refresh: {}, tables: {} };
    for (const t of TABLES) this.db.tables[t] ??= [];
  }

  private save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.db));
    fs.renameSync(tmp, this.file);
  }

  private hash(pw: string, salt: string) {
    return crypto.scryptSync(pw, salt, 32).toString('hex');
  }

  private newSession(userId: string): Session {
    const a = this.db.auth[userId];
    const access = crypto.randomBytes(24).toString('hex');
    const refresh = crypto.randomBytes(24).toString('hex');
    this.db.sessions[access] = { user_id: userId, exp: Date.now() + 3600_000 };
    this.db.refresh[refresh] = { user_id: userId };
    this.save();
    return { access_token: access, refresh_token: refresh, expires_in: 3600, user: { id: a.id, email: a.email, name: a.name } };
  }

  async signUp(email: string, password: string, name: string): Promise<SignUpResult> {
    const e = normEmail(email);
    if (Object.values(this.db.auth).some(u => u.email === e)) throw new AuthError('EMAIL_EXISTS');
    if (String(password).length < 6) throw new AuthError('Password should be at least 6 characters.');
    const id = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    this.db.auth[id] = { id, email: e, name, salt, hash: this.hash(password, salt), created_at: new Date().toISOString() };
    await this.ensureProfile({ id, email: e, name });
    const session = this.newSession(id);
    return { session, user: session.user };
  }

  async signIn(email: string, password: string): Promise<Session> {
    const e = normEmail(email);
    const a = Object.values(this.db.auth).find(u => u.email === e);
    if (!a || !crypto.timingSafeEqual(Buffer.from(this.hash(password, a.salt)), Buffer.from(a.hash))) {
      throw new AuthError('Invalid login credentials');
    }
    return this.newSession(a.id);
  }

  async verify(token: string) {
    const s = this.db.sessions[token];
    if (!s || s.exp < Date.now()) return null;
    const a = this.db.auth[s.user_id];
    return a ? { id: a.id, email: a.email, name: a.name } : null;
  }

  async refresh(token: string) {
    const r = this.db.refresh[token];
    if (!r || !this.db.auth[r.user_id]) return null;
    delete this.db.refresh[token];
    return this.newSession(r.user_id);
  }

  async signOut(token: string) {
    delete this.db.sessions[token];
    this.save();
  }

  async recover(email: string, redirectTo: string) {
    const a = Object.values(this.db.auth).find(u => u.email === normEmail(email));
    if (!a) return;
    const s = this.newSession(a.id);
    this.lastMailLink = `${redirectTo}#access_token=${s.access_token}&type=recovery`;
    console.log(`[local auth] password reset link for ${a.email}: ${this.lastMailLink}`);
  }

  async setPassword(token: string, password: string) {
    const u = await this.verify(token);
    if (!u) throw new AuthError('The link has expired. Ask for a new one.', 401);
    if (String(password).length < 6) throw new AuthError('Password should be at least 6 characters.');
    const a = this.db.auth[u.id];
    a.salt = crypto.randomBytes(16).toString('hex');
    a.hash = this.hash(password, a.salt);
    this.save();
  }

  async deleteAuthUser(id: string) {
    delete this.db.auth[id];
    for (const [k, s] of Object.entries(this.db.sessions)) if (s.user_id === id) delete this.db.sessions[k];
    for (const [k, s] of Object.entries(this.db.refresh)) if (s.user_id === id) delete this.db.refresh[k];
    this.db.tables.profiles = this.db.tables.profiles.filter(p => p.id !== id);
    this.save();
  }

  async select<T>(table: string, q: Query = {}): Promise<T[]> {
    let rows = [...(this.db.tables[table] ?? [])];
    for (const [k, v] of Object.entries(q.eq ?? {})) rows = rows.filter(r => (r[k] ?? null) === v);
    if (q.since) rows = rows.filter(r => String(r.created_at) >= q.since!);
    if (q.search?.q) {
      const s = q.search.q.toLowerCase();
      rows = rows.filter(r => q.search!.cols.some(c => String(r[c] ?? '').toLowerCase().includes(s)));
    }
    const key = q.order ?? 'created_at';
    rows.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (q.desc === false ? 1 : -1));
    const off = q.offset ?? 0;
    return rows.slice(off, off + Math.min(q.limit ?? 1000, 10000)) as T[];
  }

  async insert<T>(table: string, row: Record<string, unknown>): Promise<T> {
    const full = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...LOCAL_DEFAULTS[table], ...row };
    this.db.tables[table].push(full);
    this.save();
    return full as T;
  }

  async update(table: string, id: string, patch: Record<string, unknown>) {
    const r = this.db.tables[table].find(x => x.id === id);
    if (r) Object.assign(r, patch);
    this.save();
  }

  async remove(table: string, id: string) {
    this.db.tables[table] = this.db.tables[table].filter(x => x.id !== id);
    this.save();
  }

  async ensureProfile(user: AuthUser) {
    let p = this.db.tables.profiles.find(x => x.id === user.id);
    if (!p) {
      p = {
        id: user.id, email: normEmail(user.email), name: user.name ?? '', credits: 0,
        is_admin: false, banned: false, admin_note: '', created_at: new Date().toISOString(), last_seen_at: null,
      };
      this.db.tables.profiles.push(p);
      this.save();
    }
    return p;
  }

  async adjustCredits(userId: string, delta: number) {
    const p = this.db.tables.profiles.find(x => x.id === userId);
    if (!p) return null;
    const next = (p.credits ?? 0) + Math.trunc(delta);
    if (next < 0) return null;
    p.credits = next;
    this.save();
    return next;
  }

  async unlockBook(userId: string, bookKey: string, bookName: string, pages: number, words: number) {
    const p = this.db.tables.profiles.find(x => x.id === userId);
    if (!p) return { ok: false, already: false, credits: 0 };
    if (this.db.tables.unlocks.some(u => u.user_id === userId && u.book_key === bookKey)) {
      return { ok: true, already: true, credits: p.credits };
    }
    if ((p.credits ?? 0) < 1) return { ok: false, already: false, credits: p.credits ?? 0 };
    p.credits -= 1;
    await this.insert('unlocks', { user_id: userId, book_key: bookKey, book_name: bookName, pages, words });
    return { ok: true, already: false, credits: p.credits };
  }

  async recordPurchase(x: PurchaseInput) {
    if (this.db.tables.purchases.some(r => r.provider === x.provider && r.provider_ref === x.provider_ref)) {
      return { inserted: false, credits: null };
    }
    await this.insert('purchases', { ...x });
    const credits = await this.adjustCredits(x.user_id, x.credits);
    return { inserted: true, credits };
  }

  async ping() { return true; }
}

export function createStore(): Store {
  const url = process.env.SUPABASE_URL?.trim();
  // newer Supabase projects call these the publishable and secret keys
  const anon = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim();
  const service = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (url && anon && service) {
    if (service.startsWith('sb_publishable_') || anon.startsWith('sb_secret_')) {
      throw new Error('The Supabase keys are swapped: the publishable key (sb_publishable_…) goes in SUPABASE_PUBLISHABLE_KEY, the secret key (sb_secret_…) in SUPABASE_SECRET_KEY.');
    }
    return new SupabaseStore(url, anon, service);
  }
  if (url && (!anon || !service)) {
    throw new Error('SUPABASE_URL is set but SUPABASE_PUBLISHABLE_KEY or SUPABASE_SECRET_KEY is missing.');
  }
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_STORE !== '1') {
    throw new Error('Production needs Supabase: set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY.');
  }
  const file = process.env.LOCAL_DB_FILE || path.resolve('.data/local-db.json');
  console.warn(`[store] Supabase is not configured: using the local file store at ${file} (development only).`);
  return new LocalStore(file);
}
