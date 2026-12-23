/**
 * v0.10.85 (the user's document, items 26–27) — every text stream on a page
 * is one text box (the main text; in rav-text each stream — Rashi, Tosafot,
 * the margin — its own box). A box dragged on the page moves the whole
 * stream on that page, or on every page ("apply to the whole book").
 *
 * The move is a shift of the laid-out lines (the text is not laid out
 * again): the editor, the PDF and every export read the shifted lines.
 */
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { PageTypesetResult, TypesetLine } from '../types/typesetter';
import { lineRightOffsetPt } from './block-highlight';

export type TextBoxStream = 'source' | 'column2' | 'rashi' | 'tosafot' | 'margin' | 'tertiary' | 'footnote';
export interface TextBoxOffset {
  dxPt: number;
  dyPt: number;
}
export interface TextBoxOffsets {
  /** every page */
  all?: Partial<Record<TextBoxStream, TextBoxOffset>>;
  /** one page, by its page index in the book */
  pages?: Record<string, Partial<Record<TextBoxStream, TextBoxOffset>>>;
}

export const TEXT_BOX_KEYS: Record<TextBoxStream, keyof PageTypesetResult> = {
  source: 'sourceLines',
  column2: 'column2Lines',
  rashi: 'rashiLines',
  tosafot: 'tosafotLines',
  margin: 'marginLines',
  tertiary: 'tertiaryLines',
  footnote: 'footnoteLines',
};

export function textBoxOffsetsOf(settings: ProfessionalDesignSettings | undefined): TextBoxOffsets | undefined {
  return (settings?.pageElements as { textBoxOffsets?: TextBoxOffsets } | undefined)?.textBoxOffsets;
}

/** The offset of one stream on one page (the page's own move adds to the whole book's). */
export function textBoxOffsetFor(offsets: TextBoxOffsets | undefined, pageIndex: number, stream: TextBoxStream): TextBoxOffset {
  const a = offsets?.all?.[stream];
  const p = offsets?.pages?.[String(pageIndex)]?.[stream];
  return { dxPt: (a?.dxPt ?? 0) + (p?.dxPt ?? 0), dyPt: (a?.dyPt ?? 0) + (p?.dyPt ?? 0) };
}

/** A new offsets record with `delta` added to one stream (on one page or every page). */
export function addTextBoxOffset(
  offsets: TextBoxOffsets | undefined,
  stream: TextBoxStream,
  delta: TextBoxOffset,
  scope: { pageIndex: number } | 'all'
): TextBoxOffsets {
  const next: TextBoxOffsets = { all: { ...(offsets?.all ?? {}) }, pages: { ...(offsets?.pages ?? {}) } };
  const add = (cur: TextBoxOffset | undefined): TextBoxOffset => ({
    dxPt: Math.round(((cur?.dxPt ?? 0) + delta.dxPt) * 2) / 2,
    dyPt: Math.round(((cur?.dyPt ?? 0) + delta.dyPt) * 2) / 2,
  });
  if (scope === 'all') next.all![stream] = add(next.all![stream]);
  else {
    const k = String(scope.pageIndex);
    next.pages![k] = { ...(next.pages![k] ?? {}), [stream]: add(next.pages![k]?.[stream]) };
  }
  return next;
}

function shiftLine(line: TypesetLine, page: PageTypesetResult, dx: number, dy: number): TypesetLine {
  const out: TypesetLine = { ...line, yBaseline: line.yBaseline + dy };
  if (line.yTop !== undefined) out.yTop = line.yTop + dy;
  if (line.yBottom !== undefined) out.yBottom = line.yBottom + dy;
  if (dx) {
    // positions are measured from the content area's right edge: a move to
    // the right (dx > 0) brings the line closer to it
    const g = page.geometry;
    const cw = g.pageWidth - g.marginInside - g.marginOutside;
    const right = lineRightOffsetPt(line, g, page.knee, page.layoutType);
    const w = line.xRight !== undefined && line.xLeft !== undefined ? line.xRight - line.xLeft : line.targetWidth;
    out.xRight = cw - right + dx;
    out.xLeft = out.xRight - w;
  }
  return out;
}

/** The pages with each moved text box shifted (unchanged pages are returned as they are). */
export function applyTextBoxOffsets(pages: PageTypesetResult[], settings: ProfessionalDesignSettings | undefined): PageTypesetResult[] {
  const offsets = textBoxOffsetsOf(settings);
  if (!offsets || (!offsets.all && !offsets.pages)) return pages;
  return pages.map(page => {
    if (!page) return page;
    let next: PageTypesetResult | null = null;
    for (const stream of Object.keys(TEXT_BOX_KEYS) as TextBoxStream[]) {
      const { dxPt, dyPt } = textBoxOffsetFor(offsets, page.pageIndex, stream);
      if (!dxPt && !dyPt) continue;
      const key = TEXT_BOX_KEYS[stream];
      const lines = page[key] as TypesetLine[] | undefined;
      if (!lines?.length) continue;
      next = next ?? { ...page };
      (next as unknown as Record<string, unknown>)[key] = lines.map(l => shiftLine(l, page, dxPt, dyPt));
    }
    return next ?? page;
  });
}
