/**
 * Admin API (mounted at /api/admin behind the admin check in app.ts):
 * usage, billing, users and credits, reviews, messages, problem reports,
 * and the site's configuration health.
 */
import express from 'express';
import os from 'node:os';
import type { Store } from './store.ts';
import { PLANS } from './billing.ts';

interface Deps {
  store: Store;
  version: string;
  siteEnv: () => string;
  config: () => Record<string, unknown>;
}

const DAY = 86_400_000;
const dayKey = (iso: string) => String(iso).slice(0, 10);
const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);
const startedAt = Date.now();

function csv(rows: any[]) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const cell = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    // a leading = + - @ would run as a formula in Excel
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n');
}

export function adminRouter({ store, version, siteEnv, config }: Deps) {
  const r = express.Router();
  const wrap = (fn: (req: express.Request, res: express.Response) => Promise<unknown>) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) => { fn(req, res).catch(next); };

  const list = (table: string, searchCols: string[] = []) => wrap(async (req, res) => {
    const q = clip(req.query.q, 100).trim();
    const eq: Record<string, string | boolean> = {};
    for (const k of ['status', 'provider', 'kind', 'format', 'source', 'user_id']) {
      if (typeof req.query[k] === 'string' && req.query[k]) eq[k] = String(req.query[k]);
    }
    if (req.query.resolved === 'true' || req.query.resolved === 'false') eq.resolved = req.query.resolved === 'true';
    const rows = await store.select(table, {
      eq,
      search: q && searchCols.length ? { q, cols: searchCols } : undefined,
      limit: Math.min(Number(req.query.limit) || 200, 2000),
      offset: Number(req.query.offset) || 0,
    });
    res.json(rows);
  });

  // ───── overview ─────
  r.get('/overview', wrap(async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 7), 365);
    const since = new Date(Date.now() - days * DAY).toISOString();
    const [profiles, purchases, exportsAll, events, errors, messages, reviews, unlocks] = await Promise.all([
      store.select<any>('profiles', { limit: 10000 }),
      store.select<any>('purchases', { limit: 10000 }),
      store.select<any>('exports', { since, limit: 10000 }),
      store.select<any>('events', { since, limit: 10000 }),
      store.select<any>('errors', { limit: 2000 }),
      store.select<any>('messages', { limit: 2000 }),
      store.select<any>('reviews', { limit: 2000 }),
      store.select<any>('unlocks', { limit: 10000 }),
    ]);
    const now = Date.now();
    const within = (iso: string | null | undefined, d: number) => !!iso && now - Date.parse(iso) < d * DAY;
    const paid = purchases.filter(p => p.status === 'paid' || p.status === 'manual');
    const revenue = (rows: any[]) => rows.reduce((s, p) => s + (p.provider === 'admin' ? 0 : Number(p.amount_cents) || 0), 0);

    // daily series, oldest first
    const series: Record<string, { day: string; signups: number; revenue: number; exports: number; watermarked: number; errors: number; active: number }> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = dayKey(new Date(now - i * DAY).toISOString());
      series[d] = { day: d, signups: 0, revenue: 0, exports: 0, watermarked: 0, errors: 0, active: 0 };
    }
    for (const p of profiles) if (series[dayKey(p.created_at)]) series[dayKey(p.created_at)].signups++;
    for (const p of paid) if (series[dayKey(p.created_at)] && p.provider !== 'admin') series[dayKey(p.created_at)].revenue += Number(p.amount_cents) || 0;
    for (const e of exportsAll) if (series[dayKey(e.created_at)]) { series[dayKey(e.created_at)].exports++; if (e.watermarked) series[dayKey(e.created_at)].watermarked++; }
    for (const e of errors) if (series[dayKey(e.created_at)]) series[dayKey(e.created_at)].errors++;
    const activeByDay = new Map<string, Set<string>>();
    for (const e of events) if (e.user_id && series[dayKey(e.created_at)]) {
      const k = dayKey(e.created_at);
      if (!activeByDay.has(k)) activeByDay.set(k, new Set());
      activeByDay.get(k)!.add(e.user_id);
    }
    for (const [k, s] of activeByDay) series[k].active = s.size;

    const eventCounts: Record<string, number> = {};
    for (const e of events) eventCounts[e.kind] = (eventCounts[e.kind] ?? 0) + 1;
    const formatCounts: Record<string, number> = {};
    for (const e of exportsAll) formatCounts[e.format] = (formatCounts[e.format] ?? 0) + 1;
    const byPlan: Record<string, { count: number; revenue: number }> = {};
    for (const p of paid) {
      byPlan[p.plan] ??= { count: 0, revenue: 0 };
      byPlan[p.plan].count++;
      byPlan[p.plan].revenue += p.provider === 'admin' ? 0 : Number(p.amount_cents) || 0;
    }
    const byProvider: Record<string, number> = {};
    for (const p of paid) byProvider[p.provider] = (byProvider[p.provider] ?? 0) + (p.provider === 'admin' ? 0 : Number(p.amount_cents) || 0);

    res.json({
      days,
      users: {
        total: profiles.length,
        new7: profiles.filter(p => within(p.created_at, 7)).length,
        newPeriod: profiles.filter(p => within(p.created_at, days)).length,
        active1: profiles.filter(p => within(p.last_seen_at, 1)).length,
        active7: profiles.filter(p => within(p.last_seen_at, 7)).length,
        active30: profiles.filter(p => within(p.last_seen_at, 30)).length,
        paying: new Set(paid.filter(p => p.provider !== 'admin').map(p => p.user_id)).size,
        banned: profiles.filter(p => p.banned).length,
        admins: profiles.filter(p => p.is_admin).length,
      },
      billing: {
        revenueTotal: revenue(paid),
        revenuePeriod: revenue(paid.filter(p => within(p.created_at, days))),
        revenue7: revenue(paid.filter(p => within(p.created_at, 7))),
        purchases: paid.length,
        refunded: purchases.filter(p => p.status === 'refunded').length,
        refundedAmount: purchases.filter(p => p.status === 'refunded').reduce((s, p) => s + (Number(p.amount_cents) || 0), 0),
        creditsSold: paid.reduce((s, p) => s + (Number(p.credits) || 0), 0),
        creditsOutstanding: profiles.reduce((s, p) => s + (Number(p.credits) || 0), 0),
        booksUnlocked: unlocks.length,
        byPlan, byProvider,
        averageOrder: paid.filter(p => p.provider !== 'admin').length ? Math.round(revenue(paid) / paid.filter(p => p.provider !== 'admin').length) : 0,
      },
      usage: {
        exportsPeriod: exportsAll.length,
        watermarkedPeriod: exportsAll.filter(e => e.watermarked).length,
        cleanPeriod: exportsAll.filter(e => !e.watermarked).length,
        pagesExported: exportsAll.reduce((s, e) => s + (Number(e.pages) || 0), 0),
        eventCounts, formatCounts,
        conversion: profiles.length ? Math.round((new Set(paid.filter(p => p.provider !== 'admin').map(p => p.user_id)).size / profiles.length) * 1000) / 10 : 0,
      },
      inbox: {
        messagesNew: messages.filter(m => m.status === 'new').length,
        reviewsPending: reviews.filter(v => v.status === 'pending').length,
        reviewsApproved: reviews.filter(v => v.status === 'approved').length,
        averageRating: reviews.filter(v => v.status === 'approved').length
          ? Math.round((reviews.filter(v => v.status === 'approved').reduce((s, v) => s + v.rating, 0) / reviews.filter(v => v.status === 'approved').length) * 10) / 10
          : 0,
        errorsOpen: errors.filter(e => !e.resolved).length,
        errors24h: errors.filter(e => within(e.created_at, 1)).length,
      },
      series: Object.values(series),
      recent: events.slice(0, 25).map(e => ({ kind: e.kind, email: e.email, detail: e.detail, created_at: e.created_at })),
      topBooks: Object.values(exportsAll.reduce((acc: Record<string, any>, e) => {
        const k = `${e.user_id}:${e.book_key}`;
        acc[k] ??= { book_name: e.book_name, email: e.email, exports: 0, pages: e.pages, watermarked: 0 };
        acc[k].exports++;
        if (e.watermarked) acc[k].watermarked++;
        return acc;
      }, {})).sort((a: any, b: any) => b.exports - a.exports).slice(0, 10),
    });
  }));

  // ───── users ─────
  r.get('/users', list('profiles', ['email', 'name']));

  r.get('/users/:id', wrap(async (req, res) => {
    const id = req.params.id;
    const [profile] = await store.select<any>('profiles', { eq: { id }, limit: 1 });
    if (!profile) return void res.status(404).json({ error: 'NOT_FOUND' });
    const [purchases, unlocks, exportsRows, events, messages, reviews, errors] = await Promise.all([
      store.select('purchases', { eq: { user_id: id }, limit: 500 }),
      store.select('unlocks', { eq: { user_id: id }, limit: 500 }),
      store.select('exports', { eq: { user_id: id }, limit: 200 }),
      store.select('events', { eq: { user_id: id }, limit: 200 }),
      store.select('messages', { eq: { user_id: id }, limit: 200 }),
      store.select('reviews', { eq: { user_id: id }, limit: 200 }),
      store.select('errors', { eq: { user_id: id }, limit: 200 }),
    ]);
    res.json({ profile, purchases, unlocks, exports: exportsRows, events, messages, reviews, errors });
  }));

  r.patch('/users/:id', wrap(async (req, res) => {
    const id = req.params.id;
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.is_admin === 'boolean') patch.is_admin = req.body.is_admin;
    if (typeof req.body?.banned === 'boolean') patch.banned = req.body.banned;
    if (typeof req.body?.admin_note === 'string') patch.admin_note = clip(req.body.admin_note, 2000);
    if (typeof req.body?.name === 'string') patch.name = clip(req.body.name, 120);
    if (Object.keys(patch).length) await store.update('profiles', id, patch);
    let credits: number | null | undefined;
    const delta = Math.trunc(Number(req.body?.creditsDelta) || 0);
    if (delta) {
      credits = await store.adjustCredits(id, delta);
      if (credits === null) return void res.status(400).json({ error: 'CREDITS_BELOW_ZERO' });
      await store.insert('events', { user_id: id, email: '', kind: 'credits_adjusted', detail: { delta, by: req.ctx?.user.email, note: clip(req.body?.reason, 300) } });
    }
    res.json({ ok: true, credits });
  }));

  r.delete('/users/:id', wrap(async (req, res) => {
    if (req.params.id === req.ctx?.user.id) return void res.status(400).json({ error: 'CANNOT_DELETE_SELF' });
    await store.deleteAuthUser(req.params.id);
    res.json({ ok: true });
  }));

  // ───── billing ─────
  r.get('/purchases', list('purchases', ['email', 'provider_ref', 'plan']));

  r.post('/purchases/manual', wrap(async (req, res) => {
    const userId = clip(req.body?.userId, 64);
    const credits = Math.trunc(Number(req.body?.credits) || 0);
    const [p] = await store.select<any>('profiles', { eq: { id: userId }, limit: 1 });
    if (!p || credits <= 0) return void res.status(400).json({ error: 'BAD_INPUT' });
    const out = await store.recordPurchase({
      user_id: userId, email: p.email, provider: 'admin', provider_ref: `manual-${Date.now()}`,
      plan: clip(req.body?.plan, 40) || 'manual', credits, amount_cents: Math.max(0, Math.trunc(Number(req.body?.amountCents) || 0)),
      currency: 'usd', status: 'manual',
    });
    res.json({ ok: true, credits: out.credits });
  }));

  r.patch('/purchases/:id', wrap(async (req, res) => {
    const status = clip(req.body?.status, 20);
    if (!['paid', 'refunded', 'manual'].includes(status)) return void res.status(400).json({ error: 'BAD_STATUS' });
    const [row] = await store.select<any>('purchases', { eq: { id: req.params.id }, limit: 1 });
    if (!row) return void res.status(404).json({ error: 'NOT_FOUND' });
    await store.update('purchases', row.id, { status });
    let credits: number | null = null;
    if (status === 'refunded' && row.status !== 'refunded' && req.body?.removeCredits && row.user_id) {
      credits = await store.adjustCredits(row.user_id, -row.credits);
      if (credits === null) {
        // some were already spent: take what is left
        const [p] = await store.select<any>('profiles', { eq: { id: row.user_id }, limit: 1 });
        if (p?.credits) credits = await store.adjustCredits(row.user_id, -p.credits);
      }
    }
    res.json({ ok: true, credits });
  }));

  r.get('/plans', (_req, res) => res.json(Object.values(PLANS)));

  // ───── usage ─────
  r.get('/exports', list('exports', ['email', 'book_name']));
  r.get('/events', list('events', ['email', 'kind']));
  r.get('/unlocks', list('unlocks', ['book_name']));

  // ───── reviews ─────
  r.get('/reviews', list('reviews', ['name', 'email', 'body']));
  r.patch('/reviews/:id', wrap(async (req, res) => {
    const patch: Record<string, unknown> = {};
    if (['pending', 'approved', 'hidden'].includes(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.featured === 'boolean') patch.featured = req.body.featured;
    if (typeof req.body?.admin_reply === 'string') patch.admin_reply = clip(req.body.admin_reply, 2000);
    if (typeof req.body?.admin_reaction === 'string') patch.admin_reaction = clip(req.body.admin_reaction, 16);
    await store.update('reviews', req.params.id, patch);
    res.json({ ok: true });
  }));
  r.delete('/reviews/:id', wrap(async (req, res) => { await store.remove('reviews', req.params.id); res.json({ ok: true }); }));

  // ───── messages / comments ─────
  r.get('/messages', list('messages', ['name', 'email', 'body', 'topic']));
  r.patch('/messages/:id', wrap(async (req, res) => {
    const patch: Record<string, unknown> = {};
    if (['new', 'answered', 'closed'].includes(req.body?.status)) patch.status = req.body.status;
    if (typeof req.body?.admin_reply === 'string') patch.admin_reply = clip(req.body.admin_reply, 5000);
    await store.update('messages', req.params.id, patch);
    res.json({ ok: true });
  }));
  r.delete('/messages/:id', wrap(async (req, res) => { await store.remove('messages', req.params.id); res.json({ ok: true }); }));

  // ───── problems ─────
  r.get('/errors', list('errors', ['message', 'email', 'url']));
  r.patch('/errors/:id', wrap(async (req, res) => {
    await store.update('errors', req.params.id, { resolved: !!req.body?.resolved });
    res.json({ ok: true });
  }));
  r.post('/errors/resolve-group', wrap(async (req, res) => {
    const message = clip(req.body?.message, 1000);
    const rows = await store.select<any>('errors', { eq: { message, resolved: false }, limit: 2000 });
    for (const e of rows) await store.update('errors', e.id, { resolved: true });
    res.json({ ok: true, resolved: rows.length });
  }));
  r.delete('/errors/:id', wrap(async (req, res) => { await store.remove('errors', req.params.id); res.json({ ok: true }); }));

  // ───── health and settings ─────
  r.get('/health', wrap(async (_req, res) => {
    const t0 = Date.now();
    const db = await store.ping().catch(err => { console.error('[health] database:', err.message); return false; });
    const mem = process.memoryUsage();
    res.json({
      version, siteEnv: siteEnv(), node: process.version,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      database: { ok: db, kind: store.kind, latencyMs: Date.now() - t0 },
      memoryMb: Math.round(mem.rss / 1048576), heapMb: Math.round(mem.heapUsed / 1048576),
      load: os.loadavg().map(n => Math.round(n * 100) / 100),
      config: config(),
      plans: Object.values(PLANS),
    });
  }));

  // ───── CSV downloads ─────
  const CSV_TABLES = new Set(['profiles', 'purchases', 'exports', 'events', 'reviews', 'messages', 'errors', 'unlocks']);
  r.get('/csv/:table', wrap(async (req, res) => {
    const t = req.params.table;
    if (!CSV_TABLES.has(t)) return void res.status(404).json({ error: 'NOT_FOUND' });
    const rows = await store.select(t, { limit: 10000 });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tzurat-hadaf-${t}-${dayKey(new Date().toISOString())}.csv"`);
    res.send('\uFEFF' + csv(rows));
  }));

  return r;
}
