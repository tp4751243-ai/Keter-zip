/**
 * v0.10.77 — two columns that end level.
 *
 * The user: "anywhere where there is two columns on a page the 2 columns
 * should finish same height, not one longer than the other". A band set
 * in two columns splits its lines in half; with an odd count the right
 * column runs a line longer. Here the band's words are set again a little
 * narrower until they take one line more (or a touch wider, spaces closed
 * slightly, until they take one line fewer), and each line is then spread
 * back to the full column, so the halves are equal.
 */
import type { ShapedWord, TypesetLine } from '../types/typesetter';

const nonSpace = (ls: TypesetLine[]) => ls.reduce((a, l) => a + l.words.filter(w => !w.isSpace).length, 0);

/** Words of set lines, back to their natural width (letter stretch undone). */
export function wordsOfLines(lines: TypesetLine[]): ShapedWord[] {
  return lines.flatMap(l => l.words.filter(w => !w.isSpace)).map(w => {
    const f = (w as ShapedWord & { glyphStretch?: number }).glyphStretch;
    return f ? ({ ...w, width: w.width / f, glyphStretch: undefined } as ShapedWord) : w;
  });
}

/**
 * Lines set at `setWidth`, spread (or closed) to `width`; null when they
 * would not fit. A line's own measure (an indented first line) moves by
 * the same amount.
 */
export function fitTo(re: TypesetLine[], width: number, maxClose: number, setWidth?: number): TypesetLine[] | null {
  const out: TypesetLine[] = [];
  for (const l of re) {
    const delta = setWidth === undefined ? 0 : width - setWidth;
    const target = setWidth === undefined ? width : (l.targetWidth || setWidth) + delta;
    const spaces = l.words.filter(w => w.isSpace).length;
    const natural = l.words.reduce((a, w) => a + w.width, 0);
    if (!l.isJustified || l.isLastLine || !spaces) {
      if (natural > target + 0.5) return null;
      out.push({ ...l, targetWidth: target, width: Math.min(l.width, target) });
      continue;
    }
    const extra = (target - natural) / spaces;
    if (extra < -maxClose) return null;
    out.push({ ...l, targetWidth: target, width: target, extraSpacePerWord: extra });
  }
  return out;
}

/**
 * The same paragraph in `want` lines (one more or one fewer than now),
 * set a little narrower or wider and spread back to `width`; null when it
 * cannot be had within the limits. `setAt` sets the paragraph at a width.
 */
export function paragraphInLines(
  now: number,
  want: number,
  width: number,
  setAt: (width: number) => TypesetLine[],
  maxClosePt = 0.9
): TypesetLine[] | null {
  if (want === now + 1) {
    for (const d of [2, 4, 6, 8, 10, 12, 14, 18, 22]) {
      const re = setAt(width - d);
      if (re.length > want) return null;
      if (re.length === want) return fitTo(re, width, maxClosePt, width - d);
    }
  } else if (want === now - 1) {
    for (let d = 1; d <= 6; d++) {
      const re = setAt(width + d);
      if (re.length < want) return null;
      if (re.length === want) {
        const ok = fitTo(re, width, maxClosePt, width + d);
        if (ok) return ok;
      }
    }
  }
  return null;
}

/**
 * An even number of lines for `lines` (set at `width`), when one can be
 * had by setting the same words a little narrower or wider; otherwise the
 * lines as they are. `setAt` sets words at a width (the band's own setter).
 */
export function evenLineCount(
  lines: TypesetLine[],
  width: number,
  setAt: (words: ShapedWord[], width: number) => TypesetLine[],
  maxClosePt = 0.9
): TypesetLine[] {
  if (lines.length < 3 || lines.length % 2 === 0) return lines;
  const words = wordsOfLines(lines);
  // one line more, set a little narrower (a short band may go a little
  // further: its few lines carry the extra space) …
  const steps = [2, 4, 6, 8, 10, 12, 14, 18, 22, ...(lines.length <= 5 ? [26, 30, 34] : [])];
  for (const d of steps) {
    const re = setAt(words, width - d);
    if (re.length > lines.length + 1 || nonSpace(re) !== words.length) break;
    const ok = re.length === lines.length + 1 ? fitTo(re, width, maxClosePt) : null;
    if (ok) return ok;
  }
  // … or one line fewer, set a touch wider with its spaces closed up
  for (let d = 1; d <= 6; d++) {
    const re = setAt(words, width + d);
    if (re.length < lines.length - 1 || nonSpace(re) !== words.length) break;
    const ok = re.length === lines.length - 1 ? fitTo(re, width, maxClosePt) : null;
    if (ok) return ok;
  }
  return lines;
}

const COMMENT_ROLES = new Set(['primary_comment', 'secondary_comment', 'tertiary_comment', 'dibbur_hamatchil', 'footnote', 'side_note']);

/**
 * v0.10.78 — the user: "in commentaries, if it doesn't fill a line, the
 * last line should be centred to the paragraph". A commentary paragraph's
 * last line that falls short of the measure is set in the middle.
 */
export function centerShortLastLine<T extends TypesetLine>(l: T): T {
  if (!l.isLastLine || !COMMENT_ROLES.has(l.role as string)) return l;
  const natural = l.words.reduce((a, w) => a + w.width, 0);
  const measure = l.targetWidth || l.width;
  if (!(natural < measure - 1)) return l;
  return { ...l, isJustified: false, extraSpacePerWord: 0, width: natural, alignment: 'center', paragraphAlignment: 'center', lastLineAlignment: 'center' };
}
