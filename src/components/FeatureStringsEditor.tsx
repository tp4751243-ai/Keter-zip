import React, { useMemo, useState } from 'react';
import { Plus, X, Wand2 } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import {
  FEATURES,
  applyFeatureStrings,
  detectFeatures,
  formatFeatureString,
  getFeature,
  parseFeatureString,
  removeFeatureString,
  type FeatureCategory,
  type FeatureParams,
} from '../engine/feature-strings';
import { SEFER_PROFILES } from '../engine/sefer-profiles';
import { getHistoricalLayoutLibrary } from '../engine/historical-layouts';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.35 — the book's feature strings (engine/feature-strings.ts): the
 * features that are on, each removable; any feature can be added to any
 * book (a chalon on a Siddur, a split title head on a one-column sefer);
 * a whole sefer type's list can be borrowed; and strings can be typed or
 * pasted ("chalon(pt=18), catchword"). A layout that is not one of the
 * trained types is simply its own list.
 */
const CATEGORY_LABELS: Record<FeatureCategory, { he: string; en: string }> = {
  text: { he: 'אותיות', en: 'Letters' },
  paragraph: { he: 'פסקה', en: 'Paragraph' },
  headings: { he: 'כותרות', en: 'Headings' },
  columns: { he: 'טורים', en: 'Columns' },
  'head-foot': { he: 'כותרת עליונה ותחתונה', en: 'Head and foot' },
  folio: { he: 'מספרי עמודים', en: 'Page numbers' },
  talmud: { he: 'דף גמרא', en: 'Gemara page' },
  page: { he: 'דף ושוליים', en: 'Page and margins' },
  engine: { he: 'מנוע וסוג', en: 'Engine and type' },
};

/** Split pasted text into strings at top-level commas / new lines. */
function splitStrings(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === '\n' || ch === ';') && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export const FeatureStringsEditor: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
}> = ({ designSettings, onApply }) => {
  const { t, lang } = useLanguage();
  const [addId, setAddId] = useState<string>('chalon');
  const [addParams, setAddParams] = useState<FeatureParams>({});
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [profileId, setProfileId] = useState('');

  const active = useMemo(() => detectFeatures(designSettings), [designSettings]);
  const label = (id: string) => {
    const f = getFeature(id);
    return f ? (lang === 'en' ? f.labelEn : f.labelHe) : id;
  };
  const apply = (strings: string[], summary: string) => {
    const res = applyFeatureStrings(designSettings, strings);
    if (res.errors.length) {
      setError(res.errors.join(' · '));
      return false;
    }
    setError(null);
    onApply(res.settings, summary);
    return true;
  };

  const addDef = getFeature(addId);
  const addString = formatFeatureString(addId, { ...Object.fromEntries((addDef?.params ?? []).filter(p => p.default !== undefined).map(p => [p.key, p.default!])), ...addParams });
  const profiles = getHistoricalLayoutLibrary().filter(e => SEFER_PROFILES[e.id]);

  return (
    <div className="space-y-4 text-xs" data-testid="feature-strings-editor">
      <p className="text-[11px] leading-relaxed text-[var(--ui-text-secondary)]">
        {t("כל תכונה של ספר היא מחרוזת קצרה שאפשר להוסיף לכל ספר — גם לפריסה שאינה אחד מסוגי הספרים המוכנים.")}
      </p>

      {/* what is on now */}
      <div className="space-y-1.5">
        <div className="font-semibold text-[var(--ui-text-primary)]">{t("התכונות של הספר הזה:")}</div>
        <div className="flex flex-wrap gap-1.5" data-testid="feature-strings-active">
          {active.map(str => {
            const id = parseFeatureString(str).id;
            const removable = !!getFeature(id)?.remove;
            return (
              <span
                key={str}
                title={str}
                data-testid={`feature-chip-${id}`}
                className="inline-flex items-center gap-1 ps-2 pe-1 py-0.5 rounded-full border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)]"
              >
                <span className="font-medium">{label(id)}</span>
                <code className="text-[10px] text-[var(--ui-text-muted)]" dir="ltr">{str}</code>
                {removable && (
                  <button
                    type="button"
                    aria-label={t("הסר")}
                    data-testid={`feature-remove-${id}`}
                    onClick={() => onApply(removeFeatureString(designSettings, str), `${t("הוסרה תכונה")}: ${label(id)}`)}
                    className="p-0.5 rounded-full hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* add one feature */}
      <div className="space-y-2 pt-2 border-t border-[var(--ui-border)]">
        <div className="font-semibold text-[var(--ui-text-primary)]">{t("הוספת תכונה:")}</div>
        <select
          data-testid="feature-add-select"
          value={addId}
          onChange={e => { setAddId(e.target.value); setAddParams({}); }}
          className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded-lg px-2.5 py-1.5"
        >
          {(Object.keys(CATEGORY_LABELS) as FeatureCategory[]).map(cat => (
            <optgroup key={cat} label={lang === 'en' ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].he}>
              {FEATURES.filter(f => f.category === cat && !f.internal).map(f => (
                <option key={f.id} value={f.id}>{lang === 'en' ? f.labelEn : f.labelHe}</option>
              ))}
            </optgroup>
          ))}
        </select>
        {addDef && <p className="text-[10px] text-[var(--ui-text-secondary)]">{addDef.descriptionHe}</p>}
        {addDef && addDef.params.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {addDef.params.map(p => {
              const value = addParams[p.key] ?? p.default ?? '';
              const set = (v: string | number | boolean) => setAddParams(prev => ({ ...prev, [p.key]: v }));
              return (
                <label key={p.key} className="space-y-0.5">
                  <span className="block text-[10px] text-[var(--ui-text-secondary)]">{lang === 'en' ? p.labelEn : p.labelHe}</span>
                  {p.type === 'boolean' ? (
                    <input type="checkbox" checked={value === true} onChange={e => set(e.target.checked)} />
                  ) : p.type === 'choice' && p.choices ? (
                    <select value={String(value)} onChange={e => set(e.target.value)} className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-1.5 py-1">
                      {p.default === undefined && <option value="">—</option>}
                      {p.choices.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  ) : (
                    <input
                      type={p.type === 'number' ? 'number' : 'text'}
                      step="any"
                      min={p.min}
                      max={p.max}
                      value={String(value)}
                      onChange={e => set(p.type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
                      className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-1.5 py-1"
                    />
                  )}
                </label>
              );
            })}
          </div>
        )}
        <div className="flex items-center gap-2">
          <code className="flex-1 min-w-0 truncate text-[10px] px-2 py-1 rounded bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)]" dir="ltr" data-testid="feature-add-preview">{addString}</code>
          <button
            type="button"
            data-testid="feature-add-apply"
            onClick={() => apply([addString], `${t("נוספה תכונה")}: ${label(addId)}`)}
            className="px-3 py-1 rounded-md bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            {t("הוסף")}
          </button>
        </div>
      </div>

      {/* type or paste strings */}
      <div className="space-y-2 pt-2 border-t border-[var(--ui-border)]">
        <div className="font-semibold text-[var(--ui-text-primary)]">{t("הקלדת מחרוזות:")}</div>
        <textarea
          data-testid="feature-typed"
          dir="ltr"
          rows={3}
          value={typed}
          onChange={e => setTyped(e.target.value)}
          placeholder="chalon(pt=18), opening-words(count=1, scale=1.12), catchword"
          className="w-full font-mono text-[11px] bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded-lg px-2 py-1.5"
        />
        <button
          type="button"
          data-testid="feature-typed-apply"
          onClick={() => { if (apply(splitStrings(typed), t("הוחלו מחרוזות תכונה"))) setTyped(''); }}
          className="px-3 py-1 rounded-md border border-[var(--ui-accent)] text-[var(--ui-accent)] font-semibold"
        >
          {t("החל")}
        </button>
      </div>

      {/* borrow a whole sefer type */}
      <div className="space-y-2 pt-2 border-t border-[var(--ui-border)]">
        <div className="font-semibold text-[var(--ui-text-primary)]">{t("העתקת התכונות של סוג ספר:")}</div>
        <div className="flex gap-2">
          <select
            data-testid="feature-profile-select"
            value={profileId}
            onChange={e => setProfileId(e.target.value)}
            className="flex-1 min-w-0 bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded-lg px-2 py-1.5"
          >
            <option value="">—</option>
            {profiles.map(e => <option key={e.id} value={e.id}>{lang === 'en' ? e.nameEn : e.nameHe}</option>)}
          </select>
          <button
            type="button"
            disabled={!profileId}
            data-testid="feature-profile-apply"
            onClick={() => apply([...SEFER_PROFILES[profileId]], `${t("הועתקו התכונות של")} ${profileId}`)}
            className="px-3 py-1 rounded-md border border-[var(--ui-border)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            <Wand2 className="w-3.5 h-3.5" />
            {t("החל")}
          </button>
        </div>
        {profileId && (
          <code className="block text-[10px] leading-relaxed p-2 rounded bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] whitespace-pre-wrap" dir="ltr">
            {SEFER_PROFILES[profileId].join('\n')}
          </code>
        )}
      </div>

      {error && <p className="text-[11px] text-[var(--ui-danger,#b91c1c)]" data-testid="feature-error" dir="auto">{error}</p>}
    </div>
  );
};
