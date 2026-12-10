import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { SPEC_CATEGORIES, SPEC_ITEMS, readSpec, writeSpec, specItemsIn, type SpecCategoryId, type SpecValue } from '../engine/book-spec';
import { BOOK_TYPE_LOCKED_SPEC_IDS, SETTINGS_TABS, tabsForCategory, type SettingsTabId } from '../engine/settings-tabs';
import { SpecControls } from './SpecControls';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.39 — the editor by the user's categories. v0.10.42 — a streamlined
 * overview: the categories' settings now live in the panel's type tabs
 * (engine/settings-tabs.ts), so this tab shows where each category went (one
 * click opens that tab) and searches all the book's settings at once — a
 * found setting is changed right here. Each change is a string on the book
 * (`para.hangingIndent(18)` …).
 */
export const BookSpecEditor: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  fonts?: string[];
  /** Opens a type tab (the category's settings are there). */
  onOpenTab?: (tab: SettingsTabId) => void;
}> = ({ designSettings, onApply, fonts, onOpenTab }) => {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => (q ? SPEC_ITEMS.filter(i => `${i.he} ${i.en} ${i.id}`.toLowerCase().includes(q)) : []),
    [q]
  );
  const matchIds = useMemo(() => new Set(matches.map(m => m.id)), [matches]);
  const matchFilter = useMemo(() => (it: { id: string }) => matchIds.has(it.id), [matchIds]);
  const matchedCategories = SPEC_CATEGORIES.filter(c => matches.some(m => m.category === c.id));
  const tabName = (t: SettingsTabId) => {
    const x = SETTINGS_TABS.find(s => s.id === t)!;
    return he ? x.he : x.en;
  };
  const change = (id: string, v: SpecValue) => {
    if (BOOK_TYPE_LOCKED_SPEC_IDS.has(id)) return;
    try {
      const next = writeSpec(designSettings, id, v);
      setError(null);
      onApply(next, `${id}(${v})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const engine = readSpec(designSettings, 'page.engine');
  const engineChoice = SPEC_ITEMS.find(i => i.id === 'page.engine')?.choices?.find(c => c.value === String(engine));
  const Arrow = he ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-3" data-testid="book-spec-editor">
      {/* v0.10.47 — the same settings, full screen and by topic, for beginners */}
      <button
        type="button"
        data-testid="book-spec-open-book-design"
        onClick={() => window.dispatchEvent(new Event('keter:open-book-design'))}
        className="w-full text-start rounded-xl border border-[var(--ui-selected-border)] bg-[var(--ui-selected-bg)] hover:border-[var(--ui-accent)] px-3 py-2.5"
      >
        <span className="block text-sm font-bold text-[var(--ui-selected-text)]">{he ? 'פתחו את מסך עיצוב הספר' : 'Open the book design screen'}</span>
        <span className="block text-[11px] text-[var(--ui-text-secondary)] mt-0.5">
          {he ? 'כל ההגדרות לפי נושא, במסך מלא, עם הסבר ליד כל הגדרה וסיכום של מה ששיניתם.' : 'Every setting by topic, full screen, with an explanation by each one and a summary of what you changed.'}
        </span>
      </button>
      <div className="flex items-center gap-2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] px-3 py-2 text-xs" data-testid="book-spec-type-lock">
        <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--ui-text-muted)]" />
        <span className="min-w-0">
          <span className="font-semibold text-[var(--ui-text-primary)]" dir="auto">
            {he ? 'סוג הספר: ' : 'Book type: '}{engineChoice ? (he ? engineChoice.he : engineChoice.en) : String(engine ?? '—')}
          </span>
          <span className="block text-[10px] text-[var(--ui-text-secondary)]">
            {he ? 'נקבע בעת יצירת הספר. כל ההגדרות בתוך הסוג פתוחות לכוונון.' : 'Set when the book was created. Every setting within the type can be tuned.'}
          </span>
        </span>
      </div>

      <input
        type="search"
        value={query}
        onChange={e => setQuery(e.target.value)}
        data-testid="book-spec-search"
        placeholder={he ? `חיפוש בכל ${SPEC_ITEMS.length} ההגדרות…` : `Search all ${SPEC_ITEMS.length} settings…`}
        className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-1.5 text-xs text-[var(--ui-text-primary)]"
      />

      {q ? (
        <div className="space-y-4" data-testid="book-spec-results">
          {matches.length === 0 && <p className="text-[11px] text-[var(--ui-text-muted)]">{he ? 'לא נמצאה הגדרה.' : 'No setting found.'}</p>}
          {matchedCategories.map(c => (
            <div key={c.id} className="space-y-1.5">
              <div className="text-xs font-bold text-[var(--ui-text-primary)]">{he ? c.he : c.en}</div>
              <SpecControls
                category={c.id}
                itemFilter={matchFilter}
                read={id => readSpec(designSettings, id)}
                onChange={change}
                fonts={fonts}
                lockedIds={BOOK_TYPE_LOCKED_SPEC_IDS}
                searchable={false}
                testIdPrefix="book-spec"
              />
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--ui-border)] rounded-lg border border-[var(--ui-border)]" data-testid="book-spec-overview">
          {SPEC_CATEGORIES.map((c: { id: SpecCategoryId; he: string; en: string; descHe: string; descEn: string }) => {
            const tabs = tabsForCategory(c.id);
            return (
              <li key={c.id} className="px-3 py-2 text-xs" data-testid={`book-spec-tab-${c.id}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[var(--ui-text-primary)]">{he ? c.he : c.en}</span>
                  <span className="text-[10px] text-[var(--ui-text-muted)] shrink-0">{specItemsIn(c.id).length}</span>
                </div>
                <p className="text-[10.5px] text-[var(--ui-text-secondary)] leading-snug">{he ? c.descHe : c.descEn}</p>
                <div className="flex flex-wrap gap-1 mt-1">
                  {tabs.map(t => (
                    <button
                      key={t}
                      type="button"
                      disabled={!onOpenTab}
                      onClick={() => onOpenTab?.(t)}
                      data-testid={`book-spec-open-${c.id}-${t}`}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-[var(--ui-border)] text-[10px] text-[var(--ui-accent)] hover:bg-[var(--ui-surface-hover)] disabled:opacity-50"
                    >
                      {tabName(t)}
                      <Arrow className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="text-[11px] text-red-600" dir="auto" data-testid="book-spec-error">{error}</p>}
    </div>
  );
};
