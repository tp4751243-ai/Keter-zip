import type { PageTypesetResult, PlacedOrnament, TypesetLine } from '../types/typesetter';
import type { HeadingOrnamentRule, ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';
import { BUILTIN_ORNAMENTS } from './ornament-library';
import { ornamentColorOf } from './color-schemes';

/**
 * v0.10.64 — ornaments attached to heading types: a banner above or below
 * every heading of a type, or a flourish at the end of each chapter (just
 * before the next heading of that type, and after the book's last line).
 *
 * Room is made in the layout itself: before pagination the heading type's
 * space before / after grows by the ornament's height (`withOrnamentRoom`),
 * so the ornament never sits on text; after pagination the ornament is set
 * in that space (`placeHeadingOrnaments`). A chapter that ends on the last
 * line of a page gets its flourish only when the page still has room.
 *
 * v0.10.89 (the user's notes on 0.10.85):
 *  - a distance from the heading (`gapPt`) and ornaments on both sides of
 *    the heading (`sides`), not only above and below it;
 *  - the end-of-chapter flourish is centred on the PAGE, not on the column
 *    the chapter ended in — unless the other column has text beside it
 *    there (then it stays in its column rather than sit on text);
 *  - a colour per ornament, or "auto": the book's colour scheme.
 */
const GAP = 4;
const gapOf = (r: HeadingOrnamentRule) => Math.max(0, Math.min(72, Number.isFinite(r.gapPt) ? (r.gapPt as number) : GAP));

const assetOf = (id: string) => BUILTIN_ORNAMENTS.find(a => a.id === id) ?? BUILTIN_ORNAMENTS[0];
const heightOf = (r: HeadingOrnamentRule) => Math.max(6, Math.min(60, r.heightPt ?? assetOf(r.ornamentId).heightPt));

export function withOrnamentRoom(settings: ProfessionalDesignSettings | undefined): ProfessionalDesignSettings | undefined {
  const rules = settings?.headingOrnaments?.filter(r => r?.role && r.ornamentId);
  if (!settings || !rules?.length) return settings;
  let next = settings;
  for (const r of rules) {
    if (r.position === 'sides') continue; // beside the heading: no extra lines
    const st = DesignSettingsEngine.resolveStyle(next, { role: r.role as never });
    const extra = heightOf(r) + gapOf(r) + GAP;
    const patch =
      r.position === 'below'
        ? { spaceAfterPt: (st.paragraph.spaceAfterPt ?? 0) + extra }
        : { spaceBeforePt: (st.paragraph.spaceBeforePt ?? 0) + extra };
    next = DesignSettingsEngine.updateRoleParagraphStyle(next, r.role as never, patch, 'ai');
  }
  return next;
}

const LINE_KEYS = ['sourceLines', 'column2Lines'] as const;

export function placeHeadingOrnaments(pages: PageTypesetResult[], settings: ProfessionalDesignSettings | undefined): PageTypesetResult[] {
  const rules = settings?.headingOrnaments?.filter(r => r?.role && r.ornamentId);
  if (!rules?.length) return pages;
  const out = pages.map(p => ({ ...p, placedOrnaments: [...(p.placedOrnaments ?? [])] }));
  const seenHeading = new Set<string>();
  out.forEach((page, pi) => {
    if (page.isTitlePage || page.isImageOnlyPage) return;
    const g = page.geometry;
    const contentW = g.pageWidth - g.marginInside - g.marginOutside;
    const contentH = g.pageHeight - g.marginTop - g.marginBottom;
    const continued = new Set(page.continuedUnitIdsFromPrevPage ?? []);
    for (const key of LINE_KEYS) {
      const lines = ((page as unknown as Record<string, TypesetLine[] | undefined>)[key] ?? []).filter(l => !l.sideHeading);
      const sorted = [...lines].sort((a, b) => a.yBaseline - b.yBaseline);
      for (const r of rules) {
        const asset = assetOf(r.ornamentId);
        const h = heightOf(r);
        const gap = gapOf(r);
        const color = ornamentColorOf(r, settings);
        const naturalW = asset.widthPt * (h / Math.max(1, asset.heightPt));
        const put = (target: PageTypesetResult, line: TypesetLine, yTop: number, span?: [number, number]) => {
          const l = span ? span[0] : line.xLeft ?? 0;
          const rr = span ? span[1] : line.xRight ?? contentW;
          const w = Math.min(naturalW, (rr - l) * 0.85);
          const tl = target.geometry.textLeftPt ?? target.geometry.marginInside;
          const orn: PlacedOrnament = { asset, x: tl + (l + rr) / 2 - w / 2, y: yTop, width: w, height: h, unitId: line.unitId, color };
          target.placedOrnaments!.push(orn);
        };
        // is the band [top, bottom] free of text across the whole page width
        // (apart from the lines given)? then a flourish can be centred on the page
        const bandFree = (target: PageTypesetResult, top: number, bottom: number, except: Set<TypesetLine>) => {
          const all = LINE_KEYS.flatMap(k => ((target as unknown as Record<string, TypesetLine[] | undefined>)[k] ?? []));
          return !all.some(x => !except.has(x) && x.yBaseline + x.descent > top && x.yBaseline - x.ascent < bottom);
        };
        const firsts = sorted.filter((l, i) => l.role === r.role && l.unitId && !continued.has(l.unitId) && sorted.findIndex(x => x.unitId === l.unitId) === i);
        for (const head of firsts) {
          const unitLines = sorted.filter(l => l.unitId === head.unitId);
          if (r.position === 'above') put(page, head, head.yBaseline - head.ascent - gap - h);
          else if (r.position === 'below') {
            const last = unitLines[unitLines.length - 1];
            put(page, last, last.yBaseline + last.descent + gap);
          } else if (r.position === 'sides') {
            // one on each side of the heading's text, on its middle line
            const mid = unitLines[Math.floor((unitLines.length - 1) / 2)];
            const l = mid.xLeft ?? 0;
            const rr = mid.xRight ?? contentW;
            const textW = Math.min(Math.max(0, mid.width || 0), rr - l);
            const c = (l + rr) / 2;
            const room = (rr - l - textW) / 2 - gap;
            const w = Math.min(naturalW, room);
            if (w >= 12) {
              const tl = page.geometry.textLeftPt ?? page.geometry.marginInside;
              const y = mid.yBaseline - mid.ascent * 0.38 - h / 2;
              page.placedOrnaments!.push({ asset, x: tl + c + textW / 2 + gap, y, width: w, height: h, unitId: mid.unitId, color });
              page.placedOrnaments!.push({ asset, x: tl + c - textW / 2 - gap - w, y, width: w, height: h, unitId: mid.unitId, color });
            }
          } else {
            // end of the chapter before this heading
            const isFirstEver = !seenHeading.has(r.role);
            seenHeading.add(r.role);
            if (isFirstEver) continue;
            const idx = sorted.indexOf(head);
            const prev = sorted.slice(0, idx).reverse().find(l => (l.xLeft ?? 0) < (head.xRight ?? contentW) && (l.xRight ?? contentW) > (head.xLeft ?? 0));
            if (prev) {
              const top = prev.yBaseline + prev.descent;
              // above any banner set over this heading
              const above = rules.find(x => x.role === r.role && x.position === 'above');
              const bottom = head.yBaseline - head.ascent - (above ? heightOf(above) + gapOf(above) + GAP : 0);
              if (bottom - top >= h + GAP) {
                const y = top + (bottom - top - h) / 2;
                put(page, head, y, bandFree(page, y, y + h, new Set()) ? [0, contentW] : undefined);
              }
            } else if (pi > 0) {
              // the chapter ended at the foot of the page before
              const before = out[pi - 1];
              const bl = LINE_KEYS.flatMap(k => ((before as unknown as Record<string, TypesetLine[] | undefined>)[k] ?? [])).filter(l => !l.sideHeading && l.role !== 'footnote');
              const last = bl.reduce<TypesetLine | null>((m, l) => (!m || l.yBaseline > m.yBaseline ? l : m), null);
              // under the lowest line of the page (both columns), centred on the page
              if (last && contentH - (last.yBaseline + last.descent) >= h + gap + GAP) put(before, last, last.yBaseline + last.descent + gap, [0, contentW]);
            }
          }
        }
      }
    }
  });
  // the book's last chapter ends after its last line
  for (const r of rules.filter(x => x.position === 'chapter_end')) {
    const last = [...out].reverse().find(p => !p.isTitlePage && !p.isImageOnlyPage && p.sourceLines.length);
    if (!last || !seenHeading.has(r.role)) continue;
    const g = last.geometry;
    const contentH = g.pageHeight - g.marginTop - g.marginBottom;
    const ll = [...last.sourceLines, ...(last.column2Lines ?? [])].filter(l => !l.sideHeading && l.role !== 'footnote').reduce<TypesetLine | null>((m, l) => (!m || l.yBaseline > m.yBaseline ? l : m), null);
    const h = heightOf(r);
    const gap = gapOf(r);
    if (ll && contentH - (ll.yBaseline + ll.descent) >= h + gap + GAP) {
      const asset = assetOf(r.ornamentId);
      const contentW = g.pageWidth - g.marginInside - g.marginOutside;
      const w = Math.min(asset.widthPt * (h / Math.max(1, asset.heightPt)), contentW * 0.85);
      last.placedOrnaments!.push({ asset, x: (g.textLeftPt ?? g.marginInside) + contentW / 2 - w / 2, y: ll.yBaseline + ll.descent + gap + GAP, width: w, height: h, color: ornamentColorOf(r, settings) });
    }
  }
  return out;
}
