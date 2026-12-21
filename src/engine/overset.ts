import type { ContentUnit, PageTypesetResult, TypesetLine } from '../types/typesetter';

/**
 * v0.10.64 — overset text: paragraphs of the book that no page shows.
 * Every line stream of every page (and the peripheral streams, the
 * opening-word box and the title page fields) is scanned for the unit ids
 * it draws; a unit with printable text that never appears is overset.
 * Roles drawn outside the line streams (page furniture, images, the
 * book's title) are not counted.
 */
const NOT_IN_LINES = new Set(['book', 'page_element', 'image', 'chart', 'ornament', 'continuation', 'table']);

export function pageLineArrays(page: PageTypesetResult): TypesetLine[][] {
  const p = page as unknown as Record<string, unknown>;
  const out: TypesetLine[][] = [];
  for (const key of ['sourceLines', 'rashiLines', 'tosafotLines', 'footnoteLines', 'column2Lines', 'sideNoteLines', 'marginLines', 'tertiaryLines']) {
    const v = p[key];
    if (Array.isArray(v)) out.push(v as TypesetLine[]);
  }
  for (const s of page.peripheralStreams ?? []) out.push(s.lines);
  return out;
}

export function findOversetUnits(units: ContentUnit[], pages: PageTypesetResult[], bookTitle?: string): ContentUnit[] {
  const seen = new Set<string>();
  // headings the layout draws as page furniture (Chumash book names, running heads)
  const shown = new Set<string>();
  const norm = (t: string) => t.replace(/[\u0591-\u05C7]/g, '').replace(/\s+/g, ' ').trim();
  for (const page of pages) {
    for (const lines of pageLineArrays(page)) {
      for (const l of lines) {
        if (l.unitId) seen.add(l.unitId);
        for (const w of l.words) if (w.unitId) seen.add(w.unitId);
      }
    }
    const extra = page as unknown as { openingWordBox?: { unitId?: string }; titlePageUnitIds?: string[] };
    if (extra.openingWordBox?.unitId) seen.add(extra.openingWordBox.unitId);
    for (const id of page.absorbedUnitIds ?? []) seen.add(id);
    for (const h of page.chumashHeadings ?? []) shown.add(norm(h));
    if (page.headerTitle) shown.add(norm(page.headerTitle));
  }
  if (seen.size === 0) return []; // nothing laid out yet
  if (bookTitle) shown.add(norm(bookTitle));
  return units.filter((u, i) => {
    if (seen.has(u.id) || NOT_IN_LINES.has(u.role)) return false;
    if (u.role === 'main_title' && pages.some(p => p.isTitlePage)) return false;
    const text = norm(u.rawText ?? '');
    if (shown.has(text)) return false;
    // a heading next to a printed one of the same text (book name, then the first parsha of that name)
    for (const j of [i - 2, i - 1, i + 1]) {
      const v = units[j];
      if (v && seen.has(v.id) && norm(v.rawText ?? '') === text) return false;
    }
    return /[\p{L}\p{N}]/u.test(u.rawText ?? '');
  });
}
