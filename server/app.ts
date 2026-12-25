/**
 * The Tzurat HaDaf web site (one server on Render):
 *   /         the landing page (site/index.html) with log in / sign up
 *   /app/     the typesetting app (the Vite build in dist/), logged-in only
 *   /admin    the admin dashboard (site/admin/), admins only
 *   /api/...  accounts, credits, payments, reviews, messages, error reports
 */
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AuthError, type AuthUser, type Session, type Store } from './store.ts';
import {
  PLANS, paypalCapture, paypalConfigured, paypalCreateOrder, paypalMode,
  stripeConfigured, stripeCreateCheckout, stripeMode, stripeVerifySignature, stripeWebhookConfigured,
} from './billing.ts';
import { adminRouter } from './admin.ts';
import { registerSeo } from './seo.ts';

export interface AppOptions {
  store: Store;
  rootDir: string;
  /** dev: serve the app from Vite's middleware instead of dist/ */
  viteMiddleware?: express.RequestHandler;
  version?: string;
}

export interface Ctx { user: AuthUser; profile: any; isAdmin: boolean }
declare module 'express-serve-static-core' {
  interface Request { ctx?: Ctx; rawBody?: Buffer }
}

const AT = 'th_at';
const RT = 'th_rt';
const env = (k: string) => (process.env[k] ?? '').trim();
export const siteEnv = () => (env('SITE_ENV') || 'test') as 'test' | 'live' | string;

function parseCookies(header: string | undefined) {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** small in-memory rate limiter: `max` hits per `windowMs` per key */
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const now = Date.now();
    const arr = (hits.get(key) ?? []).filter(t => now - t < windowMs);
    arr.push(now);
    hits.set(key, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < windowMs)) hits.delete(k);
    return arr.length <= max;
  };
}

export function adminEmails() {
  return env('ADMIN_EMAILS').toLowerCase().split(/[,\s]+/).filter(Boolean);
}

export function createApp(opts: AppOptions) {
  const { store, rootDir } = opts;
  const version = opts.version ?? '0.0.0';
  const siteDir = path.join(rootDir, 'site');
  const distDir = path.join(rootDir, 'dist');
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  registerSeo(app, { siteDir, dev: !!opts.viteMiddleware });

  const authLimit = limiter(20, 10 * 60_000);
  const postLimit = limiter(30, 10 * 60_000);
  const errorLimit = limiter(60, 10 * 60_000);
  const verifyCache = new Map<string, { user: AuthUser; until: number }>();

  const secureCookies = () => env('COOKIE_INSECURE') !== '1' && process.env.NODE_ENV === 'production';
  const siteUrl = (req: Request) => env('SITE_URL').replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;

  function setSession(res: Response, s: Session) {
    const base = { httpOnly: true, sameSite: 'lax' as const, secure: secureCookies(), path: '/' };
    res.cookie(AT, s.access_token, { ...base, maxAge: s.expires_in * 1000 });
    res.cookie(RT, s.refresh_token, { ...base, maxAge: 60 * 24 * 3600 * 1000 });
  }
  function clearSession(res: Response) {
    res.clearCookie(AT, { path: '/' });
    res.clearCookie(RT, { path: '/' });
  }

  /** The logged-in person for this request, refreshing the session if needed. */
  async function resolveUser(req: Request, res: Response): Promise<Ctx | null> {
    if (req.ctx) return req.ctx;
    const c = parseCookies(req.headers.cookie);
    let user: AuthUser | null = null;
    const at = c[AT];
    if (at) {
      const hit = verifyCache.get(at);
      if (hit && hit.until > Date.now()) user = hit.user;
      else {
        user = await store.verify(at);
        if (user) verifyCache.set(at, { user, until: Date.now() + 60_000 });
        if (verifyCache.size > 5000) verifyCache.clear();
      }
    }
    if (!user && c[RT]) {
      const s = await store.refresh(c[RT]);
      if (s) {
        setSession(res, s);
        user = s.user;
        verifyCache.set(s.access_token, { user, until: Date.now() + 60_000 });
      }
    }
    if (!user) return null;
    const profile = await store.ensureProfile(user);
    const isAdmin = !!profile?.is_admin || adminEmails().includes(String(user.email).toLowerCase());
    req.ctx = { user, profile, isAdmin };
    return req.ctx;
  }

  const requireUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await resolveUser(req, res);
      if (!ctx) return void res.status(401).json({ error: 'NOT_LOGGED_IN' });
      if (ctx.profile?.banned && !ctx.isAdmin) return void res.status(403).json({ error: 'ACCOUNT_SUSPENDED' });
      next();
    } catch (e) { next(e); }
  };
  const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await resolveUser(req, res);
      if (!ctx) return void res.status(401).json({ error: 'NOT_LOGGED_IN' });
      if (!ctx.isAdmin) return void res.status(403).json({ error: 'ADMINS_ONLY' });
      next();
    } catch (e) { next(e); }
  };

  const logEvent = (ctx: Ctx | null | undefined, kind: string, detail: Record<string, unknown> = {}) =>
    store.insert('events', { user_id: ctx?.user.id ?? null, email: ctx?.user.email ?? '', kind, detail })
      .catch(err => console.error('[events]', err.message));

  // ───── security headers ─────
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // ───── Stripe webhook (raw body, before the JSON parser) ─────
  app.post('/api/webhooks/stripe', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
    const raw = req.body as Buffer;
    if (!stripeVerifySignature(raw, req.get('stripe-signature'))) {
      return void res.status(400).json({ error: 'BAD_SIGNATURE' });
    }
    try {
      const event = JSON.parse(raw.toString('utf8'));
      const obj = event?.data?.object ?? {};
      if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
        const plan = PLANS[obj.metadata?.plan];
        const userId = obj.metadata?.user_id || obj.client_reference_id;
        if (obj.payment_status === 'paid' && plan && userId) {
          if (Number(obj.amount_total) !== plan.amountCents) {
            console.warn(`[stripe] amount ${obj.amount_total} does not match plan ${plan.id}; crediting anyway is refused`);
            await store.insert('errors', { message: `Stripe amount mismatch for session ${obj.id}`, url: '/api/webhooks/stripe' });
          } else {
            const r = await store.recordPurchase({
              user_id: userId, email: obj.customer_details?.email ?? obj.customer_email ?? '',
              provider: 'stripe', provider_ref: obj.id, provider_payment: obj.payment_intent ?? '',
              plan: plan.id, credits: plan.credits, amount_cents: obj.amount_total, currency: obj.currency ?? 'usd', status: 'paid',
            });
            if (r.inserted) logEvent({ user: { id: userId, email: obj.customer_details?.email ?? '' } } as Ctx, 'purchase', { provider: 'stripe', plan: plan.id });
          }
        }
      } else if (event.type === 'charge.refunded') {
        const pi = obj.payment_intent;
        if (pi) {
          const rows = await store.select<any>('purchases', { eq: { provider: 'stripe', provider_payment: pi }, limit: 1 });
          if (rows[0] && rows[0].status !== 'refunded') {
            await store.update('purchases', rows[0].id, { status: 'refunded' });
            if (rows[0].user_id) await store.adjustCredits(rows[0].user_id, -rows[0].credits);
          }
        }
      }
      res.json({ received: true });
    } catch (err: any) {
      console.error('[stripe webhook]', err);
      res.status(500).json({ error: 'WEBHOOK_FAILED' });
    }
  });

  app.use('/api', express.json({ limit: '1mb' }));
  // State-changing API calls must be JSON: a plain cross-site form cannot
  // send that, which with SameSite=Lax cookies blocks request forgery.
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json')) {
      return void res.status(415).json({ error: 'JSON_REQUIRED' });
    }
    next();
  });

  // ───── public ─────
  app.get('/api/health', (_req, res) => res.json({ ok: true, version, env: siteEnv() }));

  app.get('/api/config', (_req, res) => {
    res.json({
      tzurat: true,
      version,
      siteEnv: siteEnv(),
      payments: { stripe: stripeConfigured(), paypal: paypalConfigured() },
      plans: Object.values(PLANS).map(p => ({ id: p.id, name: p.name, nameHe: p.nameHe, credits: p.credits, amountCents: p.amountCents, currency: p.currency })),
    });
  });

  // ───── accounts ─────
  const authGuard = (req: Request, res: Response) => {
    if (!authLimit(req.ip ?? 'x')) { res.status(429).json({ error: 'TOO_MANY_ATTEMPTS' }); return false; }
    return true;
  };

  app.post('/api/auth/signup', async (req, res) => {
    if (!authGuard(req, res)) return;
    const email = clip(req.body?.email, 200).trim().toLowerCase();
    const password = clip(req.body?.password, 200);
    const name = clip(req.body?.name, 120).trim();
    if (!isEmail(email)) return void res.status(400).json({ error: 'BAD_EMAIL' });
    if (password.length < 8) return void res.status(400).json({ error: 'PASSWORD_TOO_SHORT' });
    try {
      const r = await store.signUp(email, password, name, `${siteUrl(req)}/?login=1&confirmed=1`);
      if (r.session) {
        setSession(res, r.session);
        const ctx = await (async () => { req.headers.cookie = `${AT}=${r.session!.access_token}`; return resolveUser(req, res); })();
        logEvent(ctx, 'signup', { plan: clip(req.body?.plan, 40) });
        return void res.json({ ok: true, loggedIn: true });
      }
      res.json({ ok: true, loggedIn: false, needsConfirm: true });
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg === 'EMAIL_EXISTS' || /already registered|already been registered|exists/i.test(msg)) {
        return void res.status(409).json({ error: 'EMAIL_EXISTS' });
      }
      res.status(err instanceof AuthError ? 400 : 500).json({ error: 'SIGNUP_FAILED', detail: msg.slice(0, 200) });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!authGuard(req, res)) return;
    const email = clip(req.body?.email, 200).trim().toLowerCase();
    const password = clip(req.body?.password, 200);
    try {
      const s = await store.signIn(email, password);
      setSession(res, s);
      req.headers.cookie = `${AT}=${s.access_token}`;
      const ctx = await resolveUser(req, res);
      if (ctx?.profile?.banned && !ctx.isAdmin) {
        clearSession(res);
        return void res.status(403).json({ error: 'ACCOUNT_SUSPENDED' });
      }
      logEvent(ctx, 'login');
      res.json({ ok: true, isAdmin: !!ctx?.isAdmin });
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/not confirmed/i.test(msg)) return void res.status(401).json({ error: 'EMAIL_NOT_CONFIRMED' });
      res.status(401).json({ error: 'BAD_LOGIN' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const at = parseCookies(req.headers.cookie)[AT];
    if (at) { verifyCache.delete(at); await store.signOut(at).catch(() => undefined); }
    clearSession(res);
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot', async (req, res) => {
    if (!authGuard(req, res)) return;
    const email = clip(req.body?.email, 200).trim().toLowerCase();
    if (isEmail(email)) await store.recover(email, `${siteUrl(req)}/reset/`).catch(err => console.error('[recover]', err.message));
    res.json({ ok: true }); // the same answer whether or not the address has an account
  });

  app.post('/api/auth/reset', async (req, res) => {
    if (!authGuard(req, res)) return;
    const token = clip(req.body?.access_token, 4000);
    const password = clip(req.body?.password, 200);
    if (password.length < 8) return void res.status(400).json({ error: 'PASSWORD_TOO_SHORT' });
    try {
      await store.setPassword(token, password);
      res.json({ ok: true });
    } catch {
      res.status(400).json({ error: 'RESET_LINK_EXPIRED' });
    }
  });

  app.get('/api/me', async (req, res, next) => {
    try {
      const ctx = await resolveUser(req, res);
      if (!ctx) return void res.status(401).json({ error: 'NOT_LOGGED_IN' });
      const p = ctx.profile;
      if (p?.banned && !ctx.isAdmin) return void res.status(403).json({ error: 'ACCOUNT_SUSPENDED' });
      const last = p?.last_seen_at ? Date.parse(p.last_seen_at) : 0;
      if (Date.now() - last > 5 * 60_000) {
        const now = new Date().toISOString();
        store.update('profiles', ctx.user.id, { last_seen_at: now }).catch(() => undefined);
        p.last_seen_at = now;
      }
      if (req.query.open === '1') logEvent(ctx, 'app_open');
      const unlocks = await store.select<any>('unlocks', { eq: { user_id: ctx.user.id }, limit: 500 });
      res.json({
        id: ctx.user.id,
        email: ctx.user.email,
        name: p?.name ?? '',
        credits: p?.credits ?? 0,
        isAdmin: ctx.isAdmin,
        plan: (p?.credits ?? 0) > 0 || unlocks.length > 0 ? 'paid' : 'free',
        unlockedBooks: unlocks.map(u => ({ key: u.book_key, name: u.book_name, at: u.created_at })),
        siteEnv: siteEnv(),
      });
    } catch (e) { next(e); }
  });

  app.get('/api/my/purchases', requireUser, async (req, res) => {
    const rows = await store.select<any>('purchases', { eq: { user_id: req.ctx!.user.id }, limit: 200 });
    res.json(rows.map(r => ({ plan: r.plan, credits: r.credits, amount_cents: r.amount_cents, currency: r.currency, provider: r.provider, status: r.status, created_at: r.created_at })));
  });

  // ───── books, exports and the watermark ─────
  const bookKeyOf = (name: string) =>
    crypto.createHash('sha256').update(name.normalize('NFC').replace(/[\u0591-\u05C7]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()).digest('hex').slice(0, 32);

  app.post('/api/export/authorize', requireUser, async (req, res) => {
    const ctx = req.ctx!;
    const bookName = clip(req.body?.bookName, 300).trim() || 'ספר';
    const format = clip(req.body?.format, 20) || 'pdf';
    const pages = Math.max(0, Math.trunc(Number(req.body?.pages) || 0));
    const words = Math.max(0, Math.trunc(Number(req.body?.words) || 0));
    const key = bookKeyOf(bookName);
    const unlocked = (await store.select('unlocks', { eq: { user_id: ctx.user.id, book_key: key }, limit: 1 })).length > 0;
    const watermark = !unlocked && format !== 'keter';
    await store.insert('exports', { user_id: ctx.user.id, email: ctx.user.email, book_key: key, book_name: bookName, format, watermarked: watermark, pages, words });
    res.json({ watermark, unlocked, bookKey: key, credits: ctx.profile?.credits ?? 0 });
  });

  app.post('/api/books/unlock', requireUser, async (req, res) => {
    const ctx = req.ctx!;
    const bookName = clip(req.body?.bookName, 300).trim() || 'ספר';
    const pages = Math.max(0, Math.trunc(Number(req.body?.pages) || 0));
    const words = Math.max(0, Math.trunc(Number(req.body?.words) || 0));
    const r = await store.unlockBook(ctx.user.id, bookKeyOf(bookName), bookName, pages, words);
    if (!r.ok) return void res.status(402).json({ error: 'NO_CREDITS', credits: r.credits });
    if (!r.already) logEvent(ctx, 'book_unlocked', { book: bookName, pages });
    res.json({ ok: true, already: r.already, credits: r.credits });
  });

  // ───── usage events from the app ─────
  const EVENT_KINDS = new Set(['book_created', 'book_opened', 'import_online', 'ai_used', 'settings_opened', 'title_page_chosen']);
  app.post('/api/events', requireUser, async (req, res) => {
    const kind = clip(req.body?.kind, 40);
    if (!EVENT_KINDS.has(kind)) return void res.status(400).json({ error: 'UNKNOWN_EVENT' });
    if (!postLimit(`ev:${req.ctx!.user.id}`)) return void res.json({ ok: true });
    const detail = typeof req.body?.detail === 'object' && req.body.detail ? JSON.parse(clip(JSON.stringify(req.body.detail), 2000) || '{}') : {};
    await logEvent(req.ctx, kind, detail);
    res.json({ ok: true });
  });

  // ───── payments ─────
  app.post('/api/checkout/:provider', requireUser, async (req, res) => {
    const plan = PLANS[clip(req.body?.plan, 20)];
    if (!plan) return void res.status(400).json({ error: 'UNKNOWN_PLAN' });
    const ctx = req.ctx!;
    try {
      if (req.params.provider === 'stripe') {
        if (!stripeConfigured()) return void res.status(503).json({ error: 'STRIPE_NOT_CONFIGURED' });
        const r = await stripeCreateCheckout(plan, ctx.user, siteUrl(req));
        logEvent(ctx, 'checkout_started', { provider: 'stripe', plan: plan.id });
        return void res.json({ url: r.url });
      }
      if (req.params.provider === 'paypal') {
        if (!paypalConfigured()) return void res.status(503).json({ error: 'PAYPAL_NOT_CONFIGURED' });
        const r = await paypalCreateOrder(plan, ctx.user, siteUrl(req));
        logEvent(ctx, 'checkout_started', { provider: 'paypal', plan: plan.id });
        return void res.json({ url: r.url });
      }
      res.status(404).json({ error: 'UNKNOWN_PROVIDER' });
    } catch (err: any) {
      await store.insert('errors', { user_id: ctx.user.id, email: ctx.user.email, message: `Checkout failed (${req.params.provider}): ${clip(err?.message, 500)}`, url: req.originalUrl }).catch(() => undefined);
      res.status(502).json({ error: 'CHECKOUT_FAILED', detail: clip(err?.message, 200) });
    }
  });

  app.get('/api/paypal/return', async (req, res) => {
    const orderId = clip(req.query.token, 64);
    if (!orderId || !paypalConfigured()) return void res.redirect('/#pricing');
    try {
      const cap = await paypalCapture(orderId);
      const [userId, planId] = cap.customId.split(':');
      const plan = PLANS[planId];
      if (cap.status !== 'COMPLETED' || !plan || !userId) throw new Error(`order ${orderId} status ${cap.status}`);
      if (Math.round(Number(cap.amountValue) * 100) !== plan.amountCents) throw new Error(`order ${orderId} amount ${cap.amountValue} does not match ${plan.id}`);
      const profile = (await store.select<any>('profiles', { eq: { id: userId }, limit: 1 }))[0];
      const r = await store.recordPurchase({
        user_id: userId, email: profile?.email ?? cap.payerEmail, provider: 'paypal', provider_ref: orderId,
        provider_payment: cap.captureId, plan: plan.id, credits: plan.credits, amount_cents: plan.amountCents,
        currency: cap.currency.toLowerCase() || 'usd', status: 'paid',
      });
      if (r.inserted) logEvent({ user: { id: userId, email: profile?.email ?? '' } } as Ctx, 'purchase', { provider: 'paypal', plan: plan.id });
      res.redirect('/app/?paid=paypal');
    } catch (err: any) {
      console.error('[paypal return]', err);
      await store.insert('errors', { message: `PayPal capture failed: ${clip(err?.message, 500)}`, url: '/api/paypal/return' }).catch(() => undefined);
      res.redirect('/?payment=failed#pricing');
    }
  });

  // ───── reviews (public list, moderated) ─────
  app.get('/api/reviews', async (_req, res) => {
    const rows = await store.select<any>('reviews', { eq: { status: 'approved' }, limit: 200 });
    rows.sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
    res.json(rows.map(r => ({ id: r.id, name: r.name, role: r.role, rating: r.rating, body: r.body, created_at: r.created_at, featured: !!r.featured, admin_reply: r.admin_reply, admin_reaction: r.admin_reaction })));
  });

  app.post('/api/reviews', async (req, res) => {
    if (!postLimit(`rv:${req.ip}`)) return void res.status(429).json({ error: 'TOO_MANY' });
    const ctx = await resolveUser(req, res).catch(() => null);
    const body = clip(req.body?.body, 3000).trim();
    const name = clip(req.body?.name, 120).trim() || ctx?.profile?.name || '';
    const rating = Math.min(5, Math.max(1, Math.trunc(Number(req.body?.rating) || 5)));
    if (body.length < 5 || !name) return void res.status(400).json({ error: 'REVIEW_INCOMPLETE' });
    await store.insert('reviews', { user_id: ctx?.user.id ?? null, email: ctx?.user.email ?? '', name, role: clip(req.body?.role, 120), rating, body, status: 'pending' });
    res.json({ ok: true, pending: true });
  });

  // ───── messages / comments (site contact + in-app feedback) ─────
  app.post('/api/messages', async (req, res) => {
    if (!postLimit(`ms:${req.ip}`)) return void res.status(429).json({ error: 'TOO_MANY' });
    const ctx = await resolveUser(req, res).catch(() => null);
    const body = clip(req.body?.body, 5000).trim();
    const email = (clip(req.body?.email, 200).trim().toLowerCase() || ctx?.user.email || '');
    if (body.length < 2) return void res.status(400).json({ error: 'MESSAGE_EMPTY' });
    if (email && !isEmail(email)) return void res.status(400).json({ error: 'BAD_EMAIL' });
    await store.insert('messages', {
      user_id: ctx?.user.id ?? null, email, name: clip(req.body?.name, 120) || ctx?.profile?.name || '',
      topic: clip(req.body?.topic, 80), body, source: req.body?.source === 'app' ? 'app' : 'site', status: 'new',
    });
    res.json({ ok: true });
  });

  // ───── problem reports (errors from the app and the site) ─────
  app.post('/api/errors', async (req, res) => {
    if (!errorLimit(`er:${req.ip}`)) return void res.json({ ok: true });
    const ctx = await resolveUser(req, res).catch(() => null);
    const message = clip(req.body?.message, 1000).trim();
    if (!message) return void res.json({ ok: true });
    await store.insert('errors', {
      user_id: ctx?.user.id ?? null, email: ctx?.user.email ?? '', message,
      stack: clip(req.body?.stack, 6000), url: clip(req.body?.url, 500),
      user_agent: clip(req.get('user-agent'), 300), app_version: clip(req.body?.version, 40),
    }).catch(() => undefined);
    res.json({ ok: true });
  });

  // ───── AI (server key; logged-in users only) ─────
  app.post('/api/gemini', requireUser, async (req, res) => {
    const apiKey = env('GEMINI_API_KEY');
    if (!apiKey) return void res.status(503).json({ error: 'GEMINI_API_KEY_NOT_CONFIGURED' });
    if (!postLimit(`ai:${req.ctx!.user.id}`)) return void res.status(429).json({ error: 'TOO_MANY' });
    const prompt = clip(req.body?.prompt, 20000).trim();
    const context = clip(req.body?.context, 200000).trim();
    if (!prompt) return void res.status(400).json({ error: 'PROMPT_REQUIRED' });
    try {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey });
      const r = await ai.models.generateContent({ model: env('GEMINI_MODEL') || 'gemini-3.5-flash-lite', contents: context ? `${context}\n\nUser request:\n${prompt}` : prompt });
      const text = r.text?.trim() ?? '';
      if (!text) return void res.status(502).json({ error: 'EMPTY_RESPONSE' });
      logEvent(req.ctx, 'ai_used');
      res.json({ text });
    } catch (err: any) {
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: clip(err?.message, 300) });
    }
  });

  // ───── admin API ─────
  app.use('/api/admin', requireAdmin, adminRouter({
    store, version, siteEnv,
    config: () => ({
      store: store.kind,
      stripe: stripeMode(), stripeWebhook: stripeWebhookConfigured(),
      paypal: paypalMode(),
      gemini: !!env('GEMINI_API_KEY'),
      siteUrl: env('SITE_URL'),
      adminEmails: adminEmails(),
    }),
  }));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

  // ───── pages ─────
  const page = (status: number, title: string, body: string, link = '/', linkText = 'Home · לדף הבית') =>
    `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font-family:system-ui,sans-serif;background:#f8f3e9;color:#2a1d12;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="text-align:center;max-width:460px;padding:24px"><h1 style="font-size:26px">${title}</h1><p style="line-height:1.6">${body}</p>
<a href="${link}" style="display:inline-block;margin-top:12px;padding:10px 20px;background:#5A3414;color:#fff;border-radius:10px;text-decoration:none">${linkText}</a></div></body></html>`;

  // The app: logged-in only. index.html is sent with a marker so the app
  // knows it runs on the web site (accounts, credits, watermark).
  const appIndex = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await resolveUser(req, res);
      if (!ctx) return void res.redirect('/?login=1&next=' + encodeURIComponent('/app/'));
      if (ctx.profile?.banned && !ctx.isAdmin) {
        return void res.status(403).send(page(403, 'החשבון מושעה · Account suspended', 'Please contact us. · אנא צרו קשר.'));
      }
      if (opts.viteMiddleware) return next();
      const file = path.join(distDir, 'index.html');
      if (!fs.existsSync(file)) return void res.status(503).send(page(503, 'The app is not built yet', 'Run npm run build:web.'));
      const html = fs.readFileSync(file, 'utf8').replace('<head>', `<head>\n<meta name="th-web" content="1">\n<meta name="th-env" content="${siteEnv()}">\n<meta name="th-version" content="${version}">`);
      res.setHeader('Cache-Control', 'no-store');
      res.type('html').send(html);
    } catch (e) { next(e); }
  };
  app.get('/app', (req, res, next) => (req.path === '/app' ? res.redirect(301, '/app/') : next()));
  app.get(['/app/', '/app/index.html'], appIndex);
  if (opts.viteMiddleware) app.use('/app', opts.viteMiddleware);
  else app.use('/app', express.static(distDir, { index: false, maxAge: '1h' }));

  // Admin dashboard: the page itself is admins-only too.
  app.get(['/admin', '/admin/', '/admin/index.html'], async (req, res, next) => {
    try {
      const ctx = await resolveUser(req, res);
      if (!ctx) return void res.redirect('/?login=1&next=' + encodeURIComponent('/admin'));
      if (!ctx.isAdmin) return void res.status(403).send(page(403, 'Admins only · למנהלים בלבד', `You are logged in as ${ctx.user.email.replace(/[<>&"]/g, '')}, which is not an admin account.`));
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(siteDir, 'admin', 'index.html'));
    } catch (e) { next(e); }
  });

  app.use(express.static(siteDir, { index: 'index.html', extensions: ['html'], maxAge: '10m' }));
  app.use((_req, res) => res.status(404).send(page(404, 'הדף לא נמצא · Page not found', '')));

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
    console.error('[server error]', req.method, req.originalUrl, err);
    store.insert('errors', { message: `Server: ${clip(err?.message, 900)}`, stack: clip(err?.stack, 6000), url: clip(req.originalUrl, 500) }).catch(() => undefined);
    if (req.originalUrl.startsWith('/api/')) res.status(500).json({ error: 'SERVER_ERROR' });
    else res.status(500).send(page(500, 'שגיאה בשרת · Server error', 'Please try again in a minute.'));
  });

  return app;
}
