import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Search, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  FontLibraryEntry,
  MISSING_FONT_FALLBACK,
  autoScanFontsAtStartup,
  getFontLibraryEntries,
  isFontAvailable,
  subscribeFontLibrary,
} from '../engine/font-library';
import type { LocalFontEntry } from '../types/typesetter';

interface FontDropdownProps {
  value: string;
  onChange: (family: string) => void;
  /** Built-in catalogue passed down from App (merged with system + imported fonts). */
  availableFonts: LocalFontEntry[];
}

const GROUP_ORDER: Array<FontLibraryEntry['source']> = ['custom', 'system', 'built-in'];

const GROUP_TITLE_HE: Record<FontLibraryEntry['source'], string> = {
  // fonts imported before v0.10.42 (restored from storage for old projects)
  custom: 'גופנים שייבאתי',
  system: 'גופנים מהמחשב שלי',
  'built-in': 'גופנים מובנים',
};

function mergeEntries(
  library: FontLibraryEntry[],
  available: LocalFontEntry[]
): FontLibraryEntry[] {
  const byFamily = new Map<string, FontLibraryEntry>();
  for (const f of available) {
    byFamily.set(f.family.toLowerCase(), {
      ...f,
      source: 'built-in',
      pdfEmbeddable: true,
    });
  }
  for (const f of library) {
    const existing = byFamily.get(f.family.toLowerCase());
    if (!existing) {
      byFamily.set(f.family.toLowerCase(), f);
    } else if (f.source !== 'built-in') {
      // A scanned or imported font keeps its real source over the catalogue copy.
      byFamily.set(f.family.toLowerCase(), { ...existing, ...f });
    }
  }
  return Array.from(byFamily.values());
}

/**
 * v0.5.0 Part A — Module 1(c): searchable, scrollable font dropdown that
 * merges built-in + system + imported fonts.
 * v0.10.42 — no import button: the fonts installed on the computer
 * (C:\Windows\Fonts and the user's font folder) fill the list on their own,
 * and a font the book names that this computer does not have is marked,
 * with the fallback it is shown in.
 */
export const FontDropdown: React.FC<FontDropdownProps> = ({
  value,
  onChange,
  availableFonts,
}) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [libraryEntries, setLibraryEntries] = useState<FontLibraryEntry[]>(() =>
    getFontLibraryEntries()
  );
  useEffect(() => {
    const unsubscribe = subscribeFontLibrary(() => setLibraryEntries(getFontLibraryEntries()));
    // restores old imports and lists the installed fonts (once per session)
    void autoScanFontsAtStartup().then(() => setLibraryEntries(getFontLibraryEntries()));
    return unsubscribe;
  }, []);
  void libraryEntries; // re-render on library changes (isFontAvailable reads it)
  const missing = !!value && !availableFonts.some(f => f.family.toLowerCase() === value.trim().toLowerCase()) && !isFontAvailable(value);

  // v0.10.57 (client item 28) — only the fonts installed on this computer
  // are offered; the fonts bundled with Keter stay in the engine (templates
  // and old books still use them) but are listed only when the computer's
  // fonts could not be read at all, so the list is never empty.
  const merged = useMemo(() => {
    const all = mergeEntries(libraryEntries, availableFonts);
    const installed = all.filter(f => f.source !== 'built-in');
    return installed.length > 0 ? installed : all;
  }, [libraryEntries, availableFonts]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? merged.filter(
          f =>
            f.family.toLowerCase().includes(q) ||
            (f.displayNameHe ?? '').includes(query.trim())
        )
      : merged;
    return [...list].sort((a, b) => {
      const g = GROUP_ORDER.indexOf(a.source) - GROUP_ORDER.indexOf(b.source);
      if (g !== 0) return g;
      return a.family.localeCompare(b.family);
    });
  }, [merged, query]);

  const groups = useMemo(() => {
    const out: Array<{ source: FontLibraryEntry['source']; items: FontLibraryEntry[] }> = [];
    for (const source of GROUP_ORDER) {
      const items = visible.filter(f => f.source === source);
      if (items.length > 0) out.push({ source, items });
    }
    return out;
  }, [visible]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        data-testid="font-dropdown-button"
        title={missing ? t('הגופן אינו מותקן במחשב זה') : value}
        className={`w-full bg-[var(--ui-surface-subtle)] border rounded-lg px-3 py-2 text-xs text-[var(--ui-text-primary)] focus:outline-none focus:border-[var(--ui-accent)] flex items-center justify-between gap-2 ${missing ? 'border-amber-500' : 'border-[var(--ui-border)]'}`}
      >
        <span className="truncate flex items-center gap-1" style={{ fontFamily: `"${value}", "${MISSING_FONT_FALLBACK}", serif` }} dir="auto">
          {missing && <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" aria-hidden="true" />}
          {value}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[var(--ui-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {missing && (
        <p className="mt-1 text-[10px] leading-snug text-amber-600 flex items-start gap-1" data-testid="font-missing-note">
          <AlertTriangle className="w-3 h-3 shrink-0 mt-px" />
          <span>
            {t('הגופן אינו מותקן במחשב זה — מוצג ומודפס בגופן חלופי:')} {MISSING_FONT_FALLBACK}.{' '}
            {t('התקינו אותו ב-Windows (לחיצה ימנית על הקובץ ← התקנה) והוא יופיע כאן אוטומטית.')}
          </span>
        </p>
      )}

      {open && (
        <>
          <button
            type="button"
            aria-label={t('סגור את רשימת הגופנים')}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute z-50 mt-1 w-full bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg shadow-lg overflow-hidden">
            <div className="p-2 border-b border-[var(--ui-border)] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute inset-s-2.5 top-1/2 -translate-y-1/2 text-[var(--ui-text-muted)] pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={t('חיפוש גופן לפי שם...')}
                  className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded-md px-2.5 py-1.5 ps-8 text-xs text-[var(--ui-text-primary)] placeholder-[var(--ui-text-muted)] focus:outline-none focus:border-[var(--ui-accent)]"
                />
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto p-1">
              {visible.length === 0 && (
                <p className="text-[11px] text-[var(--ui-text-secondary)] text-center py-6 px-3">
                  {t('לא נמצא גופן בשם הזה. גופן שמותקן ב-Windows מופיע כאן אוטומטית.')}
                </p>
              )}
              {groups.map(group => (
                <div key={group.source}>
                  <div className="px-2 pt-2 pb-1 text-[10px] font-semibold text-[var(--ui-text-secondary)]">
                    {t(GROUP_TITLE_HE[group.source])} ({group.items.length})
                  </div>
                  {group.items.map(font => {
                    const isSelected = font.family === value;
                    return (
                      <div
                        key={`${font.source}:${font.family}`}
                        className={`w-full flex items-center gap-1 px-2 py-1.5 rounded-md transition-colors ${
                          isSelected
                            ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)]'
                            : 'hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChange(font.family);
                            setOpen(false);
                            setQuery('');
                          }}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-start"
                        >
                          <span className="min-w-0">
                            <span
                              className="block text-xs truncate"
                              style={{ fontFamily: `"${font.family}", serif` }}
                            >
                              {font.family}
                            </span>
                            <span className="block text-[10px] text-[var(--ui-text-secondary)] truncate">
                              {font.source === 'custom' && !font.pdfEmbeddable
                                ? t('מיובא — מוצג על המסך; PDF דורש TTF/OTF')
                                : font.source === 'system'
                                  ? font.pdfEmbeddable
                                    ? t('מותקן במחשב — מוטמע ב-PDF אוטומטית')
                                    : t('מותקן במחשב — מוצג על המסך; אינו ניתן להטמעה ב-PDF (TTC / WOFF)')
                                  : t(font.displayNameHe ?? font.family)}
                            </span>
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
