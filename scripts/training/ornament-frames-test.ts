/**
 * Ornament frames (title-page borders and the Gemara first-word box): one
 * generator for the editor, the PDF preview and the PDF.
 *
 *   npx tsx scripts/training/ornament-frames-test.ts
 */
import { ORNAMENT_FRAME_STYLES, ornamentFrameCommands, OPENING_BOX_STYLES, openingBoxCommands, openingBoxTextArea, pathToPdfSegments, scalePathData } from '../../src/engine/ornament-frames';
import { buildTitlePageBorderCommands, TITLE_PAGE_BORDER_STYLES, isTitlePageBorderStyleId } from '../../src/engine/title-page-borders';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) fails++; };
const coords = (d: string) => { const n = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number); const xs: number[] = [], ys: number[] = []; n.forEach((v, i) => (i % 2 ? ys : xs).push(v)); return { xs, ys }; };

// every ornament frame stays inside its box, on a page and on a small first-word box
for (const [w, h, label] of [[420, 595, 'A5 page'], [150, 62, 'first-word box'], [600, 300, 'wide box']] as const) {
  const bad: string[] = [];
  for (const s of ORNAMENT_FRAME_STYLES) {
    const cmds = ornamentFrameCommands(s.id, 10, 10, w, h);
    if (cmds.length < 8) bad.push(`${s.id}: ${cmds.length} commands`);
    for (const c of cmds) {
      const { xs, ys } = coords(c.d);
      if (Math.min(...xs) < 10 - 1.5 || Math.max(...xs) > 10 + w + 1.5 || Math.min(...ys) < 10 - 1.5 || Math.max(...ys) > 10 + h + 1.5) { bad.push(`${s.id} leaves the box`); break; }
    }
  }
  check(`every ornament frame is drawn inside its box (${label})`, bad.length === 0, bad.join('; '));
}

// the first-word box: every style draws, and leaves room for the word
const boxBad: string[] = [];
for (const st of OPENING_BOX_STYLES) {
  const cmds = openingBoxCommands(st, 0, 0, 150, 62, 1.1);
  const a = openingBoxTextArea(st, 0, 0, 150, 62);
  if (!cmds.length) boxBad.push(`${st}: nothing drawn`);
  if (a.w < 60 || a.h < 20) boxBad.push(`${st}: word area ${Math.round(a.w)}×${Math.round(a.h)}`);
}
check(`all ${OPENING_BOX_STYLES.length} first-word frames draw and leave room for the word`, boxBad.length === 0, boxBad.join('; '));

// title page: the new borders are offered, and drawn in the normalised space
const ids = ORNAMENT_FRAME_STYLES.map(s => s.id);
check('the title-page picker offers the new borders', ids.every(id => TITLE_PAGE_BORDER_STYLES.some(s => s.id === id) && isTitlePageBorderStyleId(id)));
const A4 = { w: 595.28, h: 841.89 };
const tp = buildTitlePageBorderCommands('swirl_scroll' as never, 12, 1, A4.w, A4.h);
const all = tp.flatMap(c => (c.type === 'path' ? [coords(c.d)] : []));
check('a title-page swirl border is drawn inside the page', tp.length > 40 && all.every(({ xs, ys }) => Math.min(...xs) >= 0 && Math.max(...xs) <= 1000 && Math.min(...ys) >= 0 && Math.max(...ys) <= 1000));
check('… and the old borders are unchanged in kind (double = two rects)', buildTitlePageBorderCommands('double', 12, 1, A4.w, A4.h).filter(c => c.type === 'rect').length === 2);

// PDF path reader: a page offset moves the WHOLE curve (the old reader moved only its start)
const d = 'M 10 10 L 20 10 C 25 10 30 15 30 20 Z';
const [plain] = pathToPdfSegments(d);
const [shifted] = pathToPdfSegments(d, 100, 50);
check('a shifted curve keeps its shape in the PDF', shifted.startX === plain.startX + 100 && shifted.startY === plain.startY + 50 && JSON.stringify(shifted.segments) === JSON.stringify(plain.segments) && shifted.closed);
check('H / V legs are scaled on their own axis', scalePathData('M 1 2 H 3 V 4', 10, 100) === 'M 10 200 H 30 V 400');

console.log(fails === 0 ? '\nornament frames: all pass' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
