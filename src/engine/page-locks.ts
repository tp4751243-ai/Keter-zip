/**
 * v0.10.66 — page locks and "reflow from this page".
 *
 * A locked page is a fixed point: the layout never lays it out again. Its
 * lines are kept exactly as they were when it was locked; the text before
 * it is laid out on the pages before it (as many as it needs — extra
 * pages are added, and a short last page simply ends early), and the text
 * after it starts on the page after it.
 *
 * "Reflow from this page" locks every page before the chosen one (one
 * lock over several pages), so an edit anywhere changes only the pages
 * from the chosen one on.
 *
 * How the stretches meet: a lock remembers where its first page starts
 * and where the page after it starts, as (paragraph, line of the
 * paragraph). A paragraph that runs over a locked page's edge is broken
 * into lines as a whole in every stretch, and each stretch places only its
 * own lines of it (ContentUnit.layoutSkipLines / layoutKeepLines) — so the
 * lines on both sides are the very lines of the whole paragraph.
 *
 * A lock whose text was changed (any paragraph or note on its pages), or
 * whose paragraphs are gone, no longer holds: it is set aside and the
 * pages are laid out as usual (reported in `PageLockResult.broken`).
 *
 * Flowing books only (one column, two columns). A Talmud book already
 * keeps every amud that did not change (one amud per page).
 */
import type { BookLayoutType, ContentUnit, PageTypesetResult, TypesetLine } from '../types/typesetter';
import { hashString } from './typesetter-core';

export interface FlowPoint {
  unitId: string;
  /** line of that paragraph (0 = its first line) */
  line: number;
}

export interface PageLock {
  id: string;
  /** 'lock' = pages the user locked; 'reflow' = the pages before a "reflow from here" */
  kind: 'lock' | 'reflow';
  /** body page index of the first locked page, when it was locked */
  firstPage: number;
  /** the locked pages as they were (without the design settings object) */
  pages: PageTypesetResult[];
  /** the first line on the first locked page */
  start: FlowPoint;
  /** the first line after the last locked page; null = the book ends there */
  end: FlowPoint | null;
  /** the text of every paragraph and note on the locked pages */
  textHash: string;
  createdAt: number;
}

export interface PageLockResult {
  /** body page indexes (in the laid-out book) of locked pages */
  lockedPages: number[];
  /** the lock each of `lockedPages` belongs to (same order) */
  lockIds: string[];
  /** locks that no longer hold (their text changed), with the reason */
  broken: Array<{ id: string; reason: 'text-changed' | 'missing' | 'overlap' }>;
}

export function locksSupported(layoutType: BookLayoutType): boolean {
  return layoutType === 'single_column' || layoutType === 'two_column';
}

const isNote = (l: TypesetLine) => l.role === 'footnote';

/** A page's body lines in reading order (not notes). */
export function flowLines(page: PageTypesetResult): TypesetLine[] {
  return [...(page.sourceLines ?? []), ...(page.column2Lines ?? [])].filter(l => !isNote(l) && !!l.unitId);
}

/**
 * Where every body page starts: for page i, the first line on it as
 * (paragraph, line of the paragraph). null for a page with no body lines.
 */
export function pageStartPoints(pages: PageTypesetResult[]): Array<FlowPoint | null> {
  const seen = new Map<string, number>();
  return pages.map(p => {
    let first: FlowPoint | null = null;
    for (const l of flowLines(p)) {
      const n = seen.get(l.unitId) ?? 0;
      if (!first) first = { unitId: l.unitId, line: n };
      seen.set(l.unitId, n + 1);
    }
    return first;
  });
}

/** The paragraphs and notes whose lines are on these pages. */
function unitsOnPages(pages: PageTypesetResult[]): Set<string> {
  const ids = new Set<string>();
  for (const p of pages) {
    for (const [k, v] of Object.entries(p)) {
      if (!k.endsWith('Lines') || !Array.isArray(v)) continue;
      for (const l of v as TypesetLine[]) if (l?.unitId) ids.add(l.unitId);
    }
  }
  return ids;
}

function textHashOf(unitIds: Set<string>, units: ContentUnit[]): string {
  const parts: string[] = [];
  for (const u of units) {
    if (!unitIds.has(u.id)) continue;
    parts.push(`${u.id}\u0001${u.role}\u0001${u.rawText}\u0001${JSON.stringify(u.textRuns ?? null)}`);
  }
  return hashString(parts.join('\u0002'));
}

let lockSeq = 0;

/**
 * Lock body pages [from, to] of a laid-out book. Returns null when there
 * is nothing to lock there (no body text on those pages).
 */
export function makePageLock(
  bodyPages: PageTypesetResult[],
  from: number,
  to: number,
  units: ContentUnit[],
  kind: PageLock['kind'] = 'lock'
): PageLock | null {
  if (from < 0 || to >= bodyPages.length || from > to) return null;
  const starts = pageStartPoints(bodyPages);
  const start = starts[from];
  if (!start) return null;
  let end: FlowPoint | null = null;
  for (let i = to + 1; i < bodyPages.length; i++) {
    if (starts[i]) {
      end = starts[i];
      break;
    }
  }
  const pages = bodyPages.slice(from, to + 1).map(p => {
    const { designSettings: _ds, ...rest } = p;
    void _ds;
    return structuredClone(rest) as PageTypesetResult;
  });
  return {
    id: `lock-${Date.now().toString(36)}-${(lockSeq++).toString(36)}`,
    kind,
    firstPage: from,
    pages,
    start,
    end,
    textHash: textHashOf(unitsOnPages(pages), units),
    createdAt: Date.now(),
  };
}

/** Is body page i (in the book as laid out) inside one of these locks? */
export function lockOfPage(locks: PageLock[] | undefined, lockedPages: number[] | undefined, i: number): boolean {
  return !!locks?.length && !!lockedPages?.includes(i);
}

interface Segment {
  units: ContentUnit[];
}

/**
 * Lay a book out around its locked pages. `layout` lays out one stretch
 * (any units) and returns its pages. Returns null when no lock holds.
 */
export function paginateAroundLocks(
  units: ContentUnit[],
  locks: PageLock[],
  layout: (units: ContentUnit[]) => PageTypesetResult[]
): { pages: PageTypesetResult[]; result: PageLockResult } | null {
  const result: PageLockResult = { lockedPages: [], lockIds: [], broken: [] };
  const indexOf = new Map<string, number>();
  units.forEach((u, i) => indexOf.set(u.id, i));
  const bodyIdx = (id: string) => indexOf.get(id);

  // the locks that still hold, in book order, not overlapping
  const holding: PageLock[] = [];
  const sorted = [...locks].sort((a, b) => (bodyIdx(a.start.unitId) ?? 0) - (bodyIdx(b.start.unitId) ?? 0) || a.start.line - b.start.line);
  let lastEnd: { idx: number; line: number } | null = null;
  for (const lock of sorted) {
    const si = bodyIdx(lock.start.unitId);
    const ei = lock.end ? bodyIdx(lock.end.unitId) : units.length;
    if (si === undefined || ei === undefined || !lock.pages?.length) {
      result.broken.push({ id: lock.id, reason: 'missing' });
      continue;
    }
    if (textHashOf(unitsOnPages(lock.pages), units) !== lock.textHash) {
      result.broken.push({ id: lock.id, reason: 'text-changed' });
      continue;
    }
    if (lastEnd && (si < lastEnd.idx || (si === lastEnd.idx && lock.start.line < lastEnd.line))) {
      result.broken.push({ id: lock.id, reason: 'overlap' });
      continue;
    }
    holding.push(lock);
    lastEnd = { idx: ei, line: lock.end?.line ?? 0 };
  }
  if (!holding.length) return null;

  // notes go with the paragraph they belong to
  const anchorOf = (u: ContentUnit) => (u.role === 'footnote' ? u.footnoteAnchorUnitId ?? u.parentId : undefined);
  const notesByAnchor = new Map<string, ContentUnit[]>();
  for (const u of units) {
    const a = anchorOf(u);
    if (a) notesByAnchor.set(a, [...(notesByAnchor.get(a) ?? []), u]);
  }
  const body = units.filter(u => !anchorOf(u));
  const bodyIndex = new Map<string, number>();
  body.forEach((u, i) => bodyIndex.set(u.id, i));

  /** body units in [from, to), with the edge paragraphs cut to their lines */
  const stretch = (from: FlowPoint | null, to: FlowPoint | null): Segment => {
    const a = from ? bodyIndex.get(from.unitId) ?? 0 : 0;
    const b = to ? bodyIndex.get(to.unitId) ?? body.length : body.length;
    const out: ContentUnit[] = [];
    for (let i = a; i <= Math.min(b, body.length - 1); i++) {
      let u = body[i];
      const isFirst = from && i === a && from.line > 0;
      const isLast = to && i === b;
      if (isLast && to.line === 0) break; // the next stretch starts with it
      if (isFirst || isLast) u = { ...u, ...(isFirst ? { layoutSkipLines: from.line } : {}), ...(isLast ? { layoutKeepLines: to.line } : {}) };
      out.push(u);
      // a paragraph's notes are placed where it starts
      if (!isFirst) out.push(...(notesByAnchor.get(u.id) ?? []));
    }
    return { units: out };
  };

  const pages: PageTypesetResult[] = [];
  let cursor: FlowPoint | null = null;
  for (const lock of holding) {
    const seg = stretch(cursor, lock.start);
    if (seg.units.some(u => u.role !== 'footnote')) pages.push(...layout(seg.units));
    for (const p of lock.pages) {
      result.lockedPages.push(pages.length);
      result.lockIds.push(lock.id);
      pages.push(structuredClone(p));
    }
    cursor = lock.end;
    if (!cursor) break;
  }
  if (cursor) {
    const seg = stretch(cursor, null);
    if (seg.units.some(u => u.role !== 'footnote')) pages.push(...layout(seg.units));
  }
  pages.forEach((p, i) => {
    p.pageIndex = i;
    p.pageNumber = i + 1;
  });
  return { pages, result };
}
