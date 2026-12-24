/**
 * v0.7.0 Part 2 (M4) — right-click context menu for text blocks & frames.
 * Every item calls a real App handler (or is disabled with the reason);
 * there are no placeholder entries. v0.8.0 Part E: the "Text Frame
 * Options…" item was removed — it only opened the design drawer, and
 * there is no Text Frame Options dialog in the app; the drawer is
 * reachable from the "Assign style…" items and the toolbar instead.
 */
import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

export interface FrameContextMenuState {
  x: number;
  y: number;
  unitId: string | null;
  /** True when the click landed on a frame/box rather than plain text. */
  onFrame: boolean;
  /** v0.10.63 (client item 18) — the page element under the click, so its
   *  design can be edited straight from here. */
  element?: PageElementKind | null;
}

export type PageElementKind = 'head' | 'designs' | 'text' | 'heading' | 'streams' | 'notes' | 'page';

/** Which page element a right-click landed on (DOM marks from PageCanvas). */
export function pageElementAt(target: EventTarget | null): PageElementKind | null {
  const el = target instanceof Element ? target : null;
  if (!el || !el.closest('[data-testid="active-page-sheet"]')) return null;
  if (el.closest('[data-element="head"], [data-testid^="vilna-header"]')) return 'head';
  if (el.closest('[data-testid="opening-word-box"], [data-testid="column-rule"], [data-testid="anchor-connectors"]')) return 'designs';
  const line = el.closest('[data-line-role]');
  if (line) {
    const role = line.getAttribute('data-line-role') ?? '';
    if (/comment/.test(role)) return 'streams';
    if (role === 'footnote') return 'notes';
    if (/heading|title|chapter|siman/.test(role)) return 'heading';
    return 'text';
  }
  return 'page';
}

const ELEMENT_EDITS: Record<PageElementKind, { he: string; area: string; also?: { he: string; area: string } }> = {
  head: { he: 'עריכת הכותרת ומספר העמוד…', area: 'head' },
  designs: { he: 'עריכת העיטורים והמסגרות…', area: 'designs' },
  text: { he: 'עריכת גופן וגודל הטקסט…', area: 'text', also: { he: 'יישור, רווחים והזחות…', area: 'para' } },
  heading: { he: 'עריכת עיצוב הכותרות…', area: 'head', also: { he: 'גופן וגודל…', area: 'text' } },
  streams: { he: 'עריכת המפרשים והטורים…', area: 'streams', also: { he: 'גופן וגודל…', area: 'text' } },
  notes: { he: 'עריכת הערות השוליים…', area: 'notes' },
  page: { he: 'עריכת העמוד והשוליים…', area: 'page' },
};

interface FrameContextMenuProps {
  menu: FrameContextMenuState;
  onClose: () => void;
  onFittingAutoCenter: () => void;
  onDisplayPerformance: () => void;
  displayPerformanceFast: boolean;
  onOpenStoryEditor: () => void;
  onAssignParagraphStyle: () => void;
  onAssignCharacterStyle: () => void;
  onCopyText: () => void;
  onDeleteUnit: () => void;
  /** Opens Book Design on a settings area (see engine/settings-areas). */
  onEditDesign?: (area: string) => void;
  /** v0.10.94 — the book's own styles: a new one from this paragraph, or one put on it */
  customStyles?: Array<{ id: string; name: string }>;
  currentCustomStyleId?: string;
  onNewStyleFromUnit?: () => void;
  onAssignCustomStyle?: (styleId: string | null) => void;
}

export const FrameContextMenu: React.FC<FrameContextMenuProps> = ({
  menu,
  onClose,
  onFittingAutoCenter,
  onDisplayPerformance,
  displayPerformanceFast,
  onOpenStoryEditor,
  onAssignParagraphStyle,
  onAssignCharacterStyle,
  onCopyText,
  onDeleteUnit,
  onEditDesign,
  customStyles = [],
  currentCustomStyleId,
  onNewStyleFromUnit,
  onAssignCustomStyle,
}) => {
  const { t } = useLanguage();
  const itemCls = 'block w-full text-start px-2.5 py-1.5 rounded text-xs hover:bg-[var(--ui-hover)] disabled:opacity-50';
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} onContextMenu={e => { e.preventDefault(); onClose(); }} />
      <div
        className="fixed z-50 min-w-[220px] rounded-lg border border-[var(--ui-border)] bg-[var(--ui-panel-bg)] shadow-xl p-1"
        style={{ left: Math.min(menu.x, window.innerWidth - 240), top: Math.min(menu.y, window.innerHeight - 320) }}
        data-testid="frame-context-menu"
      >
        {onEditDesign && menu.element && (
          <>
            <button type="button" className={`${itemCls} font-semibold text-[var(--ui-accent)]`} data-testid="context-edit-element"
              onClick={() => { onEditDesign(ELEMENT_EDITS[menu.element!].area); onClose(); }}>
              ✎ {t(ELEMENT_EDITS[menu.element].he)}
            </button>
            {ELEMENT_EDITS[menu.element].also && (
              <button type="button" className={itemCls} onClick={() => { onEditDesign(ELEMENT_EDITS[menu.element!].also!.area); onClose(); }}>
                {t(ELEMENT_EDITS[menu.element].also!.he)}
              </button>
            )}
            <button type="button" className={itemCls} onClick={() => { onEditDesign(''); onClose(); }}>
              {t('כל הגדרות העיצוב…')}
            </button>
            <div className="my-1 border-t border-[var(--ui-border)]" />
          </>
        )}
        <button type="button" className={itemCls} onClick={() => { onFittingAutoCenter(); onClose(); }} disabled={!menu.unitId}>
          {t('מרכוז אוטומטי')}
        </button>
        <button type="button" className={itemCls} onClick={() => { onDisplayPerformance(); onClose(); }}>
          {t('ביצועי תצוגה')}: {displayPerformanceFast ? t('מהיר') : t('איכות מלאה')}
        </button>
        <div className="my-1 border-t border-[var(--ui-border)]" />
        <button type="button" className={itemCls} onClick={() => { onOpenStoryEditor(); onClose(); }}>
          {t('עורך סיפור (Story Editor)')}
        </button>
        <button type="button" className={itemCls} onClick={() => { onAssignParagraphStyle(); onClose(); }}>
          {t('שיוך סגנון פסקה…')}
        </button>
        <button type="button" className={itemCls} onClick={() => { onAssignCharacterStyle(); onClose(); }}>
          {t('שיוך סגנון תו…')}
        </button>
        {onNewStyleFromUnit && (
          <button type="button" className={itemCls} data-testid="context-new-style" disabled={!menu.unitId} onClick={() => { onNewStyleFromUnit(); onClose(); }}>
            {t('סגנון חדש מהפסקה הזו…')}
          </button>
        )}
        {onAssignCustomStyle && menu.unitId && customStyles.length > 0 && (
          <div className="mt-0.5 border-t border-[var(--ui-border)] pt-0.5" data-testid="context-custom-styles">
            {customStyles.map(cs => (
              <button key={cs.id} type="button" className={`${itemCls} ${cs.id === currentCustomStyleId ? 'font-bold' : ''}`} onClick={() => { onAssignCustomStyle(cs.id); onClose(); }}>
                {cs.id === currentCustomStyleId ? '✓ ' : ''}{t('סגנון')}: {cs.name}
              </button>
            ))}
            {currentCustomStyleId && (
              <button type="button" className={itemCls} onClick={() => { onAssignCustomStyle(null); onClose(); }}>
                {t('הסרת הסגנון מהפסקה')}
              </button>
            )}
          </div>
        )}
        <div className="my-1 border-t border-[var(--ui-border)]" />
        <button type="button" className={itemCls} onClick={() => { onCopyText(); onClose(); }} disabled={!menu.unitId}>
          {t('העתק טקסט')}
        </button>
        <button type="button" className={`${itemCls} text-red-600`} onClick={() => { onDeleteUnit(); onClose(); }} disabled={!menu.unitId}>
          {t('מחק יחידה')}
        </button>
      </div>
    </>
  );
};
