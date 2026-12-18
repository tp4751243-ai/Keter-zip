/**
 * v0.10.66 — multi-text balancing: lines per text, ±1 line nudges.
 *   npx tsx scripts/training/stream-balance-test.ts
 * The test book is written here (no user file is used).
 */
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'],
  ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'],
  ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
import type { ContentUnit, PageTypesetResult, TypesetLine } from '../../src/types/typesetter';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { flowLines } from '../../src/engine/page-locks';
import { pageStreamLines, bookStreamStats, nudgeStream } from '../../src/engine/stream-balance';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const log = console.log;
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };

const FILLER = [
  'הכלל שהבורא ברוך הוא ברא הכל והוא הכל והוא היה הוה ויהיה',
  'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך',
  'וזהו שאמרו רבותינו זכרונם לברכה במדרש על פסוק זה והבן',
  'כי באמת כל מעשה האדם צריך להיות לשם שמים ובזה מעורר רחמים רבים',
];
function book(n: number): ContentUnit[] {
  const units: ContentUnit[] = [];
  let o = 0;
  const add = (u: Partial<ContentUnit> & { role: ContentUnit['role']; rawText: string }) =>
    units.push({ id: `u${o}`, styleName: u.role, order: o++, hierarchyLevel: 2, language: 'he', ...u } as ContentUnit);
  add({ role: 'chapter', rawText: 'ספר לבדיקה', hierarchyLevel: 1 });
  for (let k = 0; k < n; k++) {
    if (k % 25 === 0) add({ role: 'heading', rawText: `פרק ${k / 25 + 1}`, hierarchyLevel: 3 });
    add({ role: 'main_source', rawText: Array.from({ length: 3 + (k % 6) }, (_, j) => FILLER[(k + j) % FILLER.length]).join(', ') + `: ${k}` });
    if (k % 4 === 0) add({ role: 'footnote', rawText: FILLER[k % FILLER.length], footnoteAnchorUnitId: `u${o - 1}`, hierarchyLevel: 3 });
  }
  return units;
}
const words = (pages: PageTypesetResult[]) => {
  const m = new Map<string, number>();
  for (const p of pages) for (const l of [...flowLines(p), ...(p.footnoteLines ?? [])]) m.set(l.unitId, (m.get(l.unitId) ?? 0) + l.words.filter(w => !w.isSpace).length);
  return m;
};
const lineKey = (l: TypesetLine) => `${l.unitId}|${Math.round(l.yBaseline)}|${Math.round(l.xLeft ?? 0)}|${l.words.map(w => w.text).join(' ')}`;


for (const layoutType of ['two_column', 'single_column'] as const) {
  console.log(`\n── ${layoutType}`);
  // (the line tool keeps first fit in window-indent paragraphs, so the plain two-column design is used here)
  const settings = DesignSettingsEngine.createDefaultSettings({ layoutType });
  const units = book(120);
  const input = { title: 't', layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings };
  const doc = PaginationEngine.paginateDocument(input);
  const pages = doc.pages;
  const p = 2;
  const streams = pageStreamLines(pages[p]);
  const flowCount = flowLines(pages[p]).filter(l => l.words.some(w => !w.isSpace && w.text.trim())).length;
  const body = streams.filter(s => s.key === 'source' || s.key === 'column2').reduce((a, s) => a + s.lines, 0);
  check('body lines on the page match the page', body === flowCount, `${body} vs ${flowCount}`);
  check('footnotes are counted', streams.some(s => s.key === 'footnotes'));
  const stats = bookStreamStats(pages);
  check('book stats cover every page with text', (stats.find(s => s.key === 'source')?.pages ?? 0) >= pages.length - 1);
  // nudge +1 on a mid-page paragraph: that paragraph takes one more line in total
  const src = (streams.find(s => s.key === 'column2') ?? streams.find(s => s.key === 'source'))!;
  const target = src.lastUnitId!;
  const totalLines = (ps: PageTypesetResult[], u: string) => ps.reduce((a, pg) => a + flowLines(pg).filter(l => l.unitId === u).length, 0);
  const before = totalLines(pages, target);
  {
    const adj = nudgeStream(undefined, src, 1)!;
    const doc2 = PaginationEngine.paginateDocument({ ...input, designSettings: { ...settings, lineAdjust: adj } });
    const after = totalLines(doc2.pages, target);
    check('nudge +1 gives that paragraph one more line', after === before + 1, `${before} → ${after}`);
  }
  // −1 is possible only where the paragraph's lines can be tightened; one of the page's paragraphs must allow it
  let tightened = '';
  for (const u of [...src.units].reverse().slice(0, 6)) {
    const b = totalLines(pages, u.unitId);
    const doc3 = PaginationEngine.paginateDocument({ ...input, designSettings: { ...settings, lineAdjust: { [u.unitId]: -1 } } });
    const a = totalLines(doc3.pages, u.unitId);
    if (a > b) { tightened = `grew ${u.unitId}`; break; }
    if (a === b - 1) { tightened = u.unitId; break; }
  }
  check('nudge −1 takes a line from a paragraph that can lose one', !!tightened && !tightened.startsWith('grew'), tightened);
  const reset = nudgeStream({ [target]: 1 }, src, -1);
  check('nudging back to 0 removes the entry', !!reset && !(target in reset));
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
