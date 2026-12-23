import type { ContentRole, ContentUnit, PageTypesetResult, TypesetLine } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { hebrewNumeral, hebrewNumeralBare } from './hebrew-numerals';

/**
 * v0.10.64 — page variables, applied to the laid-out pages:
 *
 *  1. Running heads filled from headings: a header slot shows the text of
 *     the first (or last) heading of a chosen type on the page; a page
 *     without one shows the last heading of an earlier page (or nothing).
 *     Like a text variable in a DTP program, with text before / after.
 *
 *  2. Section numbering: from a given page the folios restart at a chosen
 *     number in a chosen style (Hebrew letters, 1 2 3, Roman, or none),
 *     with an optional prefix — e.g. the hakdama in א ב ג and the book
 *     from 1.
 *
 * Both only change the page's header texts and folio label; the layout
 * itself is untouched, so they are cheap and safe to re-run.
 */

export type HeadSlot = 'center' | 'left';
export type HeadSide = 'both' | 'right' | 'left';

export interface RunningHeadRule {
  slot: HeadSlot;
  /** which pages: both, right-hand pages only, left-hand pages only */
  side: HeadSide;
  /** paragraph types whose text fills the slot */
  roles: ContentRole[];
  /** the first or the last such heading on the page */
  pick: 'first' | 'last';
  /** a page without one shows the last heading of the pages before it */
  fallbackPrevious: boolean;
  before?: string;
  after?: string;
}

export type SectionNumberStyle = 'hebrew' | 'arabic' | 'roman' | 'none';

export interface PageSection {
  /** 1-based page (as numbered in the page list) the section starts on */
  startPage: number;
  startNumber: number;
  style: SectionNumberStyle;
  prefix?: string;
}

export interface PageVariableSettings {
  runningHeads?: RunningHeadRule[];
  sections?: PageSection[];
}

const LINE_KEYS = ['sourceLines', 'column2Lines', 'rashiLines', 'tosafotLines', 'tertiaryLines', 'marginLines'] as const;

function headingsOnPage(page: PageTypesetResult, roles: Set<string>, unitText: Map<string, string>): string[] {
  const lines: TypesetLine[] = [];
  for (const k of LINE_KEYS) {
    const v = (page as unknown as Record<string, TypesetLine[] | undefined>)[k];
    if (v) lines.push(...v);
  }
  // reading order: top to bottom, then right column before left (RTL)
  lines.sort((a, b) => (a.yBaseline ?? 0) - (b.yBaseline ?? 0) || (b.xRight ?? 0) - (a.xRight ?? 0));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const l of lines) {
    if (!l.unitId || seen.has(l.unitId) || !roles.has(l.role ?? '')) continue;
    seen.add(l.unitId);
    const t = unitText.get(l.unitId) ?? l.words.filter(w => !w.isSpace).map(w => w.text).join(' ');
    if (t.trim()) out.push(t.trim());
  }
  return out;
}

const ROMAN: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
export function romanNumeral(n: number): string {
  let s = '';
  for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; }
  return s;
}

export function formatSectionNumber(n: number, style: SectionNumberStyle, gershayim: boolean): string {
  if (style === 'none' || n < 1) return '';
  if (style === 'arabic') return String(n);
  if (style === 'roman') return romanNumeral(n);
  return gershayim ? hebrewNumeral(n) : hebrewNumeralBare(n);
}

/** The side of a laid-out page: verso pages are right-hand pages in a right-bound book. */
const sideOf = (p: PageTypesetResult): 'right' | 'left' => (p.geometry?.isVerso ? 'right' : 'left');

export function applyPageVariables(
  pages: PageTypesetResult[],
  settings: ProfessionalDesignSettings | undefined,
  units: ContentUnit[]
): PageTypesetResult[] {
  const cfg = settings?.pageVariables;
  const rules = (cfg?.runningHeads ?? []).filter(r => r && r.roles?.length);
  const sections = (cfg?.sections ?? []).filter(s => s && s.startPage >= 1).sort((a, b) => a.startPage - b.startPage);
  if (!rules.length && !sections.length) return pages;
  const unitText = new Map(units.map(u => [u.id, (u.rawText ?? '').replace(/\s+/g, ' ')]));
  const gershayim = settings?.pageElements?.folioNumbering?.gershayim ?? false;
  const last = rules.map(() => '');
  return pages.map((page, i) => {
    let next = page;
    if (rules.length && !page.isTitlePage && !page.isImageOnlyPage) {
      const sh = { ...(page.structuredHeaders ?? {}) };
      let changed = false;
      rules.forEach((r, k) => {
        const found = headingsOnPage(page, new Set(r.roles), unitText);
        const own = r.pick === 'last' ? found[found.length - 1] : found[0];
        // the heading carried forward is always the LAST one of a page
        if (found.length) last[k] = found[found.length - 1];
        if (r.side !== 'both' && r.side !== sideOf(page)) return;
        const text = own ?? (r.fallbackPrevious ? last[k] : '');
        const value = text ? `${r.before ?? ''}${text}${r.after ?? ''}` : '';
        if (r.slot === 'center') sh.centerText = value;
        else sh.leftText = value;
        changed = true;
      });
      if (changed) next = { ...next, structuredHeaders: sh };
    }
    if (sections.length) {
      const pageNo = i + 1;
      let sec: PageSection | undefined;
      for (const s of sections) if (s.startPage <= pageNo) sec = s;
      if (sec && !page.isTitlePage) {
        const n = sec.startNumber + (pageNo - sec.startPage);
        const label = formatSectionNumber(n, sec.style, gershayim);
        const folio = label ? `${sec.prefix ?? ''}${label}` : '';
        next = { ...next, folioDisplay: folio, pageNumberHebrew: folio };
      }
    }
    return next;
  });
}

/** v0.10.85 — the default extra room above the text block for the running head (pt). */
export const DEFAULT_HEADER_OFFSET_PT = 3;

export function headerOffsetOf(settings: ProfessionalDesignSettings | undefined): number {
  const v = settings?.pageElements?.headerOffsetPt;
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(-24, Math.min(72, v)) : DEFAULT_HEADER_OFFSET_PT;
}

/**
 * v0.10.85 (the user's document) — moves every page's running head up (or
 * down) by the book's head offset. Only up / down; the head never goes past
 * the paper's edge (one head size from the top).
 */
export function applyHeaderOffset(pages: PageTypesetResult[], settings: ProfessionalDesignSettings | undefined): PageTypesetResult[] {
  const off = headerOffsetOf(settings);
  if (!off) return pages;
  return pages.map(page => {
    const vh = page.vilnaHeader;
    if (!vh || page.isTitlePage || !vh.items?.length) return page;
    return {
      ...page,
      vilnaHeader: {
        ...vh,
        items: vh.items.map(it => ({ ...it, yBaseline: Math.max(it.fontSizePt * 1.05, it.yBaseline - off) })),
      },
    };
  });
}
