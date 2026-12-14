import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { SPEC_CATEGORIES, readSpec, writeSpec, type SpecValue } from '../engine/book-spec';
import { BOOK_TYPE_LOCKED_SPEC_IDS, SETTINGS_TAB_SECTIONS, sectionItems, tabItems, type SettingsTabId } from '../engine/settings-tabs';
import { isSpecItemOffered } from '../engine/settings-visibility';
import { SpecControls } from './SpecControls';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.42 — the book-spec settings that belong to one design-panel tab
 * (engine/settings-tabs.ts): the categories that used to be numbered pills
 * under "Settings by category", now inside the tab of their type. Every
 * change is a book-spec string, exactly as before. The page engine is
 * shown read-only (the book type is locked once the book is created).
 */
export const TabSpecSettings: React.FC<{
  tab: SettingsTabId;
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  fonts?: string[];
  /** Open on first render (the overview's "open" jumps here). */
  defaultOpen?: boolean;
}> = ({ tab, designSettings, onApply, fonts, defaultOpen = false }) => {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const [open, setOpen] = useState(defaultOpen);
  const [liveOnly, setLiveOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = tabItems(tab).filter(isSpecItemOffered).length;
  if (total === 0) return null;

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

  return (
    <section className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)]" data-testid={`tab-spec-${tab}`}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        data-testid={`tab-spec-${tab}-toggle`}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold text-[var(--ui-text-primary)]">
            {he ? 'כל ההגדרות של הלשונית' : 'Every setting in this tab'}
          </span>
          <span className="block text-[10px] text-[var(--ui-text-secondary)]">
            {SETTINGS_TAB_SECTIONS[tab].map(s => {
              const c = SPEC_CATEGORIES.find(x => x.id === s.category)!;
              return s.he ? (he ? s.he : s.en) : he ? c.he : c.en;
            }).join(' · ')}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0 text-[10px] text-[var(--ui-text-muted)]">
          {total}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-4 border-t border-[var(--ui-border)] pt-2">
          <label className="flex items-center gap-1 text-[10px] text-[var(--ui-text-secondary)]">
            <input type="checkbox" checked={liveOnly} onChange={e => setLiveOnly(e.target.checked)} />
            {he ? 'רק מה שמשפיע כבר על העימוד' : 'Only what already affects the layout'}
          </label>
          {SETTINGS_TAB_SECTIONS[tab].map(section => {
            if (sectionItems(section).filter(isSpecItemOffered).length === 0) return null;
            const c = SPEC_CATEGORIES.find(x => x.id === section.category)!;
            return (
              <div key={`${section.category}-${section.he ?? ''}`} className="space-y-2" data-testid={`tab-spec-${tab}-${section.category}`}>
                <div>
                  <div className="text-xs font-bold text-[var(--ui-text-primary)]">{section.he ? (he ? section.he : section.en) : he ? c.he : c.en}</div>
                  {!section.he && <p className="text-[10.5px] text-[var(--ui-text-secondary)]">{he ? c.descHe : c.descEn}</p>}
                </div>
                <SpecControls
                  category={section.category}
                  itemFilter={it => isSpecItemOffered(it) && (!section.filter || section.filter(it))}
                  read={id => readSpec(designSettings, id)}
                  onChange={change}
                  fonts={fonts}
                  liveOnly={liveOnly}
                  lockedIds={BOOK_TYPE_LOCKED_SPEC_IDS}
                  testIdPrefix="book-spec"
                />
              </div>
            );
          })}
          {error && <p className="text-[11px] text-red-600" dir="auto" data-testid="book-spec-error">{error}</p>}
        </div>
      )}
    </section>
  );
};
