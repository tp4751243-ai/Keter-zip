/**
 * v0.10.59 (client item 37) — custom front pages ("Add custom blank / front
 * pages"), replacing the fixed haskamot block in the settings.
 *
 * Each entry is a blank page or a page of text with an optional heading
 * (a haskama, a dedication, an introduction — whatever the user writes).
 * They are set after the title page (and its back), before the body, in
 * one full-width column with the book's own styles, and carry no running
 * head and no folio. The body's numbering is unchanged.
 */
import type { BookLayoutType, ContentUnit, PageTypesetResult } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { PaginationEngine, type PaginationInput } from './pagination-engine';
import { DesignSettingsEngine } from './design-settings-engine';

export interface FrontPageSpec {
  id: string;
  kind: 'blank' | 'text';
  title?: string;
  text?: string;
}

export const getFrontPages = (s: ProfessionalDesignSettings | undefined): FrontPageSpec[] => {
  const raw = (s as { frontPages?: unknown } | undefined)?.frontPages;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is FrontPageSpec => !!p && typeof p === 'object' && typeof (p as FrontPageSpec).id === 'string')
    .map(p => ({ id: p.id, kind: p.kind === 'text' ? 'text' : 'blank', title: typeof p.title === 'string' ? p.title : '', text: typeof p.text === 'string' ? p.text : '' }));
};

export const withFrontPages = (s: ProfessionalDesignSettings, pages: FrontPageSpec[]): ProfessionalDesignSettings =>
  ({ ...s, frontPages: pages, version: (s.version ?? 0) + 1, updatedAt: Date.now(), lastModifiedBy: 'user' }) as ProfessionalDesignSettings;

/** The units a text front page is set from: the heading, then one paragraph per line. */
export function frontPageUnits(spec: FrontPageSpec): ContentUnit[] {
  const units: ContentUnit[] = [];
  let order = 0;
  const title = (spec.title ?? '').trim();
  if (title) units.push({ id: `front-${spec.id}-h`, role: 'chapter', rawText: title, styleName: 'Heading 1', order: order++, hierarchyLevel: 1 } as ContentUnit);
  for (const [i, para] of (spec.text ?? '').split(/\n+/).map(x => x.trim()).filter(Boolean).entries()) {
    units.push({ id: `front-${spec.id}-p${i}`, role: 'main_source', rawText: para, styleName: 'Normal', order: order++, hierarchyLevel: 3 } as ContentUnit);
  }
  return units;
}

/** Pages for every custom front page, flagged like the back of the title page (no head, no folio). */
export function buildCustomFrontPages(
  specs: FrontPageSpec[],
  base: Pick<PaginationInput, 'title' | 'geometry' | 'designSettings' | 'sourceFontSize' | 'rulesConfig'>,
  layoutType: BookLayoutType,
  blankPage: () => PageTypesetResult
): PageTypesetResult[] {
  const out: PageTypesetResult[] = [];
  for (const spec of specs) {
    const units = spec.kind === 'text' ? frontPageUnits(spec) : [];
    if (!units.length) {
      out.push({ ...blankPage(), isFrontMatter: true, frontPageId: spec.id } as PageTypesetResult);
      continue;
    }
    let pages: PageTypesetResult[] = [];
    try {
      // a front page is plain text: no opening-word frame, chalon or
      // enlarged opening words from the book's main style
      let ds = base.designSettings;
      if (ds) {
        ds = DesignSettingsEngine.updateRoleParagraphStyle(ds, 'main_source', {
          indentMode: 'none',
          openingWordsBold: 0,
          openingWordsScale: 1,
        } as never, 'ai');
        const rt = (ds as unknown as { ravText?: Record<string, unknown> }).ravText;
        if (rt) {
          const od = rt.openingDecoration as Record<string, unknown> | undefined;
          ds = { ...ds, ravText: { ...rt, michtavEnabled: false, ...(od ? { openingDecoration: { ...od, enabled: false } } : {}) } } as unknown as ProfessionalDesignSettings;
        }
      }
      pages = PaginationEngine.paginateDocument({
        ...base,
        designSettings: ds,
        layoutType: 'single_column',
        units,
        links: [],
        anchorLinks: [],
      } as PaginationInput).pages;
    } catch {
      pages = [];
    }
    if (!pages.length) pages = [blankPage()];
    for (const p of pages) {
      out.push({
        ...p,
        layoutType,
        isTitlePage: true,
        isBackOfTitle: true,
        isFrontMatter: true,
        frontPageId: spec.id,
        folioDisplay: '',
        pageNumberHebrew: '',
        vilnaHeader: undefined,
        structuredHeaders: undefined,
      } as PageTypesetResult);
    }
  }
  return out;
}
