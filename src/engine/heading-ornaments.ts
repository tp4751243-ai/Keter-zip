import type { PageTypesetResult, PlacedOrnament, TypesetLine } from '../types/typesetter';
import type { HeadingOrnamentRule, ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';
import { BUILTIN_ORNAMENTS } from './ornament-library';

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
 */
const GAP = 4;

const assetOf = (id: string) => BUILTIN_ORNAMENTS.find(a => a.id === id) ?? BUILTIN_ORNAMENTS[0];
const heightOf = (r: HeadingOrnamentRule) => Math.max(6, Math.min(60, r.heightPt ?? assetOf(r.ornamentId).heightPt));

export function withOrnamentRoom(settings: ProfessionalDesignSettings | undefined): ProfessionalDesignSettings | undefined {
  const rules = settings?.headingOrnaments?.filter(r => r?.role && r.ornamentId);
  if (!settings || !rules?.length) return settings;
  let next = settings;
  for (const r of rules) {
    const st = DesignSettingsEngine.resolveStyle(next, { role: r.role as never });
    const extra = heightOf(r) + GAP * 2;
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
        const put = (target: PageTypesetResult, line: TypesetLine, yTop: number) => {
          const l = line.xLeft ?? 0;
          const rr = line.xRight ?? contentW;
          const w = Math.min(asset.widthPt * (h / Math.max(1, asset.heightPt)), (rr - l) * 0.85);
          const tl = target.geometry.textLeftPt ?? target.geometry.marginInside;
          const orn: PlacedOrnament = { asset, x: tl + (l + rr) / 2 - w / 2, y: yTop, width: w, height: h, unitId: line.unitId };
          target.placedOrnaments!.push(orn);
        };
        const firsts = sorted.filter((l, i) => l.role === r.role && l.unitId && !continued.has(l.unitId) && sorted.findIndex(x => x.unitId === l.unitId) === i);
        for (const head of firsts) {
          const unitLines = sorted.filter(l => l.unitId === head.unitId);
          if (r.position === 'above') put(page, head, head.yBaseline - head.ascent - GAP - h);
          else if (r.position === 'below') {
            const last = unitLines[unitLines.length - 1];
            put(page, last, last.yBaseline + last.descent + GAP);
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
              const bottom = head.yBaseline - head.ascent - (above ? heightOf(above) + GAP * 2 : 0);
              if (bottom - top >= h + GAP) put(page, head, top + (bottom - top - h) / 2);
            } else if (pi > 0) {
              // the chapter ended at the foot of the page before
              const before = out[pi - 1];
              const bl = ((before as unknown as Record<string, TypesetLine[] | undefined>)[key] ?? []).filter(l => !l.sideHeading);
              const last = bl.reduce<TypesetLine | null>((m, l) => (!m || l.yBaseline > m.yBaseline ? l : m), null);
              if (last && contentH - (last.yBaseline + last.descent) >= h + GAP * 2) put(before, last, last.yBaseline + last.descent + GAP);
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
    const ll = last.sourceLines.filter(l => !l.sideHeading && l.role !== 'footnote').reduce<TypesetLine | null>((m, l) => (!m || l.yBaseline > m.yBaseline ? l : m), null);
    const h = heightOf(r);
    if (ll && contentH - (ll.yBaseline + ll.descent) >= h + GAP * 2) {
      const asset = assetOf(r.ornamentId);
      const contentW = g.pageWidth - g.marginInside - g.marginOutside;
      const w = Math.min(asset.widthPt * (h / Math.max(1, asset.heightPt)), contentW * 0.85);
      last.placedOrnaments!.push({ asset, x: (g.textLeftPt ?? g.marginInside) + contentW / 2 - w / 2, y: ll.yBaseline + ll.descent + GAP * 2, width: w, height: h });
    }
  }
  return out;
}
