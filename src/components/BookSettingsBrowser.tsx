import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ListChecks, Search, Star, X } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { SPEC_ITEMS as ALL_SPEC_ITEMS, readSpec, writeSpec, applySpecValues, specValueLabel, type SpecItem, type SpecValue } from '../engine/book-spec';
import { specExplanation } from '../engine/book-spec-explain';
import { BOOK_TYPE_LOCKED_SPEC_IDS } from '../engine/settings-tabs';
import { DesignSettingsEngine } from '../engine/design-settings-engine';
import { SETTINGS_AREAS as ALL_SETTINGS_AREAS, settingsAreaOf, type SettingsAreaId } from '../engine/settings-areas';
import { PageVariablesPanel } from './PageVariablesPanel';
import { TocOptionsPanel } from './TocOptionsPanel';
import { SideHeadingsPanel } from './SideHeadingsPanel';
import { HeadingOrnamentsPanel } from './HeadingOrnamentsPanel';
import { isSettingsAreaOffered, isSpecItemOffered } from '../engine/settings-visibility';

// v0.10.57 — only the areas and settings the screens still offer
// (engine/settings-visibility.ts); the engine keeps every setting.
const SETTINGS_AREAS = ALL_SETTINGS_AREAS.filter(a => isSettingsAreaOffered(a.id));
const SPEC_ITEMS = ALL_SPEC_ITEMS.filter(isSpecItemOffered);
import { SpecValueControl } from './SpecControls';
import { BookDesignQuick } from './BookDesignQuick';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.47 — "עיצוב הספר": every setting of the book, organised for someone
 * who has never typeset a book (the user's sample page, "כתר · עיצוב ספר").
 *
 *  - Home: one card per area (page, letters, paragraphs, nikud, commentaries,
 *    notes, headings, designs, front matter, print). Each card says what is
 *    inside in plain words and how many settings it holds.
 *  - An area: its settings in collapsible groups (the first one open); the
 *    important settings (★, from the user's sheet) come first in each group,
 *    with a one-line explanation under every setting.
 *  - Search across all the settings at once, from any screen.
 *  - Summary: everything set on this book so far, each with a jump to edit.
 *
 * Nothing new is stored here: every control reads and writes the same book
 * specification as the design panel's tabs (engine/book-spec.ts), so no
 * feature was removed, only arranged.
 */

const groupOf = (it: SpecItem, he: boolean) =>
  'sheetCategory' in it.source ? it.source.sheetCategory : he ? 'הגדרות כתר' : 'Keter settings';

const ITEMS_BY_AREA: ReadonlyMap<SettingsAreaId, SpecItem[]> = (() => {
  const m = new Map<SettingsAreaId, SpecItem[]>();
  for (const a of SETTINGS_AREAS) m.set(a.id, []);
  for (const it of SPEC_ITEMS) m.get(settingsAreaOf(it))!.push(it);
  return m;
})();

export const BookSettingsBrowser: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  fonts?: string[];
  bookTitle?: string;
  bookTypeLabel?: string;
  onClose: () => void;
  /** Opens on this area (else on the cards). */
  initialArea?: SettingsAreaId | null;
}> = ({ designSettings, onApply, fonts = [], bookTitle, bookTypeLabel, onClose, initialArea = null }) => {
  const { lang, dir } = useLanguage();
  const he = lang !== 'en';
  const [area, setArea] = useState<SettingsAreaId | null>(initialArea);
  const [query, setQuery] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; warn: boolean } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // v0.10.48 — Ctrl/⌘+K jumps to the search box
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (summaryOpen) setSummaryOpen(false);
      else onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [summaryOpen, onClose]);
  useEffect(() => () => { if (noticeTimer.current) window.clearTimeout(noticeTimer.current); }, []);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [area]);

  const flash = (text: string, warn = false) => {
    setNotice({ text, warn });
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), warn ? 4000 : 1600);
  };

  const change = (id: string, v: SpecValue) => {
    if (BOOK_TYPE_LOCKED_SPEC_IDS.has(id)) return;
    try {
      const safety = DesignSettingsEngine.sanitizeAndEnforceHardRules(writeSpec(designSettings, id, v));
      onApply(safety.settings, `${id}(${v})`);
      if (safety.warnings.length) flash(safety.warnings.join(' · '), true);
      else flash(he ? 'נשמר בספר' : 'Saved to the book');
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    }
  };

  /** v0.10.48 — several settings as one change (the quick cards). */
  const changeMany = (values: Record<string, SpecValue>, label: string) => {
    const allowed = Object.fromEntries(Object.entries(values).filter(([id]) => !BOOK_TYPE_LOCKED_SPEC_IDS.has(id)));
    const { settings, errors } = applySpecValues(designSettings, allowed);
    if (errors.length) { flash(errors.join(' · '), true); return; }
    const safety = DesignSettingsEngine.sanitizeAndEnforceHardRules(settings);
    onApply(safety.settings, label);
    if (safety.warnings.length) flash(safety.warnings.join(' · '), true);
    else flash(he ? 'נשמר בספר' : 'Saved to the book');
  };

  const isSet = (id: string) => !!designSettings.bookSpec && id in designSettings.bookSpec;
  const setCount = useMemo(
    () => SPEC_ITEMS.filter(i => isSet(i.id)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [designSettings.bookSpec]
  );

  const q = query.trim().toLowerCase();
  const hits = useMemo(
    () => (q ? SPEC_ITEMS.filter(i => `${i.he} ${i.en} ${i.id} ${groupOf(i, true)} ${groupOf(i, false)}`.toLowerCase().includes(q)) : []),
    [q]
  );

  const Back = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const Forward = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const row = (it: SpecItem) => (
    <div
      key={it.id}
      data-testid={`book-design-row-${it.id}`}
      title={`${it.id}(${readSpec(designSettings, it.id) ?? '…'})`}
      className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-x-4 gap-y-1.5 px-4 py-3 border-t border-[var(--ui-border)] first:border-t-0"
    >
      <div className="min-w-0">
        <div className="font-semibold text-[var(--ui-text-primary)] flex items-center gap-1.5">
          {it.important && <Star className="w-3.5 h-3.5 shrink-0 text-[var(--ui-warning)] fill-current" aria-label={he ? 'חשוב' : 'important'} />}
          <span>{he ? it.he : it.en}</span>
          {isSet(it.id) && <span className="text-[10px] font-normal rounded-full px-1.5 bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)]">{he ? 'הוגדר' : 'set'}</span>}
        </div>
        <div className="text-xs text-[var(--ui-text-secondary)] leading-snug mt-0.5">{specExplanation(it.id, he ? 'he' : 'en')}</div>
        <code dir="ltr" className="inline-block text-[10px] text-[var(--ui-text-muted)] mt-0.5 select-all">{it.id}</code>
        {it.status === 'planned' && (
          <div className="text-[10.5px] text-[var(--ui-text-muted)] mt-0.5">{he ? 'נשמר עם הספר · עוד לא משפיע על העימוד' : 'saved with the book · not used in the layout yet'}</div>
        )}
      </div>
      <div className="min-w-0 sm:max-w-[280px]">
        <SpecValueControl
          item={it}
          value={readSpec(designSettings, it.id)}
          onChange={change}
          fonts={fonts}
          locked={BOOK_TYPE_LOCKED_SPEC_IDS.has(it.id)}
          testIdPrefix="book-design"
          roomy
        />
      </div>
    </div>
  );

  const card = 'bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-2xl';

  const homeView = (
    <div data-testid="book-design-home">
      <h1 className="text-2xl font-bold text-[var(--ui-text-primary)]">{he ? 'עיצוב הספר' : 'Book design'}</h1>
      <p className="text-[var(--ui-text-secondary)] mt-1 mb-5">
        {he
          ? 'בחרו נושא. בכל נושא ההגדרות החשובות למעלה, וליד כל הגדרה הסבר קצר. לא חייבים לשנות כלום — ברירות המחדל כבר מתאימות לסוג הספר.'
          : 'Pick a topic. Each one lists its important settings first, with a short explanation by every setting. You don\'t have to change anything — the defaults already suit the book type.'}
      </p>
      <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
        {SETTINGS_AREAS.map(a => {
          const items = ITEMS_BY_AREA.get(a.id)!;
          const done = items.filter(i => isSet(i.id)).length;
          return (
            <button
              key={a.id}
              type="button"
              data-testid={`book-design-area-${a.id}`}
              onClick={() => { setQuery(''); setArea(a.id); }}
              className={`${card} p-4 text-start flex flex-col gap-2 min-h-[132px] hover:border-[var(--ui-accent)] hover:shadow-[var(--ui-floating-shadow)] transition-all`}
            >
              <div className="flex items-center justify-between gap-2">
                <b className="text-base text-[var(--ui-text-primary)]">{he ? a.he : a.en}</b>
                <span className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] tabular-nums">{items.length}</span>
              </div>
              <p className="text-sm text-[var(--ui-text-secondary)] leading-relaxed">{he ? a.descHe : a.descEn}</p>
              <span className="mt-auto text-xs text-[var(--ui-accent)] flex items-center gap-1">
                {done > 0 ? (he ? `${done} הוגדרו` : `${done} set`) : (he ? 'ברירת מחדל' : 'Defaults')}
                <Forward className="w-3.5 h-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const areaView = (() => {
    if (!area) return null;
    const a = SETTINGS_AREAS.find(x => x.id === area)!;
    const groups = new Map<string, SpecItem[]>();
    for (const it of ITEMS_BY_AREA.get(area)!) {
      const g = groupOf(it, he);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push(it);
    }
    return (
      <div data-testid={`book-design-area-view-${area}`}>
        <div className="flex items-center gap-3 flex-wrap mb-2">
          <button type="button" data-testid="book-design-back" onClick={() => setArea(null)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-sm">
            <Back className="w-4 h-4" />
            {he ? 'כל הנושאים' : 'All topics'}
          </button>
          <h1 className="text-2xl font-bold text-[var(--ui-text-primary)]">{he ? a.he : a.en}</h1>
        </div>
        <p className="text-[var(--ui-text-secondary)] mb-4">{he ? a.descHe : a.descEn}</p>
        <BookDesignQuick area={area} read={id => readSpec(designSettings, id)} apply={changeMany} he={he} />
        {area === 'head' && <PageVariablesPanel designSettings={designSettings} onApply={onApply} he={he} />}
        {area === 'head' && <SideHeadingsPanel designSettings={designSettings} onApply={onApply} he={he} />}
        {area === 'front' && <TocOptionsPanel designSettings={designSettings} onApply={onApply} he={he} />}
        {area === 'designs' && <HeadingOrnamentsPanel designSettings={designSettings} onApply={onApply} he={he} />}
        {[...groups].map(([g, list], gi) => {
          const sorted = [...list].sort((x, y) => Number(!!y.important) - Number(!!x.important));
          return (
            <details key={g} open={gi === 0} className={`${card} mb-2.5 overflow-hidden`} data-testid="book-design-group">
              <summary className="px-4 py-3 cursor-pointer font-bold text-[var(--ui-text-primary)] select-none hover:bg-[var(--ui-surface-hover)]">
                {g}
                <span className="ms-2 text-xs font-normal text-[var(--ui-text-muted)] tabular-nums">{list.length}</span>
              </summary>
              <div className="border-t border-[var(--ui-border)]">{sorted.map(row)}</div>
            </details>
          );
        })}
      </div>
    );
  })();

  const searchView = (
    <div data-testid="book-design-results">
      <h1 className="text-2xl font-bold text-[var(--ui-text-primary)]">{he ? 'תוצאות חיפוש' : 'Search results'}</h1>
      <p className="text-[var(--ui-text-secondary)] mt-1 mb-4">
        {he ? `${hits.length} הגדרות עבור "${query.trim()}"` : `${hits.length} settings for "${query.trim()}"`}
      </p>
      {hits.length > 0 && (
        <div className={card}>
          {hits.map(it => (
            <div key={it.id}>
              <div className="px-4 pt-2.5 text-[11px] text-[var(--ui-accent)]">
                {(() => { const a = ALL_SETTINGS_AREAS.find(x => x.id === settingsAreaOf(it))!; return `${he ? a.he : a.en} · ${groupOf(it, he)}`; })()}
              </div>
              {row(it)}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const summaryRows = SETTINGS_AREAS.map(a => {
    const items = ITEMS_BY_AREA.get(a.id)!.filter(i => isSet(i.id));
    if (!items.length) return null;
    return (
      <div key={a.id}>
        <h3 className="text-sm font-bold text-[var(--ui-accent)] mt-4 mb-1">{he ? a.he : a.en}</h3>
        {items.map(it => (
          <div key={it.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-[var(--ui-border)] text-sm">
            <span className="min-w-0">
              {he ? it.he : it.en}
              <span className="text-[var(--ui-text-secondary)] text-xs"> · {specValueLabel(it, readSpec(designSettings, it.id), he ? 'he' : 'en')}</span>
            </span>
            <button
              type="button"
              onClick={() => { setSummaryOpen(false); setQuery(''); setArea(a.id); }}
              className="shrink-0 px-2.5 py-1 rounded-md border border-[var(--ui-border-strong)] text-xs hover:bg-[var(--ui-surface-hover)]"
            >
              {he ? 'עריכה' : 'Edit'}
            </button>
          </div>
        ))}
      </div>
    );
  }).filter(Boolean);

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-label={he ? 'עיצוב הספר' : 'Book design'}
      data-testid="book-design"
      className="fixed inset-0 z-[60] flex flex-col bg-[var(--ui-app-bg)] text-[15px] text-[var(--ui-text-primary)] keter-view-enter"
    >
      <header className="flex items-center gap-3 flex-wrap px-4 py-2.5 bg-[var(--ui-surface)] border-b border-[var(--ui-border)]">
        <span className="font-extrabold text-[var(--ui-accent)] text-[17px]">{he ? 'כתר · עיצוב ספר' : 'Keter · Book design'}</span>
        {(bookTitle || bookTypeLabel) && (
          <span className="text-[13px] text-[var(--ui-text-secondary)] truncate max-w-[40vw]">
            {[bookTitle, bookTypeLabel].filter(Boolean).join(' · ')}
          </span>
        )}
        <span className="flex-1" />
        <label className="relative">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-2.5 text-[var(--ui-text-muted)] pointer-events-none" />
          <input
            type="search"
            value={query}
            ref={searchRef}
            onChange={e => setQuery(e.target.value)}
            data-testid="book-design-search"
            placeholder={he ? 'חיפוש בכל ההגדרות (Ctrl+K)' : 'Search all settings (Ctrl+K)'}
            aria-label={he ? 'חיפוש בכל ההגדרות' : 'Search all settings'}
            className="w-[min(260px,60vw)] ps-8 pe-3 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm focus:outline-none focus:border-[var(--ui-accent)]"
          />
        </label>
        <button type="button" data-testid="book-design-summary-open" onClick={() => setSummaryOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-sm min-h-[40px]">
          <ListChecks className="w-4 h-4" />
          {he ? 'סיכום' : 'Summary'}
          {setCount > 0 && <span className="tabular-nums text-xs text-[var(--ui-text-muted)]">({setCount})</span>}
        </button>
        <button type="button" data-testid="book-design-close" onClick={onClose} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] font-bold text-sm min-h-[40px]">
          <X className="w-4 h-4" />
          {he ? 'חזרה לספר' : 'Back to the book'}
        </button>
      </header>

      <main ref={mainRef} className="flex-1 overflow-auto px-4 sm:px-5 pt-6 pb-16">
        <div className={`mx-auto ${area && !q ? 'max-w-[1220px] lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-6' : 'max-w-[1000px]'}`}>
          {area && !q && (
            <nav aria-label={he ? 'נושאים' : 'Topics'} data-testid="book-design-rail" className="hidden lg:block">
              <div className="sticky top-0 space-y-1">
                {SETTINGS_AREAS.map(x => (
                  <button
                    key={x.id}
                    type="button"
                    aria-current={x.id === area ? 'page' : undefined}
                    data-testid={`book-design-rail-${x.id}`}
                    onClick={() => setArea(x.id)}
                    className={`w-full text-start px-3 py-2 rounded-lg text-sm flex items-center justify-between gap-2 ${x.id === area ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold' : 'hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)]'}`}
                  >
                    <span className="truncate">{he ? x.he : x.en}</span>
                    <span className={`text-[11px] tabular-nums ${x.id === area ? 'opacity-80' : 'text-[var(--ui-text-muted)]'}`}>{ITEMS_BY_AREA.get(x.id)!.length}</span>
                  </button>
                ))}
              </div>
            </nav>
          )}
          <div className="min-w-0">{q ? searchView : area ? areaView : homeView}</div>
        </div>
      </main>

      {summaryOpen && (
        <div
          className="fixed inset-0 z-[61] bg-black/40 flex items-center justify-center p-4"
          onMouseDown={e => { if (e.target === e.currentTarget) setSummaryOpen(false); }}
          data-testid="book-design-summary"
        >
          <div role="dialog" aria-modal="true" aria-label={he ? 'סיכום ההגדרות' : 'Settings summary'} className="bg-[var(--ui-surface)] rounded-2xl w-full max-w-[760px] max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--ui-border)]">
              <b>{he ? 'סיכום ההגדרות' : 'Settings summary'}</b>
              <span className="flex-1" />
              <button type="button" onClick={() => setSummaryOpen(false)} className="px-3.5 py-1.5 rounded-lg border border-[var(--ui-border-strong)] text-sm hover:bg-[var(--ui-surface-hover)]">
                {he ? 'סגירה' : 'Close'}
              </button>
            </div>
            <div className="overflow-auto px-4 pb-4">
              {summaryRows.length ? summaryRows : (
                <p className="py-4 text-[var(--ui-text-secondary)]">{he ? 'עדיין לא הוגדר דבר. ברירות המחדל של סוג הספר חלות על הספר.' : 'Nothing has been set yet. The book type\'s defaults apply.'}</p>
              )}
              <p className="text-xs text-[var(--ui-text-muted)] mt-3">
                {he ? `הוגדרו ${setCount} מתוך ${SPEC_ITEMS.length} הגדרות. כל השאר לפי ברירת המחדל.` : `${setCount} of ${SPEC_ITEMS.length} settings set. Everything else uses the default.`}
              </p>
            </div>
          </div>
        </div>
      )}

      <div
        aria-live="polite"
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[62] max-w-[90vw] px-4 py-2.5 rounded-xl text-sm shadow-lg transition-opacity ${notice ? 'opacity-100' : 'opacity-0 pointer-events-none'} ${notice?.warn ? 'bg-[var(--ui-warning-bg)] text-[var(--ui-warning)] border border-[var(--ui-warning)]' : 'bg-[#1d1d1f] text-white'}`}
      >
        {notice?.text}
      </div>
    </div>
  );
};
