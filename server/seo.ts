/**
 * Search engines: robots.txt, sitemap.xml, the landing page with its canonical
 * address, language alternates, link-preview tags and structured data, and the
 * Hebrew landing page (/?lang=he) sent already translated.
 *
 * Only the live site is indexed. The test site, the app, the admin pages and
 * the API answer every request with "X-Robots-Tag: noindex".
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import type { Express, Request, Response, NextFunction } from 'express';

const env = (k: string) => (process.env[k] ?? '').trim();
const LIVE_URL = 'https://www.tzurathadaf.com';

/** How people write the name, spelling mistakes included. */
const ALT_NAMES = ['צורת הדף', 'Tzuras HaDaf', 'Tzurat Hadaf', 'Tzuras Hadaf', 'Tsurat Hadaf', 'Tsuras Hadaf', 'Zurat Hadaf', 'Tzurath Hadaf', 'Tzurat Ha-Daf', 'צורת דף', 'צורות הדף', 'tzurathadaf'];
/** What people search for, in English and Hebrew, including common misspellings. */
const KEYWORDS = ["Tzurat HaDaf", "Tzuras HaDaf", "Tzurat Hadaf", "Tzuras Hadaf", "Tsurat Hadaf", "Tsuras Hadaf", "Zurat Hadaf", "Tzurath Hadaf", "Tzurat Ha-Daf", "Tzurat Ha Daf", "Tzuras Ha Daf", "Tzures Hadaf", "tzurathadaf", "Hebrew typesetting software", "Hebrew typesetting", "Hebrew type setting", "Hebrew typsetting", "sefer typesetting", "seforim typesetting", "sefarim typesetting", "sforim typesetting", "sepher typesetting", "sifrei kodesh typesetting", "sifrei kodesh", "seforim layout", "Jewish book typesetting", "Torah book layout", "Hebrew book layout software", "Hebrew book design", "Gemara layout", "Gemara typesetting", "Gemorah layout", "Gemora layout", "Talmud page layout", "Talmud typesetting", "Vilna Shas layout", "tzuras hadaf Gemara", "daf layout", "Shulchan Aruch layout", "Shulchan Arukh", "Shulhan Aruch", "Shulchan Aruch typesetting", "Shulchan Orech", "Shulchan Oruch", "Mishnah Berurah layout", "Mishna Brura", "Mishnah Brurah", "Mikraot Gedolot", "Mikraos Gedolos", "Mikraot Gedolos", "Mikraos Gedolot", "Chumash layout", "Humash layout", "Mishnah layout", "Mishna typesetting", "Bartenura", "Rashi script", "Rashi font", "Hebrew fonts with nikud", "nikud", "nekudot", "nikkud", "niqqud", "teamim", "taamim", "trop", "cantillation marks", "Hebrew RTL typesetting", "right to left typesetting", "InDesign alternative for Hebrew", "InDesign Hebrew", "Word to sefer", "Word to print-ready PDF", "docx to PDF Hebrew book", "print-ready Hebrew PDF", "sefer printing", "Hebrew book publishing", "self publish sefer", "Yiddish typesetting", "Yiddish book layout", "typesetter", "type setter", "typesetting software", "צורת הדף", "צורת דף", "צורתהדף", "צורות הדף", "צורת הדאף", "צורת־הדף", "עימוד ספרים", "עימוד ספרי קודש", "עימוד ספרי קדש", "עמוד ספרים", "עימוד ספר", "תוכנת עימוד", "תוכנה לעימוד ספרים", "תוכנת עימוד ספרי קודש", "עימוד גמרא", "צורת הדף גמרא", "עימוד ש״ס", "עימוד שולחן ערוך", "עימוד שלחן ערוך", "עימוד משנה ברורה", "עימוד מקראות גדולות", "עימוד חומש", "עימוד משניות", "עימוד ביידיש", "עימוד מוורד", "עימוד בוורד", "מוורד לדפוס", "הכנה לדפוס", "סידור ספר לדפוס", "הוצאה לאור", "הדפסת ספרים", "הדפסת ספרי קודש", "גופנים עבריים", "גופן רש״י", "כתב רש״י", "ניקוד", "נקוד", "טעמים", "טעמי המקרא", "פונטים בעברית", "אינדיזיין בעברית", "חלופה לאינדיזיין"];

export function isIndexable() {
  return (env('SITE_ENV') || 'test') === 'live' && env('SEO_NOINDEX') !== '1';
}

/** The site's public address, without a trailing slash. */
export function canonicalBase(req?: Request) {
  const fromEnv = env('SITE_URL').replace(/\/+$/, '');
  if (fromEnv) return fromEnv;
  if (isIndexable()) return LIVE_URL;
  return req ? `${req.protocol}://${req.get('host')}` : 'http://localhost';
}

const PRIVATE = /^\/(app|admin|api|reset)(\/|$)/;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

type Dict = Record<string, unknown>;

function loadHebrew(siteDir: string): Dict {
  try {
    const ctx: { window: { TH_I18N?: { he?: Dict } } } = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(siteDir, 'js', 'landing-i18n.js'), 'utf8'), ctx, { timeout: 1000 });
    return ctx.window.TH_I18N?.he ?? {};
  } catch (e) {
    console.error('[seo] could not read the Hebrew text:', (e as Error).message);
    return {};
  }
}

/**
 * Put the Hebrew text into the page. Returns the page and the English text it
 * replaced, which the browser needs to switch back to English.
 */
export function translatePage(html: string, he: Dict) {
  const en: Record<string, string> = {};
  // <tag ... data-i18n="key" ...>content</tag> — none of these elements holds a nested element of its own tag.
  html = html.replace(/(<([a-z0-9]+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/gi, (m, open, _tag, key, inner, close) => {
    const v = he[key];
    if (typeof v !== 'string') return m;
    if (!(key in en)) en[key] = inner;
    return open + v + close;
  });
  html = html.replace(/(<img\b[^>]*\bdata-i18n-alt="([^"]+)"[^>]*>)/gi, (m, _tag, key) => {
    const v = he[key];
    if (typeof v !== 'string') return m;
    const alt = esc(strip(v));
    return /\balt="[^"]*"/.test(m) ? m.replace(/\balt="[^"]*"/, `alt="${alt}"`) : m.replace(/<img\b/, `<img alt="${alt}"`);
  });
  html = html.replace(/<span class="brand-name"([^>]*)>Tzurat HaDaf<\/span>/g, '<span class="brand-name"$1>צורת הדף</span>');
  return { html, en };
}

/** The questions and answers on the page, for the FAQ structured data. */
function faqFrom(html: string) {
  const out: { q: string; a: string }[] = [];
  for (let i = 1; i <= 20; i++) {
    const q = html.match(new RegExp(`data-i18n="q${i}"[^>]*>([\\s\\S]*?)</span>`));
    const a = html.match(new RegExp(`data-i18n="a${i}"[^>]*>([\\s\\S]*?)</div>`));
    if (!q || !a) break;
    out.push({ q: strip(q[1]), a: strip(a[1]) });
  }
  return out;
}

function structuredData(base: string, lang: 'en' | 'he', html: string) {
  const he = lang === 'he';
  const pageUrl = he ? `${base}/?lang=he` : `${base}/`;
  const offer = (name: string, price: number, description: string) => ({
    '@type': 'Offer', name, price: String(price), priceCurrency: 'USD', description, url: `${base}/#pricing`, availability: 'https://schema.org/InStock',
  });
  const graph: unknown[] = [
    {
      '@type': 'Organization', '@id': `${base}/#org`, name: 'Tzurat HaDaf', alternateName: ALT_NAMES, url: `${base}/`,
      logo: `${base}/icon-512.png`, email: 'tzurathadaf1@gmail.com',
      contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: 'tzurathadaf1@gmail.com', availableLanguage: ['English', 'Hebrew'] },
    },
    {
      '@type': 'WebSite', '@id': `${base}/#website`, name: 'Tzurat HaDaf', alternateName: ALT_NAMES, url: `${base}/`,
      inLanguage: ['en', 'he'], publisher: { '@id': `${base}/#org` },
    },
    {
      '@type': 'SoftwareApplication', '@id': `${base}/#app`, name: 'Tzurat HaDaf', alternateName: ALT_NAMES, keywords: KEYWORDS.join(', '),
      applicationCategory: 'DesignApplication', applicationSubCategory: 'Hebrew book typesetting', operatingSystem: 'Web browser',
      url: `${base}/`, image: `${base}/og-image.png`, inLanguage: ['he', 'en'], publisher: { '@id': `${base}/#org` },
      description: he
        ? 'סטודיו לעימוד ספרי קודש בדפדפן: גמרא עם רש״י ותוספות, שולחן ערוך, מקראות גדולות, משנה, ספרים בטור אחד ובשני טורים, ויידיש.'
        : 'A typesetting studio for sifrei kodesh in the browser: Gemara with Rashi and Tosafot, Shulchan Aruch, Mikraot Gedolot, Mishnah, one- and two-column sefarim, and Yiddish books.',
      offers: [
        offer('Preview', 0, 'Lay out and preview the whole book; exports carry a watermark.'),
        offer('Single sefer', 149, 'One book exported without the watermark, as often as needed.'),
        offer('Five-book bundle', 499, 'Five book credits that never expire.'),
      ],
    },
    {
      '@type': 'WebPage', '@id': `${pageUrl}#page`, url: pageUrl, inLanguage: lang, isPartOf: { '@id': `${base}/#website` },
      about: { '@id': `${base}/#app` }, primaryImageOfPage: `${base}/og-image.png`,
    },
  ];
  const faq = faqFrom(html);
  if (faq.length) {
    graph.push({
      '@type': 'FAQPage', '@id': `${pageUrl}#faq`, inLanguage: lang,
      mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    });
  }
  // "<" is escaped so the text can never close the script element.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

export function registerSeo(app: Express, opts: { siteDir: string; dev?: boolean }) {
  const { siteDir } = opts;
  const indexFile = path.join(siteDir, 'index.html');
  let cache: { mtime: number; source: string; he: Dict } | null = null;
  const source = () => {
    const mtime = fs.statSync(indexFile).mtimeMs;
    if (!cache || cache.mtime !== mtime || opts.dev) cache = { mtime, source: fs.readFileSync(indexFile, 'utf8'), he: loadHebrew(siteDir) };
    return cache;
  };
  const lastmod = () => {
    try { return new Date(fs.statSync(indexFile).mtimeMs).toISOString().slice(0, 10); } catch { return new Date().toISOString().slice(0, 10); }
  };

  // One public address: the bare domain goes to www (or the other way round), as SITE_URL says.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const want = env('SITE_URL');
    if (!want || !isIndexable() || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
    let wantHost = '';
    try { wantHost = new URL(want).host; } catch { return next(); }
    const host = (req.get('host') || '').toLowerCase();
    const strip = (h: string) => h.replace(/^www\./, '');
    if (host && host !== wantHost && strip(host) === strip(wantHost)) {
      return void res.redirect(301, want.replace(/\/+$/, '') + req.originalUrl);
    }
    next();
  });

  // Keep the test site, the app, the admin pages and the API out of search results.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!isIndexable() || PRIVATE.test(req.path)) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').setHeader('Cache-Control', 'public, max-age=3600');
    if (!isIndexable()) return void res.send('# This is not the public site. Nothing here should be indexed.\nUser-agent: *\nDisallow: /\n');
    res.send([
      'User-agent: *',
      'Allow: /',
      'Disallow: /app/',
      'Disallow: /admin',
      'Disallow: /api/',
      'Disallow: /reset/',
      '',
      `Sitemap: ${canonicalBase(req)}/sitemap.xml`,
      '',
    ].join('\n'));
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = canonicalBase(req);
    const day = lastmod();
    const alt = `    <xhtml:link rel="alternate" hreflang="en" href="${base}/"/>\n    <xhtml:link rel="alternate" hreflang="he" href="${base}/?lang=he"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${base}/"/>`;
    const entry = (loc: string) => `  <url>\n    <loc>${esc(loc)}</loc>\n    <lastmod>${day}</lastmod>\n${alt.replace(/&/g, '&amp;')}\n  </url>`;
    res.type('application/xml').setHeader('Cache-Control', 'public, max-age=3600');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entry(`${base}/`)}\n${entry(`${base}/?lang=he`)}\n</urlset>\n`);
  });

  // The landing page, in English (/) or Hebrew (/?lang=he).
  app.get(['/', '/index.html'], (req, res, next) => {
    try {
      const { source: src, he } = source();
      const lang: 'en' | 'he' = req.query.lang === 'he' ? 'he' : 'en';
      const base = canonicalBase(req);
      const pageUrl = lang === 'he' ? `${base}/?lang=he` : `${base}/`;
      let html = src;
      let enText: Record<string, string> | null = null;
      if (lang === 'he') {
        const t = translatePage(html, he);
        html = t.html;
        enText = t.en;
        html = html.replace('<html lang="en" dir="ltr">', '<html lang="he" dir="rtl">');
        if (typeof he.metaTitle === 'string') html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(he.metaTitle)}</title>`);
        if (typeof he.metaDesc === 'string') {
          const d = esc(he.metaDesc);
          html = html.replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${d}"`)
            .replace(/<meta property="og:description" content="[^"]*"/, `<meta property="og:description" content="${d}"`)
            .replace(/<meta name="twitter:description" content="[^"]*"/, `<meta name="twitter:description" content="${d}"`);
          const t2 = esc(String(he.metaTitle || ''));
          if (t2) html = html.replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${t2}"`)
            .replace(/<meta name="twitter:title" content="[^"]*"/, `<meta name="twitter:title" content="${t2}"`);
        }
      }
      const tags = [
        `<link rel="canonical" href="${pageUrl}" />`,
        `<link rel="alternate" hreflang="en" href="${base}/" />`,
        `<link rel="alternate" hreflang="he" href="${base}/?lang=he" />`,
        `<link rel="alternate" hreflang="x-default" href="${base}/" />`,
        `<meta property="og:url" content="${pageUrl}" />`,
        `<meta property="og:locale" content="${lang === 'he' ? 'he_IL' : 'en_US'}" />`,
        `<meta property="og:locale:alternate" content="${lang === 'he' ? 'en_US' : 'he_IL'}" />`,
        `<meta property="og:image" content="${base}/og-image.png" />`,
        `<meta name="twitter:image" content="${base}/og-image.png" />`,
        `<meta name="robots" content="${isIndexable() ? 'index, follow, max-image-preview:large' : 'noindex, nofollow'}" />`,
      ];
      const g = env('GOOGLE_SITE_VERIFICATION');
      const b = env('BING_SITE_VERIFICATION');
      if (g) tags.push(`<meta name="google-site-verification" content="${esc(g)}" />`);
      if (b) tags.push(`<meta name="msvalidate.01" content="${esc(b)}" />`);
      tags.push(`<script type="application/ld+json">${structuredData(base, lang, html)}</script>`);
      if (enText) tags.push(`<script>window.TH_I18N_EN = ${JSON.stringify(enText).replace(/</g, '\\u003c')};</script>`);
      html = html.replace('<!--th-seo-->', tags.join('\n  '));
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('Content-Language', lang);
      res.setHeader('Vary', 'Accept-Encoding');
      res.type('html').send(html);
    } catch (e) { next(e); }
  });
}
