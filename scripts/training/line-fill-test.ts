/**
 * v0.10.54 — line fill (מילוי שורה): in a Gemara and in Mikraot Gedolot,
 * a column's last line on a page, when the text goes on over the page, is
 * spread to the end of the line. The real end of the text keeps its short
 * line. Public-domain Sefaria corpora (Berakhot 2a–3b, Devarim 1–2).
 *
 *   npx tsx scripts/training/line-fill-test.ts
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'],
  ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'],
  ['NotoRashiHebrew-Bold.ttf', 'Noto Rashi Hebrew'],
  ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'],
  ['NotoSerifHebrew-Bold.ttf', 'Noto Serif Hebrew'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };

import type { BookTypesetDocument, ContentRole, ContentUnit, TypesetLine } from '../../src/types/typesetter';
import type { ProfessionalDesignSettings } from '../../src/types/design-settings';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { linkByDafHeadings } from '../../src/engine/chumash-linker';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { hebrewNumeralBare } from '../../src/engine/hebrew-numerals';
import { applyFeatureStrings } from '../../src/engine/feature-strings';
import { lineFillEnabled } from '../../src/engine/line-fill';

let fails = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) fails++;
};
const quiet = <T,>(f: () => T): T => {
  const log = console.log;
  console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };
  try { return f(); } finally { console.log = log; }
};
const STREAMS = ['sourceLines', 'rashiLines', 'tosafotLines'] as const;
const extent = (l: TypesetLine) =>
  l.words.reduce((a, w) => a + w.width, 0) + (l.isJustified ? (l.extraSpacePerWord || 0) * l.words.filter(w => w.isSpace).length : 0);
const lastLines = (doc: BookTypesetDocument) => {
  const out: Array<{ page: number; key: string; line: TypesetLine; full: boolean }> = [];
  doc.pages.forEach((p, pi) => {
    if ((p as any).isTitlePage) return;
    for (const k of STREAMS) {
      const ls = ((p as any)[k] as TypesetLine[]).filter(l => l.words.some(w => !w.isSpace && w.text.trim()) && !/chapter|heading|title/.test(String(l.role)) && l.alignment !== 'center');
      const line = ls[ls.length - 1];
      if (line && line.words.filter(w => !w.isSpace).length >= 2) out.push({ page: pi, key: k, line, full: extent(line) >= line.targetWidth * 0.98 });
    }
  });
  return out;
};

// ── Gemara (amud pages) ───────────────────────────────────────────────
type Amud = { daf: number; amud: 'a' | 'b'; gemara: string[]; rashi: string[]; tosafot: string[] };
const corpus = JSON.parse(fs.readFileSync('training/vilna/berakhot/corpus.json', 'utf8')) as { amudim: Amud[] };
const strip = (t: string) => t.replace(/<[^>]+>/g, '').trim();
const units: ContentUnit[] = [];
let order = 0;
const add = (file: number, role: ContentRole, text: string) =>
  units.push({ id: `u${order}`, role, rawText: text, styleName: role, order: order++, hierarchyLevel: 0, importFileIndex: file } as ContentUnit);
for (const [file, title, role, key] of [
  [0, 'ברכות', 'main_source', 'gemara'],
  [1, 'רש"י על ברכות', 'primary_comment', 'rashi'],
  [2, 'תוספות על ברכות', 'secondary_comment', 'tosafot'],
] as Array<[number, string, ContentRole, keyof Amud]>) {
  add(file, 'chapter', title);
  add(file, 'heading', title);
  for (const a of corpus.amudim) {
    add(file, 'heading', `דף ${hebrewNumeralBare(a.daf)}${a.amud === 'a' ? '.' : ':'}`);
    for (const t of (a[key] as unknown[]).flat(3) as string[]) if (typeof t === 'string' && strip(t)) add(file, role, strip(t));
  }
}
const links = linkByDafHeadings(units)?.links ?? [];
const vilna = applyRecipeToSettingsById('vilna-shas', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }));
const gemara = (s: ProfessionalDesignSettings) => quiet(() => PaginationEngine.paginateDocument({ title: 'ברכות', layoutType: 'rav_text', units, links, geometry: s.pageLayout.geometry, designSettings: s }));

check(lineFillEnabled(vilna, 'rav_text'), 'line fill is on for a Gemara book by default');
const g = lastLines(gemara(vilna));
const lastAmudPage = Math.max(...g.map(x => x.page));
const gMid = g.filter(x => x.page !== lastAmudPage);
check(gMid.length >= 6 && gMid.every(x => x.full), `Gemara: every column's last line on an amud reaches the end of the line (${gMid.filter(x => x.full).length}/${gMid.length})`);
const gEnd = g.filter(x => x.page === lastAmudPage && x.key === 'sourceLines');
check(gEnd.every(x => !x.line.lineFilled), 'Gemara: the end of the text (the last amud) keeps its short last line');
const gOff = lastLines(gemara({ ...vilna, pageLayout: { ...vilna.pageLayout, lineFill: { enabled: false } } }));
check(gOff.some(x => !x.full), `… and with line fill off the short lines stay (${gOff.filter(x => !x.full).length} short)`);

// ── Mikraot Gedolot ───────────────────────────────────────────────────
const dev = JSON.parse(fs.readFileSync('training/chumash/deuteronomy/corpus.json', 'utf8'));
const mu: ContentUnit[] = [];
let mo = 0;
const madd = (role: ContentRole, rawText: string) => mu.push({ id: `m${mo}`, role, rawText, styleName: '', order: mo++, hierarchyLevel: 0 } as ContentUnit);
for (const ch of dev.chapters.slice(0, 2)) {
  madd('chapter', `דברים פרק ${hebrewNumeralBare(ch.chapter)}`);
  ch.pesukim.forEach((p: string, i: number) => {
    madd('main_source', p);
    if (ch.onkelos[i]) madd('secondary_comment', ch.onkelos[i]);
    for (const r of ch.rashi[i] ?? []) madd('primary_comment', r);
  });
}
const mg = applyRecipeToSettingsById('mikraot-gedolot', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }));
const mgDoc = (s: ProfessionalDesignSettings) => quiet(() => PaginationEngine.paginateDocument({ title: 'דברים', layoutType: s.layout.layoutType as any, units: mu, geometry: s.pageLayout.geometry, designSettings: s }));
check(lineFillEnabled(mg, mg.layout.layoutType), 'line fill is on for Mikraot Gedolot by default');
const m = lastLines(mgDoc(mg));
const mLast = Math.max(...m.map(x => x.page));
const mMid = m.filter(x => x.page !== mLast && x.key === 'sourceLines');
check(mMid.length >= 2 && mMid.every(x => x.full), `Mikraot Gedolot: the pesukim reach the end of the page's last line (${mMid.filter(x => x.full).length}/${mMid.length})`);

// ── the feature string and other sefarim ─────────────────────────────
const prose = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
check(!lineFillEnabled(prose, 'single_column'), 'other sefarim: off unless chosen');
const on = applyFeatureStrings(prose, ['line-fill(min=60)']);
check(on.errors.length === 0 && lineFillEnabled(on.settings, 'single_column') && on.settings.pageLayout.lineFill?.minFillPercent === 60, 'line-fill(min=60) turns it on for any sefer');
const offG = applyFeatureStrings(vilna, ['line-fill(on=false)']);
check(!lineFillEnabled(offG.settings, 'rav_text'), 'line-fill(on=false) turns it off for a Gemara');

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
