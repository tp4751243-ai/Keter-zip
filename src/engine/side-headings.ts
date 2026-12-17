import type { PageTypesetResult, ShapedWord, TypesetLine } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';

/**
 * v0.10.64 — side headings (כותרת צד): a heading type set in the outer
 * margin, beside the first line of the paragraph after it, instead of on
 * its own line in the text column.
 *
 * The typesetter gives such heading lines no height (they take no room in
 * the column, so the page fills as if they were not there); this pass then
 * re-breaks each heading into the side column's width and puts it in the
 * outer margin: the left margin on a left-hand page, the right margin on a
 * right-hand page (a right-bound book). Coordinates are content-relative,
 * so a side heading has a negative x (left) or one past the text width
 * (right); the renderers draw a line where its xLeft / xRight say.
 */
const MM = 72 / 25.4;

export function applySideHeadings(pages: PageTypesetResult[], settings: ProfessionalDesignSettings | undefined): PageTypesetResult[] {
  const cfg = settings?.sideHeadings;
  if (!cfg?.roles?.length) return pages;
  return pages.map(page => {
    if (!page.sourceLines.some(l => l.sideHeading)) return page;
    const g = page.geometry;
    const contentW = g.pageWidth - g.marginInside - g.marginOutside;
    const rightHand = !!g.isVerso;
    // the outer margin's width on this side, less a little air at the edge
    const outerRoom = Math.max(18, g.marginOutside - 6);
    const gap = Math.max(0, cfg.gapMm) * MM;
    const width = Math.max(14, Math.min(outerRoom - gap, Math.max(8, cfg.widthMm) * MM));
    const xLeft = rightHand ? contentW + gap : -gap - width;
    const xRight = xLeft + width;
    const align: TypesetLine['alignment'] =
      cfg.align === 'center' ? 'center' : (cfg.align === 'toward') !== rightHand ? 'right' : 'left';

    const out: TypesetLine[] = [];
    const src = page.sourceLines;
    let sideBottom = -Infinity;
    for (let i = 0; i < src.length; i++) {
      const line = src[i];
      if (!line.sideHeading) {
        out.push(line);
        continue;
      }
      // the whole run of side heading lines (a perek and its subtitle may
      // follow each other): stacked from the first line after them
      const run: TypesetLine[] = [line];
      while (i + 1 < src.length && src[i + 1].sideHeading) run.push(src[++i]);
      const next = src.slice(i + 1).find(l => !l.sideHeading);
      let y = Math.max(next ? next.yBaseline : line.yBaseline, sideBottom);
      const groups: TypesetLine[][] = [];
      for (const l of run) {
        const g0 = groups[groups.length - 1];
        if (g0 && g0[0].unitId === l.unitId) g0.push(l);
        else groups.push([l]);
      }
      for (const group of groups) {
        const first = group[0];
        const leading = first.leadingPt && first.leadingPt > 0 ? first.leadingPt : (first.fontSizePt ?? 12) * 1.25;
        const words = group.flatMap(l => l.words.filter(w => !w.isSpace && w.text.trim()));
        const spaceTemplate = group.flatMap(l => l.words).find(w => w.isSpace);
        const spaceW = spaceTemplate?.width ?? (first.fontSizePt ?? 12) * 0.3;
        // greedy re-break into the side column
        const rows: ShapedWord[][] = [];
        let row: ShapedWord[] = [];
        let rowW = 0;
        for (const w of words) {
          const add = (row.length ? spaceW : 0) + w.width;
          if (row.length && rowW + add > width) {
            rows.push(row);
            row = [];
            rowW = 0;
          }
          rowW += (row.length ? spaceW : 0) + w.width;
          row.push(w);
        }
        if (row.length) rows.push(row);
        for (const r of rows) {
          const ws: ShapedWord[] = [];
          r.forEach((w, j) => {
            if (j > 0) ws.push(spaceTemplate ? { ...spaceTemplate } : ({ ...w, text: ' ', isSpace: true, width: spaceW } as ShapedWord));
            const gs = (w as ShapedWord & { glyphStretch?: number }).glyphStretch;
            ws.push({ ...w, glyphStretch: undefined, width: gs ? w.width / gs : w.width } as ShapedWord);
          });
          out.push({
            ...first,
            words: ws,
            width: ws.reduce((sum, w) => sum + w.width, 0),
            targetWidth: width,
            xLeft,
            xRight,
            xStart: 0,
            yBaseline: y,
            yTop: y - first.ascent,
            yBottom: y + first.descent,
            height: 0,
            isJustified: false,
            isLastLine: true,
            extraSpacePerWord: 0,
            alignment: align,
            paragraphAlignment: align,
            firstLineIndent: 0,
            firstLineIndentPt: 0,
            rightIndentPt: 0,
            leftIndentPt: 0,
            hangingIndentPt: 0,
            spaceBeforePt: 0,
            spaceAfterPt: 0,
          });
          y += leading;
        }
        y += leading * 0.25; // a little air between a perek and its subtitle
      }
      sideBottom = y;
    }
    return { ...page, sourceLines: out };
  });
}
