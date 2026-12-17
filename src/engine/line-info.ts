/**
 * v0.10.64 — live line information (client: "see why a line looks loose").
 * For the line under the selected word: how wide its word spaces are
 * against the natural space, how much the letters were widened, how full
 * the line is, and where it sits in its paragraph on this page. Read-only;
 * computed from the typeset page the canvas already draws.
 */
import type { ContentUnit, PageTypesetResult, ShapedWord, TypesetLine } from '../types/typesetter';
import { InPlaceEditEngine } from './in-place-edit-engine';

export interface LineInfo {
  /** Word spaces of this line, as % of the natural space (100 = natural). */
  wordSpacePct: number;
  /** Letter widening of this line in % (0 = none). */
  glyphStretchPct: number;
  /** How much of the measure the text fills without extra spacing (%). */
  naturalFillPct: number;
  /** Line measure in millimetres. */
  widthMm: number;
  words: number;
  chars: number;
  state: 'tight' | 'normal' | 'loose' | 'very_loose' | 'last_line';
  /** 1-based line of the paragraph on this page, and how many it has here. */
  lineInParagraph: number;
  paragraphLinesOnPage: number;
  fontSizePt?: number;
  /** The line tool adjustment of this paragraph (+ more lines, − fewer). */
  lineAdjust: number;
}

const PT_PER_MM = 72 / 25.4;
const realWords = (l: TypesetLine) => l.words.filter(w => !w.isSpace && w.text.trim());

export function lineInfoFor(
  page: PageTypesetResult | null | undefined,
  unit: ContentUnit | null | undefined,
  wordIndex: number | null,
  lineAdjust: Record<string, number> | undefined
): LineInfo | null {
  if (!page || !unit) return null;
  const map = InPlaceEditEngine.buildUnitPageTextMap(page, unit.id, unit);
  if (!map || map.lines.length === 0) return null;
  let lineIdx = 0;
  if (wordIndex !== null) {
    const span = map.words[wordIndex - map.pageWordStartIndex];
    if (span) lineIdx = span.lineIndexInUnit;
  }
  const line = map.lines[Math.min(lineIdx, map.lines.length - 1)].lineObj;
  const ws = realWords(line);
  const spaces = line.words.filter(w => w.isSpace);
  const naturalSpace = spaces.length ? spaces.reduce((s, w) => s + w.width, 0) / spaces.length : (line.fontSizePt ?? 12) * 0.32;
  const stretched = ws.map(w => (w as ShapedWord & { glyphStretch?: number }).glyphStretch ?? 1);
  const avgStretch = stretched.length ? stretched.reduce((a, b) => a + b, 0) / stretched.length : 1;
  const wordsW = ws.reduce((s, w) => s + w.width, 0);
  const naturalW = ws.reduce((s, w, i) => s + w.width / stretched[i], 0) + Math.max(0, ws.length - 1) * naturalSpace;
  const measure = line.targetWidth || line.width || 1;
  const gaps = Math.max(1, ws.length - 1);
  const justified = line.isJustified && !line.isLastLine && ws.length > 1;
  const spaceNow = justified ? Math.max(0, (measure - wordsW) / gaps) : naturalSpace;
  const pct = naturalSpace > 0 ? (spaceNow / naturalSpace) * 100 : 100;
  const state: LineInfo['state'] = !justified
    ? 'last_line'
    : pct < 90
    ? 'tight'
    : pct > 200
    ? 'very_loose'
    : pct > 150
    ? 'loose'
    : 'normal';
  return {
    wordSpacePct: Math.round(pct),
    glyphStretchPct: Math.round((avgStretch - 1) * 1000) / 10,
    naturalFillPct: Math.round((naturalW / measure) * 100),
    widthMm: Math.round((measure / PT_PER_MM) * 10) / 10,
    words: ws.length,
    chars: ws.reduce((s, w) => s + [...w.text].length, 0),
    state,
    lineInParagraph: lineIdx + 1,
    paragraphLinesOnPage: map.lines.length,
    fontSizePt: line.fontSizePt,
    lineAdjust: lineAdjust?.[unit.id] ?? 0,
  };
}
