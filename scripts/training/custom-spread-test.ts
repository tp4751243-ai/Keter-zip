/**
 * v0.10.43 — the custom spread studio: mirroring, resizing, snapping,
 * renaming, linked streams, the left page's own boxes, footnotes routed to
 * the footnotes box on their anchor's page, and the Rav-Text wrap.
 *
 *   npx tsx scripts/training/custom-spread-test.ts
 */
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { makeCustomLayoutBox } from '../../src/engine/custom-layout-engine';
import {
  addBox,
  assignDocxToStream,
  defaultSpread,
  deleteBox,
  linkBoxToStream,
  mirrorSpread,
  mirroredX,
  prepareStreamUnits,
  renameBox,
  resizeBoxByHandle,
  snapBox,
  spreadToDesign,
  spreadUnits,
  streamChain,
  updateBox,
  type CustomSpreadLayout,
} from '../../src/engine/custom-spread';
import type { ContentUnit, TypesetLine } from '../../src/types/typesetter';
import type { CustomLayoutBox } from '../../src/types/design-settings';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

// ── geometry helpers ──────────────────────────────────────────────────────
check('mirrored X = 100 − x − width', mirroredX({ xPct: 10, widthPct: 30 }) === 60);
const sp0 = defaultSpread('rav_text');
check('a fresh spread has both pages', sp0.rightPageBoxes.length === 4 && sp0.leftPageBoxes.length === 4);
check('the left page is the mirror of the right', sp0.rightPageBoxes.every((b, i) => Math.abs(sp0.leftPageBoxes[i].xPct - (100 - b.xPct - b.widthPct)) < 0.01));
check('the main text runs on from the right page to the left (one stream)', streamChain(sp0, 'main').map(c => c.side).join(',') === 'right,left');

const r = makeCustomLayoutBox('main_text', 20, 20, 40, 40);
const se = resizeBoxByHandle(r, 'se', 10, 5);
check('the SE handle grows width and height, top-left fixed', se.xPct === 20 && se.yPct === 20 && se.widthPct === 50 && se.heightPct === 45);
const nw = resizeBoxByHandle(r, 'nw', -5, -10);
check('the NW handle moves the top-left, bottom-right fixed', nw.xPct === 15 && nw.yPct === 10 && nw.xPct + nw.widthPct === 60 && nw.yPct + nw.heightPct === 60);
const tiny = resizeBoxByHandle(r, 'e', -100, 0);
check('a resize never goes below the minimum width', tiny.widthPct >= 10 && tiny.xPct === 20);
const other = makeCustomLayoutBox('commentary', 70, 0, 30, 100);
const snapped = snapBox({ ...r, xPct: 9.4, widthPct: 60 }, [other], { thresholdPct: 1.5 });
check('a dragged box snaps its edge to a neighbour and shows the guide', Math.abs(snapped.box.xPct + snapped.box.widthPct - 70) < 0.01 && snapped.guides.some(g => g.axis === 'x' && Math.abs(g.pos - 70) < 0.01));

// ── mirroring / sync ──────────────────────────────────────────────────────
let sp: CustomSpreadLayout = { ...sp0, mirrorMode: 'none' };
const rMain = sp.rightPageBoxes.find(b => b.streamId === 'main')!;
sp = updateBox(sp, 'right', { ...rMain, xPct: 30 });
check('without sync, the left page stays as it was', sp.leftPageBoxes.find(b => b.pairId === rMain.pairId)!.xPct === sp0.leftPageBoxes.find(b => b.pairId === rMain.pairId)!.xPct);
const m = mirrorSpread(sp, 'right');
const lm = m.leftPageBoxes.find(b => b.streamId === 'main')!;
check('Mirror Right → Left copies the new position flipped', Math.abs(lm.xPct - (100 - 30 - rMain.widthPct)) < 0.01);
check('the mirrored copy keeps stream and name', lm.streamId === 'main' && lm.labelHe === rMain.labelHe);
const back = mirrorSpread({ ...m, leftPageBoxes: m.leftPageBoxes.map(b => (b.streamId === 'main' ? { ...b, yPct: 5 } : b)) }, 'left');
check('Mirror Left → Right copies the left page back', back.rightPageBoxes.find(b => b.streamId === 'main')!.yPct === 5);
let sync: CustomSpreadLayout = { ...m, mirrorMode: 'sync' };
const rm2 = sync.rightPageBoxes.find(b => b.streamId === 'main')!;
sync = updateBox(sync, 'right', resizeBoxByHandle(rm2, 'e', 4, 0));
const lm2 = sync.leftPageBoxes.find(b => b.pairId === rm2.pairId)!;
const rm3 = sync.rightPageBoxes.find(b => b.id === rm2.id)!;
check('Sync Spread mirrors a resize live', Math.abs(lm2.xPct - (100 - rm3.xPct - rm3.widthPct)) < 0.01 && lm2.widthPct === rm3.widthPct);
const added = addBox(sync, 'left', makeCustomLayoutBox('side_note', 0, 50, 12, 20, 'ציון'));
check('Sync Spread adds the twin on the other page', added.rightPageBoxes.length === sync.rightPageBoxes.length + 1);
const addedBox = added.leftPageBoxes[added.leftPageBoxes.length - 1];
const deleted = deleteBox(added, 'left', addedBox.id);
check('Sync Spread deletes both twins', deleted.rightPageBoxes.length === sync.rightPageBoxes.length && deleted.leftPageBoxes.length === sync.leftPageBoxes.length);

// ── rename ────────────────────────────────────────────────────────────────
const renamed = renameBox(sync, 'right', rm2.id, 'גמרא');
check('renaming a box renames its stream', renamed.boxStreams.find(s => s.id === 'main')!.name === 'גמרא');
check('renaming updates the box on both pages', [...renamed.rightPageBoxes, ...renamed.leftPageBoxes].filter(b => b.streamId === 'main').every(b => b.labelHe === 'גמרא'));
check('the rename reaches the design (stream id stays)', spreadToDesign(renamed).streams!.some(s => s.id === 'main' && s.name === 'גמרא'));

// ── linking ───────────────────────────────────────────────────────────────
const comm = sync.leftPageBoxes.find(b => b.role === 'commentary')!;
const linked = linkBoxToStream(sync, 'left', comm.id, 'main');
check('a box linked to Main Text continues it', linked.leftPageBoxes.find(b => b.id === comm.id)!.streamId === 'main' && streamChain(linked, 'main').length === 3);
const indep = linkBoxToStream(linked, 'left', comm.id, 'new');
const newSid = indep.leftPageBoxes.find(b => b.id === comm.id)!.streamId!;
check('a box made independent gets its own stream', newSid !== 'main' && indep.boxStreams.some(s => s.id === newSid));

// ── units for a stream ────────────────────────────────────────────────────
const word = (n: number, w = 'מלה') => Array.from({ length: n }, (_, i) => `${w}${i % 7 === 0 ? 'ות' : ''}`).join(' ');
const docUnits: ContentUnit[] = [
  { id: 'p1', role: 'regular_paragraph', rawText: word(40), styleName: 'Normal', order: 1, hierarchyLevel: 2 },
  { id: 'f1', role: 'footnote', rawText: 'הערה אחת', styleName: 'Footnote', order: 2, hierarchyLevel: 4, footnoteAnchorUnitId: 'p1', footnoteNumber: 1 },
];
const prep = prepareStreamUnits(docUnits, 'rashi1', makeCustomLayoutBox('commentary', 0, 0, 20, 100));
check('a commentary stream makes its paragraphs commentary', prep.body.every(u => u.role === 'primary_comment' && u.customStreamId === 'rashi1'));
check('footnotes are split off with the anchor re-pointed', prep.footnotes.length === 1 && prep.footnotes[0].footnoteAnchorUnitId === 'rashi1:p1' && !prep.footnotes[0].customStreamId);

// ── pagination ────────────────────────────────────────────────────────────
const paginate = (design: ReturnType<typeof spreadToDesign>, units: ContentUnit[]) => {
  const settings = DesignSettingsEngine.createDefaultSettings({ layoutType: 'custom_layout' });
  settings.pageLayout = { ...settings.pageLayout, customLayout: design };
  return PaginationEngine.paginateDocument({
    title: 'בדיקה',
    layoutType: 'custom_layout',
    units,
    geometry: settings.pageLayout.geometry,
    designSettings: settings,
  });
};
const allLines = (pg: any): TypesetLine[] => [
  ...(pg.sourceLines ?? []), ...(pg.rashiLines ?? []), ...(pg.tosafotLines ?? []), ...(pg.footnoteLines ?? []), ...(pg.sideNoteLines ?? []),
];

// Left page uses its own boxes: a main box on the right 55 % of the recto, mirrored on the verso.
{
  const right: CustomLayoutBox[] = [{ ...makeCustomLayoutBox('main_text', 45, 0, 55, 100, 'טקסט'), streamId: 'main' }];
  let s: CustomSpreadLayout = { ...defaultSpread('single_column'), rightPageBoxes: right, leftPageBoxes: [], boxStreams: [{ id: 'main', name: 'טקסט', parsedContent: [], extractedFootnotes: [] }] };
  s = mirrorSpread(s, 'right');
  const body: ContentUnit[] = Array.from({ length: 30 }, (_, i) => ({ id: `u${i}`, role: 'regular_paragraph' as const, rawText: word(60), styleName: 'Normal', order: i + 1, hierarchyLevel: 2 }));
  s = assignDocxToStream(s, 'main', 'a.docx', body);
  const doc = paginate(spreadToDesign(s, 'single_column'), spreadUnits(s));
  const cw = doc.geometry.pageWidth - doc.geometry.marginInside - doc.geometry.marginOutside;
  const p0 = allLines(doc.pages[0]);
  const p1 = allLines(doc.pages[1] ?? {});
  check('the book has at least two pages', doc.pages.length >= 2, `${doc.pages.length}`);
  check('the right page (folio 1) uses the right page\'s boxes', p0.length > 0 && p0.every(l => (l.xLeft ?? 0) >= cw * 0.45 - 1));
  check('the left page (folio 2) uses the left page\'s boxes', p1.length > 0 && p1.every(l => (l.xRight ?? cw) <= cw * 0.55 + 1));
}

// Streams: each box shows only its own stream's text.
{
  let s = defaultSpread('two_column');
  const mainBox = s.rightPageBoxes.find(b => b.streamId === 'main')!;
  const commBox = s.rightPageBoxes.find(b => b.role === 'commentary')!;
  s = assignDocxToStream(s, 'main', 'main.docx', Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, role: 'regular_paragraph' as const, rawText: word(50, 'עיקר'), styleName: 'Normal', order: i, hierarchyLevel: 2 })));
  s = assignDocxToStream(s, commBox.streamId!, 'comm.docx', Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, role: 'regular_paragraph' as const, rawText: word(50, 'פירוש'), styleName: 'Normal', order: i, hierarchyLevel: 2 })));
  const units = spreadUnits(s);
  const doc = paginate(spreadToDesign(s, 'two_column'), units);
  const byId = new Map(units.map(u => [u.id, u]));
  const lines = doc.pages.flatMap(allLines);
  const leftCommIds = new Set(s.leftPageBoxes.filter(b => b.streamId === commBox.streamId).map(b => b.id));
  const wrong = lines.filter(l => {
    const u = byId.get(l.unitId);
    if (!u?.customStreamId) return false;
    const box = [...s.rightPageBoxes, ...s.leftPageBoxes].find(b => b.id === l.customLayoutBoxId);
    return !box || box.streamId !== u.customStreamId;
  });
  check('every line of a stream is in a box of that stream', lines.length > 0 && wrong.length === 0, `${wrong.length} misplaced`);
  check('the commentary stream continues on the left page\'s linked box', lines.some(l => leftCommIds.has(l.customLayoutBoxId ?? '')));
  check('the main box got main text', lines.some(l => l.customLayoutBoxId === mainBox.id));
}

// Footnotes: in the footnotes box, on the page of their anchor (never before).
{
  let s = defaultSpread('single_column');
  const body: ContentUnit[] = Array.from({ length: 24 }, (_, i) => ({ id: `b${i}`, role: 'regular_paragraph' as const, rawText: word(70), styleName: 'Normal', order: i, hierarchyLevel: 2 }));
  const notes: ContentUnit[] = [
    { id: 'n1', role: 'footnote', rawText: 'הערה ראשונה', styleName: 'Footnote', order: 99, hierarchyLevel: 4, footnoteAnchorUnitId: 'b1', footnoteNumber: 1 },
    { id: 'n2', role: 'footnote', rawText: 'הערה שנייה', styleName: 'Footnote', order: 100, hierarchyLevel: 4, footnoteAnchorUnitId: 'b20', footnoteNumber: 2 },
  ];
  s = { ...s, rightPageBoxes: s.rightPageBoxes.filter(b => b.role !== 'footnote'), leftPageBoxes: s.leftPageBoxes.filter(b => b.role !== 'footnote') };
  s = assignDocxToStream(s, 'main', 'fn.docx', [...body, ...notes]);
  check('a file with footnotes adds a footnotes box to both pages', s.rightPageBoxes.some(b => b.role === 'footnote') && s.leftPageBoxes.some(b => b.role === 'footnote'));
  const doc = paginate(spreadToDesign(s, 'single_column'), spreadUnits(s));
  const pageOf = (unitId: string) => doc.pages.findIndex(p => allLines(p).some(l => l.unitId === unitId));
  const fnBoxIds = new Set([...s.rightPageBoxes, ...s.leftPageBoxes].filter(b => b.role === 'footnote').map(b => b.id));
  const noteLines = doc.pages.flatMap(p => p.footnoteLines ?? []);
  check('the footnotes are typeset in the footnotes box', noteLines.length >= 2 && noteLines.every(l => fnBoxIds.has(l.customLayoutBoxId ?? '')));
  check('note 1 is on its anchor\'s page', pageOf('main:n1') === pageOf('main:b1'), `${pageOf('main:n1')} vs ${pageOf('main:b1')}`);
  check('note 2 waits for its anchor (a later page)', pageOf('main:n2') >= pageOf('main:b20') && pageOf('main:n2') > 0, `${pageOf('main:n2')} vs ${pageOf('main:b20')}`);
}

// Rav-Text wrap: a short Rashi frees its column; the Gemara widens under it.
{
  const mk = (rav: boolean) => {
    let s = defaultSpread('rav_text');
    s = { ...s, rightPageBoxes: s.rightPageBoxes.filter(b => b.role !== 'footnote'), leftPageBoxes: s.leftPageBoxes.filter(b => b.role !== 'footnote'), ravTextConfig: { enabled: rav, gutterPt: 9 } };
    const rashi = s.rightPageBoxes.find(b => b.role === 'commentary' && b.xPct < 10)!;
    const tos = s.rightPageBoxes.find(b => b.role === 'commentary' && b.xPct > 50)!;
    s = assignDocxToStream(s, 'main', 'g.docx', Array.from({ length: 20 }, (_, i) => ({ id: `g${i}`, role: 'main_source' as const, rawText: word(80, 'גמרא'), styleName: 'Normal', order: i, hierarchyLevel: 2 })));
    s = assignDocxToStream(s, rashi.streamId!, 'r.docx', [{ id: 'r0', role: 'primary_comment', rawText: word(30, 'רשי'), styleName: 'Rashi', order: 1, hierarchyLevel: 3 }]);
    s = assignDocxToStream(s, tos.streamId!, 't.docx', Array.from({ length: 20 }, (_, i) => ({ id: `t${i}`, role: 'secondary_comment' as const, rawText: word(80, 'תוס'), styleName: 'Tos', order: i, hierarchyLevel: 3 })));
    const doc = paginate(spreadToDesign(s, 'rav_text'), spreadUnits(s));
    return { doc, s, rashi };
  };
  const off = mk(false);
  const on = mk(true);
  const cw = on.doc.geometry.pageWidth - on.doc.geometry.marginInside - on.doc.geometry.marginOutside;
  const rashiRight = ((on.rashi.xPct + on.rashi.widthPct) / 100) * cw;
  const gemara = (d: typeof on.doc) => (d.pages[0].sourceLines ?? []) as TypesetLine[];
  check('without the wrap, the Gemara stays in its own column', gemara(off.doc).every(l => (l.xLeft ?? 0) >= rashiRight - 1));
  const wide = gemara(on.doc).filter(l => (l.xLeft ?? 0) < rashiRight - 10);
  check('with the wrap, the Gemara widens under the short Rashi', wide.length > 0, `${wide.length} widened lines`);
  const rashiLines = (on.doc.pages[0].rashiLines ?? []) as TypesetLine[];
  const rashiBottom = Math.max(...rashiLines.map(l => (l.yTop ?? 0) + l.height));
  check('the widened lines start below Rashi\'s last line + the gutter', wide.every(l => (l.yTop ?? 0) >= rashiBottom + 9 - 0.5));
  const words = (d: typeof on.doc) => d.pages.flatMap(allLines).reduce((n, l) => n + l.words.filter(w => !w.isSpace).length, 0);
  check('the wrap loses no text', words(on.doc) === words(off.doc), `${words(on.doc)} vs ${words(off.doc)}`);
  check('the wrap fits more on the first page', gemara(on.doc).reduce((n, l) => n + l.words.length, 0) > gemara(off.doc).reduce((n, l) => n + l.words.length, 0));
}

// v0.10.44 — the same book in every box (the user's Kedushat Levi in the
// Gemara, Rashi and Tosafot boxes): headings, short and long paragraphs in
// each stream. No line may ever print over another — the Rav-Text wrap
// once let a "finished" box find more text on the second pass and print
// into the column its neighbour had widened into.
{
  let s = defaultSpread('rav_text');
  const book = (tag: string, role: ContentUnit['role']): ContentUnit[] => {
    const out: ContentUnit[] = [];
    let n = 0;
    for (let k = 0; k < 14; k++) {
      out.push({ id: `${tag}h${k}`, role: 'heading', rawText: `הסכמה ${k}`, styleName: 'Heading 2', order: n++, hierarchyLevel: 1 });
      const lens = [12, 140, 35, 4, 260, 60, 9];
      for (const L of lens.slice(0, 2 + (k % 5))) out.push({ id: `${tag}p${n}`, role, rawText: word(L + k, tag), styleName: 'Normal', order: n++, hierarchyLevel: 2 });
    }
    return out;
  };
  const streams = [...new Set(s.rightPageBoxes.filter(b => b.streamId && b.role !== 'footnote').map(b => b.streamId!))];
  for (const id of streams) s = assignDocxToStream(s, id, `${id}.docx`, book(id === 'main' ? 'ג' : 'פ', id === 'main' ? 'regular_paragraph' : 'primary_comment'));
  const doc = paginate(spreadToDesign(s, 'rav_text'), spreadUnits(s));
  let clashes = 0;
  let example = '';
  for (const pg of doc.pages) {
    const ls = allLines(pg).filter(l => l.words.some(w => !w.isSpace));
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j];
      const ay = a.yTop ?? a.yBaseline - a.ascent, by = b.yTop ?? b.yBaseline - b.ascent;
      const vy = Math.min(ay + a.height, by + b.height) - Math.max(ay, by);
      const vx = Math.min(a.xRight ?? 0, b.xRight ?? 0) - Math.max(a.xLeft ?? 0, b.xLeft ?? 0);
      if (vy > 1.5 && vx > 1.5) { clashes++; if (!example) example = `page ${pg.pageNumber}: ${a.customLayoutBoxId} / ${b.customLayoutBoxId}`; }
    }
  }
  check('a full book in every box: no line prints over another', clashes === 0, `${clashes} overlapping line pairs (${example})`);
}

// v0.10.44 — every line list on a page has unique line indices: the editor
// keys each line's element by them, and repeats (single-column numbered
// lines per paragraph) left the previous page's lines on screen while
// scrolling, printed over the new page.
{
  const units: ContentUnit[] = Array.from({ length: 40 }, (_, i) => ({ id: `u${i}`, role: i % 6 === 0 ? 'heading' as const : 'regular_paragraph' as const, rawText: word(i % 6 === 0 ? 3 : 25 + (i * 7) % 60, 'שורה'), styleName: 'Normal', order: i, hierarchyLevel: 2 }));
  for (const layoutType of ['single_column', 'two_column', 'rav_text', 'source_top_commentary_bottom'] as const) {
    const settings = DesignSettingsEngine.createDefaultSettings({ layoutType });
    const doc = PaginationEngine.paginateDocument({ title: 'בדיקה', layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings });
    let dups = 0;
    for (const pg of doc.pages) for (const [k, v] of Object.entries(pg)) {
      if (!k.endsWith('Lines') || !Array.isArray(v)) continue;
      const idx = (v as TypesetLine[]).map(l => l.lineIndex);
      dups += idx.length - new Set(idx).size;
    }
    check(`${layoutType}: no two lines on a page share a line index (editor keys)`, dups === 0, `${dups} repeats`);
  }
}

console.log(fails ? `\nCustom spread: ${fails} failing` : '\nCustom spread: all pass');
process.exit(fails ? 1 : 0);
