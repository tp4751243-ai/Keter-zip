import React, { useState } from 'react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { SPEC_CATEGORIES, readSpec, writeSpec, specItemsIn, type SpecCategoryId, type SpecValue } from '../engine/book-spec';
import { SpecControls } from './SpecControls';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.39 — the editor by the user's categories: the same sixteen
 * categories (and export) as the custom-sefer setup, for ANY book —
 * a trained preset (Vilna, Mikraot Gedolot, the two-column sefer …) shows
 * its own values here and every one can be changed. Each change is a
 * string on the book (`para.hangingIndent(18)` …).
 */
export const BookSpecEditor: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  fonts?: string[];
}> = ({ designSettings, onApply, fonts }) => {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const [cat, setCat] = useState<SpecCategoryId>(() => {
    try { return (localStorage.getItem('keter.bookSpec.category') as SpecCategoryId) || 'page_layout'; } catch { return 'page_layout'; }
  });
  const [liveOnly, setLiveOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = (c: SpecCategoryId) => {
    setCat(c);
    try { localStorage.setItem('keter.bookSpec.category', c); } catch { /* private mode */ }
  };
  const change = (id: string, v: SpecValue) => {
    try {
      const next = writeSpec(designSettings, id, v);
      setError(null);
      onApply(next, `${id}(${v})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const current = SPEC_CATEGORIES.find(c => c.id === cat) ?? SPEC_CATEGORIES[0];

  return (
    <div className="space-y-3" data-testid="book-spec-editor">
      <div className="flex flex-wrap gap-1" role="tablist">
        {SPEC_CATEGORIES.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === cat}
            data-testid={`book-spec-tab-${c.id}`}
            onClick={() => pick(c.id)}
            className={`px-2 py-1 rounded-md text-[11px] border ${c.id === cat ? 'bg-[var(--ui-selected-bg)] border-[var(--ui-selected-border)] text-[var(--ui-selected-text)] font-semibold' : 'border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-hover)]'}`}
          >
            {c.inWizard ? `${i + 1}. ` : ''}{he ? c.he : c.en}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--ui-text-secondary)]">{he ? current.descHe : current.descEn}</p>
        <label className="flex items-center gap-1 text-[10px] text-[var(--ui-text-secondary)] shrink-0">
          <input type="checkbox" checked={liveOnly} onChange={e => setLiveOnly(e.target.checked)} />
          {he ? 'רק מה שמשפיע כבר על העימוד' : 'Only what already affects the layout'}
        </label>
      </div>
      <SpecControls
        key={cat}
        category={cat}
        read={id => readSpec(designSettings, id)}
        onChange={change}
        fonts={fonts}
        liveOnly={liveOnly}
        testIdPrefix="book-spec"
      />
      {specItemsIn(cat).length === 0 && <p className="text-[11px] text-[var(--ui-text-muted)]">—</p>}
      {error && <p className="text-[11px] text-red-600" dir="auto" data-testid="book-spec-error">{error}</p>}
    </div>
  );
};
