/**
 * Layout training T15 — the Shulchan Aruch / Mishnah Berurah harness.
 *
 *   npx tsx scripts/training/shulchan-aruch-harness.ts [mb|sa] [--render N]
 *
 * Reads training/halacha/shulchan-aruch/corpus.json (fetched from Sefaria
 * by fetch-sefaria-shulchan-aruch.ts), builds the book two ways —
 *   mb: Shulchan Aruch + Rema with Be'er HaGolah, Ba'er Hetev, Sha'arei
 *       Teshuvah, Mishnah Berurah and Biur Halacha (the Mishnah Berurah
 *       edition of the user's reference volume);
 *   sa: Shulchan Aruch + Rema with Be'er HaGolah, Turei Zahav, Magen
 *       Avraham, Ba'er Hetev and Sha'arei Teshuvah (the plain edition);
 * lays it out through the recipe exactly as the app does
 * (applyRecipeToSettingsById → PaginationEngine.paginateDocument), and
 * scores the rules of halacha-page.ts:
 *   H1 no text lost / duplicated     (every word of every stream once)
 *   H2 notes on their anchor's page  (never before; share on the same page)
 *   H3 pages filled                  (mean fill of the pages that are not last)
 *   H4 no siman title ending a page
 *   H5 no two lines overlapping
 * Writes training/halacha/shulchan-aruch/scorecard-<edition>.json and,
 * with --render, PNGs of the first N pages to training/out/halacha/<edition>/.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
const FONT_DIR = path.resolve('public/fonts');
for (const f of fs.readdirSync(FONT_DIR).filter(f => /\.(ttf|otf)$/i.test(f))) {
  try {
    GlobalFonts.registerFromPath(path.join(FONT_DIR, f));
  } catch {
    /* skip */
  }
}
(globalThis as any).document = {
  createElement: () => {
    const c = createCanvas(1, 1) as any;
    c.setAttribute = () => {};
    c.style = {};
    return c;
  },
};
import type { ContentUnit, TypesetLine } from '../../src/types/typesetter';
import { DesignSettingsEngine as E } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { PdfExporter } from '../../src/engine/pdf-exporter';
import { hebrewNumeralBare } from '../../src/engine/hebrew-numerals';

interface Anchor { commentator: string; label?: string; order?: number; word: number }
interface Seif { seif: number; heading?: string; text: string; anchors: Anchor[] }
interface Note { seif?: number; n: number; dibbur?: string; text: string }
interface Siman { siman: number; seifim: Seif[]; commentaries: Record<string, { notes: Note[] }> }

const EDITIONS: Record<string, Array<{ key: string; commentator: string; role: ContentUnit['role'] }>> = {
  mb: [
    { key: 'beerHagolah', commentator: "Be'er HaGolah", role: 'side_note' },
    { key: 'baerHetev', commentator: "Ba'er Hetev", role: 'tertiary_comment' },
    { key: 'shaareiTeshuva', commentator: "Sha'arei Teshuvah", role: 'tertiary_comment' },
    { key: 'mishnahBerurah', commentator: 'Mishnah Berurah', role: 'primary_comment' },
    { key: 'biurHalacha', commentator: 'Biur Halacha', role: 'secondary_comment' },
  ],
  sa: [
    { key: 'beerHagolah', commentator: "Be'er HaGolah", role: 'side_note' },
    { key: 'taz', commentator: 'Turei Zahav', role: 'primary_comment' },
    { key: 'magenAvraham', commentator: 'Magen Avraham', role: 'secondary_comment' },
    { key: 'baerHetev', commentator: "Ba'er Hetev", role: 'tertiary_comment' },
    { key: 'shaareiTeshuva', commentator: "Sha'arei Teshuvah", role: 'tertiary_comment' },
  ],
};

/** Tokens as the shaper counts them (standalone punctuation joins its word). */
export function tokenCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .reduce((n, t, i) => (i > 0 && /^[:;,.!?׃\u05C3\u05C0)\]״"']+$/.test(t) ? n : n + 1), 0);
}

const strip = (s: string) => s.replace(/[\u0591-\u05C7]/g, '').replace(/["'״׳.,:;()[\]\-–]/g, '');

/** Build the book's units from the corpus for one edition. */
export function buildUnits(simanim: Siman[], edition: string): ContentUnit[] {
  const streams = EDITIONS[edition];
  const units: ContentUnit[] = [];
  let order = 0;
  const push = (u: Omit<ContentUnit, 'order' | 'styleName' | 'hierarchyLevel'> & Partial<ContentUnit>) =>
    units.push({ styleName: '', hierarchyLevel: 2, order: order++, ...u } as ContentUnit);
  for (const s of simanim) {
    const heb = hebrewNumeralBare(s.siman);
    push({ id: `siman-${s.siman}`, role: 'siman', rawText: `סימן ${heb}`, simanNumber: heb, hierarchyLevel: 1 });
    const heading = s.seifim[0]?.heading;
    if (heading) push({ id: `siman-${s.siman}-head`, role: 'heading', rawText: heading.replace(/:\s*$/, '') });
    // The Mishnah Berurah's (א) markers run in the text before their word.
    const mbMark = edition === 'mb';
    const seifUnits: Array<{ id: string; shift: (w: number) => number; words: string[] }> = [];
    for (const f of s.seifim) {
      const words = f.text.split(' ');
      const marks = mbMark ? f.anchors.filter(a => a.commentator === 'Mishnah Berurah' && a.label) : [];
      const before = new Map<number, string[]>();
      for (const m of marks) before.set(m.word, [...(before.get(m.word) ?? []), `(${m.label})`]);
      const out: string[] = [];
      const pos: number[] = [];
      words.forEach((w, i) => {
        for (const m of before.get(i) ?? []) out.push(m);
        pos.push(out.length);
        out.push(w);
      });
      const id = `sa-${s.siman}-${f.seif}`;
      seifUnits.push({ id, shift: w => (w < pos.length ? pos[w] : out.length - 1), words: out });
      push({ id, role: 'main_source', rawText: out.join(' '), seifLetter: hebrewNumeralBare(f.seif), simanNumber: heb });
    }
    for (const st of streams) {
      const notes = s.commentaries[st.key]?.notes ?? [];
      // anchors of this commentator, in text order
      const anchors: Array<{ seif: number; word: number; order?: number }> = [];
      s.seifim.forEach((f, fi) => {
        for (const a of f.anchors) if (a.commentator === st.commentator) anchors.push({ seif: fi, word: a.word, order: a.order });
      });
      notes.forEach((n, ni) => {
        let at: { seif: number; word: number } | undefined =
          anchors.find(a => a.order === n.n) ?? (anchors.length === notes.length ? anchors[ni] : undefined);
        if (!at && n.seif) {
          // a note nested by se'if with no inline anchor: its dibbur's word
          const fi = Math.min(s.seifim.length - 1, n.seif - 1);
          const words = s.seifim[fi].text.split(' ').map(strip);
          const d = strip(n.dibbur ?? '').split(' ').filter(Boolean)[0];
          const w = d ? words.findIndex(x => x === d) : -1;
          at = { seif: fi, word: Math.max(0, w) };
        }
        at ??= { seif: Math.min(s.seifim.length - 1, Math.floor((ni / Math.max(1, notes.length)) * s.seifim.length)), word: 0 };
        const su = seifUnits[at.seif];
        push({
          id: `${st.key}-${s.siman}-${n.n}`,
          role: st.role,
          rawText: n.text,
          commentator: st.commentator,
          dibburHamatchil: n.dibbur,
          hierarchyLevel: 3,
          anchorLink: {
            linkId: `anchor-${st.key}-${s.siman}-${n.n}`,
            commentaryUnitId: `${st.key}-${s.siman}-${n.n}`,
            dibburText: n.dibbur ?? '',
            targetMainNodeId: su.id,
            targetWordIndex: su.shift(at.word),
            linkConfidence: 1,
            method: 'exact',
            dibburSource: 'source-match',
          },
        });
      });
    }
  }
  return units;
}

export interface Scorecard {
  edition: string;
  pages: number;
  words: { expected: number; printed: number; lost: number; duplicated: number; lostByStream: Record<string, number> };
  anchors: { notes: number; samePage: number; samePagePct: number; beforeAnchor: number; maxPagesLate: number };
  fill: { meanPct: number; minPct: number; underfilled: number };
  titlesEndingPage: number;
  overlaps: number;
  passed: boolean;
}

export function score(edition: string, units: ContentUnit[], pages: any[]): Scorecard {
  const H = (g: any) => g.pageHeight - g.marginTop - g.marginBottom;
  const unitById = new Map(units.map(u => [u.id, u]));
  const linesOf = (p: any): TypesetLine[] => [
    ...p.sourceLines, ...p.rashiLines, ...p.tosafotLines, ...p.footnoteLines,
    ...(p.column2Lines ?? []), ...(p.tertiaryLines ?? []), ...(p.marginLines ?? []),
  ];
  // H1
  const printed = new Map<string, number>();
  const firstPage = new Map<string, number>();
  const wordPage = new Map<string, number[]>(); // unit → page of each printed word
  pages.forEach((p, pi) => {
    for (const l of linesOf(p)) for (const w of l.words) {
      if (w.isSpace || !w.unitId) continue;
      printed.set(w.unitId, (printed.get(w.unitId) ?? 0) + 1);
      if (!firstPage.has(w.unitId)) firstPage.set(w.unitId, pi);
      const arr = wordPage.get(w.unitId) ?? [];
      arr.push(pi);
      wordPage.set(w.unitId, arr);
    }
  });
  let expected = 0;
  let got = 0;
  let lost = 0;
  let dup = 0;
  const lostByStream: Record<string, number> = {};
  for (const u of units) {
    const e = tokenCount(u.rawText) + (u.role === 'main_source' && u.seifLetter ? 1 : 0);
    const g = printed.get(u.id) ?? 0;
    expected += e;
    got += g;
    if (g < e) {
      lost += e - g;
      const k = u.commentator ?? u.role;
      lostByStream[k] = (lostByStream[k] ?? 0) + e - g;
    }
    if (g > e) dup += g - e;
  }
  // H2
  let notes = 0;
  let same = 0;
  let before = 0;
  let late = 0;
  for (const u of units) {
    const a = u.anchorLink;
    if (!a?.targetMainNodeId) continue;
    const np = firstPage.get(u.id);
    const target = unitById.get(a.targetMainNodeId);
    if (np === undefined || !target) continue;
    const pagesOfTarget = wordPage.get(target.id) ?? [];
    const off = (target.role === 'main_source' && target.seifLetter ? 1 : 0) + (a.targetWordIndex ?? 0);
    const ap = pagesOfTarget[Math.min(off, pagesOfTarget.length - 1)];
    if (ap === undefined) continue;
    notes++;
    if (np === ap) same++;
    if (np < ap) before++;
    late = Math.max(late, np - ap);
  }
  // H3
  const fills: number[] = [];
  pages.slice(0, -1).forEach(p => {
    const ls = linesOf(p);
    if (!ls.length) return;
    const bottom = Math.max(...ls.map(l => l.yBottom ?? l.yBaseline + l.descent));
    const top = Math.min(...ls.map(l => l.yTop ?? l.yBaseline - l.ascent));
    fills.push(Math.min(1, (bottom - Math.min(0, top)) / H(p.geometry)));
  });
  // H4
  let titles = 0;
  pages.forEach(p => {
    const last = p.sourceLines[p.sourceLines.length - 1];
    if (last && (last.role === 'siman' || last.role === 'heading') && p !== pages[pages.length - 1]) titles++;
  });
  // H5
  let overlaps = 0;
  for (const p of pages) {
    const ls = linesOf(p).filter(l => l.xLeft !== undefined);
    for (let i = 0; i < ls.length; i++)
      for (let j = i + 1; j < ls.length; j++) {
        const a = ls[i];
        const b = ls[j];
        const xo = Math.min(a.xRight!, b.xRight!) - Math.max(a.xLeft!, b.xLeft!);
        const yo = Math.min(a.yBottom!, b.yBottom!) - Math.max(a.yTop!, b.yTop!);
        if (xo > 1 && yo > 1) overlaps++;
      }
  }
  const meanFill = fills.length ? fills.reduce((a, b) => a + b, 0) / fills.length : 1;
  const sc: Scorecard = {
    edition,
    pages: pages.length,
    words: { expected, printed: got, lost, duplicated: dup, lostByStream },
    anchors: { notes, samePage: same, samePagePct: notes ? Math.round((same / notes) * 1000) / 10 : 100, beforeAnchor: before, maxPagesLate: late },
    fill: {
      meanPct: Math.round(meanFill * 1000) / 10,
      minPct: Math.round((fills.length ? Math.min(...fills) : 1) * 1000) / 10,
      underfilled: fills.filter(f => f < 0.85).length,
    },
    titlesEndingPage: titles,
    overlaps,
    passed: false,
  };
  sc.passed = lost === 0 && dup === 0 && before === 0 && titles === 0 && overlaps === 0 && sc.fill.meanPct >= 90 && sc.anchors.samePagePct >= 70;
  return sc;
}

function main() {
  const args = process.argv.slice(2);
  const renderIdx = args.indexOf('--render');
  const renderN = renderIdx >= 0 ? Number(args[renderIdx + 1] ?? 4) : 0;
  const editions = args.filter(a => a in EDITIONS);
  const corpus = JSON.parse(fs.readFileSync('training/halacha/shulchan-aruch/corpus.json', 'utf8'));
  let allPassed = true;
  for (const ed of editions.length ? editions : ['mb', 'sa']) {
    const units = buildUnits(corpus.simanim, ed);
    const recipe = ed === 'mb' ? 'mishnah-berurah' : 'shulchan-aruch';
    const s = applyRecipeToSettingsById(recipe, E.createDefaultSettings({ layoutType: 'two_column' }));
    const log = console.log;
    console.log = () => {};
    const t0 = Date.now();
    let doc;
    try {
      doc = PaginationEngine.paginateDocument({
        title: 'שולחן ערוך אורח חיים',
        layoutType: s.layout.layoutType,
        units,
        geometry: s.pageLayout.geometry,
        designSettings: s,
        sourceFontSize: s.roleStyles?.main_source?.character?.fontSizePt,
        commentaryFontSize: s.roleStyles?.primary_comment?.character?.fontSizePt,
      } as any);
    } finally {
      console.log = log;
    }
    const ms = Date.now() - t0;
    const sc = score(ed, units, doc.pages);
    allPassed &&= sc.passed;
    console.log(`${ed} (${recipe}, engine ${s.layout.layoutType}) ${ms} ms`);
    console.log(JSON.stringify(sc, null, 1));
    fs.writeFileSync(`training/halacha/shulchan-aruch/scorecard-${ed}.json`, JSON.stringify(sc, null, 1) + '\n');
    if (renderN) {
      const out = path.resolve('training/out/halacha', ed);
      fs.rmSync(out, { recursive: true, force: true });
      fs.mkdirSync(out, { recursive: true });
      doc.pages.slice(0, renderN).forEach((p: any, i: number) =>
        fs.writeFileSync(path.join(out, `page-${i + 1}.png`), (PdfExporter.renderPageToCanvas(p, 2) as any).toBuffer('image/png'))
      );
    }
  }
  process.exit(allPassed ? 0 : 1);
}

if (process.argv[1] && /shulchan-aruch-harness/.test(process.argv[1])) main();
