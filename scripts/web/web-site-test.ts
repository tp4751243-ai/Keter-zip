/**
 * End-to-end test of the web site's server (accounts, credits, watermark
 * decisions, payments webhook, reviews, messages, problems, admin, security)
 * against the local store. Run: npx tsx scripts/web/web-site-test.ts
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import { createApp } from '../../server/app.ts';
import { LocalStore, SupabaseStore, createStore } from '../../server/store.ts';
import { stripeVerifySignature } from '../../server/billing.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'th-web-'));
process.env.ADMIN_EMAILS = 'owner@example.com';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_123';
process.env.SITE_ENV = 'test';
const store = new LocalStore(path.join(dir, 'db.json'));
const app = createApp({ store, rootDir: path.resolve('.'), version: 'test' });
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

let failures = 0;
const ok = (cond: unknown, label: string) => {
  if (cond) console.log('  ✓ ' + label);
  else { failures++; console.log('  ✗ ' + label); }
};

class Client {
  cookies = new Map<string, string>();
  async req(method: string, p: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + p, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';');
      const i = kv.indexOf('=');
      const v = kv.slice(i + 1);
      if (v) this.cookies.set(kv.slice(0, i), v); else this.cookies.delete(kv.slice(0, i));
    }
    let data: any = null;
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, location: res.headers.get('location') };
  }
  get = (p: string) => this.req('GET', p);
  post = (p: string, b: unknown = {}) => this.req('POST', p, b);
  patch = (p: string, b: unknown) => this.req('PATCH', p, b);
  del = (p: string) => this.req('DELETE', p, {});
}

async function main() {
  const anon = new Client();
  const user = new Client();
  const owner = new Client();

  console.log('pages and guards');
  ok((await anon.get('/api/health')).data.ok, 'health answers');
  const cfg = (await anon.get('/api/config')).data;
  ok(cfg.tzurat && cfg.plans.length === 2 && cfg.payments.stripe === false, 'config lists the plans; Stripe is off without keys');
  ok((await anon.get('/')).status === 200, 'landing page is public');
  ok((await anon.get('/app/')).location?.startsWith('/?login=1'), '/app/ sends a visitor to log in');
  ok((await anon.get('/admin')).location?.startsWith('/?login=1'), '/admin sends a visitor to log in');
  ok((await anon.get('/api/me')).status === 401, '/api/me needs a login');
  ok((await anon.get('/api/admin/overview')).status === 401, 'admin API needs a login');

  console.log('search engines');
  {
    const get = (p: string, host?: string) => fetch(base + p, { redirect: 'manual', headers: host ? { host } : {} });
    // Test site: nothing is indexed.
    let r = await get('/');
    ok(r.headers.get('x-robots-tag')?.includes('noindex'), 'test site: every page says noindex');
    ok((await get('/robots.txt').then(x => x.text())).includes('Disallow: /'), 'test site: robots.txt blocks everything');
    // Live site.
    const saved = { SITE_ENV: process.env.SITE_ENV, SITE_URL: process.env.SITE_URL, GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION };
    Object.assign(process.env, { SITE_ENV: 'live', SITE_URL: 'https://www.tzurathadaf.com', GOOGLE_SITE_VERIFICATION: 'g-code-123' });
    r = await get('/');
    const en = await r.text();
    ok(!r.headers.get('x-robots-tag'), 'live site: the landing page can be indexed');
    ok((await get('/app/')).headers.get('x-robots-tag')?.includes('noindex') && (await get('/api/health')).headers.get('x-robots-tag')?.includes('noindex'), 'live site: the app and the API stay out of search');
    const robots = await get('/robots.txt').then(x => x.text());
    ok(robots.includes('Allow: /') && robots.includes('Disallow: /app/') && robots.includes('Sitemap: https://www.tzurathadaf.com/sitemap.xml'), 'live robots.txt allows the site, hides the app, names the sitemap');
    const sm = await get('/sitemap.xml').then(x => x.text());
    ok(sm.includes('<loc>https://www.tzurathadaf.com/</loc>') && sm.includes('?lang=he') && sm.includes('hreflang="he"'), 'sitemap lists the English and Hebrew pages with hreflang');
    ok(en.includes('<link rel="canonical" href="https://www.tzurathadaf.com/" />') && en.includes('hreflang="he" href="https://www.tzurathadaf.com/?lang=he"'), 'English page: canonical and language alternates');
    ok(en.includes('og:image" content="https://www.tzurathadaf.com/og-image.png"') && en.includes('google-site-verification" content="g-code-123"'), 'link preview image and Google verification tag');
    const ld = JSON.parse(en.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    const types = ld['@graph'].map((g: any) => g['@type']);
    ok(['Organization', 'WebSite', 'SoftwareApplication', 'FAQPage'].every(t => types.includes(t)), 'structured data: organisation, site, product with prices, FAQ');
    ok(ld['@graph'].find((g: any) => g['@type'] === 'Organization').alternateName.includes('Tzuras HaDaf'), 'structured data lists other spellings of the name');
    const heRes = await get('/?lang=he');
    const he = await heRes.text();
    ok(he.includes('<html lang="he" dir="rtl">') && he.includes('אתם יכולים לעמד ספר') && he.includes('<link rel="canonical" href="https://www.tzurathadaf.com/?lang=he" />'), 'Hebrew page is sent in Hebrew, with its own canonical address');
    ok(he.includes('window.TH_I18N_EN') && heRes.headers.get('content-language') === 'he', 'Hebrew page carries the English text for switching back');
    const loc = await new Promise<string>((resolve, reject) => {
      http.get(base + '/pricing?x=1', { headers: { host: 'tzurathadaf.com' } }, res => { res.resume(); resolve(String(res.headers.location || '')); }).on('error', reject);
    });
    ok(loc === 'https://www.tzurathadaf.com/pricing?x=1', 'the bare domain redirects to www');
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }

  console.log('sign up and log in');
  ok((await user.post('/api/auth/signup', { email: 'bad', password: 'longenough' })).data.error === 'BAD_EMAIL', 'rejects a bad email');
  ok((await user.post('/api/auth/signup', { email: 'reader@example.com', password: 'short' })).data.error === 'PASSWORD_TOO_SHORT', 'rejects a short password');
  const su = await user.post('/api/auth/signup', { email: 'Reader@Example.com', password: 'correct horse', name: 'Reb Reader' });
  ok(su.status === 200 && su.data.loggedIn, 'signs up and is logged in');
  ok((await new Client().post('/api/auth/signup', { email: 'reader@example.com', password: 'whatever12' })).status === 409, 'the same email cannot sign up twice');
  let me = (await user.get('/api/me')).data;
  ok(me.email === 'reader@example.com' && me.credits === 0 && me.plan === 'free' && !me.isAdmin, 'new account: free, 0 credits, not admin');
  ok((await new Client().post('/api/auth/login', { email: 'reader@example.com', password: 'wrong' })).status === 401, 'wrong password refused');
  const app1 = await user.get('/app/');
  ok(app1.status === 200 || app1.status === 503, '/app/ opens for a logged-in user');
  if (app1.status === 200) ok(String(app1.data).includes('name="th-web"'), 'the app page carries the web-site marker');
  ok((await user.get('/admin')).status === 403, 'a normal user cannot open /admin');
  ok((await user.get('/api/admin/overview')).status === 403, 'a normal user cannot use the admin API');
  ok((await owner.post('/api/auth/signup', { email: 'owner@example.com', password: 'owner password' })).data.loggedIn, 'owner signs up');
  ok((await owner.get('/api/me')).data.isAdmin, 'ADMIN_EMAILS makes the owner an admin');

  console.log('security');
  ok((await user.req('POST', '/api/books/unlock', 'bookName=x', { 'Content-Type': 'application/x-www-form-urlencoded' })).status === 415, 'form posts are refused (request forgery guard)');
  const lo = new Client();
  await lo.post('/api/auth/login', { email: 'reader@example.com', password: 'correct horse' });
  await lo.post('/api/auth/logout');
  ok((await lo.get('/api/me')).status === 401, 'log out ends the session');

  console.log('free export → watermark; credits → clean');
  let a = (await user.post('/api/export/authorize', { bookName: 'חידושי תורה', format: 'pdf', pages: 120, words: 40000 })).data;
  ok(a.watermark === true && a.unlocked === false, 'a free book exports with the watermark');
  ok((await user.post('/api/export/authorize', { bookName: 'חידושי תורה', format: 'keter' })).data.watermark === false, 'the .keter project file is never watermarked');
  ok((await user.post('/api/books/unlock', { bookName: 'חידושי תורה' })).status === 402, 'unlocking without credits is refused');
  const uid = me.id;
  ok((await owner.patch(`/api/admin/users/${uid}`, { creditsDelta: 2, reason: 'test' })).data.credits === 2, 'admin adds 2 credits');
  ok((await owner.patch(`/api/admin/users/${uid}`, { creditsDelta: -5 })).status === 400, 'credits cannot go below zero');
  const un = (await user.post('/api/books/unlock', { bookName: 'חידושי תורה', pages: 120 })).data;
  ok(un.ok && !un.already && un.credits === 1, 'unlocking a book spends one credit');
  ok((await user.post('/api/books/unlock', { bookName: 'חידושי  תורה' })).data.already === true, 'unlocking the same book again is free (same name, spacing ignored)');
  a = (await user.post('/api/export/authorize', { bookName: 'חִידּוּשֵׁי תּוֹרָה', format: 'docx' })).data;
  ok(a.watermark === false && a.unlocked, 'the unlocked book exports clean (nikud in the name ignored)');
  ok((await user.post('/api/export/authorize', { bookName: 'ספר אחר', format: 'pdf' })).data.watermark === true, 'a different book is still watermarked');
  me = (await user.get('/api/me')).data;
  ok(me.credits === 1 && me.unlockedBooks.length === 1 && me.plan === 'paid', '/api/me shows the credits and the unlocked book');

  console.log('Stripe webhook');
  const evt = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid', amount_total: 49900, currency: 'usd', payment_intent: 'pi_1', metadata: { plan: 'bundle', user_id: uid }, customer_details: { email: 'reader@example.com' } } } });
  const t = Math.floor(Date.now() / 1000);
  const sig = `t=${t},v1=${crypto.createHmac('sha256', 'whsec_test_123').update(`${t}.${evt}`).digest('hex')}`;
  ok((await anon.req('POST', '/api/webhooks/stripe', evt, { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=00' })).status === 400, 'a webhook with a bad signature is refused');
  ok((await anon.req('POST', '/api/webhooks/stripe', evt, { 'Content-Type': 'application/json', 'stripe-signature': sig })).status === 200, 'a signed webhook is accepted');
  await anon.req('POST', '/api/webhooks/stripe', evt, { 'Content-Type': 'application/json', 'stripe-signature': sig });
  ok((await user.get('/api/me')).data.credits === 6, 'the bundle adds 5 credits, once (a repeated webhook adds nothing)');
  const cheap = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_2', payment_status: 'paid', amount_total: 100, metadata: { plan: 'bundle', user_id: uid } } } });
  const sig2 = `t=${t},v1=${crypto.createHmac('sha256', 'whsec_test_123').update(`${t}.${cheap}`).digest('hex')}`;
  await anon.req('POST', '/api/webhooks/stripe', cheap, { 'Content-Type': 'application/json', 'stripe-signature': sig2 });
  ok((await user.get('/api/me')).data.credits === 6, 'a payment whose amount does not match the plan adds no credits');
  ok(!stripeVerifySignature(Buffer.from(evt), `t=${t - 1000},v1=x`), 'old signatures are refused');
  const refund = JSON.stringify({ type: 'charge.refunded', data: { object: { payment_intent: 'pi_1' } } });
  const sig3 = `t=${t},v1=${crypto.createHmac('sha256', 'whsec_test_123').update(`${t}.${refund}`).digest('hex')}`;
  await anon.req('POST', '/api/webhooks/stripe', refund, { 'Content-Type': 'application/json', 'stripe-signature': sig3 });
  ok((await user.get('/api/me')).data.credits === 1, 'a Stripe refund takes the 5 credits back');
  ok((await user.post('/api/checkout/stripe', { plan: 'single' })).status === 503, 'checkout says Stripe is not set up (no keys)');
  ok((await user.post('/api/checkout/stripe', { plan: 'free-lunch' })).status === 400, 'unknown plans are refused');

  console.log('reviews, messages, problems');
  ok((await anon.post('/api/reviews', { name: 'Rav A', rating: 5, body: 'Wonderful program <script>x</script>' })).data.pending, 'a visitor sends a review (waits for approval)');
  ok((await anon.get('/api/reviews')).data.length === 0, 'unapproved reviews are not public');
  const pend = (await owner.get('/api/admin/reviews?status=pending')).data;
  ok(pend.length === 1, 'admin sees the pending review');
  await owner.patch(`/api/admin/reviews/${pend[0].id}`, { status: 'approved', admin_reply: 'Thank you!', admin_reaction: '🙏', featured: true });
  const pub = (await anon.get('/api/reviews')).data;
  ok(pub.length === 1 && pub[0].admin_reply === 'Thank you!' && pub[0].admin_reaction === '🙏' && pub[0].featured, 'approved review is public with the reply and reaction');
  ok(!('email' in pub[0]), 'public reviews do not show email addresses');
  ok((await user.post('/api/messages', { topic: 'בעיה', body: 'The page 4 overlaps', source: 'app' })).data.ok, 'a user sends feedback from the app');
  ok((await anon.post('/api/messages', { body: 'x', email: 'not-an-email' })).status === 400, 'a message with a bad email is refused');
  const msgs = (await owner.get('/api/admin/messages?status=new')).data;
  ok(msgs.length === 1 && msgs[0].email === 'reader@example.com' && msgs[0].source === 'app', 'admin sees the message with the sender');
  await owner.patch(`/api/admin/messages/${msgs[0].id}`, { status: 'answered', admin_reply: 'Fixed' });
  ok((await owner.get('/api/admin/messages?status=new')).data.length === 0, 'answered messages leave the new list');
  await user.post('/api/errors', { message: 'App: TypeError: x is undefined', stack: 'at y', url: '/app/', version: '1' });
  await user.post('/api/errors', { message: 'App: TypeError: x is undefined' });
  const errs = (await owner.get('/api/admin/errors?resolved=false&q=x%20is%20undefined')).data;
  ok(errs.length === 2, 'problem reports reach the admin');
  ok((await owner.post('/api/admin/errors/resolve-group', { message: 'App: TypeError: x is undefined' })).data.resolved === 2, 'resolving a group resolves every report in it');

  console.log('admin');
  const ov = (await owner.get('/api/admin/overview?days=30')).data;
  ok(ov.users.total === 2 && ov.billing.revenueTotal === 0 && ov.billing.refunded === 1, 'overview counts users and the refund');
  ok(ov.usage.exportsPeriod >= 4 && ov.usage.watermarkedPeriod >= 2 && ov.series.length === 30, 'overview counts exports and has a 30-day series');
  ok((await owner.get('/api/admin/users?q=reader')).data.length === 1, 'user search works');
  const det = (await owner.get(`/api/admin/users/${uid}`)).data;
  ok(det.unlocks.length === 1 && det.purchases.length === 1 && det.exports.length >= 4, 'user details: unlocks, purchases, exports');
  const man = (await owner.post('/api/admin/purchases/manual', { userId: uid, credits: 3, amountCents: 30000 })).data;
  ok(man.credits === 4, 'admin records an outside payment (+3 credits)');
  const csv = await owner.get('/api/admin/csv/purchases');
  ok(typeof csv.data === 'string' && csv.data.includes('provider_ref'), 'CSV download works');
  ok((await owner.get('/api/admin/health')).data.database.ok, 'health shows the database');
  ok((await owner.patch(`/api/admin/users/${uid}`, { banned: true })).data.ok, 'admin suspends the user');
  ok((await user.get('/api/me')).status === 403, 'a suspended user is locked out');
  ok((await new Client().post('/api/auth/login', { email: 'reader@example.com', password: 'correct horse' })).status === 403, 'a suspended user cannot log in');
  await owner.patch(`/api/admin/users/${uid}`, { banned: false });
  ok((await user.get('/api/me')).status === 200, 'lifting the suspension lets them back in');

  console.log('password reset');
  await anon.post('/api/auth/forgot', { email: 'reader@example.com' });
  const tok = new URL(store.lastMailLink.replace('#', '?')).searchParams.get('access_token');
  ok(!!tok && store.lastMailLink.includes('/reset/'), 'a reset link is made');
  ok((await anon.post('/api/auth/reset', { access_token: tok, password: 'brand new pass' })).data.ok, 'the new password is saved');
  ok((await new Client().post('/api/auth/login', { email: 'reader@example.com', password: 'brand new pass' })).status === 200, 'log in with the new password');

  console.log('rate limit');
  const spam = new Client();
  let limited = false;
  for (let i = 0; i < 25; i++) if ((await spam.post('/api/auth/login', { email: 'x@y.z', password: 'nopenope' })).status === 429) limited = true;
  ok(limited, 'too many log-in attempts are slowed down');

  console.log('Supabase keys (new sb_ keys and older JWT keys)');
  const realFetch = globalThis.fetch;
  const seen: { url: string; h: Record<string, string> }[] = [];
  globalThis.fetch = (async (url: any, init: any = {}) => {
    seen.push({ url: String(url), h: init.headers || {} });
    const body = String(url).includes('/auth/v1/token') ? { access_token: 'user.jwt.token', refresh_token: 'r', user: { id: 'u1', email: 'a@b.co' } } : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    const sbNew = new SupabaseStore('https://x.supabase.co/', 'sb_publishable_TEST', 'sb_secret_TEST');
    await sbNew.select('profiles', { limit: 1 });
    await sbNew.signIn('a@b.co', 'pw').catch(() => null);
    await sbNew.verify('user.jwt.token').catch(() => null);
    const restCall = seen.find(c => c.url.includes('/rest/v1/'))!;
    ok(restCall.h.apikey === 'sb_secret_TEST' && !restCall.h.Authorization, 'new secret key: sent as apikey only, never as a Bearer token');
    const login = seen.find(c => c.url.includes('/auth/v1/token'))!;
    ok(login.h.apikey === 'sb_publishable_TEST' && !login.h.Authorization, 'new publishable key: log in sends apikey only');
    const ver = seen.find(c => c.url.endsWith('/auth/v1/user'));
    ok(!!ver && ver.h.Authorization === 'Bearer user.jwt.token' && ver.h.apikey === 'sb_publishable_TEST', 'a logged-in person\'s own token still goes as Bearer');
    seen.length = 0;
    const sbOld = new SupabaseStore('https://x.supabase.co', 'eyJ.anon.x', 'eyJ.service.x');
    await sbOld.select('profiles', { limit: 1 });
    ok(seen[0].h.apikey === 'eyJ.service.x' && seen[0].h.Authorization === 'Bearer eyJ.service.x', 'older JWT keys: apikey and Bearer, as before');
    const env = { ...process.env };
    Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_A', SUPABASE_SECRET_KEY: 'sb_secret_B' });
    ok(createStore().kind === 'supabase', 'SUPABASE_PUBLISHABLE_KEY + SUPABASE_SECRET_KEY are read');
    Object.assign(process.env, { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_B', SUPABASE_SECRET_KEY: 'sb_publishable_A' });
    let swapped = '';
    try { createStore(); } catch (e) { swapped = String((e as Error).message); }
    ok(/swapped/.test(swapped), 'swapped keys give a clear error');
    for (const k of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  } finally {
    globalThis.fetch = realFetch;
  }

  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASS');
  process.exit(failures ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
