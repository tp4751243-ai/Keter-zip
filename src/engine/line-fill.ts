/**
 * v0.10.54 — line fill (מילוי שורה).
 *
 * In a printed Gemara or Mikraot Gedolot the text block is solid to the
 * bottom of the page: when a column's last line on a page is short and
 * the text goes on over the page, its words are spread to the end of the
 * line. Only the real end of the text (the end of the book, or of a perek
 * before its heading) keeps a short last line.
 *
 * Runs after pagination, on the finished pages. The Word text is never
 * changed; only the spacing of those last lines.
 */
import type { BookTypesetDocument, ContentUnit, TypesetLine } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';

/** Whether line fill is on for this book (unset: Gemara and Mikraot Gedolot). */
export function lineFillEnabled(settings: Pick<ProfessionalDesignSettings, 'pageLayout'> | null | undefined, layoutType?: string): boolean {
  const lf = settings?.pageLayout?.lineFill;
  if (lf) return lf.enabled !== false;
  const t = settings?.pageLayout?.seferType;
  if (t) return t === 'talmud' || t === 'chumash';
  return layoutType === 'rav_text' || layoutType === 'mikraot_gedolot';
}

const STREAMS = ['sourceLines', 'rashiLines', 'tosafotLines', 'tertiaryLines'] as const;
const isHeadRole = (r?: string) => r === 'chapter' || r === 'heading' || r === 'main_title' || r === 'siman';
/** a "דף ב." amud heading only splits pages; the text runs on through it */
const isAmudHeading = (u: ContentUnit) => /^\s*דף\s/.test(u.rawText ?? '');

export function applyLineFill(
  doc: BookTypesetDocument,
  units: ContentUnit[] | undefined,
  settings: ProfessionalDesignSettings | null | undefined,
  layoutType?: string
): BookTypesetDocument {
  if (!settings || !lineFillEnabled(settings, layoutType) || !doc?.pages?.length) return doc;
  const minPct = Math.max(0, Math.min(100, settings.pageLayout?.lineFill?.minFillPercent ?? 0));
  const order = new Map<string, number>();
  (units ?? []).forEach((u, i) => order.set(u.id, i));

  // does the text of `unitId` (its role's stream) go on after this unit?
  const textGoesOn = (unitId: string, role: string | undefined): boolean => {
    const i = order.get(unitId);
    if (i === undefined || !units) return false;
    for (let j = i + 1; j < units.length; j++) {
      const u = units[j];
      if (isHeadRole(u.role)) {
        if (isAmudHeading(u)) continue;
        // a file's own title lines repeat between files; only a heading in
        // this stream's own file ends the text
        if (u.importFileIndex === units[i].importFileIndex) return false;
        continue;
      }
      if (u.role === role && u.importFileIndex === units[i].importFileIndex && (u.rawText ?? '').trim()) return true;
    }
    return false;
  };

  for (const page of doc.pages) {
    const continued = new Set(page.continuedUnitIdsToNextPage ?? []);
    for (const key of STREAMS) {
      const lines = (page as unknown as Record<string, TypesetLine[] | undefined>)[key];
      if (!lines || lines.length === 0) continue;
      // the column's last line of running text on this page
      let last: TypesetLine | undefined;
      for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i];
        const real = l.words.filter(w => !w.isSpace && w.text.trim());
        if (real.length === 0) continue;
        if (isHeadRole(l.role) || l.alignment === 'center' || l.paragraphAlignment === 'center') break;
        last = l;
        break;
      }
      if (!last) continue;
      const real = last.words.filter(w => !w.isSpace && w.text.trim());
      const spaces = last.words.filter(w => w.isSpace).length;
      if (real.length < 2 || spaces === 0) continue;
      const lastWord = real[real.length - 1];
      const uid = lastWord.unitId ?? last.unitId;
      if (!uid) continue;
      if (!continued.has(uid) && !textGoesOn(uid, lastWord.role ?? last.role)) continue;
      const natural = last.words.reduce((a, w) => a + w.width, 0);
      const target = last.targetWidth;
      if (!(target > natural + 0.5)) continue;
      if ((natural / target) * 100 < minPct) continue;
      last.isJustified = true;
      last.extraSpacePerWord = (target - natural) / spaces;
      last.width = target;
      last.alignment = 'justify';
      last.paragraphAlignment = 'justify';
      last.lastLineAlignment = 'justify';
      last.lineFilled = true;
    }
  }
  return doc;
}
