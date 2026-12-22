/**
 * v0.10.83 — the ornament between the text and the footnotes (the user's
 * book-settings document: "a choice of separator ornament, and words inside
 * the ornament"). One geometry for the editor, the PDF canvas path and the
 * vector PDF path: plain rules, small diamonds, and an optional short text
 * in the middle. Original simple shapes only.
 */
export type FootnoteSeparatorOrnament = 'none' | 'line' | 'double' | 'diamond' | 'dots' | 'flourish';

export const FOOTNOTE_SEPARATOR_ORNAMENTS: ReadonlyArray<{ id: FootnoteSeparatorOrnament; he: string; en: string; previewSvg: string }> = [
  { id: 'none', he: 'בלי', en: 'None', previewSvg: '' },
  { id: 'line', he: 'קו', en: 'Rule', previewSvg: '<line x1="55" x2="100" y1="8" y2="8" stroke="currentColor" stroke-width="1.4"/>' },
  { id: 'double', he: 'קו כפול', en: 'Double rule', previewSvg: '<line x1="55" x2="100" y1="6.5" y2="6.5" stroke="currentColor" stroke-width="1"/><line x1="55" x2="100" y1="9.5" y2="9.5" stroke="currentColor" stroke-width="1"/>' },
  { id: 'diamond', he: 'קו עם מעוין', en: 'Rule with a diamond', previewSvg: '<line x1="15" x2="44" y1="8" y2="8" stroke="currentColor" stroke-width="1.2"/><line x1="56" x2="85" y1="8" y2="8" stroke="currentColor" stroke-width="1.2"/><path d="M50 3 L55 8 L50 13 L45 8 Z" fill="currentColor"/>' },
  { id: 'dots', he: 'שלושה מעוינים', en: 'Three diamonds', previewSvg: '<path d="M38 5 L41 8 L38 11 L35 8 Z M50 5 L53 8 L50 11 L47 8 Z M62 5 L65 8 L62 11 L59 8 Z" fill="currentColor"/>' },
  { id: 'flourish', he: 'קו מעוטר', en: 'Ornamented rule', previewSvg: '<line x1="12" x2="88" y1="8" y2="8" stroke="currentColor" stroke-width="1"/><path d="M12 5 L15 8 L12 11 L9 8 Z M88 5 L91 8 L88 11 L85 8 Z M50 3.5 L54.5 8 L50 12.5 L45.5 8 Z" fill="currentColor"/>' },
];

export interface SeparatorLine { x1: number; x2: number; y: number; w: number }
export interface SeparatorDiamond { cx: number; cy: number; r: number }
export interface SeparatorPrimitives {
  lines: SeparatorLine[];
  diamonds: SeparatorDiamond[];
  text?: { cx: number; baseline: number; sizePt: number; text: string };
}

/**
 * The shapes of the separator above the notes. `xRight` is the right edge
 * of the text block, `y` the line's height, `contentW` the block's width;
 * `measure` gives a text's width at `sizePt` (for the words in the middle).
 */
export function footnoteSeparatorPrimitives(
  ornament: FootnoteSeparatorOrnament | undefined,
  o: { xRight: number; contentW: number; y: number; widthRatio: number; weightPt: number; words?: string; measure?: (text: string, sizePt: number) => number }
): SeparatorPrimitives {
  const kind = ornament ?? 'line';
  const out: SeparatorPrimitives = { lines: [], diamonds: [] };
  if (kind === 'none') return out;
  const w = o.weightPt || 0.85;
  if (kind === 'line' || kind === 'double') {
    const len = Math.max(36, o.contentW * (o.widthRatio || 0.25));
    if (kind === 'line') out.lines.push({ x1: o.xRight - len, x2: o.xRight, y: o.y, w });
    else {
      out.lines.push({ x1: o.xRight - len, x2: o.xRight, y: o.y - 1.3, w: w * 0.7 });
      out.lines.push({ x1: o.xRight - len, x2: o.xRight, y: o.y + 1.3, w: w * 0.7 });
    }
    return out;
  }
  // the ornaments are centred over the text block
  const cx = o.xRight - o.contentW / 2;
  const half = Math.max(30, (o.contentW * Math.max(0.3, o.widthRatio || 0.25)) / 2);
  const words = (o.words ?? '').trim();
  const sizePt = 8;
  const tw = words ? (o.measure ? o.measure(words, sizePt) : words.length * sizePt * 0.5) : 0;
  const gap = 3;
  if (words) out.text = { cx, baseline: o.y + sizePt * 0.33, sizePt, text: words };
  if (kind === 'dots') {
    if (words) {
      out.diamonds.push({ cx: cx - tw / 2 - gap - 2, cy: o.y, r: 1.8 }, { cx: cx + tw / 2 + gap + 2, cy: o.y, r: 1.8 });
    } else {
      for (const dx of [-9, 0, 9]) out.diamonds.push({ cx: cx + dx, cy: o.y, r: 1.8 });
    }
    return out;
  }
  const inner = words ? tw / 2 + gap + 4 : 6;
  out.lines.push({ x1: cx - half, x2: cx - inner, y: o.y, w: w * 0.85 }, { x1: cx + inner, x2: cx + half, y: o.y, w: w * 0.85 });
  if (kind === 'diamond') {
    if (words) out.diamonds.push({ cx: cx - inner + 1.6, cy: o.y, r: 1.6 }, { cx: cx + inner - 1.6, cy: o.y, r: 1.6 });
    else out.diamonds.push({ cx, cy: o.y, r: 2.6 });
  } else {
    // flourish: diamonds at both ends, and in the middle when there are no words
    out.diamonds.push({ cx: cx - half, cy: o.y, r: 1.8 }, { cx: cx + half, cy: o.y, r: 1.8 });
    if (!words) out.diamonds.push({ cx, cy: o.y, r: 2.4 });
  }
  return out;
}
