/**
 * v0.10.67 — the one-column sefer, trained on the user's annotated
 * reference (Ateret Tzvi, 2026-12-18) and their one-column prints.
 *
 *   npx tsx scripts/training/one-column-sefer-test.ts [outDir]
 *
 * What the user marked on the reference:
 *  - a typical page: the first word of each paragraph is bigger (bold),
 *    and line 2 of the paragraph is indented (it starts under the first
 *    line's second word — the chalon);
 *  - the first page: a design around the sefer name (a rounded, shaded
 *    plaque);
 *  - a design between sections (a small ornament before each new section);
 *  - the running head: the sefer name and the perek / section;
 *  - an index (תוכן העניינים) with dotted leaders, for any sefer.
 * The test text is written here (no user file is committed).
 */
import * as path from 'node:path';
import * as fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'],
  ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'],
  ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'],
  ['NotoSerifHebrew-Bold.ttf', 'Noto Serif Hebrew'],
  ['DavidLibre-Regular.ttf', 'David Libre'],
  ['DavidLibre-Bold.ttf', 'David Libre'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
import { Path2D as NapiPath2D } from '@napi-rs/canvas';
(globalThis as any).Path2D ??= NapiPath2D;
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };

import type { ContentUnit, PageTypesetResult, TypesetLine } from '../../src/types/typesetter';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { PdfExporter } from '../../src/engine/pdf-exporter';
import { pageDecorations } from '../../src/engine/page-decorations';
import { textBlockLeft } from '../../src/types/typesetter';
import { buildTocFromBook } from '../../src/engine/toc-engine';
import { applyFeatureStrings } from '../../src/engine/feature-strings';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

const FILL = [
  'הנה יסוד החסידות ושורש העבודה התמימה הוא שיתברר ויתאמת אצל האדם מה חובתו בעולמו',
  'ולמה צריך שישים מבטו ומגמתו בכל אשר הוא עמל כל ימי חייו',
  'והנה מה שהורונו חכמינו זכרונם לברכה הוא שהאדם לא נברא אלא להתענג על השם',
  'ולהנות מזיו שכינתו שזהו התענוג האמיתי והעידון הגדול מכל העידונים שיכולים להמצא',
  'ומקום העידון הזה באמת הוא העולם הבא כי הוא הנברא בהכנה המצטרכת לדבר הזה',
];
const text = (k: number, len: number) => Array.from({ length: len }, (_, j) => FILL[(k + j) % FILL.length]).join(', ') + '.';
let n = 0;
const units: ContentUnit[] = [];
const add = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
  units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: 2, language: 'he', ...extra } as ContentUnit);
add('main_title', 'עטרת צבי', { hierarchyLevel: 0 });
add('main_source', text(0, 3));
const PERAKIM = ['פרק א', 'פרק ב', 'פרק ג'];
PERAKIM.forEach((p, i) => {
  add('chapter', p, { hierarchyLevel: 1 });
  add('subtitle', ['בעבודת הקרקע', 'במלאכת הכפיים', 'במסחר ובאומנות'][i], { hierarchyLevel: 2 });
  for (let k = 0; k < 6; k++) add('main_source', text(i + k, 3 + (k % 4)));
});

const settings = applyRecipeToSettingsById('single-column', DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }));
const doc = PaginationEngine.paginateDocument({ title: 'עטרת צבי', layoutType: 'single_column', units, geometry: settings.pageLayout.geometry, designSettings: settings });
const pages = (doc.pages as PageTypesetResult[]).filter(p => !p.isTitlePage);
const lines = (p: PageTypesetResult): TypesetLine[] => [...p.sourceLines, ...(p.column2Lines ?? []), ...(p.marginLines ?? [])];
const textOf = (l: TypesetLine) => l.words.filter(w => !w.isSpace && w.text.trim()).map(w => w.text.trim()).join(' ');


const para = settings.roleStyles.main_source.paragraph;
check('the one-column design is trained (not a bare layout type)', settings.layout.layoutType === 'single_column' && para.indentMode === 'chalon_opening_word' && (para.openingWordsBold ?? 0) >= 1 && (para.openingWordsScale ?? 1) > 1,
  `${para.indentMode} / ${para.openingWordsBold} / ${para.openingWordsScale}`);
check('the sefer type is prose', settings.pageLayout?.seferType === 'prose', String(settings.pageLayout?.seferType));

const g = settings.pageLayout.geometry;
const contentW = g.pageWidth - g.marginInside - g.marginOutside;
const body = (l: TypesetLine) => l.role === 'main_source';

// every paragraph: first word bold and larger; line 2 starts under line 1's second word
let paras = 0, boldBig = 0, chalonOk = 0, chalonParas = 0;
const seen = new Set<string>();
for (const p of pages) {
  const plan = PdfExporter.buildPageRenderPlan(p);
  const pl = plan.lines.filter(l => l.role === 'main_source');
  for (let i = 0; i < pl.length; i++) {
    const l = pl[i];
    if (seen.has(l.unitId)) continue;
    seen.add(l.unitId);
    paras++;
    const ws = [...l.words].sort((a, b) => b.xRight - a.xRight);
    const first = ws[0];
    const rest = ws.slice(1);
    const bodySize = Math.min(...rest.map(w => w.fontSizePt ?? 99));
    if (first && first.isBold && (first.fontSizePt ?? 0) > bodySize + 0.5) boldBig++;
    const l2 = pl[i + 1];
    if (l2 && l2.unitId === l.unitId && ws[1]) {
      chalonParas++;
      const l2Right = Math.max(...l2.words.map(w => w.xRight));
      if (Math.abs(l2Right - ws[1].xRight) < 2.5 && l2Right < l.xRight - 10) chalonOk++;
      else if (chalonParas - chalonOk <= 2) console.log('   chalon off:', l2Right.toFixed(1), ws[1].xRight.toFixed(1), l.xRight.toFixed(1));
    }
  }
}
check('the first word of every paragraph is bold and larger', paras > 0 && boldBig === paras, `${boldBig}/${paras}`);
check('line 2 of a paragraph starts under the first line\'s second word (the chalon)', chalonParas > 0 && chalonOk === chalonParas, `${chalonOk}/${chalonParas}`);

// every drawn word inside the text block; no two lines overlap
let spill = 0, overlaps = 0;
for (const p of pages) {
  const plan = PdfExporter.buildPageRenderPlan(p);
  const left = (p.geometry as any).textLeftPt ?? g.marginInside;
  for (const lc of plan.lines) for (const w of lc.words) if (w.xLeft < left - 0.75 || w.xRight > left + contentW + 0.75) spill++;
  const ls = lines(p);
  for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
    const a = ls[i], b = ls[j];
    if (Math.min(a.yBottom!, b.yBottom!) - Math.max(a.yTop!, b.yTop!) > 1 && Math.min(a.xRight!, b.xRight!) - Math.max(a.xLeft!, b.xLeft!) > 1) overlaps++;
  }
}
check('every word stays inside the text block', spill === 0, `${spill} outside`);
check('no two lines overlap', overlaps === 0, `${overlaps}`);

// the sefer name in a rounded shaded plaque, clear of the text
const deco1 = pageDecorations(pages[0]);
const titleLine = lines(pages[0]).find(l => l.role === 'main_title')!;
const pq = deco1.plaques[0];
check('the sefer name sits in a plaque', deco1.plaques.length === 1 && !!titleLine && pq.x < titleLine.xLeft! + (contentW - titleLine.width) / 2 && pq.x + pq.w > (contentW + titleLine.width) / 2 && pq.y < titleLine.yTop! && pq.y + pq.h > titleLine.yBottom!,
  pq ? `${pq.x.toFixed(0)}+${pq.w.toFixed(0)} × ${pq.y.toFixed(0)}+${pq.h.toFixed(0)}` : 'none');
const others = lines(pages[0]).filter(l => l.role !== 'main_title');
check('the plaque touches no other line, and stays on the page', !!pq && pq.y > -g.marginTop + 4 && others.every(l => l.yTop! > pq.y + pq.h || l.yBottom! < pq.y));

// a small ornament before each new perek that does not open its page
const allDecos = pages.map(pageDecorations);
const dividers = allDecos.reduce((a, d) => a + d.dividers.length, 0);
const midChapters = pages.reduce((a, p) => {
  const ls = [...p.sourceLines].sort((x, y) => x.yBaseline - y.yBaseline);
  return a + ls.filter((l, i) => l.role === 'chapter' && i > 0 && ls[i - 1].unitId !== l.unitId && ls[i - 1].role === 'main_source').length;
}, 0);
check('an ornament before each perek that starts mid-page', midChapters > 0 && dividers === midChapters, `${dividers}/${midChapters}`);
let divHits = 0;
pages.forEach((p, i) => { for (const d of allDecos[i].dividers) for (const l of lines(p)) if (l.yBottom! > d.y && l.yTop! < d.y + d.h) divHits++; });
check('the ornaments touch no line', divHits === 0, `${divHits}`);

// running head: book name and perek, the folio on the outer corner
const headText = (p: PageTypesetResult) => (p.vilnaHeader?.items ?? []).filter(i => i.kind === 'title').map(i => i.words.map(w => w.text).join(' ')).join(' | ');
const headOk = pages.filter(p => /עטרת/.test(headText(p)) && /פרק/.test(headText(p)) && (p.vilnaHeader?.items ?? []).some(i => i.kind === 'folio'));
check('every running head names the book and the perek, with the page number', headOk.length === pages.length, `${headOk.length}/${pages.length}; e.g. ${headText(pages[1])}`);
const opensB = pages.find(p => { const f = [...p.sourceLines].sort((a, b) => a.yBaseline - b.yBaseline)[0]; return f?.role === 'chapter'; });
check('a page that opens with a new perek names that perek', !opensB || (opensB.runningChapter ?? '') === (units.find(u => u.id === [...opensB.sourceLines].sort((a, b) => a.yBaseline - b.yBaseline)[0].unitId)?.rawText ?? ''), opensB?.runningChapter ?? 'no such page');

// nothing lost
const srcWords = units.reduce((s, u) => s + u.rawText.split(/\s+/).filter(Boolean).length, 0);
const placed = pages.reduce((s, p) => s + lines(p).reduce((a, l) => a + l.words.filter(w => !w.isSpace && w.text.trim()).length, 0), 0);
check('no word is lost', placed === srcWords, `${placed}/${srcWords}`);

// the index: an entry per perek, with the page it is on
const toc = buildTocFromBook(doc as any, doc.pages, 0, { maxLevel: 2 });
const perekEntries = toc.filter(e => /^פרק/.test(e.title));
check('the index lists every perek with its page', perekEntries.length === PERAKIM.length && perekEntries.every(e => !!e.folioLabel), perekEntries.map(e => `${e.title}·${e.folioLabel}`).join(', '));
const shifted = PdfExporter.shiftBodyFolios(pages, 2, 'single_column', settings.pageElements);
check('with the index counted in the numbering, the body moves on by the index pages', shifted[0].folioDisplay === 'ג' && shifted[1].folioDisplay === 'ד', `${shifted[0].folioDisplay}, ${shifted[1].folioDisplay}`);
const fHead = shifted[0].vilnaHeader?.items.find(i => i.kind === 'folio');
check('… and the folio in the head moves with it', !!fHead && fHead.words.some(w => w.text === 'ג'));

// an existing book keeps its own design: only a new single-column design is trained
const plainOld = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
check('a book without the design gets no plaque or ornament', pageDecorations({ ...pages[0], designSettings: plainOld } as PageTypesetResult).plaques.length === 0);

// the other designs from the prints: a framed sefer name, grey tab headings
// with a rule under them, and a grey band behind the running head
const v2 = applyFeatureStrings(settings, [
  'heading-plaque(role=main_title, style=frame, frame=chumash_cartouche)',
  'heading-plaque(role=chapter, style=tab)',
  'head-band',
]);
check('the frame / tab / head-band strings apply cleanly', v2.errors.length === 0, v2.errors.join('; '));
const doc2 = PaginationEngine.paginateDocument({ title: 'עטרת צבי', layoutType: 'single_column', units, geometry: v2.settings.pageLayout.geometry, designSettings: v2.settings });
const pages2 = (doc2.pages as PageTypesetResult[]).filter(p => !p.isTitlePage);
const d2 = pages2.map(pageDecorations);
const hits = (a: { x: number; y: number; w: number; h: number }, l: TypesetLine) => {
  return a.y < l.yBottom! && a.y + a.h > l.yTop!;
};
const frame = d2[0].plaques.find(q => q.kind === 'frame');
const t2 = lines(pages2[0]).find(l => l.role === 'main_title')!;
check('the sefer name sits inside a frame', !!frame && frame.y < t2.yTop! && frame.y + frame.h > t2.yBottom!,
  frame ? `${frame.y.toFixed(1)}+${frame.h.toFixed(1)} vs ${t2.yBaseline.toFixed(1)}` : 'none');
check('the frame touches no other line', !!frame && lines(pages2[0]).filter(l => l.role !== 'main_title').every(l => !hits(frame, l)));
const tabs = d2.flatMap((d, i) => d.plaques.filter(q => q.kind === 'tab').map(q => ({ q, i })));
const chapters2 = pages2.reduce((a, p) => a + lines(p).filter(l => l.role === 'chapter').length, 0);
check('every perek heading gets a tab', tabs.length === chapters2 && chapters2 === PERAKIM.length, `${tabs.length}/${chapters2}`);
check('each tab has its rule and stays in the column', tabs.every(({ q }) => (q.ruleW ?? 0) > 0 && q.x >= -0.5 && q.x + q.w <= contentW + 0.5));
check('a tab touches no body line', tabs.every(({ q, i }) => lines(pages2[i]).filter(l => body(l)).every(l => !hits(q, l))));
const bands = d2.filter(d => d.headBand);
check('the running head sits on a grey band on every page', bands.length === pages2.length && bands.every((d, i) => {
  const b = d.headBand!;
  const firstText = Math.min(...lines(pages2[i]).map(l => l.yTop!));
  return b.h > 6 && b.y + b.h <= firstText + 0.5;
}), `${bands.length}/${pages2.length}`);
check('the plain design has no band', allDecos.every(d => !d.headBand));


// side glosses (the user's print, 2026-12-18 005627): short notes in the
// outer margin beside the paragraph they belong to
const gUnits: ContentUnit[] = [];
let gn = 0;
const gAdd = (role: ContentUnit['role'], rawText: string) => gUnits.push({ id: `g${gn}`, role, rawText, styleName: role, order: gn++, hierarchyLevel: 2, language: 'he' } as ContentUnit);
gAdd('chapter', 'פרק א');
for (let k = 0; k < 14; k++) {
  if (k % 2 === 0) gAdd('side_note', ['טבע האדם וחובתו בעולמו', 'שורש העבודה', 'התענוג האמיתי הוא בעולם הבא והכנה אליו'][k % 3]);
  gAdd('main_source', text(k, 2 + (k % 3)));
}
const gSettings = { ...settings, pageLayout: { ...settings.pageLayout, geometry: { ...settings.pageLayout.geometry, marginOutside: 110 } } };
const gDoc = PaginationEngine.paginateDocument({ title: 'עטרת צבי', layoutType: 'single_column', units: gUnits, geometry: gSettings.pageLayout.geometry, designSettings: gSettings });
const gPages = (gDoc.pages as PageTypesetResult[]).filter(p => !p.isTitlePage);
const gLines = gPages.flatMap(p => (p.marginLines ?? []).filter(l => l.role === 'side_note'));
const gW = gSettings.pageLayout.geometry.pageWidth - gSettings.pageLayout.geometry.marginInside - 110;
check('side glosses go in the margin, not into the text', gLines.length > 0 && gPages.every(p => !p.sourceLines.some(l => l.role === 'side_note')), `${gLines.length} lines`);
check('every gloss word is placed', gLines.reduce((a, l) => a + l.words.filter(w => !w.isSpace && w.text.trim()).length, 0) === gUnits.filter(u => u.role === 'side_note').reduce((a, u) => a + u.rawText.split(/\s+/).length, 0));
check('glosses sit in the OUTER margin (mirrored per page) and inside the paper', gPages.every(p => {
  const ml = (p.marginLines ?? []).filter(l => l.role === 'side_note');
  const left = p.geometry.textLeftPt === p.geometry.marginOutside;
  return ml.every(l => (left ? l.xRight! <= -4 && textBlockLeft(p.geometry) + l.xLeft! >= 4 : l.xLeft! >= gW + 4 && textBlockLeft(p.geometry) + l.xRight! <= p.geometry.pageWidth - 4));
}));
check('each gloss starts level with its paragraph', gPages.every(p => {
  const ml = (p.marginLines ?? []).filter(l => l.role === 'side_note');
  const firsts = new Map<string, TypesetLine>();
  for (const l of ml) if (l.unitId && !firsts.has(l.unitId)) firsts.set(l.unitId, l);
  return [...firsts.values()].every(gl => {
    const i = gUnits.findIndex(u => u.id === gl.unitId);
    const para = p.sourceLines.find(l => l.unitId === gUnits[i + 1]?.id);
    return !para || Math.abs(gl.yTop! - (para.yBaseline - para.ascent)) < 1 || gl.yTop! > para.yBaseline - para.ascent;
  });
}));
check('glosses never overlap each other', gPages.every(p => {
  const ml = (p.marginLines ?? []).filter(l => l.role === 'side_note').sort((a, b) => a.yTop! - b.yTop!);
  return ml.every((l, i) => i === 0 || l.yTop! >= ml[i - 1].yBottom! - 0.01);
}));
const out = process.argv[2];
if (out) {
  fs.mkdirSync(out, { recursive: true });
  pages.slice(0, 4).forEach((p, i) => fs.writeFileSync(path.join(out, `oc-${i + 1}.png`), (PdfExporter.renderPageToCanvas(p, 2) as any).toBuffer('image/png')));
  gPages.slice(0, 2).forEach((p, i) => fs.writeFileSync(path.join(out, `oc3-${i + 1}.png`), (PdfExporter.renderPageToCanvas(p, 2) as any).toBuffer('image/png')));
  pages2.slice(0, 3).forEach((p, i) => fs.writeFileSync(path.join(out, `oc2-${i + 1}.png`), (PdfExporter.renderPageToCanvas(p, 2) as any).toBuffer('image/png')));
  console.log('wrote', out);
}
console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAIL`);
process.exit(fails === 0 ? 0 : 1);
