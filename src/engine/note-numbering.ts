/**
 * v0.10.49 — footnote reference marks written the book's way, after the
 * pages are set: digits / letters / gematria / asterisks
 * (notes.numberFormat), in brackets (anchor.brackets), numbered again on
 * every page, chapter or siman (notes.restart).
 *
 * Off unless one of those settings is set (then nothing here runs). Only
 * numbered notes are renumbered; a note with its own mark from Word (a
 * custom mark such as "*") keeps it.
 */
import type { BookTypesetDocument, TypesetLine, ShapedWord } from '../types/typesetter';
import { bracketNoteMark, formatNoteMark, noteNumberingActive } from './sefer-text-rules';

const BODY_KEYS = ['sourceLines', 'column2Lines', 'rashiLines', 'tosafotLines', 'tertiaryLines', 'sideNoteLines'] as const;

const isNumbered = (m: unknown) => typeof m === 'number' || (typeof m === 'string' && /^\d+$/.test(m));

export function applyNoteNumbering(doc: BookTypesetDocument, spec: Record<string, unknown> | undefined): BookTypesetDocument {
  if (!noteNumberingActive(spec)) return doc;
  const format = typeof spec!['notes.numberFormat'] === 'string' ? (spec!['notes.numberFormat'] as string) : 'ספרות';
  const restart = typeof spec!['notes.restart'] === 'string' ? (spec!['notes.restart'] as string) : 'ללא';
  const brackets = typeof spec!['anchor.brackets'] === 'string' ? (spec!['anchor.brackets'] as string) : 'ללא';
  const hasBrackets = brackets !== 'ללא' && brackets.trim() !== '';

  /** note unit id → its new mark (body form, note-text form) */
  const marks = new Map<string, { body: string; text: string }>();
  let counter = 0;
  const resetsOn = (w: ShapedWord) =>
    (restart === 'פרק' && (w.role === 'chapter' || w.role === 'main_title')) ||
    (restart === 'סימן' && (w.role === 'siman' || w.role === 'chapter'));

  for (const page of doc.pages) {
    if (restart === 'עמוד') counter = 0;
    const p = page as unknown as Record<string, TypesetLine[] | undefined>;
    for (const key of BODY_KEYS) {
      const lines = p[key];
      if (!Array.isArray(lines) || lines.length === 0) continue;
      p[key] = lines.map(line => {
        if (line.words.some(resetsOn)) counter = 0;
        if (!line.words.some(w => w.footnoteUnitId && isNumbered(w.footnoteMarker))) return line;
        return {
          ...line,
          words: line.words.map(w => {
            if (!w.footnoteUnitId || !isNumbered(w.footnoteMarker)) return w;
            let m = marks.get(w.footnoteUnitId);
            if (!m) {
              const mark = formatNoteMark(++counter, format);
              m = {
                body: hasBrackets ? bracketNoteMark(mark, brackets) : mark,
                text: hasBrackets ? bracketNoteMark(mark, brackets) : format === 'ספרות' ? `${mark}.` : format === 'כוכביות' ? mark : `${mark})`,
              };
              marks.set(w.footnoteUnitId, m);
            }
            return { ...w, footnoteMarker: m.body };
          }),
        };
      });
    }
  }
  if (marks.size === 0) return doc;

  // The note's own number at the start of its text ("12. …").
  const done = new Set<string>();
  for (const page of doc.pages) {
    if (!Array.isArray(page.footnoteLines)) continue;
    page.footnoteLines = page.footnoteLines.map(line => {
      let changed = false;
      const words = line.words.map(w => {
        const id = w.unitId;
        if (w.isSpace || !id || done.has(id) || !marks.has(id)) return w;
        done.add(id);
        if (!/^\d+\.?$/.test(w.text)) return w;
        const text = marks.get(id)!.text;
        changed = true;
        return { ...w, text, width: w.width * Math.max(0.6, Math.min(2.5, text.length / Math.max(1, w.text.length))) };
      });
      return changed ? { ...line, words } : line;
    });
  }
  return doc;
}
