import React, { useMemo, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import type { ContentRole, ContentUnit } from '../types/typesetter';
import { getSemanticRoleLabel, type SemanticStyleRole } from '../types/design-settings';
import { useLanguage } from '../i18n/LanguageContext';
import {
  DEFAULT_CLEANUP,
  REVIEW_ROLES,
  deleteImportPreset,
  loadImportPresets,
  saveImportPreset,
  summarizeImport,
  type ImportCleanup,
  type ImportPreset,
} from '../engine/import-review';

/**
 * v0.10.64 — the Word import review step (before the book is laid out):
 * what the file holds, each Word style and the paragraph type it becomes,
 * text cleanup, and saved presets of those choices.
 */
export const ImportReviewPanel: React.FC<{
  units: ContentUnit[];
  onConfirm: (styleRoles: Record<string, ContentRole>, cleanup: ImportCleanup) => void;
  testIdPrefix?: string;
}> = ({ units, onConfirm, testIdPrefix = 'import-review' }) => {
  const { t, lang } = useLanguage();
  const { stats, styles } = useMemo(() => summarizeImport(units), [units]);
  const [roles, setRoles] = useState<Record<string, ContentRole>>(() => Object.fromEntries(styles.map(s => [s.styleName, s.role])));
  const [cleanup, setCleanup] = useState<ImportCleanup>(DEFAULT_CLEANUP);
  const [presets, setPresets] = useState<ImportPreset[]>(() => loadImportPresets());
  const [presetName, setPresetName] = useState('');
  const applyPreset = (p: ImportPreset) => {
    setRoles(r => {
      const next = { ...r };
      for (const s of styles) if (p.styleRoles[s.styleName]) next[s.styleName] = p.styleRoles[s.styleName];
      return next;
    });
    setCleanup({ ...DEFAULT_CLEANUP, ...p.cleanup });
  };
  const label = (r: ContentRole) => getSemanticRoleLabel(r as SemanticStyleRole, lang);
  const stat = (n: number, he: string) => (
    <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] px-3 py-2 text-center">
      <div className="text-base font-bold tabular-nums text-[var(--ui-text-primary)]">{n.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL')}</div>
      <div className="text-[11px] text-[var(--ui-text-secondary)]">{t(he)}</div>
    </div>
  );
  const check = (key: keyof ImportCleanup, he: string) => (
    <label className="flex items-center gap-2 text-xs">
      <input type="checkbox" checked={cleanup[key]} onChange={e => setCleanup(c => ({ ...c, [key]: e.target.checked }))} data-testid={`${testIdPrefix}-clean-${key}`} />
      {t(he)}
    </label>
  );
  // only the styles the user changed are passed on (the rest stay as imported)
  const changed = () => Object.fromEntries(styles.filter(s => roles[s.styleName] && roles[s.styleName] !== s.role).map(s => [s.styleName, roles[s.styleName]]));
  return (
    <div className="space-y-4" data-testid={testIdPrefix}>
      <div className="font-semibold text-[var(--ui-text-primary)]">{t('סקירת הייבוא')}</div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {stat(stats.paragraphs, 'פסקאות')}
        {stat(stats.words, 'מילים')}
        {stat(stats.headings, 'כותרות')}
        {stat(stats.footnotes, 'הערות שוליים')}
        {stat(stats.images, 'תמונות')}
        {stat(stats.emptyParagraphs, 'פסקאות ריקות')}
      </div>

      <div>
        <div className="text-xs font-semibold text-[var(--ui-text-secondary)] mb-1.5">{t('סגנונות Word ← סוגי פסקה בתוכנה')}</div>
        <div className="max-h-64 overflow-y-auto rounded-lg border border-[var(--ui-border)]">
          <table className="w-full text-xs">
            <thead className="bg-[var(--ui-surface-subtle)] sticky top-0">
              <tr className="text-[var(--ui-text-secondary)]">
                <th className="text-start px-2 py-1.5 font-medium">{t('סגנון ב-Word')}</th>
                <th className="text-start px-2 py-1.5 font-medium">{t('פסקאות')}</th>
                <th className="text-start px-2 py-1.5 font-medium">{t('דוגמה')}</th>
                <th className="text-start px-2 py-1.5 font-medium">{t('סוג בתוכנה')}</th>
              </tr>
            </thead>
            <tbody>
              {styles.map(s => (
                <tr key={s.styleName} className="border-t border-[var(--ui-border)]" data-testid={`${testIdPrefix}-style-row`}>
                  <td className="px-2 py-1.5 font-mono" dir="ltr">{s.styleName}</td>
                  <td className="px-2 py-1.5 tabular-nums">{s.count}</td>
                  <td className="px-2 py-1.5 max-w-[220px] truncate text-[var(--ui-text-secondary)]" dir="rtl" title={s.sample}>{s.sample}</td>
                  <td className="px-2 py-1">
                    <select
                      className="w-full px-1.5 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface)]"
                      value={roles[s.styleName] ?? s.role}
                      onChange={e => setRoles(r => ({ ...r, [s.styleName]: e.target.value as ContentRole }))}
                    >
                      {[...new Set([s.role, ...REVIEW_ROLES])].map(r => (
                        <option key={r} value={r}>{label(r)}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold text-[var(--ui-text-secondary)] mb-1.5">{t('ניקוי טקסט')}</div>
        <div className="grid sm:grid-cols-2 gap-1.5">
          {check('collapseSpaces', 'רווחים כפולים ← רווח אחד')}
          {check('dropEmpty', 'הסרת פסקאות ריקות')}
          {check('trim', 'הסרת רווחים בתחילת פסקה ובסופה')}
          {check('spaceBeforePunct', 'בלי רווח לפני סימני פיסוק')}
          {check('hebrewQuotes', 'גרשיים וגרש עבריים (״ ׳) במקום " \'')}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-[var(--ui-text-secondary)]">{t('הגדרות שמורות:')}</span>
        {presets.map(p => (
          <span key={p.name} className="inline-flex items-center rounded-lg border border-[var(--ui-border)] overflow-hidden">
            <button type="button" className="px-2 py-1 hover:bg-[var(--ui-surface-hover)]" onClick={() => applyPreset(p)}>{p.name}</button>
            <button type="button" className="px-1.5 py-1 text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)]" title={t('מחק')} onClick={() => setPresets(deleteImportPreset(p.name))}>
              <Trash2 className="w-3 h-3" />
            </button>
          </span>
        ))}
        <input
          value={presetName}
          onChange={e => setPresetName(e.target.value)}
          placeholder={t('שם להגדרה')}
          className="w-28 px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface)]"
        />
        <button
          type="button"
          disabled={!presetName.trim()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--ui-border)] hover:bg-[var(--ui-surface-hover)] disabled:opacity-40"
          onClick={() => {
            setPresets(saveImportPreset({ name: presetName.trim(), styleRoles: roles, cleanup }));
            setPresetName('');
          }}
          data-testid={`${testIdPrefix}-save-preset`}
        >
          <Save className="w-3 h-3" />
          {t('שמור הגדרה')}
        </button>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onConfirm(changed(), cleanup)}
          data-testid={`${testIdPrefix}-confirm`}
          className="px-5 py-2.5 bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] rounded-lg font-semibold shadow-xs transition-colors"
        >
          {t('המשך ועמד את הספר')}
        </button>
      </div>
    </div>
  );
};
