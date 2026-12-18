/**
 * Layout training — fetch a Shulchan Aruch / Mishnah Berurah reference
 * corpus from Sefaria.
 *
 * Run (needs network access to www.sefaria.org):
 *   NODE_USE_ENV_PROXY=1 npx tsx scripts/training/fetch-sefaria-shulchan-aruch.ts 1 4
 *
 * Writes training/halacha/shulchan-aruch/corpus.json. The harness
 * (scripts/training/shulchan-aruch-harness.ts) reads only that file, so it
 * runs offline once the corpus is committed.
 *
 * The Shulchan Aruch text (Maginei Eretz, Lemberg 1893, public domain)
 * carries the commentary anchors inline as
 *   <i data-commentator="Mishnah Berurah" data-label="א" data-order="1">
 * so every commentary note can be tied to the word it glosses.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';

const API = 'https://www.sefaria.org';

/** Commentaries kept, in print order (the Mishnah Berurah page). */
export const COMMENTARIES: Array<{ key: string; commentator: string; ref: (s: number) => string }> = [
  { key: 'mishnahBerurah', commentator: 'Mishnah Berurah', ref: s => `Mishnah Berurah ${s}` },
  { key: 'biurHalacha', commentator: 'Biur Halacha', ref: s => `Biur Halakha ${s}` },
  { key: 'baerHetev', commentator: "Ba'er Hetev", ref: s => `Ba'er Hetev on Shulchan Arukh, Orach Chayim ${s}` },
  { key: 'shaareiTeshuva', commentator: "Sha'arei Teshuvah", ref: s => `Sha'arei Teshuvah on Shulchan Arukh, Orach Chayim ${s}` },
  { key: 'beerHagolah', commentator: "Be'er HaGolah", ref: s => `Be'er HaGolah on Shulchan Arukh, Orach Chayim ${s}` },
  { key: 'magenAvraham', commentator: 'Magen Avraham', ref: s => `Magen Avraham ${s}` },
  { key: 'taz', commentator: 'Turei Zahav', ref: s => `Turei Zahav on Shulchan Arukh, Orach Chayim ${s}` },
];

export interface SaAnchor {
  commentator: string;
  label?: string;
  order?: number;
  /** index of the word (in the cleaned seif text) the anchor precedes */
  word: number;
}
export interface SaSeif {
  seif: number;
  /** heading (the bold "דין ... ובו ט סעיפים") — only on seif 1 */
  heading?: string;
  text: string;
  anchors: SaAnchor[];
}
export interface SaNote {
  /** seif the note belongs to when Sefaria nests by seif */
  seif?: number;
  /** ordinal within the siman (1-based) */
  n: number;
  /** bold opening words (dibbur hamatchil), when marked */
  dibbur?: string;
  text: string;
}
export interface SaSiman {
  siman: number;
  seifim: SaSeif[];
  commentaries: Record<string, { version: string; license: string; notes: SaNote[] }>;
}

async function getJson(url: string): Promise<any> {
  for (let attempt = 0; attempt < 6; attempt++) {
    await new Promise(r => setTimeout(r, 400));
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
      if (res.status >= 400 && res.status < 500 && res.status !== 429) return null;
    } catch {
      /* retry */
    }
    await new Promise(r => setTimeout(r, 2000 * 2 ** attempt));
  }
  throw new Error(`fetch failed: ${url}`);
}

function clean(s: string): string {
  return s
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function version(ref: string): Promise<{ text: unknown[]; version: string; license: string } | null> {
  const d = await getJson(`${API}/api/v3/texts/${encodeURIComponent(ref)}?version=hebrew`);
  const v = d?.versions?.[0];
  if (!v || !Array.isArray(v.text)) return null;
  return { text: v.text, version: String(v.versionTitle ?? ''), license: String(v.license ?? 'unknown') };
}

/** Split an SA seif into heading, clean text and anchors (word positions). */
export function parseSeif(raw: string, seif: number): SaSeif {
  let heading: string | undefined;
  let body = raw;
  const h = /^\s*<b>([\s\S]*?)<\/b>\s*(<br\s*\/?>)?/.exec(body);
  if (h && seif === 1) {
    heading = clean(h[1]);
    body = body.slice(h[0].length);
  }
  const anchors: SaAnchor[] = [];
  const words: string[] = [];
  // Tokenize: anchors <i data-commentator=...></i> and text.
  const re = /<i\s+([^>]*data-commentator[^>]*)>\s*<\/i>/g;
  let last = 0;
  const pushText = (t: string) => {
    for (const w of clean(t).split(' ')) if (w) words.push(w);
  };
  for (let m: RegExpExecArray | null; (m = re.exec(body)); ) {
    pushText(body.slice(last, m.index));
    last = m.index + m[0].length;
    const attrs = m[1];
    // Usually data-commentator="Be'er HaGolah"; Sefaria also has the
    // malformed data-commentator=Mishnah Berurah" (opening quote missing).
    const commentator = (
      /data-commentator="([^"]*)"/.exec(attrs)?.[1] ??
      /data-commentator=([^"]*?)"?(?=\s+data-|\s*$)/.exec(attrs)?.[1] ??
      ''
    ).trim();
    const label = /data-label=["']([^"']*)["']/.exec(attrs)?.[1];
    const order = /data-order=["'](\d+)["']/.exec(attrs)?.[1];
    anchors.push({ commentator, label, order: order ? Number(order) : undefined, word: words.length });
  }
  pushText(body.slice(last));
  return { seif, heading, text: words.join(' '), anchors };
}

function notesOf(text: unknown[]): SaNote[] {
  const out: SaNote[] = [];
  const add = (raw: string, seif?: number) => {
    const dib = /^\s*<b>([\s\S]*?)<\/b>/.exec(raw)?.[1];
    const t = clean(raw);
    if (!t) return;
    out.push({ seif, n: out.length + 1, dibbur: dib ? clean(dib).replace(/[.\-–\s]+$/, '') : undefined, text: t });
  };
  text.forEach((x, i) => {
    if (Array.isArray(x)) for (const y of x) add(String(y), i + 1);
    else add(String(x));
  });
  return out;
}

async function fetchSiman(siman: number): Promise<SaSiman> {
  const sa = await version(`Shulchan Arukh, Orach Chayim ${siman}`);
  if (!sa) throw new Error(`no SA text for siman ${siman}`);
  const seifim = sa.text.map((t, i) => parseSeif(String(t), i + 1));
  const commentaries: SaSiman['commentaries'] = {};
  for (const c of COMMENTARIES) {
    const v = await version(c.ref(siman));
    if (!v) continue;
    commentaries[c.key] = { version: v.version, license: v.license, notes: notesOf(v.text) };
  }
  return { siman, seifim, commentaries };
}

async function main() {
  const from = Number(process.argv[2] ?? 1);
  const to = Number(process.argv[3] ?? from);
  const simanim: SaSiman[] = [];
  for (let s = from; s <= to; s++) {
    process.stderr.write(`siman ${s}…\n`);
    simanim.push(await fetchSiman(s));
  }
  const out = path.resolve('training/halacha/shulchan-aruch/corpus.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    JSON.stringify(
      {
        source: 'Sefaria (www.sefaria.org) — Shulchan Arukh, Orach Chayim with commentaries',
        fetched: new Date().toISOString().slice(0, 10),
        simanim,
      },
      null,
      1
    )
  );
  process.stderr.write(`wrote ${out}\n`);
}

if (process.argv[1] && /fetch-sefaria-shulchan-aruch/.test(process.argv[1])) {
  main().catch(e => {
    console.error(e);
    process.exit(1);
  });
}
