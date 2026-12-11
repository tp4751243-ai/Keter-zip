/**
 * v0.10.49 — checks before printing, from the user's sample HTML, each
 * with a one-click fix that changes a book setting:
 *  - the notes on a page take more than their maximum share (notes.maxArea,
 *    25% when the book sets none) → limit the notes area, or set the notes
 *    in two columns when the limit is already on;
 *  - a lone line at the foot of a column (the first line of a paragraph
 *    that goes on over the page) → at least 2 lines at a page foot;
 *  - a lone line at the head of a page (the last line of a paragraph)
 *    → at least 2 lines at a page head.
 * The checks only read the pages; nothing changes until a fix is applied.
 */
import type { BookTypesetDocument, TypesetLine } from '../types/typesetter';
import type { SpecValue } from './book-spec';

export interface PrintCheck {
  id: string;
  kind: 'notes_area' | 'lone_line_foot' | 'lone_line_head';
  pageNumber: number;
  messageHe: string;
  messageEn: string;
  fix: { labelHe: string; labelEn: string; values: Record<string, SpecValue> };
}

const realLines = (lines: TypesetLine[] | undefined) => (lines ?? []).filter(l => l.words?.some(w => !w.isSpace));

export function runPrintChecks(doc: BookTypesetDocument, spec: Record<string, unknown> = {}): PrintCheck[] {
  const out: PrintCheck[] = [];
  const setMax = Number(spec['notes.maxArea']);
  const hasMax = Number.isFinite(setMax) && setMax > 0;
  const maxPct = hasMax ? setMax : 25;
  const cols = String(spec['notes.layout'] ?? '');

  doc.pages.forEach((page, i) => {
    const g = page.geometry;
    const contentH = g ? g.pageHeight - g.marginTop - g.marginBottom : 0;
    const fn = realLines(page.footnoteLines);
    if (contentH > 0 && fn.length > 0) {
      const top = Math.min(...fn.map(l => l.yBaseline - (l.ascent ?? 0)));
      const bottom = Math.max(...fn.map(l => l.yBaseline + (l.descent ?? 0)));
      const pct = Math.round(((bottom - top) / contentH) * 100);
      if (pct > maxPct) {
        const twoCols = hasMax && cols !== '2' && cols !== '3';
        out.push({
          id: `notes-${page.pageNumber}`,
          kind: 'notes_area',
          pageNumber: page.pageNumber,
          messageHe: `ההערות תופסות ${pct}% מהעמוד (המותר: ${maxPct}%)`,
          messageEn: `The notes take ${pct}% of the page (allowed: ${maxPct}%)`,
          fix: twoCols
            ? { labelHe: 'הערות בשני טורים', labelEn: 'Notes in two columns', values: { 'notes.layout': '2' } }
            : { labelHe: `הגבלת ההערות ל־${maxPct}%`, labelEn: `Limit the notes to ${maxPct}%`, values: { 'notes.maxArea': maxPct } },
        });
      }
    }

    const next = doc.pages[i + 1];
    for (const key of ['sourceLines', 'column2Lines'] as const) {
      const lines = realLines(page[key]);
      if (lines.length < 3) continue;
      const last = lines[lines.length - 1];
      const prev = lines[lines.length - 2];
      const nextFirst = next ? realLines(next.sourceLines)[0] : undefined;
      const goesOn = key === 'sourceLines' && page.column2Lines && page.column2Lines.length > 0
        ? realLines(page.column2Lines)[0]?.unitId === last.unitId
        : nextFirst?.unitId === last.unitId;
      if (last.unitId && prev.unitId !== last.unitId && goesOn && !['chapter', 'heading', 'main_title', 'siman'].includes(String(last.role))) {
        out.push({
          id: `foot-${page.pageNumber}-${key}`,
          kind: 'lone_line_foot',
          pageNumber: page.pageNumber,
          messageHe: 'שורה בודדת בתחתית הטור (פתיחת פסקה שממשיכה הלאה)',
          messageEn: 'A lone line at the foot of the column (a paragraph opening that goes on)',
          fix: { labelHe: 'לפחות 2 שורות בתחתית', labelEn: 'At least 2 lines at the foot', values: { 'page.orphans': 2 } },
        });
      }
    }
    if (i > 0) {
      const lines = realLines(page.sourceLines);
      const prevPageLines = realLines(doc.pages[i - 1].column2Lines?.length ? doc.pages[i - 1].column2Lines : doc.pages[i - 1].sourceLines);
      const first = lines[0];
      if (first && lines.length > 2 && lines[1].unitId !== first.unitId && prevPageLines[prevPageLines.length - 1]?.unitId === first.unitId) {
        out.push({
          id: `head-${page.pageNumber}`,
          kind: 'lone_line_head',
          pageNumber: page.pageNumber,
          messageHe: 'שורה בודדת בראש העמוד (סוף פסקה מהעמוד הקודם)',
          messageEn: 'A lone line at the head of the page (the end of a paragraph from the page before)',
          fix: { labelHe: 'לפחות 2 שורות בראש העמוד', labelEn: 'At least 2 lines at the head', values: { 'page.widows': 2 } },
        });
      }
    }
  });
  return out;
}

/** One fix per kind (the same setting fixes every page of that kind). */
export function groupPrintChecks(checks: PrintCheck[]): Array<{ kind: PrintCheck['kind']; pages: number[]; first: PrintCheck }> {
  const by = new Map<string, { kind: PrintCheck['kind']; pages: number[]; first: PrintCheck }>();
  for (const c of checks) {
    const key = `${c.kind}|${JSON.stringify(c.fix.values)}`;
    const g = by.get(key);
    if (g) g.pages.push(c.pageNumber);
    else by.set(key, { kind: c.kind, pages: [c.pageNumber], first: c });
  }
  return [...by.values()];
}
