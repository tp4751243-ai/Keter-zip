import React, { useEffect, useMemo, useState } from 'react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { BookLayoutType, ContentUnit, PageTypesetResult, RavTextLink } from '../types/typesetter';
import { PaginationEngine } from '../engine/pagination-engine';
import { PageCanvas } from './PageCanvas';

/**
 * v0.10.43 — the studio's Live Preview: the real pagination engine lays the
 * spread's text (each box's .docx, or sample text) out with the settings as
 * they are now, and the first two pages are shown as a spread — page 1 (the
 * right page, עמוד א׳) on the right, page 2 (עמוד ב׳) on the left.
 */
export const SpreadPreview: React.FC<{
  settings: ProfessionalDesignSettings;
  units: ContentUnit[];
  /** v0.10.44 — the auto layout's trained engine (default: the exact boxes). */
  layoutType?: BookLayoutType;
  links?: RavTextLink[];
  title: string;
  /** Width of one page on screen, px. */
  pageWidth: number;
  he: boolean;
  testId: string;
}> = ({ settings: liveSettings, units: liveUnits, layoutType = 'custom_layout', links, title, pageWidth, he, testId }) => {
  // re-lay shortly after the last change (a drag does not lay out every frame)
  const [input, setInput] = useState({ settings: liveSettings, units: liveUnits, layoutType, links });
  useEffect(() => {
    const t = setTimeout(() => setInput({ settings: liveSettings, units: liveUnits, layoutType, links }), 220);
    return () => clearTimeout(t);
  }, [liveSettings, liveUnits, layoutType, links]);

  const result = useMemo<{ pages: PageTypesetResult[]; total: number; error?: string }>(() => {
    try {
      const doc = PaginationEngine.paginateDocument({
        title,
        layoutType: input.layoutType,
        units: input.units,
        ...(input.links ? { links: input.links } : {}),
        geometry: input.settings.pageLayout.geometry,
        designSettings: input.settings,
      });
      // the spread's text pages (a file's images get pages of their own)
      const body = doc.pages.filter(p => !p.isTitlePage && !p.isBackOfTitle && !p.isImageOnlyPage);
      return { pages: body.slice(0, 2), total: body.length };
    } catch (e) {
      return { pages: [], total: 0, error: e instanceof Error ? e.message : String(e) };
    }
  }, [input, title]);

  const page = (p: PageTypesetResult | undefined, i: number) => {
    if (!p) return <div key={i} style={{ width: pageWidth }} />;
    const g = p.geometry;
    const zoom = pageWidth / (g.pageWidth * 1.25);
    const scale = zoom * 1.25;
    const W = Math.round(g.pageWidth * scale);
    const H = Math.round(g.pageHeight * scale);
    return (
      <div key={i} className="relative overflow-hidden rounded-sm shadow bg-white" style={{ width: W, height: H }} data-testid={`${testId}-page`} data-page-number={p.pageNumber}>
        <div className="absolute flex flex-col pointer-events-none" style={{ left: -48, top: -48, width: W + 96, height: H + 96 }} aria-hidden="true">
          <PageCanvas
            typesetResult={p}
            zoom={zoom}
            showBaselines={false}
            showAnchors={false}
            showKneeGuide={false}
            hoveredLinkId={null}
            onHoverLink={() => {}}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-1.5" data-testid={testId}>
      <div className="flex items-center justify-between text-[11px] text-[var(--ui-text-secondary)]">
        <span className="font-semibold">{he ? 'תצוגה חיה — כך העמודים ייראו' : 'Live Preview — how the pages will look'}</span>
        <span data-testid={`${testId}-count`}>{result.total ? (he ? `${result.total} עמודים בתצוגה` : `${result.total} pages in the preview`) : ''}</span>
      </div>
      {result.error ? (
        <p className="text-[11px] text-red-600" dir="auto">{result.error}</p>
      ) : (
        // dir=rtl: the first child (page 1, עמוד א׳) is on the right
        <div dir="rtl" className="flex items-start justify-center gap-1">
          {page(result.pages[0], 0)}
          {page(result.pages[1], 1)}
        </div>
      )}
    </div>
  );
};
