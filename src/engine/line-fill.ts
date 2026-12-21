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
      let lastIdx = -1;
      for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i];
        if (!l.words.some(w => !w.isSpace && w.text.trim())) continue;
        if (!isHeadRole(l.role) && l.alignment !== 'center' && l.paragraphAlignment !== 'center') lastIdx = i;
        break;
      }
      if (lastIdx < 0) continue;
      const last = lines[lastIdx];
      const real = last.words.filter(w => !w.isSpace && w.text.trim());
      const lastWord = real[real.length - 1];
      const uid = lastWord?.unitId ?? last.unitId;
      if (!uid) continue;
      if (!continued.has(uid) && !textGoesOn(uid, lastWord.role ?? last.role)) continue;
      const natural = last.words.reduce((a, w) => a + w.width, 0);
      if (!(last.targetWidth > natural + 0.5)) continue;
      if ((natural / last.targetWidth) * 100 < minPct) continue;
      fillByRebalancing(lines, lastIdx);
    }
  }
  return doc;
}

/** at most this many lines (the last one included) take part */
const MAX_LINES = 14;
/** stop pulling more lines in once no gap is wider than this many spaces */
const GOOD_STRETCH = 0.6;

/**
 * Make the column's last line reach the end of the line without opening
 * wide gaps: words move down from the lines above it (the last 2–14 lines
 * of the column are broken again) so the spacing is even across them, and
 * every one of them, the last included, is justified to its full width.
 * Each line keeps its own place and width; only the words move.
 */
export function fillByRebalancing(lines: TypesetLine[], lastIdx: number): void {
  // the block: the last line and the running-text lines just above it
  const block: TypesetLine[] = [lines[lastIdx]];
  for (let i = lastIdx - 1; i >= 0 && block.length < MAX_LINES; i--) {
    const l = lines[i];
    if (!l.words.some(w => !w.isSpace && w.text.trim())) break;
    if (isHeadRole(l.role) || l.alignment === 'center' || l.paragraphAlignment === 'center') break;
    // a line that ends a paragraph block, or carries its own marker, stays as it is
    if (l.isLastLine || l.transitionMarkerBefore || l.role !== lines[lastIdx].role) break;
    if ((l as TypesetLine & { lineFilled?: boolean }).lineFilled) break;
    block.unshift(l);
  }
  const words = block.flatMap(l => l.words.filter(w => !w.isSpace && w.text.trim()));
  const spaceTpl = block.flatMap(l => l.words).find(w => w.isSpace);
  const spaceW = Math.max(0.5, spaceTpl?.width ?? 3);
  const n = words.length;
  const prefix = [0];
  for (const w of words) prefix.push(prefix[prefix.length - 1] + w.width);

  /** stretch of the gaps (in spaces) when words a..b-1 fill line slot `li` */
  const stretch = (li: number, a: number, b: number): number => {
    const gaps = b - a - 1;
    const natural = prefix[b] - prefix[a] + gaps * spaceW;
    const T = block[li].targetWidth;
    if (gaps === 0) return natural <= T + 0.5 && T - natural < 2 ? 0 : Infinity;
    // a line may be set at most slightly tight (spaces shrunk ≤ 20%)
    if (natural > T + gaps * spaceW * 0.2) return Infinity;
    return (T - natural) / gaps / spaceW;
  };

  // best division of the words over the last k slots (lines above them untouched)
  const solve = (k: number): { cost: number; worst: number; breaks: number[] } | null => {
    const slots = block.slice(block.length - k);
    const off = block.length - k;
    const startWord = block.slice(0, off).reduce((a, l) => a + l.words.filter(w => !w.isSpace && w.text.trim()).length, 0);
    const m = n - startWord;
    if (m < k) return null;
    // dp[j][i]: best cost putting the first i words (from startWord) in the first j slots
    const INF = Number.POSITIVE_INFINITY;
    const dp: number[][] = Array.from({ length: k + 1 }, () => new Array(m + 1).fill(INF));
    const worst: number[][] = Array.from({ length: k + 1 }, () => new Array(m + 1).fill(INF));
    const from: number[][] = Array.from({ length: k + 1 }, () => new Array(m + 1).fill(-1));
    dp[0][0] = 0;
    worst[0][0] = 0;
    for (let j = 1; j <= k; j++) {
      for (let i = j; i <= m; i++) {
        // v0.10.81 — from the shortest line back: once the words are too
        // many for the line, more of them never fit (linear, not quadratic)
        const T = block[off + j - 1].targetWidth;
        for (let h = i - 1; h >= j - 1; h--) {
          const gaps = i - h - 1;
          if (prefix[startWord + i] - prefix[startWord + h] + gaps * spaceW > T + Math.max(0.5, gaps * spaceW * 0.2)) break;
          if (dp[j - 1][h] === INF) continue;
          // a word marked "no break after" stays with the next one
          if (h > 0 && words[startWord + h - 1].noBreakAfter) continue;
          const s = stretch(off + j - 1, startWord + h, startWord + i);
          if (s === Infinity) continue;
          const as = s < 0 ? -s : s;
          const c = dp[j - 1][h] + as * as * as;
          const wst = Math.max(worst[j - 1][h], as);
          if (c < dp[j][i] || (c === dp[j][i] && h < from[j][i])) { dp[j][i] = c; worst[j][i] = wst; from[j][i] = h; }
        }
      }
    }
    if (dp[k][m] === INF) return null;
    const breaks: number[] = [];
    let i = m;
    for (let j = k; j >= 1; j--) { breaks.unshift(startWord + i); i = from[j][i]; }
    return { cost: dp[k][m], worst: worst[k][m], breaks };
  };

  let best: { k: number; worst: number; breaks: number[] } | null = null;
  for (let k = 1; k <= block.length; k++) {
    const r = solve(k);
    if (!r) continue;
    if (!best || r.worst < best.worst - 0.01) best = { k, worst: r.worst, breaks: r.breaks };
    if (r.worst <= GOOD_STRETCH) break;
  }
  if (!best) return;

  // set the words of the last k slots again
  const off = block.length - best.k;
  let a = block.slice(0, off).reduce((acc, l) => acc + l.words.filter(w => !w.isSpace && w.text.trim()).length, 0);
  best.breaks.forEach((b, j) => {
    const line = block[off + j];
    const ws = words.slice(a, b);
    a = b;
    const out: typeof line.words = [];
    ws.forEach((w, i) => {
      if (i > 0) out.push({ ...(spaceTpl as NonNullable<typeof spaceTpl>), width: spaceW });
      out.push(w);
    });
    const natural = out.reduce((acc, w) => acc + w.width, 0);
    const gaps = Math.max(0, ws.length - 1);
    line.words = out;
    if (ws[0]?.unitId) line.unitId = ws[0].unitId;
    if (gaps > 0) {
      line.isJustified = true;
      line.extraSpacePerWord = (line.targetWidth - natural) / gaps;
      line.width = line.targetWidth;
      line.alignment = 'justify';
      line.paragraphAlignment = 'justify';
      line.lastLineAlignment = 'justify';
    } else {
      line.width = natural;
    }
    line.lineFilled = true;
  });
}
