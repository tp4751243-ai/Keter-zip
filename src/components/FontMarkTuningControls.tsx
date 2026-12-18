import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { FontMarkTuning } from '../engine/font-mark-profile';

/**
 * v0.10.66 — per-font mark positioning: how high the teamim reach, how low
 * the nikud reach, and how far the marks reach, for the font in use. Kept
 * per font, so changing the font keeps each font's own settings. The
 * engine uses them for the room between lines (ink clearance).
 */
export const FontMarkTuningControls: React.FC<{
  fontFamily: string;
  designSettings: ProfessionalDesignSettings;
  onUpdateDesignSettings: (next: ProfessionalDesignSettings, summaryHe?: string) => void;
}> = ({ fontFamily, designSettings, onUpdateDesignSettings }) => {
  const { t, tf } = useLanguage();
  const cur: FontMarkTuning = designSettings.fontMarkTuning?.[fontFamily] ?? {};
  const set = (patch: Partial<FontMarkTuning>) => {
    const nextT: FontMarkTuning = { ...cur, ...patch };
    const clean = Object.fromEntries(Object.entries(nextT).filter(([k, v]) => v !== undefined && !(k === 'markScalePct' ? v === 100 : v === 0)));
    const map = { ...(designSettings.fontMarkTuning ?? {}) };
    if (Object.keys(clean).length) map[fontFamily] = clean;
    else delete map[fontFamily];
    onUpdateDesignSettings({ ...designSettings, fontMarkTuning: map }, tf('מיקום הניקוד בגופן {value}', { value: fontFamily }));
  };
  const changed = Object.keys(cur).length > 0;
  const row = (label: string, title: string, key: keyof FontMarkTuning, min: number, max: number, step: number, def: number, fmt: (v: number) => string) => {
    const v = (cur[key] as number | undefined) ?? def;
    return (
      <label className="block" title={title}>
        <div className="flex justify-between text-[10px] text-[var(--ui-text-secondary)]">
          <span>{label}</span>
          <span className="font-mono">{fmt(v)}</span>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={v}
          data-testid={`font-mark-${key}`}
          onChange={e => set({ [key]: Number(e.target.value) })}
          className="w-full"
        />
      </label>
    );
  };
  return (
    <details className="mt-2 rounded-lg border border-[var(--ui-border)] px-2.5 py-1.5" data-testid="font-mark-tuning" open={changed}>
      <summary className="cursor-pointer text-[11px] font-semibold text-[var(--ui-text-primary)]">
        {t('מיקום הניקוד והטעמים בגופן הזה')}
        {changed && <span className="ms-1.5 text-[10px] text-[var(--ui-accent)]">●</span>}
      </summary>
      <div className="space-y-2 pt-2">
        {row(t('טעמים למעלה'), t('כמה גבוה מגיעים הטעמים שמעל האותיות בגופן הזה (באחוזים מגודל האות)'), 'aboveEm', -0.2, 0.3, 0.01, 0, v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`)}
        {row(t('ניקוד וטעמים למטה'), t('כמה נמוך מגיעים הניקוד והטעמים שמתחת לאותיות בגופן הזה'), 'belowEm', -0.2, 0.3, 0.01, 0, v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`)}
        {row(t('גודל הסימנים'), t('כמה רחוק מהאות מגיעים הסימנים (100% = כפי שנמדד בגופן)'), 'markScalePct', 70, 140, 5, 100, v => `${v}%`)}
        <p className="text-[10px] text-[var(--ui-text-muted)] leading-relaxed">
          {t('המנוע משתמש בזה כדי שהניקוד והטעמים של שורה לא ייגעו בשורה שמעליה או מתחתיה. כל גופן נשמר לחוד.')}
        </p>
        {changed && (
          <button
            onClick={() => set({ aboveEm: 0, belowEm: 0, markScalePct: 100 })}
            className="text-[10px] text-[var(--ui-accent)] hover:underline"
          >
            {t('חזרה למדידה של הגופן')}
          </button>
        )}
      </div>
    </details>
  );
};
