import React, { useMemo, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  BOOK_SIZE_PRESETS,
  clampTrim,
  deleteCustomSize,
  loadCustomSizes,
  saveCustomSize,
  type BookSizePreset,
  type BookTrim,
} from '../engine/book-sizes';
import { NumberField } from './NumberField';

/**
 * v0.10.64 — the new book's page size.
 * v0.10.83 — the classic sizes only (A4, A3, A5, B5) and a custom size
 * (width, height and bleed typed in), plus sizes the user saved. With
 * nothing picked the book keeps the size usual for its type.
 */
export const BookSizePicker: React.FC<{
  value: BookTrim | null;
  onChange: (trim: BookTrim | null) => void;
  testId?: string;
}> = ({ value, onChange, testId = 'book-size' }) => {
  const { t, lang } = useLanguage();
  const [custom, setCustom] = useState<BookSizePreset[]>(() => loadCustomSizes());
  const [saveName, setSaveName] = useState('');
  const all = useMemo(() => [...BOOK_SIZE_PRESETS, ...custom], [custom]);
  const cur = value ?? null;
  const pick = (p: BookSizePreset) => onChange({ widthMm: p.widthMm, heightMm: p.heightMm, bleedMm: cur?.bleedMm ?? 0, id: p.id });
  const isCustom = !!cur && (cur.id === 'custom' || !all.some(p => p.id === cur.id));
  const set = (patch: Partial<BookTrim>) => {
    const base = cur ?? { widthMm: 170, heightMm: 240, bleedMm: 0 };
    onChange({ ...base, ...patch, id: patch.widthMm !== undefined || patch.heightMm !== undefined ? 'custom' : base.id });
  };
  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
      active
        ? 'bg-[var(--ui-selected-bg)] border-[var(--ui-selected-border)] text-[var(--ui-selected-text)]'
        : 'bg-[var(--ui-surface-subtle)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-hover)]'
    }`;
  const tr = cur ? clampTrim(cur) : null;
  const PH = 110;
  const k = tr ? PH / (tr.heightMm + 2 * (tr.bleedMm ?? 0)) : 0;
  const box = 'w-20 px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)]';
  return (
    <div className="space-y-2" data-testid={testId}>
      <label className="block font-semibold text-[var(--ui-text-secondary)]">{t('גודל הספר')}</label>
      <div className="flex gap-4 items-start">
        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex flex-wrap gap-1.5">
            {all.map(p => (
              <span key={p.id} className="relative inline-flex">
                <button type="button" className={chip(cur?.id === p.id)} onClick={() => pick(p)} data-testid={`${testId}-${p.id}`}>
                  {lang === 'en' ? p.en : p.he}
                  {!p.id.startsWith('user_') && (
                    <span className="ms-1.5 font-normal text-[10px] opacity-70 tabular-nums" dir="ltr">
                      {p.widthMm}×{p.heightMm}
                    </span>
                  )}
                </button>
                {p.id.startsWith('user_') && (
                  <button
                    type="button"
                    className="ms-0.5 p-1 text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)]"
                    title={t('מחק גודל שמור')}
                    onClick={() => {
                      setCustom(deleteCustomSize(p.id));
                      if (cur?.id === p.id) onChange({ ...cur, id: 'custom' });
                    }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
            <button type="button" className={chip(isCustom)} onClick={() => set({ widthMm: cur?.widthMm ?? 170 })} data-testid={`${testId}-custom`}>
              {t('בחירה אישית')}
            </button>
          </div>
          {cur && (
            <div className="flex flex-wrap items-end gap-2 text-[11px]">
              <label className="flex flex-col gap-0.5">
                <span className="text-[var(--ui-text-secondary)]">{t('רוחב (מ״מ)')}</span>
                <NumberField value={cur.widthMm} min={60} max={500} step={0.5} onCommit={n => set({ widthMm: n })} className={box} testId={`${testId}-width`} />
              </label>
              <span className="pb-1.5 text-[var(--ui-text-muted)]">×</span>
              <label className="flex flex-col gap-0.5">
                <span className="text-[var(--ui-text-secondary)]">{t('גובה (מ״מ)')}</span>
                <NumberField value={cur.heightMm} min={80} max={700} step={0.5} onCommit={n => set({ heightMm: n })} className={box} testId={`${testId}-height`} />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[var(--ui-text-secondary)]">{t('גלישה (מ״מ)')}</span>
                <NumberField value={cur.bleedMm ?? 0} min={0} max={10} step={0.5} onCommit={n => set({ bleedMm: n })} className="w-16 px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)]" testId={`${testId}-bleed`} />
              </label>
              {isCustom && (
                <span className="flex items-end gap-1">
                  <input type="text" value={saveName} onChange={e => setSaveName(e.target.value)} placeholder={t('שם לגודל')}
                    className="w-24 px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)]" />
                  <button
                    type="button"
                    className="px-2 py-1 rounded border border-[var(--ui-border)] hover:bg-[var(--ui-surface-hover)] flex items-center gap-1"
                    onClick={() => {
                      const list = saveCustomSize(saveName, cur.widthMm, cur.heightMm);
                      setCustom(list);
                      setSaveName('');
                      onChange({ ...cur, id: list[0].id });
                    }}
                    data-testid={`${testId}-save`}
                  >
                    <Save className="w-3 h-3" />
                    {t('שמור גודל')}
                  </button>
                </span>
              )}
            </div>
          )}
          {!cur && <p className="text-[11px] text-[var(--ui-text-muted)]">{t('לא נבחר גודל: הספר יקבל את הגודל המקובל לסוג שלו. אפשר לשנות גם אחר כך.')}</p>}
        </div>
        {tr && (
          <div className="shrink-0 flex flex-col items-center gap-1" aria-hidden="true" data-testid={`${testId}-preview`}>
            <div
              className="relative bg-red-100 border border-dashed border-red-300"
              style={{ width: (tr.widthMm + 2 * (tr.bleedMm ?? 0)) * k, height: PH }}
            >
              <div
                className="absolute bg-white border border-neutral-400 shadow-sm"
                style={{ left: (tr.bleedMm ?? 0) * k, top: (tr.bleedMm ?? 0) * k, width: tr.widthMm * k, height: tr.heightMm * k }}
              >
                <div className="absolute border border-sky-300/80" style={{ left: '14%', right: '18%', top: '10%', bottom: '13%' }}>
                  {Array.from({ length: 8 }, (_, i) => (
                    <div key={i} className="h-px bg-neutral-300 mx-0.5" style={{ marginTop: i ? 7 : 4 }} />
                  ))}
                </div>
              </div>
            </div>
            <span className="text-[10px] text-[var(--ui-text-secondary)] tabular-nums" dir="ltr">
              {tr.widthMm}×{tr.heightMm} mm{tr.bleedMm ? ` +${tr.bleedMm}` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
