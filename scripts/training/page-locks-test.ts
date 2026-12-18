/**
 * v0.10.66 — page locks, reflow from a page, and the paragraph cache.
 *   npx tsx scripts/training/page-locks-test.ts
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
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { makePageLock, flowLines } from '../../src/engine/page-locks';
import { setParagraphLineCacheEnabled, paragraphLineCacheStats } from '../../src/engine/typesetter-core';
import { pageSignature } from '../../src/engine/page-signature';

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
  const settings = layoutType === 'two_column'
    ? applyRecipeToSettingsById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }))
    : DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
  const units = book(160);
  const input = { title: 't', layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings };

  // 1. the paragraph cache changes nothing
  setParagraphLineCacheEnabled(false);
  const plain = PaginationEngine.paginateDocument(input);
  setParagraphLineCacheEnabled(true);
  PaginationEngine.paginateDocument(input);
  paragraphLineCacheStats(true);
  const cached = PaginationEngine.paginateDocument(input);
  const st = paragraphLineCacheStats();
  check('a second layout re-uses every paragraph', st.misses === 0 && st.hits > 0, `${st.hits} re-used, ${st.misses} laid out`);
  check('the re-used layout is the same, page by page', cached.pages.length === plain.pages.length && cached.pages.every((p, i) => pageSignature(p) === pageSignature(plain.pages[i])), `${cached.pages.length} pages`);
  const total = words(plain.pages);
  check('the book has enough pages for the test', plain.pages.length >= 8, `${plain.pages.length}`);

  // 2. lock page 5 (index 4), then make page 2's text much longer
  const L = 4;
  const lock = makePageLock(plain.pages, L, L, units)!;
  check('a page lock records where the page starts and ends', !!lock && !!lock.start && !!lock.end, `${lock?.start.unitId}:${lock?.start.line} → ${lock?.end?.unitId}:${lock?.end?.line}`);
  const p2unit = flowLines(plain.pages[1]).find(l => l.role === 'main_source')!.unitId;
  const longer = units.map(u => (u.id === p2unit ? { ...u, rawText: u.rawText + ' ' + FILLER.join(' ').repeat(3) } : u));
  const free = PaginationEngine.paginateDocument({ ...input, units: longer });
  const held = PaginationEngine.paginateDocument({ ...input, units: longer, pageLocks: [lock] });
  const lockedAt = held.lockReport?.lockedPages ?? [];
  check('without the lock, the longer text moves page 5', flowLines(free.pages[L]).map(lineKey).join() !== flowLines(plain.pages[L]).map(lineKey).join());
  check('with the lock, the page is still there, line for line', lockedAt.length === 1 && flowLines(held.pages[lockedAt[0]]).map(lineKey).join('\n') === flowLines(plain.pages[L]).map(lineKey).join('\n'), `locked page now ${lockedAt[0] + 1}`);
  check('… and its notes too', (held.pages[lockedAt[0]].footnoteLines ?? []).map(lineKey).join() === (plain.pages[L].footnoteLines ?? []).map(lineKey).join());
  check('the text before it took an extra page (overflow goes to a new page)', lockedAt[0] > L, `page ${lockedAt[0] + 1}`);
  const after = held.pages[lockedAt[0] + 1];
  check('the page after the lock starts where the locked page ended', !!after && flowLines(after)[0]?.unitId === lock.end!.unitId, `${flowLines(after)[0]?.unitId}`);
  const heldWords = words(held.pages);
  const lw = words(free.pages);
  const missing = [...lw.entries()].filter(([u, n]) => heldWords.get(u) !== n);
  check('every word of the book is placed exactly once', missing.length === 0, missing.slice(0, 3).map(([u, n]) => `${u}: ${heldWords.get(u)} of ${n}`).join(', '));
  void total;

  // 3. a lock whose own text changed no longer holds
  const onLocked = flowLines(plain.pages[L])[2].unitId;
  const edited = units.map(u => (u.id === onLocked ? { ...u, rawText: u.rawText + ' מילה' } : u));
  const broken = PaginationEngine.paginateDocument({ ...input, units: edited, pageLocks: [lock] });
  check('editing text on a locked page releases the lock (reported)', (broken.lockReport?.broken ?? []).some(b => b.id === lock.id && b.reason === 'text-changed') && (broken.lockReport?.lockedPages.length ?? 0) === 0);

  // 4. reflow from page 6: pages 1–5 stay, an edit on page 2 changes only later pages
  const reflow = makePageLock(plain.pages, 0, 4, units, 'reflow')!;
  const p7unit = flowLines(plain.pages[6]).find(l => l.role === 'main_source')!.unitId;
  const laterEdit = units.map(u => (u.id === p7unit ? { ...u, rawText: u.rawText + ' ' + FILLER.join(' ') } : u));
  const rf = PaginationEngine.paginateDocument({ ...input, units: laterEdit, pageLocks: [reflow] });
  const same = [0, 1, 2, 3, 4].every(i => flowLines(rf.pages[i]).map(lineKey).join() === flowLines(plain.pages[i]).map(lineKey).join());
  check('reflow from page 6: pages 1–5 are kept as they were', same && (rf.lockReport?.lockedPages ?? []).join() === '0,1,2,3,4');
  check('… and page 6 on are laid out again', rf.pages.length >= plain.pages.length && flowLines(rf.pages[5])[0]?.unitId === reflow.end!.unitId);
}

console.log = log;
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
