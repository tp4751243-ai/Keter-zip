/**
 * v0.10.66 — a page's signature: equal signatures mean the page looks the
 * same. The background layout sends only the pages whose signature
 * changed since its last layout; the window keeps the others as they
 * were (a large book's pages were all copied to the window after every
 * edit, though an edit changes only the pages from it onward).
 *
 * Fast on purpose: lines and words are read field by field (glyph records
 * follow from a word's text, font and size, and are left out); the page's
 * other parts are small and go in as JSON. The design settings object is
 * the same on every page and is compared once per layout by the caller.
 */
import type { PageTypesetResult, TypesetLine } from '../types/typesetter';

function lineSig(l: TypesetLine): string {
  let s = `${l.unitId}|${l.lineIndex}|${l.role}|${r(l.yBaseline)}|${r(l.xLeft)}|${r(l.xRight)}|${r(l.xStart)}|${r(l.width)}|${r(l.targetWidth)}|${r(l.height)}|${l.isJustified ? 1 : 0}|${r(l.extraSpacePerWord)}|${l.alignment ?? ''}|${l.fontFamily ?? ''}|${l.fontSizePt ?? ''}|${l.columnNumber ?? ''}|${l.lineFilled ? 1 : 0}|${l.sideHeading ? 1 : 0}|${l.transitionMarkerBefore ?? ''}`;
  for (const k of Object.keys(l)) {
    if (k === 'words') continue;
    const v = (l as unknown as Record<string, unknown>)[k];
    if (v !== null && typeof v === 'object') s += `|${k}=${JSON.stringify(v)}`;
  }
  for (const w of l.words) {
    // every field that changes how a word looks or where it is
    s += `/${w.text}:${r(w.width)}:${r((w as { xLeft?: number }).xLeft)}:${w.fontFamily ?? ''}:${w.fontSizePt ?? ''}:${w.fontWeight ?? ''}:${w.isBold ? 'b' : ''}${w.isItalic ? 'i' : ''}${w.isUnderline ? 'u' : ''}${w.isDibbur ? 'd' : ''}${w.isSpace ? 's' : ''}${w.isCitation ? 'c' : ''}${w.isRemaGloss ? 'g' : ''}${w.isSectionMarker ? 'm' : ''}:${w.footnoteMarker ?? ''}:${w.textColor ?? ''}:${w.trackingEm ?? ''}:${w.horizontalScalePercent ?? ''}:${w.baselineShiftPt ?? ''}:${w.wordSpacingRatio ?? ''}:${w.linkId ?? ''}:${w.unitId ?? ''}`;
  }
  return s;
}
function r(n: number | undefined): string {
  return typeof n === 'number' ? String(Math.round(n * 100)) : '';
}

export function pageSignature(page: PageTypesetResult): string {
  const parts: string[] = [];
  for (const k of Object.keys(page).sort()) {
    if (k === 'designSettings') continue;
    const v = (page as unknown as Record<string, unknown>)[k];
    if (k.endsWith('Lines') && Array.isArray(v)) {
      parts.push(k + '[' + (v as TypesetLine[]).map(lineSig).join('\n') + ']');
    } else if (k === 'peripheralStreams' && Array.isArray(v)) {
      parts.push(k + '[' + (v as Array<{ lines?: TypesetLine[] }>).map(b => JSON.stringify({ ...b, lines: undefined }) + (b.lines ?? []).map(lineSig).join('\n')).join(';') + ']');
    } else if (v !== null && typeof v === 'object') {
      parts.push(k + '=' + JSON.stringify(v, (kk, vv) => (kk === 'glyphs' ? undefined : vv)));
    } else {
      parts.push(k + '=' + String(v));
    }
  }
  return parts.join('\u0001');
}
