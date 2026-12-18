import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Network,
  Search,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  PanelRightClose,
  Lock,
} from 'lucide-react';
import {
  BookLayoutType,
  ContentUnit,
  PageTypesetResult,
  RavTextLink,
  ValidationReport,
} from '../types/typesetter';
import { getSemanticRoleLabel, SemanticStyleRole } from '../types/design-settings';
import { folioLabel } from '../engine/page-labels';
import { useLanguage } from '../i18n/LanguageContext';

export type LeftNavigatorTab = 'pages' | 'sections' | 'hierarchy';

interface PageNavigatorSidebarProps {
  pages: PageTypesetResult[];
  currentPageIndex: number;
  onSelectPage: (pageIndex: number) => void;
  units: ContentUnit[];
  links: RavTextLink[];
  validation: ValidationReport;
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string) => void;
  layoutType: BookLayoutType;
  isOpen: boolean;
  onToggleOpen: () => void;
  activeTab: LeftNavigatorTab;
  onTabChange: (tab: LeftNavigatorTab) => void;
  widthPx: number;
  /**
   * v0.9.2 Part B — page management, moved here from the deleted
   * PagesPanel: drag a page thumbnail onto another to reorder the book,
   * insert a fresh page after one, delete a page. This sidebar is now
   * the ONLY page-navigation surface, so these actions live here with
   * the page list instead of in a second panel that replaced it.
   */
  onReorderPage: (fromIndex: number, toIndex: number) => void;
  onInsertPage?: (afterIndex: number) => void;
  onDeletePage?: (pageIndex: number) => void;
  /** v0.10.66 — locked pages on screen (page index → lock id) */
  lockedPages?: Map<number, string>;
  onTogglePageLock?: (pageIndex: number) => void;
  /** keep every page before this one as it is; lay the book out again from it */
  onReflowFromPage?: (pageIndex: number) => void;
  onUnlockAllPages?: () => void;
  brokenLocks?: number;
}

/**
 * T14 (performance) — one page's miniature in the sidebar. Memoized: a
 * page turn re-renders only the two thumbnails whose selection changed,
 * not every page of the book (a tractate: ~20,000 elements each time).
 */
const MiniPage = React.memo(function MiniPage({
  page,
  layoutType,
  isSelected,
  thumbScale = 0.22,
}: {
  page: PageTypesetResult;
  layoutType?: BookLayoutType;
  isSelected: boolean;
  thumbScale?: number;
}) {
  const thumbW = Math.round(page.geometry.pageWidth * thumbScale);
  const thumbH = Math.round(page.geometry.pageHeight * thumbScale);
  const mTop = page.geometry.marginTop * thumbScale;
  const mBottom = page.geometry.marginBottom * thumbScale;
  const mInside = page.geometry.marginInside * thumbScale;
  const mOutside = page.geometry.marginOutside * thumbScale;
  const contentW = thumbW - mInside - mOutside;
  void mBottom;
  return (
    <div
      className={`relative bg-[var(--ui-page-bg)] rounded-xs shadow-xs overflow-hidden border ${
        isSelected ? 'border-[var(--ui-accent)]' : 'border-[var(--ui-page-border)]'
      }`}
      style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
    >
      {/* Tiny Running Header */}
      <div
        className="absolute border-b border-[#C5B9A5]"
        style={{
          top: `${Math.max(2, mTop - 5)}px`,
          left: `${mInside}px`,
          width: `${contentW}px`,
          height: '1px',
        }}
      />

      {/* Render miniature line bars for Source, Rashi, Tosafot, Column2, Footnotes */}
      {page.sourceLines.map((line, lIdx) => {
        const y = mTop + line.yBaseline * thumbScale;
        const w = Math.max(4, line.targetWidth * thumbScale);
        const contentWidthPt =
          page.geometry.pageWidth -
          page.geometry.marginInside -
          page.geometry.marginOutside;
        const rightOffsetPt =
          line.xRight !== undefined
            ? Math.max(0, contentWidthPt - line.xRight)
            : layoutType === 'rav_text' || layoutType === 'mikraot_gedolot'
            ? page.knee.rightCommentaryWidth +
              page.knee.gutterWidth +
              (line.xStart ?? 0)
            : line.xStart ?? 0;
        const rightPx = mInside + rightOffsetPt * thumbScale;
        const isHeading =
          line.role === 'chapter' ||
          line.role === 'main_title' ||
          line.role === 'heading';
        return (
          <div
            key={`ts-${lIdx}`}
            className={`absolute ${
              isHeading ? 'bg-[#344A67]' : 'bg-[#20242B]/85'
            }`}
            style={{
              top: `${y}px`,
              right: `${rightPx}px`,
              width: `${w}px`,
              height: isHeading ? '2.2px' : '1.5px',
            }}
          />
        );
      })}

      {page.rashiLines.map((line, lIdx) => {
        const y = mTop + line.yBaseline * thumbScale;
        const w = Math.max(3, line.targetWidth * thumbScale);
        const contentWidthPt =
          page.geometry.pageWidth -
          page.geometry.marginInside -
          page.geometry.marginOutside;
        const rightOffsetPt =
          line.xRight !== undefined
            ? Math.max(0, contentWidthPt - line.xRight)
            : line.xStart ?? 0;
        const rightPx = mInside + rightOffsetPt * thumbScale;
        return (
          <div
            key={`tr-${lIdx}`}
            className="absolute bg-[#687180]/75"
            style={{
              top: `${y}px`,
              right: `${rightPx}px`,
              width: `${w}px`,
              height: '1.1px',
            }}
          />
        );
      })}

      {page.tosafotLines.map((line, lIdx) => {
        const y = mTop + line.yBaseline * thumbScale;
        const w = Math.max(3, line.targetWidth * thumbScale);
        const leftPx =
          line.xLeft !== undefined
            ? mOutside + line.xLeft * thumbScale
            : mOutside;
        return (
          <div
            key={`tt-${lIdx}`}
            className="absolute bg-[#475569]/75"
            style={{
              top: `${y}px`,
              left: `${leftPx}px`,
              width: `${w}px`,
              height: '1.1px',
            }}
          />
        );
      })}

      {page.column2Lines &&
        page.column2Lines.map((line, lIdx) => {
          const y = mTop + line.yBaseline * thumbScale;
          const w = Math.max(3, line.targetWidth * thumbScale);
          return (
            <div
              key={`tc2-${lIdx}`}
              className="absolute bg-[#20242B]/80"
              style={{
                top: `${y}px`,
                left: `${mOutside}px`,
                width: `${w}px`,
                height: '1.4px',
              }}
            />
          );
        })}

      {page.footnoteLines.length > 0 && (
        <div
          className="absolute border-t border-[#BFB39F] bg-[#78716C]/20"
          style={{
            bottom: `${mBottom}px`,
            left: `${mInside}px`,
            width: `${contentW}px`,
            height: `${Math.min(18, page.footnoteLines.length * 2.2)}px`,
          }}
        />
      )}
    </div>
  );
});

const THUMB_SCALE = 0.12;
const MAX_ROWS = 400;

export const PageNavigatorSidebar: React.FC<PageNavigatorSidebarProps> = ({
  pages,
  currentPageIndex,
  onSelectPage,
  units,
  links,
  validation,
  selectedUnitId,
  onSelectUnit,
  layoutType,
  isOpen,
  onToggleOpen,
  activeTab,
  onTabChange,
  widthPx,
  onReorderPage,
  onInsertPage,
  onDeletePage,
  lockedPages,
  onTogglePageLock,
  onReflowFromPage,
  onUnlockAllPages,
}) => {
  const { t, dir, lang } = useLanguage();
  const thumbCellPx = Math.round((pages[0]?.geometry.pageWidth ?? 450) * THUMB_SCALE) + 12;
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  // v0.9.2 Part B — drag-reorder + per-page menu state (from PagesPanel).
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);

  const unitToPageMap = useMemo(() => {
    const map = new Map<string, number>();
    pages.forEach((p, idx) => {
      const allLines = [
        ...p.sourceLines,
        ...p.rashiLines,
        ...p.tosafotLines,
        ...(p.column2Lines ?? []),
        ...(p.footnoteLines ?? []),
      ];
      for (const line of allLines) {
        if (line.unitId && !map.has(line.unitId)) {
          map.set(line.unitId, idx);
        }
      }
    });
    return map;
  }, [pages]);

  // v0.10.62 — the outline: headings only, each text once (a Gemara's
  // "דף ב." heading also opens the Rashi and Tosafot files), with the page
  // of the heading — or, for a heading that is a page marker and not drawn,
  // of the first paragraph after it that is on a page.
  const { documentSections, sectionPage } = useMemo(() => {
    const isHead = (r: ContentUnit['role']) =>
      r === 'chapter' || r === 'main_title' || r === 'siman' || r === 'heading' || r === 'subheading';
    const pageOf = new Map<string, number>();
    let nextKnown: number | undefined;
    for (let i = units.length - 1; i >= 0; i--) {
      const p = unitToPageMap.get(units[i].id);
      if (p !== undefined) nextKnown = p;
      if (isHead(units[i].role) && (p ?? nextKnown) !== undefined) pageOf.set(units[i].id, (p ?? nextKnown) as number);
    }
    const seen = new Set<string>();
    const list: ContentUnit[] = [];
    for (const u of units) {
      if (!isHead(u.role)) continue;
      const key = `${u.rawText.replace(/[\u0591-\u05C7\s]/g, '')}|${pageOf.get(u.id) ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(u);
    }
    return { documentSections: list, sectionPage: pageOf };
  }, [units, unitToPageMap]);

  // the heading whose section the current page is in
  const currentSectionId = useMemo(() => {
    let best: string | null = null;
    for (const sec of documentSections) {
      const p = sectionPage.get(sec.id);
      if (p !== undefined && p <= currentPageIndex) best = sec.id;
    }
    return best;
  }, [documentSections, sectionPage, currentPageIndex]);

  const roleOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of units) counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    return [...counts.entries()].filter(([r]) => r !== 'continuation').map(([role, count]) => ({ role, count })).sort((a, b) => b.count - a.count);
  }, [units]);

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return units.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.rawText.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.dibburHamatchil && u.dibburHamatchil.toLowerCase().includes(q))
      );
    });
  }, [units, searchQuery, roleFilter]);

  if (!isOpen) {
    return null;
  }

  return (
    <aside
      dir={dir}
      style={{ width: `${widthPx}px` }}
      className="h-full min-h-0 bg-[var(--ui-surface)] border-e border-[var(--ui-border)] flex flex-col shrink-0 z-30 select-none overflow-hidden shadow-[var(--ui-floating-shadow)] transition-colors duration-150"
    >
      {/* Top Panel Header */}
      <div className="h-11 px-4 bg-[var(--ui-surface)] border-b border-[var(--ui-border)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--ui-text-primary)]">
          <BookOpen className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
          <span>{t("דפי הספר ומבנה")}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[var(--ui-text-secondary)] font-mono">
            {pages.length}  {t("עמ׳")}
          </span>
          <button
            onClick={onToggleOpen}
            className="p-1.5 rounded-lg hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] transition-colors"
            title={t("סגור מגירת ניווט")}
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="grid grid-cols-3 gap-1 p-2 bg-[var(--ui-surface-subtle)] border-b border-[var(--ui-border)] text-xs shrink-0">
        <button
          onClick={() => onTabChange('pages')}
          className={`py-1.5 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors ${
            activeTab === 'pages'
              ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] border border-[var(--ui-selected-border)] shadow-2xs'
              : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] hover:bg-[var(--ui-surface-hover)] border border-transparent'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{t("עמודים")}</span>
        </button>
        <button
          onClick={() => onTabChange('sections')}
          className={`py-1.5 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors ${
            activeTab === 'sections'
              ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] border border-[var(--ui-selected-border)] shadow-2xs'
              : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] hover:bg-[var(--ui-surface-hover)] border border-transparent'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>{t("תוכן")}</span>
        </button>
        <button
          onClick={() => onTabChange('hierarchy')}
          className={`py-1.5 px-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors ${
            activeTab === 'hierarchy'
              ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] border border-[var(--ui-selected-border)] shadow-2xs'
              : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] hover:bg-[var(--ui-surface-hover)] border border-transparent'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          <span>{t("פסקאות")}</span>
        </button>
      </div>

      {/* TAB 1: PAGES — v0.10.62 (client item 9): a compact grid of the
          pages, just the folio under each; click to go there, drag onto
          another page to move it, ⋯ to add or delete a page. */}
      {activeTab === 'pages' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b border-[var(--ui-border)] flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--ui-text-secondary)] whitespace-nowrap">
              {t('עמוד')}{' '}
              <input
                type="number"
                min={1}
                max={pages.length}
                value={currentPageIndex + 1}
                data-testid="nav-page-jump"
                onChange={e => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= pages.length) onSelectPage(n - 1);
                }}
                className="w-12 mx-1 bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded px-1 py-0.5 text-center font-mono text-[var(--ui-text-primary)] focus:outline-none focus:border-[var(--ui-accent)]"
              />
              {t('מתוך')} {pages.length}
            </span>
            <div className="flex items-center gap-1" dir="ltr">
              <button
                onClick={() => onSelectPage(Math.max(0, currentPageIndex - 1))}
                disabled={currentPageIndex <= 0}
                className="p-1 rounded border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] disabled:opacity-30"
                title={t('עמוד קודם')}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onSelectPage(Math.min(pages.length - 1, currentPageIndex + 1))}
                disabled={currentPageIndex >= pages.length - 1}
                className="p-1 rounded border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] disabled:opacity-30"
                title={t('עמוד הבא')}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {onUnlockAllPages && (
            <div className="px-3 py-1.5 border-b border-[var(--ui-border)] flex items-center justify-between gap-2 text-[11px] bg-[var(--ui-surface-subtle)]" data-testid="nav-locks-bar">
              <span className="flex items-center gap-1 text-[var(--ui-text-secondary)]">
                <Lock className="w-3 h-3" />
                {lockedPages?.size ?? 0} {t('עמודים נעולים')}
              </span>
              <button type="button" onClick={onUnlockAllPages} className="underline text-[var(--ui-accent)]" data-testid="nav-unlock-all">
                {t('שחרר הכול')}
              </button>
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
            <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${thumbCellPx}px, 1fr))` }}>
            {pages.map((page, idx) => {
              const isSelected = idx === currentPageIndex;
              const folio = folioLabel(page, layoutType);
              return (
                <div
                  key={`thumb-${idx}`}
                  data-testid="nav-page-thumb"
                  draggable
                  onDragStart={() => setDragFrom(idx)}
                  onDragEnd={() => setDragFrom(null)}
                  onDragOver={e => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={e => {
                    e.preventDefault();
                    if (dragFrom !== null && dragFrom !== idx) onReorderPage(dragFrom, idx);
                    setDragFrom(null);
                  }}
                  onClick={() => onSelectPage(idx)}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: `auto ${Math.round(page.geometry.pageHeight * THUMB_SCALE) + 30}px` }}
                  title={`${t('דף')} ${folio.he} (${folio.latin}) — ${t('גרור לסידור מחדש')}`}
                  className={`group relative rounded-lg p-1.5 transition-all cursor-pointer flex flex-col items-center ${
                    isSelected ? 'bg-[var(--ui-selected-bg)] ring-2 ring-[var(--ui-accent)]' : 'hover:bg-[var(--ui-surface-hover)]'
                  } ${dragFrom === idx ? 'opacity-50' : ''}`}
                >
                  <MiniPage page={page} layoutType={layoutType} isSelected={isSelected} thumbScale={THUMB_SCALE} />
                  {lockedPages?.has(idx) && (
                    <button
                      type="button"
                      data-testid="nav-page-locked"
                      className="absolute top-1 start-1 w-5 h-5 rounded bg-[var(--ui-accent)] text-white flex items-center justify-center shadow"
                      title={t('העמוד נעול — לחצו לשחרור')}
                      onClick={e => {
                        e.stopPropagation();
                        onTogglePageLock?.(idx);
                      }}
                    >
                      <Lock className="w-3 h-3" />
                    </button>
                  )}
                  <div className={`mt-1 text-[11px] leading-tight text-center ${isSelected ? 'font-bold text-[var(--ui-accent)]' : 'text-[var(--ui-text-primary)]'}`}>
                    <span className="font-serif">{folio.he}</span>
                    <span className="ms-1 font-mono text-[10px] text-[var(--ui-text-muted)]">{idx + 1}</span>
                  </div>
                  <div className="absolute top-1 end-1">
                    <button
                      type="button"
                      className={`w-5 h-5 rounded text-xs bg-[var(--ui-surface)]/90 border border-[var(--ui-border)] hover:bg-[var(--ui-hover)] ${menuFor === idx ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
                      onClick={e => {
                        e.stopPropagation();
                        setMenuFor(menuFor === idx ? null : idx);
                      }}
                      title={t('תפריט עמוד')}
                    >
                      ⋯
                    </button>
                    {menuFor === idx && (
                      <div
                        className="absolute top-6 end-0 z-20 min-w-[150px] rounded border border-[var(--ui-border)] bg-[var(--ui-panel-bg)] shadow-lg p-1 text-start"
                        onClick={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="block w-full text-start px-2 py-1 rounded text-xs hover:bg-[var(--ui-hover)] disabled:opacity-50"
                          disabled={!onInsertPage}
                          title={onInsertPage ? undefined : t('הוספת עמוד אינה זמינה במסמך זה')}
                          onClick={() => {
                            onInsertPage?.(idx);
                            setMenuFor(null);
                          }}
                        >
                          {t('הוסף עמוד אחרי זה')}
                        </button>
                        {onTogglePageLock && (
                          <button
                            type="button"
                            data-testid="nav-page-lock-toggle"
                            className="block w-full text-start px-2 py-1 rounded text-xs hover:bg-[var(--ui-hover)]"
                            title={t('עמוד נעול נשאר בדיוק כמו שהוא גם כשמשנים טקסט לפניו')}
                            onClick={() => {
                              onTogglePageLock(idx);
                              setMenuFor(null);
                            }}
                          >
                            {lockedPages?.has(idx) ? t('שחרר את העמוד') : t('נעל את העמוד')}
                          </button>
                        )}
                        {onReflowFromPage && idx > 0 && (
                          <button
                            type="button"
                            data-testid="nav-page-reflow"
                            className="block w-full text-start px-2 py-1 rounded text-xs hover:bg-[var(--ui-hover)]"
                            title={t('העמודים שלפני העמוד הזה נשמרים כמו שהם; רק מכאן והלאה הספר מסודר מחדש')}
                            onClick={() => {
                              onReflowFromPage(idx);
                              setMenuFor(null);
                            }}
                          >
                            {t('סדר מחדש מעמוד זה')}
                          </button>
                        )}
                        <button
                          type="button"
                          className="block w-full text-start px-2 py-1 rounded text-xs hover:bg-[var(--ui-hover)] text-red-600 disabled:opacity-50"
                          disabled={!onDeletePage || pages.length <= 1}
                          title={onDeletePage ? undefined : t('מחיקת עמוד אינה זמינה במסמך זה')}
                          onClick={() => {
                            onDeletePage?.(idx);
                            setMenuFor(null);
                          }}
                        >
                          {t('מחק עמוד זה')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONTENTS — v0.10.62: an outline of the book's chapters and
          headings only (no body paragraphs), each with its page. */}
      {activeTab === 'sections' && (
        <div className="flex-1 min-h-0 overflow-y-auto py-1.5" data-testid="nav-outline">
          {documentSections.length === 0 ? (
            <p className="p-4 text-xs text-[var(--ui-text-secondary)] leading-relaxed">
              {t('אין עדיין כותרות בספר. סמנו פסקה כ"כותרת" או "כותרת פרק" (בסרגל שמעל הדף) והיא תופיע כאן.')}
            </p>
          ) : (
            documentSections.map(sec => {
              const pageIdx = sectionPage.get(sec.id);
              const isCurrent = sec.id === currentSectionId;
              const depth = sec.role === 'subheading' ? 2 : sec.role === 'heading' ? 1 : 0;
              return (
                <button
                  key={sec.id}
                  data-testid="nav-outline-item"
                  onClick={() => {
                    onSelectUnit(sec.id);
                    if (pageIdx !== undefined) onSelectPage(pageIdx);
                  }}
                  className={`w-full flex items-baseline gap-2 py-1.5 pe-3 text-start transition-colors border-s-2 ${
                    isCurrent || selectedUnitId === sec.id
                      ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)]'
                      : 'border-transparent hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)]'
                  }`}
                  style={{ paddingInlineStart: `${12 + depth * 14}px` }}
                >
                  <span className={`flex-1 min-w-0 truncate font-serif ${depth === 0 ? 'text-[13px] font-bold' : depth === 1 ? 'text-xs font-semibold' : 'text-xs'}`}>
                    {sec.rawText}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--ui-text-muted)]">
                    {pageIdx !== undefined ? pageIdx + 1 : '—'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: PARAGRAPHS — search and filter; one line per paragraph. */}
      {activeTab === 'hierarchy' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b border-[var(--ui-border)] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ui-text-muted)] absolute inset-s-2.5 top-2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('חיפוש בטקסט הספר…')}
                className="w-full bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg ps-8 pe-2.5 py-1.5 text-xs text-[var(--ui-text-primary)] placeholder-[var(--ui-text-muted)] focus:outline-none focus:border-[var(--ui-accent)]"
              />
            </div>
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="w-full bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--ui-text-primary)] focus:outline-none focus:border-[var(--ui-accent)]"
            >
              <option value="all">{t('כל הפסקאות')} ({units.length})</option>
              {roleOptions.map(r => (
                <option key={r.role} value={r.role}>{getSemanticRoleLabel(r.role as SemanticStyleRole, lang)} ({r.count})</option>
              ))}
            </select>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto text-xs">
            {filteredUnits.slice(0, MAX_ROWS).map(unit => {
              const isSelected = selectedUnitId === unit.id;
              const pageIdx = unitToPageMap.get(unit.id);
              return (
                <button
                  key={unit.id}
                  onClick={() => {
                    onSelectUnit(unit.id);
                    if (pageIdx !== undefined) onSelectPage(pageIdx);
                  }}
                  className={`w-full flex items-baseline gap-2 px-3 py-1.5 text-start border-b border-[var(--ui-border)]/60 transition-colors ${
                    isSelected ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)]' : 'hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)]'
                  }`}
                  title={getSemanticRoleLabel(unit.role as SemanticStyleRole, lang)}
                >
                  <span className="shrink-0 w-14 truncate text-[10px] font-semibold text-[var(--ui-accent)]">
                    {getSemanticRoleLabel(unit.role as SemanticStyleRole, lang).split(/[ (/]/)[0]}
                  </span>
                  <span className="flex-1 min-w-0 truncate font-serif text-[12px]">{unit.rawText}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--ui-text-muted)]">{pageIdx !== undefined ? pageIdx + 1 : ''}</span>
                </button>
              );
            })}
            {filteredUnits.length > MAX_ROWS && (
              <p className="p-3 text-[11px] text-[var(--ui-text-secondary)]">
                {t('מוצגות')} {MAX_ROWS} {t('מתוך')} {filteredUnits.length} — {t('חפשו כדי לצמצם')}
              </p>
            )}
            {filteredUnits.length === 0 && (
              <p className="p-4 text-[11px] text-[var(--ui-text-secondary)]">{t('לא נמצאו פסקאות')}</p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
