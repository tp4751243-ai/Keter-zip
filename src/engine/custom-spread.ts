/**
 * v0.10.43 — the custom spread studio's model and pure helpers.
 *
 * "Custom Layout" on the Home screen designs a two-page spread: the right
 * page (עמוד א׳, recto: folios 1, 3, …) and the left page (עמוד ב׳, verso:
 * folios 2, 4, …), each with its own boxes. Every flowing box shows a named
 * text STREAM; boxes that share a stream are linked (Main Text [p.1] ➔
 * Main Text [p.2]), and a .docx dropped on a box becomes its stream's text.
 *
 * The studio edits a `CustomSpreadLayout`; when the book is created it
 * becomes the book's `CustomLayoutDesign` (boxes / leftPageBoxes / streams /
 * ravText) and its content units (each tagged with `customStreamId`), so the
 * pagination engine (paginateCustomLayout) lays the spread out for real.
 *
 * Everything here is pure (no DOM): the studio UI and
 * scripts/training/custom-spread-test.ts use the same functions.
 */
import type { BookLayoutType, ContentRole, ContentUnit } from '../types/typesetter';
import type {
  CustomLayoutBox,
  CustomLayoutBoxRole,
  CustomLayoutBoxRules,
  CustomLayoutDesign,
  CustomLayoutRavTextConfig,
  CustomLayoutStream,
  DesignAlignment,
} from '../types/design-settings';
import {
  CUSTOM_LAYOUT_DEFAULT_GRID_PT,
  CUSTOM_LAYOUT_MIN_HEIGHT_PCT,
  CUSTOM_LAYOUT_MIN_WIDTH_PCT,
  acceptedRolesForBox,
  defaultBoxesForBaseLayout,
  isMainTextBox,
  makeCustomLayoutBox,
  sanitizeCustomLayoutBox,
} from './custom-layout-engine';

export type SpreadSide = 'right' | 'left';
export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Per-stream typography (the Advanced Options "Typography" group, scoped to a box). */
export interface StreamStyleOverrides {
  fontFamily?: string;
  fontSizePt?: number;
  lineHeightRatio?: number;
  alignment?: DesignAlignment;
}

/** One text stream of the spread: its name, the .docx it came from and the parsed text. */
export interface CustomSpreadStream {
  id: string;
  name: string;
  docxFile?: { name: string; wordCount: number };
  /** The stream's body units (each tagged with `customStreamId`). */
  parsedContent: ContentUnit[];
  /** Word footnotes / endnotes of the file (routed to the footnotes box). */
  extractedFootnotes: ContentUnit[];
  styleOverrides?: StreamStyleOverrides;
}

/** The studio's whole state (the user's `CustomSpreadLayout` schema). */
export interface CustomSpreadLayout {
  rightPageBoxes: CustomLayoutBox[];
  leftPageBoxes: CustomLayoutBox[];
  mirrorMode: 'none' | 'sync';
  boxStreams: CustomSpreadStream[];
  ravTextConfig: CustomLayoutRavTextConfig;
  gridSizePt: number;
}

export const DEFAULT_RAV_TEXT_GUTTER_PT = 9;
export const FOOTNOTES_STREAM_ID = 'footnotes';

let seq = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const round2 = (v: number) => Number(v.toFixed(2));

/** Boxes that hold a flowing stream (headers carry the running head, not a stream). */
export function boxHasStream(box: CustomLayoutBox): boolean {
  return box.role !== 'header' && box.role !== 'footnote';
}

/** The mirrored X of a box: leftPage.x = 100% − rightPage.x − box.width. */
export function mirroredX(box: Pick<CustomLayoutBox, 'xPct' | 'widthPct'>): number {
  return round2(100 - box.xPct - box.widthPct);
}

/** A box flipped horizontally (coordinates, polygon and cut-outs); same stream, same pair. */
export function mirrorBox(box: CustomLayoutBox, newId?: string): CustomLayoutBox {
  const flipPts = <T extends { x: number; y: number }>(pts: T[]) => pts.map(pt => ({ ...pt, x: round2(1 - pt.x) }));
  return {
    ...box,
    id: newId ?? box.id,
    xPct: mirroredX(box),
    ...(box.shape ? { shape: { ...box.shape, points: flipPts(box.shape.points) } } : {}),
    ...(box.exclusions ? { exclusions: box.exclusions.map(e => ({ ...e, points: flipPts(e.points) })) } : {}),
    ...(box.rules ? { rules: { ...box.rules } } : {}),
  };
}

/**
 * Mirror one page onto the other: every box is copied with X flipped,
 * keeping its stream, style and name; each copy shares its source's pair id.
 */
export function mirrorBoxes(source: CustomLayoutBox[]): { source: CustomLayoutBox[]; mirrored: CustomLayoutBox[] } {
  const src = source.map(b => (b.pairId ? b : { ...b, pairId: uid('pair') }));
  return { source: src, mirrored: src.map(b => mirrorBox(b, uid('box'))) };
}

/** Copies one page of the spread onto the other (Mirror Right → Left / Left → Right). */
export function mirrorSpread(spread: CustomSpreadLayout, from: SpreadSide): CustomSpreadLayout {
  const { source, mirrored } = mirrorBoxes(from === 'right' ? spread.rightPageBoxes : spread.leftPageBoxes);
  return from === 'right'
    ? { ...spread, rightPageBoxes: source, leftPageBoxes: mirrored }
    : { ...spread, leftPageBoxes: source, rightPageBoxes: mirrored };
}

const clampRect = (b: { xPct: number; yPct: number; widthPct: number; heightPct: number }) => {
  const w = Math.max(CUSTOM_LAYOUT_MIN_WIDTH_PCT, Math.min(100, b.widthPct));
  const h = Math.max(CUSTOM_LAYOUT_MIN_HEIGHT_PCT, Math.min(100, b.heightPct));
  return {
    xPct: round2(Math.max(0, Math.min(100 - w, b.xPct))),
    yPct: round2(Math.max(0, Math.min(100 - h, b.yPct))),
    widthPct: round2(w),
    heightPct: round2(h),
  };
};

/** Moves a box by a delta (% of the content area), kept inside the page. */
export function moveBox(box: CustomLayoutBox, dxPct: number, dyPct: number): CustomLayoutBox {
  return { ...box, ...clampRect({ ...box, xPct: box.xPct + dxPct, yPct: box.yPct + dyPct }) };
}

/**
 * Resizes a box by one of its 8 handles. The opposite edge stays put; the
 * box never goes below the minimum size or outside the page.
 */
export function resizeBoxByHandle(box: CustomLayoutBox, handle: ResizeHandle, dxPct: number, dyPct: number): CustomLayoutBox {
  let left = box.xPct;
  let right = box.xPct + box.widthPct;
  let top = box.yPct;
  let bottom = box.yPct + box.heightPct;
  if (handle.includes('w')) left = Math.max(0, Math.min(right - CUSTOM_LAYOUT_MIN_WIDTH_PCT, left + dxPct));
  if (handle.includes('e')) right = Math.min(100, Math.max(left + CUSTOM_LAYOUT_MIN_WIDTH_PCT, right + dxPct));
  if (handle.includes('n')) top = Math.max(0, Math.min(bottom - CUSTOM_LAYOUT_MIN_HEIGHT_PCT, top + dyPct));
  if (handle.includes('s')) bottom = Math.min(100, Math.max(top + CUSTOM_LAYOUT_MIN_HEIGHT_PCT, bottom + dyPct));
  return { ...box, xPct: round2(left), yPct: round2(top), widthPct: round2(right - left), heightPct: round2(bottom - top) };
}

/** An alignment guide shown while dragging (a % position on one axis). */
export interface SnapGuide {
  axis: 'x' | 'y';
  pos: number;
}

/**
 * Snaps a moved / resized box to the grid and to alignment guides: the
 * other boxes' edges and centres and the margins (0 % / 100 %). Only the
 * edges that moved snap (a move snaps every edge; a resize only the edges
 * of its handle). Returns the guides that caught, for the canvas to draw.
 */
export function snapBox(
  box: CustomLayoutBox,
  others: CustomLayoutBox[],
  opts: { handle?: ResizeHandle; thresholdPct?: number; gridXPct?: number; gridYPct?: number } = {}
): { box: CustomLayoutBox; guides: SnapGuide[] } {
  const th = opts.thresholdPct ?? 1.2;
  const xs = [0, 50, 100, ...others.flatMap(o => [o.xPct, o.xPct + o.widthPct, o.xPct + o.widthPct / 2])];
  const ys = [0, 50, 100, ...others.flatMap(o => [o.yPct, o.yPct + o.heightPct, o.yPct + o.heightPct / 2])];
  const guides: SnapGuide[] = [];
  const nearest = (v: number, targets: number[], grid?: number): { v: number; guide?: number } => {
    let best: number | undefined;
    for (const t of targets) if (Math.abs(t - v) <= th && (best === undefined || Math.abs(t - v) < Math.abs(best - v))) best = t;
    if (best !== undefined) return { v: best, guide: best };
    if (grid && grid > 0) return { v: Math.round(v / grid) * grid };
    return { v };
  };
  const h = opts.handle;
  let { xPct: x, yPct: y, widthPct: w, heightPct: hh } = box;
  if (!h) {
    // A move: snap whichever edge (or the centre) is closest to a guide.
    const cands = [
      { off: 0, r: nearest(x, xs) },
      { off: w, r: nearest(x + w, xs) },
      { off: w / 2, r: nearest(x + w / 2, xs) },
    ].filter(c => c.r.guide !== undefined);
    if (cands.length) {
      const c = cands.sort((a, b) => Math.abs(a.r.v - (x + a.off)) - Math.abs(b.r.v - (x + b.off)))[0];
      x = c.r.v - c.off;
      guides.push({ axis: 'x', pos: c.r.v });
    } else if (opts.gridXPct) x = Math.round(x / opts.gridXPct) * opts.gridXPct;
    const candsY = [
      { off: 0, r: nearest(y, ys) },
      { off: hh, r: nearest(y + hh, ys) },
      { off: hh / 2, r: nearest(y + hh / 2, ys) },
    ].filter(c => c.r.guide !== undefined);
    if (candsY.length) {
      const c = candsY.sort((a, b) => Math.abs(a.r.v - (y + a.off)) - Math.abs(b.r.v - (y + b.off)))[0];
      y = c.r.v - c.off;
      guides.push({ axis: 'y', pos: c.r.v });
    } else if (opts.gridYPct) y = Math.round(y / opts.gridYPct) * opts.gridYPct;
    return { box: { ...box, ...clampRect({ xPct: x, yPct: y, widthPct: w, heightPct: hh }) }, guides };
  }
  let left = x, right = x + w, top = y, bottom = y + hh;
  if (h.includes('w')) { const r = nearest(left, xs, opts.gridXPct); left = r.v; if (r.guide !== undefined) guides.push({ axis: 'x', pos: r.guide }); }
  if (h.includes('e')) { const r = nearest(right, xs, opts.gridXPct); right = r.v; if (r.guide !== undefined) guides.push({ axis: 'x', pos: r.guide }); }
  if (h.includes('n')) { const r = nearest(top, ys, opts.gridYPct); top = r.v; if (r.guide !== undefined) guides.push({ axis: 'y', pos: r.guide }); }
  if (h.includes('s')) { const r = nearest(bottom, ys, opts.gridYPct); bottom = r.v; if (r.guide !== undefined) guides.push({ axis: 'y', pos: r.guide }); }
  if (right - left < CUSTOM_LAYOUT_MIN_WIDTH_PCT || bottom - top < CUSTOM_LAYOUT_MIN_HEIGHT_PCT) return { box, guides: [] };
  return { box: { ...box, ...clampRect({ xPct: left, yPct: top, widthPct: right - left, heightPct: bottom - top }) }, guides };
}

/** The pages' boxes by side. */
export function sideBoxes(spread: CustomSpreadLayout, side: SpreadSide): CustomLayoutBox[] {
  return side === 'right' ? spread.rightPageBoxes : spread.leftPageBoxes;
}

function withSide(spread: CustomSpreadLayout, side: SpreadSide, boxes: CustomLayoutBox[]): CustomSpreadLayout {
  return side === 'right' ? { ...spread, rightPageBoxes: boxes } : { ...spread, leftPageBoxes: boxes };
}

/**
 * Replaces one box. In Sync Spread mode its twin on the other page gets the
 * same change, mirrored (geometry flipped, name / stream / style copied).
 */
export function updateBox(spread: CustomSpreadLayout, side: SpreadSide, next: CustomLayoutBox): CustomSpreadLayout {
  let out = withSide(spread, side, sideBoxes(spread, side).map(b => (b.id === next.id ? next : b)));
  if (spread.mirrorMode === 'sync' && next.pairId) {
    const other: SpreadSide = side === 'right' ? 'left' : 'right';
    out = withSide(out, other, sideBoxes(out, other).map(b => (b.pairId === next.pairId ? mirrorBox(next, b.id) : b)));
  }
  return out;
}

/** Adds a box to one page (in Sync mode its mirrored twin is added to the other page). */
export function addBox(spread: CustomSpreadLayout, side: SpreadSide, box: CustomLayoutBox): CustomSpreadLayout {
  const b = spread.mirrorMode === 'sync' ? { ...box, pairId: box.pairId ?? uid('pair') } : box;
  let out = withSide(spread, side, [...sideBoxes(spread, side), b]);
  if (spread.mirrorMode === 'sync') {
    const other: SpreadSide = side === 'right' ? 'left' : 'right';
    out = withSide(out, other, [...sideBoxes(out, other), mirrorBox(b, uid('box'))]);
  }
  return out;
}

/** Deletes a box (and its twin in Sync mode). A stream no box shows any more is dropped. */
export function deleteBox(spread: CustomSpreadLayout, side: SpreadSide, boxId: string): CustomSpreadLayout {
  const target = sideBoxes(spread, side).find(b => b.id === boxId);
  if (!target) return spread;
  let out = withSide(spread, side, sideBoxes(spread, side).filter(b => b.id !== boxId));
  if (spread.mirrorMode === 'sync' && target.pairId) {
    const other: SpreadSide = side === 'right' ? 'left' : 'right';
    out = withSide(out, other, sideBoxes(out, other).filter(b => b.pairId !== target.pairId));
  }
  const used = new Set([...out.rightPageBoxes, ...out.leftPageBoxes].map(b => b.streamId).filter(Boolean));
  return { ...out, boxStreams: out.boxStreams.filter(s => used.has(s.id) || s.id === FOOTNOTES_STREAM_ID) };
}

/** A new box on one page: a fresh independent stream, placed in the first free area. */
export function newBoxFor(spread: CustomSpreadLayout, side: SpreadSide, role: CustomLayoutBoxRole = 'commentary'): { spread: CustomSpreadLayout; box: CustomLayoutBox } {
  const n = spread.boxStreams.length + 1;
  const name = role === 'main_text' ? `טקסט ${n}` : role === 'side_note' ? `הערת צד ${n}` : `מפרש ${n}`;
  const box = makeCustomLayoutBox(role, 35, 35, 30, 30, name);
  if (!boxHasStream(box)) return { spread, box };
  const stream: CustomSpreadStream = { id: uid('stream'), name, parsedContent: [], extractedFootnotes: [] };
  box.streamId = stream.id;
  return { spread: { ...spread, boxStreams: [...spread.boxStreams, stream] }, box };
}

/**
 * Links a box to an existing stream (its text continues there from the
 * stream's earlier boxes) or, with `streamId` = 'new', gives it a fresh
 * independent stream.
 */
export function linkBoxToStream(spread: CustomSpreadLayout, side: SpreadSide, boxId: string, streamId: string | 'new'): CustomSpreadLayout {
  const box = sideBoxes(spread, side).find(b => b.id === boxId);
  if (!box) return spread;
  let s = spread;
  let sid = streamId;
  if (streamId === 'new') {
    const stream: CustomSpreadStream = { id: uid('stream'), name: box.labelHe ?? `טקסט ${spread.boxStreams.length + 1}`, parsedContent: [], extractedFootnotes: [] };
    s = { ...s, boxStreams: [...s.boxStreams, stream] };
    sid = stream.id;
  }
  const stream = s.boxStreams.find(x => x.id === sid);
  const out = withSide(s, side, sideBoxes(s, side).map(b => (b.id === boxId ? { ...b, streamId: sid, labelHe: stream?.name ?? b.labelHe, labelEn: stream?.name ?? b.labelEn } : b)));
  const used = new Set([...out.rightPageBoxes, ...out.leftPageBoxes].map(b => b.streamId).filter(Boolean));
  return { ...out, boxStreams: out.boxStreams.filter(x => used.has(x.id) || x.id === FOOTNOTES_STREAM_ID) };
}

/**
 * Renames a box. A box with a stream renames the stream, so every box of it
 * (both pages: linked or mirrored) shows the new name, and so do the
 * preview's labels and the drop-zone prompt.
 */
export function renameBox(spread: CustomSpreadLayout, side: SpreadSide, boxId: string, name: string): CustomSpreadLayout {
  const clean = name.trim().slice(0, 60);
  const box = sideBoxes(spread, side).find(b => b.id === boxId);
  if (!clean || !box) return spread;
  const hit = (b: CustomLayoutBox) =>
    b.id === boxId || (box.streamId && b.streamId === box.streamId) || (box.pairId && b.pairId === box.pairId);
  const ren = (list: CustomLayoutBox[]) => list.map(b => (hit(b) ? { ...b, labelHe: clean, labelEn: clean } : b));
  return {
    ...spread,
    rightPageBoxes: ren(spread.rightPageBoxes),
    leftPageBoxes: ren(spread.leftPageBoxes),
    boxStreams: spread.boxStreams.map(s => (s.id === box.streamId ? { ...s, name: clean } : s)),
  };
}

/** Where a stream's boxes are, in reading order: "Main Text [p.1] ➔ Main Text [p.2]". */
export function streamChain(spread: CustomSpreadLayout, streamId: string): Array<{ side: SpreadSide; box: CustomLayoutBox }> {
  return [
    ...spread.rightPageBoxes.filter(b => b.streamId === streamId).map(box => ({ side: 'right' as const, box })),
    ...spread.leftPageBoxes.filter(b => b.streamId === streamId).map(box => ({ side: 'left' as const, box })),
  ];
}

const isFootnoteBox = (b: CustomLayoutBox) => b.role === 'footnote';

/**
 * Makes sure each page has a footnotes box: a band at the foot of the main
 * text box (the boxes above it are shortened to leave room). Used when a
 * dropped .docx has footnotes and the spread has nowhere to put them.
 */
export function ensureFootnoteBoxes(spread: CustomSpreadLayout): CustomSpreadLayout {
  const fix = (boxes: CustomLayoutBox[]): CustomLayoutBox[] => {
    if (boxes.some(isFootnoteBox)) return boxes;
    const main = boxes.find(b => isMainTextBox(b)) ?? boxes[0];
    const x = main ? main.xPct : 0;
    const w = main ? main.widthPct : 100;
    const top = 87;
    const shrunk = boxes.map(b => {
      const overlapsX = b.xPct < x + w && b.xPct + b.widthPct > x;
      if (!overlapsX || b.yPct + b.heightPct <= top - 1) return b;
      return { ...b, heightPct: round2(Math.max(CUSTOM_LAYOUT_MIN_HEIGHT_PCT, top - 2 - b.yPct)) };
    });
    const fn = makeCustomLayoutBox('footnote', x, top, w, 100 - top, 'הערות שוליים');
    fn.streamId = FOOTNOTES_STREAM_ID;
    return [...shrunk, fn];
  };
  const right = fix(spread.rightPageBoxes);
  const left = fix(spread.leftPageBoxes);
  // A footnotes box made on both pages is one mirrored pair.
  const rf = right.find(isFootnoteBox);
  const lf = left.find(isFootnoteBox);
  const pair = rf?.pairId ?? lf?.pairId ?? uid('pair');
  const tag = (list: CustomLayoutBox[]) => list.map(b => (isFootnoteBox(b) && !b.pairId ? { ...b, pairId: pair } : b));
  const streams = spread.boxStreams.some(s => s.id === FOOTNOTES_STREAM_ID)
    ? spread.boxStreams
    : [...spread.boxStreams, { id: FOOTNOTES_STREAM_ID, name: 'הערות שוליים', parsedContent: [], extractedFootnotes: [] }];
  return { ...spread, rightPageBoxes: tag(right), leftPageBoxes: tag(left), boxStreams: streams };
}

/** The role a stream's text takes in a box (its styles follow that role). */
export function primaryRoleForBox(box: CustomLayoutBox): ContentRole {
  if (box.role === 'commentary') return box.tier === 'tosafot' ? 'secondary_comment' : 'primary_comment';
  if (box.role === 'side_note') return 'side_note';
  if (box.role === 'footnote') return 'footnote';
  return acceptedRolesForBox(box)[0] ?? 'regular_paragraph';
}

const wordsIn = (t: string) => (t.match(/\S+/g) ?? []).length;

/**
 * A .docx's units, ready for one stream: ids prefixed with the stream (two
 * files never clash), body units tagged with the stream and given a role
 * the box takes (a commentary box turns a plain paragraph into commentary;
 * a main text box keeps headings and paragraphs as they came). Footnotes
 * and endnotes are split off (they go to the footnotes box) with their
 * anchors re-pointed at the prefixed ids, so each note still knows its
 * marker's paragraph.
 */
export function prepareStreamUnits(
  units: ContentUnit[],
  streamId: string,
  box: CustomLayoutBox
): { body: ContentUnit[]; footnotes: ContentUnit[]; wordCount: number } {
  const pre = (id: string | undefined) => (id ? `${streamId}:${id}` : id);
  const accepted = acceptedRolesForBox(box);
  const fallback = primaryRoleForBox(box);
  const body: ContentUnit[] = [];
  const footnotes: ContentUnit[] = [];
  for (const u of units) {
    const base: ContentUnit = {
      ...u,
      id: pre(u.id)!,
      parentId: pre(u.parentId),
      linkedSourceId: pre(u.linkedSourceId),
      footnoteAnchorUnitId: pre(u.footnoteAnchorUnitId),
      childIds: u.childIds?.map(c => pre(c)!),
      linkedCommentaryIds: u.linkedCommentaryIds?.map(c => pre(c)!),
    };
    if (u.role === 'footnote') {
      footnotes.push({ ...base, customStreamId: undefined });
      continue;
    }
    const role = isMainTextBox(box) || accepted.includes(u.role) ? u.role : fallback;
    body.push({ ...base, role, customStreamId: streamId });
  }
  return { body, footnotes, wordCount: body.reduce((n, u) => n + wordsIn(u.rawText ?? ''), 0) };
}

/** Assigns a parsed .docx to the stream of a box (a linked stream binds one file across the spread). */
export function assignDocxToStream(
  spread: CustomSpreadLayout,
  streamId: string,
  fileName: string,
  units: ContentUnit[]
): CustomSpreadLayout {
  const box = [...spread.rightPageBoxes, ...spread.leftPageBoxes].find(b => b.streamId === streamId);
  if (!box) return spread;
  const { body, footnotes, wordCount } = prepareStreamUnits(units, streamId, box);
  let out: CustomSpreadLayout = {
    ...spread,
    boxStreams: spread.boxStreams.map(s =>
      s.id === streamId ? { ...s, docxFile: { name: fileName, wordCount }, parsedContent: body, extractedFootnotes: footnotes } : s
    ),
  };
  if (footnotes.length > 0) out = ensureFootnoteBoxes(out);
  return out;
}

/** Clears a stream's file (its box shows the sample text again). */
export function clearStreamFile(spread: CustomSpreadLayout, streamId: string): CustomSpreadLayout {
  return {
    ...spread,
    boxStreams: spread.boxStreams.map(s => (s.id === streamId ? { ...s, docxFile: undefined, parsedContent: [], extractedFootnotes: [] } : s)),
  };
}

/** A box's rules with a stream's typography applied (size → min = max size). */
export function rulesWithStyle(rules: CustomLayoutBoxRules | undefined, st: StreamStyleOverrides | undefined): CustomLayoutBoxRules | undefined {
  if (!st) return rules;
  const out: CustomLayoutBoxRules = { ...(rules ?? {}) };
  if (st.fontSizePt) { out.minFontSizePt = st.fontSizePt; out.maxFontSizePt = st.fontSizePt; }
  if (st.lineHeightRatio) out.lineHeightRatio = st.lineHeightRatio;
  if (st.alignment) out.alignment = st.alignment;
  return Object.keys(out).length ? out : undefined;
}

/** Sets one stream's typography. */
export function setStreamStyle(spread: CustomSpreadLayout, streamId: string, patch: StreamStyleOverrides): CustomSpreadLayout {
  return {
    ...spread,
    boxStreams: spread.boxStreams.map(s => (s.id === streamId ? { ...s, styleOverrides: { ...(s.styleOverrides ?? {}), ...patch } } : s)),
  };
}

/** The spread as the book's custom-layout design (what pagination reads). */
export function spreadToDesign(spread: CustomSpreadLayout, baseLayout: BookLayoutType = 'rav_text'): CustomLayoutDesign {
  const styleOf = new Map(spread.boxStreams.map(s => [s.id, s.styleOverrides]));
  const finish = (b: CustomLayoutBox) => {
    const st = b.streamId ? styleOf.get(b.streamId) : undefined;
    return sanitizeCustomLayoutBox({ ...b, rules: rulesWithStyle(b.rules, st) });
  };
  const streams: CustomLayoutStream[] = spread.boxStreams.map(s => ({
    id: s.id,
    name: s.name,
    ...(s.docxFile ? { docxFileName: s.docxFile.name, wordCount: s.docxFile.wordCount } : {}),
    ...(s.extractedFootnotes.length ? { footnoteCount: s.extractedFootnotes.length } : {}),
  }));
  return {
    enabled: true,
    baseLayout: baseLayout === 'custom_layout' ? 'rav_text' : baseLayout,
    boxes: spread.rightPageBoxes.map(finish),
    leftPageBoxes: spread.leftPageBoxes.map(finish),
    mirrorMode: spread.mirrorMode,
    streams,
    ravText: { ...spread.ravTextConfig },
    gridSizePt: spread.gridSizePt,
    pageOverrides: {},
  };
}

/**
 * The streams in book order: the main text first (its order decides where
 * a file's images and the running heads fall), then the others as their
 * boxes come on the spread.
 */
export function streamsInBookOrder(spread: CustomSpreadLayout): CustomSpreadStream[] {
  const boxes = [...spread.rightPageBoxes, ...spread.leftPageBoxes];
  const rank = (id: string) => {
    const i = boxes.findIndex(b => b.streamId === id);
    if (i < 0) return 9999;
    return (isMainTextBox(boxes[i]) ? 0 : 1000) + i;
  };
  return [...spread.boxStreams].sort((a, b) => rank(a.id) - rank(b.id));
}

/** The book's units from the spread: every stream's text, then the footnotes (renumbered in order). */
export function spreadUnits(spread: CustomSpreadLayout): ContentUnit[] {
  const streams = streamsInBookOrder(spread);
  const body = streams.flatMap(s => s.parsedContent);
  const notes = streams.flatMap(s => s.extractedFootnotes);
  return [...body, ...notes].map((u, i) => ({ ...u, order: i + 1 }));
}

/** Words in the spread's files (the studio's summary line). */
export function spreadWordCount(spread: CustomSpreadLayout): number {
  return spread.boxStreams.reduce((n, s) => n + (s.docxFile?.wordCount ?? 0), 0);
}

/** The preview's text: each stream's file (its opening), or sample text in an empty box. */
export function sampleStreamUnits(spread: CustomSpreadLayout): ContentUnit[] {
  const SAMPLE_MAIN =
    'מתניתין מאימתי קורין את שמע בערבית משעה שהכהנים נכנסים לאכול בתרומתן עד סוף האשמורה הראשונה דברי רבי אליעזר וחכמים אומרים עד חצות רבן גמליאל אומר עד שיעלה עמוד השחר. ';
  const SAMPLE_COMM =
    'מאימתי קורין: זמן קריאת שמע של ערבית מתחיל משעה שהכהנים נכנסים לאכול בתרומתן והוא זמן צאת הכוכבים, ופירשו המפרשים שהתנא סמך על הכתוב בשכבך ובקומך. ';
  const out: ContentUnit[] = [];
  let order = 0;
  const all = [...spread.rightPageBoxes, ...spread.leftPageBoxes];
  for (const s of streamsInBookOrder(spread)) {
    if (s.id === FOOTNOTES_STREAM_ID) continue;
    if (s.parsedContent.length) {
      // the preview lays out the first two spreads' worth, not the whole file
      let words = 0;
      for (const u of s.parsedContent) {
        if (words > 1400) break;
        out.push(u);
        words += wordsIn(u.rawText ?? '');
      }
      continue;
    }
    const box = all.find(b => b.streamId === s.id);
    if (!box) continue;
    const pages = all.filter(b => b.streamId === s.id).length;
    const main = isMainTextBox(box);
    const reps = Math.max(1, Math.round((box.widthPct * box.heightPct * pages) / (main ? 900 : 1300)));
    for (let i = 0; i < reps; i++) {
      out.push({
        id: `sample-${s.id}-${i}`,
        role: primaryRoleForBox(box),
        rawText: (main ? SAMPLE_MAIN : SAMPLE_COMM).trim(),
        styleName: s.name,
        order: ++order,
        hierarchyLevel: main ? 2 : 3,
        customStreamId: s.id,
      });
    }
  }
  const included = new Set(out.map(u => u.id));
  out.push(...spread.boxStreams.flatMap(s => s.extractedFootnotes).filter(n => !n.footnoteAnchorUnitId || included.has(n.footnoteAnchorUnitId)));
  return out.map((u, i) => ({ ...u, order: i + 1 }));
}

/**
 * A fresh spread for a base layout: the right page's boxes, each flowing
 * box with its own stream (main text, each commentary), and the left page
 * as their mirror — the main text and every commentary run on from the
 * right page to the left (linked streams).
 */
export function defaultSpread(baseLayout: BookLayoutType = 'rav_text'): CustomSpreadLayout {
  const right = defaultBoxesForBaseLayout(baseLayout).map(b => ({ ...b, pairId: uid('pair') }));
  const streams: CustomSpreadStream[] = [];
  for (const b of right) {
    if (b.role === 'footnote') {
      b.streamId = FOOTNOTES_STREAM_ID;
      if (!streams.some(s => s.id === FOOTNOTES_STREAM_ID)) streams.push({ id: FOOTNOTES_STREAM_ID, name: b.labelHe ?? 'הערות שוליים', parsedContent: [], extractedFootnotes: [] });
      continue;
    }
    if (!boxHasStream(b)) continue;
    // the first commentary is styled as Rashi, the next as Tosafot
    if (b.role === 'commentary' && right.filter(x => x.role === 'commentary').length >= 2) b.tier = right.filter(x => x.role === 'commentary').indexOf(b) === 0 ? 'rashi' : 'tosafot';
    const id = isMainTextBox(b) && !streams.some(s => s.id === 'main') ? 'main' : uid('stream');
    b.streamId = id;
    streams.push({ id, name: b.labelHe ?? 'טקסט', parsedContent: [], extractedFootnotes: [] });
  }
  return {
    rightPageBoxes: right,
    leftPageBoxes: right.map(b => mirrorBox(b, uid('box'))),
    mirrorMode: 'sync',
    boxStreams: streams,
    ravTextConfig: { enabled: true, gutterPt: DEFAULT_RAV_TEXT_GUTTER_PT },
    gridSizePt: CUSTOM_LAYOUT_DEFAULT_GRID_PT,
  };
}

/** The streams a box may link to (every stream but the footnotes). */
export function linkableStreams(spread: CustomSpreadLayout): CustomSpreadStream[] {
  return spread.boxStreams.filter(s => s.id !== FOOTNOTES_STREAM_ID);
}

// ---------------------------------------------------------------------------
// v0.10.62 (client item 7) — boxes first, then the Word files: each file is
// named from what it is (a known commentary in its file name or opening
// lines, else a short opening title) and goes to the box of that name, or to
// the next box that has no file yet.

const KNOWN_TEXT_NAMES: string[] = [
  'תוספות יום טוב', 'תוספות רי"ד', 'תוספות', 'משנה ברורה', 'ביאור הלכה', 'שער הציון', 'משנה תורה',
  'רש"י', 'רמב"ן', 'רמב"ם', 'אבן עזרא', 'ספורנו', 'אור החיים', 'תרגום אונקלוס', 'אונקלוס', 'תרגום יונתן',
  'בעל הטורים', 'כלי יקר', 'דעת זקנים', 'שפתי חכמים', 'מצודת דוד', 'מצודת ציון', 'רד"ק', 'מלבי"ם', 'אלשיך',
  'רמ"א', 'ש"ך', 'ט"ז', 'מגן אברהם', 'באר היטב', 'פתחי תשובה', 'ברטנורא', 'עין משפט', 'מסורת הש"ס', 'תורה אור',
  'הגהות הב"ח', 'רבנו חננאל', 'מהרש"א', 'מאירי', 'ריטב"א', 'רשב"א', 'רא"ש', 'בית יוסף', 'שולחן ערוך',
  'גמרא', 'משנה', 'חומש', 'הערות',
];

const normName = (s: string) => s.replace(/[֑-ׇ"'׳״`]/g, '');
const tokens = (s: string) => normName(s).split(/[^א-תa-zA-Z0-9]+/).filter(Boolean);

/** Two box names that say the same (רש"י = רש״י). */
export const sameStreamName = (a: string, b: string) => normName(a).replace(/\s+/g, '') === normName(b).replace(/\s+/g, '');

/** The known name whose words appear, in order, among `words`. */
function findKnownName(words: string[]): string | null {
  for (const name of KNOWN_TEXT_NAMES) {
    const nt = tokens(name);
    for (let i = 0; i + nt.length <= words.length; i++) {
      if (nt.every((t, k) => words[i + k] === t)) return name;
    }
  }
  return null;
}

/**
 * What a Word file is, for naming its box: a known commentary or text in
 * the file name or the first lines, else a short opening heading. `null`
 * when nothing says it (the box keeps its name).
 */
export function detectStreamName(fileName: string, units: ContentUnit[]): string | null {
  const fromFile = findKnownName(tokens(fileName.replace(/\.docx$/i, '')));
  if (fromFile) return fromFile;
  const opening = units.slice(0, 3).map(u => (u.rawText ?? '').split(/\s+/).slice(0, 12).join(' '));
  for (const line of opening) {
    const hit = findKnownName(tokens(line));
    if (hit) return hit;
  }
  const first = units.find(u => (u.rawText ?? '').trim());
  if (first && ['main_title', 'chapter', 'heading'].includes(first.role)) {
    const words = first.rawText.trim().split(/\s+/);
    if (words.length <= 5) return first.rawText.trim().slice(0, 40);
  }
  return null;
}

/** The text streams that take a Word file, in book order (not the footnotes). */
export function fileStreams(spread: CustomSpreadLayout): CustomSpreadStream[] {
  return streamsInBookOrder(spread).filter(s => s.id !== FOOTNOTES_STREAM_ID);
}

/**
 * The stream a file should go to: the one whose name is the file's name
 * (רש"י → the רש"י box), else the first one without a file. `taken` = the
 * streams already given a file in this batch.
 */
export function matchFileToStream(spread: CustomSpreadLayout, detected: string | null, taken: Set<string> = new Set()): string | null {
  const free = fileStreams(spread).filter(s => !taken.has(s.id));
  if (detected) {
    const d = normName(detected).replace(/\s+/g, '');
    const byName = free.find(s => normName(s.name).replace(/\s+/g, '') === d);
    if (byName) return byName.id;
  }
  const empty = free.find(s => !s.docxFile && s.parsedContent.length === 0);
  return empty?.id ?? null;
}

/** Where a stream's first box is (to rename it). */
export function streamFirstBox(spread: CustomSpreadLayout, streamId: string): { side: SpreadSide; boxId: string } | null {
  const r = spread.rightPageBoxes.find(b => b.streamId === streamId);
  if (r) return { side: 'right', boxId: r.id };
  const l = spread.leftPageBoxes.find(b => b.streamId === streamId);
  return l ? { side: 'left', boxId: l.id } : null;
}
