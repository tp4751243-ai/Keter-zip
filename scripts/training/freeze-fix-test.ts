/**
 * v0.10.86 — the freeze fix (opening a book over another one, and
 * redesigning a page, froze the window on a big book).
 *
 *  1. Laid-out pages travel packed from the layout worker: after unpacking,
 *     every line and word is the same as before (only the per-letter
 *     shaping records are trimmed to the first glyph and the marks), and
 *     the packed form is much smaller.
 *  2. The undo history shares the paragraphs instead of deep-copying the
 *     book: opening a book records no change, an edit is one undo step, and
 *     undo gives the old paragraphs back.
 *
 * Run: npx tsx scripts/training/freeze-fix-test.ts
 */
import { serialize } from 'node:v8';
import { packPages, unpackPages, isPackedPages } from '../../src/engine/layout-transport';
import { UndoRedoHistoryManager } from '../../src/engine/project-persistence';
import type { PageTypesetResult } from '../../src/types/typesetter';
import type { UndoRedoSnapshotState } from '../../src/engine/project-persistence';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed++;
};

// ---------------------------------------------------------------- 1. transport
const glyph = (ch: string, isMark = false) => ({ char: ch, glyphId: ch.charCodeAt(0), xAdvance: isMark ? 0 : 5, isMark, markType: isMark ? 'nikud' : undefined });
const word = (text: string, unitId: string, marks = false) => ({
  text, width: text.length * 5, isSpace: false, isBold: false, isItalic: false, isDibbur: false, footnoteMarker: false,
  unitId, role: 'main_source', linkedSourceId: unitId,
  glyphs: [...text].flatMap(c => (marks ? [glyph(c), glyph('\u05B8', true)] : [glyph(c)])),
});
const space = (unitId: string) => ({ text: ' ', width: 2.5, isSpace: true, isBold: false, isItalic: false, isDibbur: false, footnoteMarker: false, unitId, glyphs: [] });
const lineOf = (unitId: string, n: number, marks = false) => ({
  lineIndex: 0, width: 300, targetWidth: 300, xStart: 0, yBaseline: 20, height: 14, ascent: 10, descent: 4,
  role: 'main_source', unitId, fontFamily: 'Frank Ruhl Libre', fontSizePt: 12,
  words: Array.from({ length: n }, (_, i) => [word(`מילה${i}`, unitId, marks && i === 0), space(unitId)]).flat(),
});
const pages = Array.from({ length: 30 }, (_, p) => ({
  pageNumber: p + 1,
  sourceLines: Array.from({ length: 20 }, (_, l) => lineOf(`u-${p}-${l}`, 12, l === 0)),
  rashiLines: [], tosafotLines: [], footnoteLines: [],
  marginLines: Array.from({ length: 40 }, (_, l) => lineOf(`m-${p}-${l}`, 8)),
})) as unknown as PageTypesetResult[];

const strip = (ps: unknown) => JSON.stringify(ps, (k, v) => (k === 'glyphs' ? undefined : v));
const before = strip(pages);
const packed = packPages(pages);
check('transport: the originals are not changed', strip(pages) === before && (pages[0].sourceLines[1].words[0].glyphs?.length ?? 0) > 0);
const cloned = structuredClone(packed);
check('transport: packed pages are recognised', isPackedPages(cloned));
const back = unpackPages(cloned);
check('transport: every line and word comes back the same', strip(back) === before);
const w0 = back[0]!.sourceLines[0].words[0];
check('transport: a word with niqqud keeps its marks', w0.glyphs.length > 0 && w0.glyphs.some(g => g.isMark) && !w0.glyphs[0].isMark, JSON.stringify(w0.glyphs.map(g => g.isMark)));
check('transport: a word without marks drops its shaping records', back[0]!.sourceLines[1].words[0].glyphs.length === 0);
const full = serialize(pages).length;
const small = serialize(packed).length;
check('transport: the packed pages are much smaller', small < full * 0.5, `${full} → ${small} bytes`);

// ---------------------------------------------------------------- 2. history
const units = Array.from({ length: 2000 }, (_, i) => ({ id: `u${i}`, role: 'main_source', rawText: `פסקה ${i}` }));
const state = (contentUnits: typeof units): UndoRedoSnapshotState =>
  ({
    documentTitle: 'ספר', layoutType: 'single_column', geometry: { pageWidth: 400, pageHeight: 600 }, contentUnits,
    explicitLinks: [], kneeSettings: {}, sourceFontSize: 12, commentaryFontSize: 9, selectedFont: 'a', selectedRashiFont: 'b',
    selectedTosafotFont: 'c', enableOrnaments: true, currentPageIndex: 0, projectRules: [], localOverrides: [],
  }) as unknown as UndoRedoSnapshotState;

const mgr = new UndoRedoHistoryManager(state([]));
const opened = state(units);
mgr.reset(opened);
check('history: opening a book is not a change', mgr.recordChange({ ...opened }, 'x') === false && !mgr.canUndo());
const edited = units.map((u, i) => (i === 7 ? { ...u, rawText: 'שונה' } : u));
check('history: an edit is one undo step', mgr.recordChange(state(edited), 'edit', 'e', false) === true && mgr.canUndo());
const undone = mgr.undo();
check('history: undo gives the old paragraph back', undone?.contentUnits[7].rawText === 'פסקה 7');
check('history: applying the undone state is not a new change', mgr.recordChange(undone!, 'x') === false && mgr.canRedo());
const redone = mgr.redo();
check('history: redo gives the edit back', redone?.contentUnits[7].rawText === 'שונה');
const t0 = performance.now();
for (let i = 0; i < 50; i++) mgr.recordChange(state(redone!.contentUnits.map((u, k) => (k === i ? { ...u, rawText: `${u.rawText}!` } : u))), 'edit', 'e', false);
const ms = performance.now() - t0;
check('history: 50 edits on a 2,000-paragraph book are quick', ms < 500, `${Math.round(ms)} ms`);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
