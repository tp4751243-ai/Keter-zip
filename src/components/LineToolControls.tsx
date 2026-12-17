import React, { useState } from 'react';
import { Info, Minus, Plus, RotateCcw } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { LineInfo } from '../engine/line-info';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.64 — the line tool and the line information card, in the
 * paragraph toolbar. "−" sets the selected paragraph one line tighter,
 * "+" one line looser (the engine re-breaks it within the limits below);
 * ⓘ shows the line under the selected word: its word spacing against the
 * natural space, letter widening and how full it is.
 */
export const LineToolControls: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onUpdateDesignSettings: (next: ProfessionalDesignSettings, summaryHe?: string) => void;
  unitId: string;
  info: LineInfo | null;
}> = ({ designSettings, onUpdateDesignSettings, unitId, info }) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const adjust = designSettings.lineAdjust?.[unitId] ?? 0;
  const setAdjust = (v: number) => {
    const next = { ...(designSettings.lineAdjust ?? {}) };
    if (v === 0) delete next[unitId];
    else next[unitId] = Math.max(-5, Math.min(5, v));
    onUpdateDesignSettings({ ...designSettings, lineAdjust: next }, v < adjust ? 'כלי השורות: שורה פחות' : v > adjust ? 'כלי השורות: שורה יותר' : 'כלי השורות: איפוס');
  };
  const spec = designSettings.bookSpec ?? {};
  const wsMin = Number(spec['just.wordSpaceMin']) > 0 ? Number(spec['just.wordSpaceMin']) : 70;
  const glyphMax = Number.isFinite(Number(spec['linetool.glyphMax'])) && spec['linetool.glyphMax'] !== undefined ? Number(spec['linetool.glyphMax']) : 2.5;
  const setSpec = (key: string, v: number, label: string) =>
    onUpdateDesignSettings({ ...designSettings, bookSpec: { ...spec, [key]: v } }, label);
  const stateLabel: Record<LineInfo['state'], string> = {
    tight: 'צפופה',
    normal: 'רגילה',
    loose: 'מרווחת',
    very_loose: 'מרווחת מאוד',
    last_line: 'שורה אחרונה (לא מיושרת)',
  };
  const stateColor: Record<LineInfo['state'], string> = {
    tight: 'text-amber-600',
    normal: 'text-emerald-600',
    loose: 'text-amber-600',
    very_loose: 'text-red-600',
    last_line: 'text-[var(--ui-text-secondary)]',
  };
  const btn = 'p-1 rounded hover:bg-[var(--ui-surface-hover)] disabled:opacity-40';
  return (
    <div className="relative flex items-center gap-0.5" data-testid="line-tool">
      <span className="text-[11px] text-[var(--ui-text-secondary)] whitespace-nowrap">{t('שורות:')}</span>
      <button type="button" className={btn} onClick={() => setAdjust(adjust - 1)} disabled={adjust <= -5} title={t('שורה פחות — מהדק את הפסקה (Alt+↑)')} data-testid="line-tool-minus">
        <Minus className="w-3.5 h-3.5" />
      </button>
      <span className={`min-w-[1.6rem] text-center text-[11px] font-bold tabular-nums ${adjust ? 'text-[var(--ui-accent)]' : 'text-[var(--ui-text-muted)]'}`} data-testid="line-tool-value">
        {adjust > 0 ? `+${adjust}` : adjust}
      </span>
      <button type="button" className={btn} onClick={() => setAdjust(adjust + 1)} disabled={adjust >= 5} title={t('שורה יותר — מרווח את הפסקה (Alt+↓)')} data-testid="line-tool-plus">
        <Plus className="w-3.5 h-3.5" />
      </button>
      {adjust !== 0 && (
        <button type="button" className={btn} onClick={() => setAdjust(0)} title={t('איפוס השורות של הפסקה')}>
          <RotateCcw className="w-3 h-3" />
        </button>
      )}
      <button type="button" className={`${btn} ${open ? 'bg-[var(--ui-surface-hover)]' : ''}`} onClick={() => setOpen(v => !v)} title={t('מידע על השורה')} data-testid="line-info-toggle">
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute top-full mt-2 end-0 z-50 w-72 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-panel-bg)] shadow-xl p-3 text-xs space-y-2" data-testid="line-info">
          <div className="font-bold text-[var(--ui-text-primary)]">{t('השורה הנבחרת')}</div>
          {info ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-[var(--ui-text-secondary)]">{t('מצב')}</dt>
              <dd className={`font-semibold ${stateColor[info.state]}`} data-testid="line-info-state">{t(stateLabel[info.state])}</dd>
              <dt className="text-[var(--ui-text-secondary)]">{t('רווח בין מילים')}</dt>
              <dd data-testid="line-info-space"><b>{info.wordSpacePct}%</b> {t('מהרווח הטבעי')}</dd>
              <dt className="text-[var(--ui-text-secondary)]">{t('הרחבת אותיות')}</dt>
              <dd>{info.glyphStretchPct}%</dd>
              <dt className="text-[var(--ui-text-secondary)]">{t('מילוי טבעי')}</dt>
              <dd>{info.naturalFillPct}%</dd>
              <dt className="text-[var(--ui-text-secondary)]">{t('רוחב השורה')}</dt>
              <dd>{info.widthMm} mm</dd>
              <dt className="text-[var(--ui-text-secondary)]">{t('מילים / תווים')}</dt>
              <dd>{info.words} / {info.chars}</dd>
              <dt className="text-[var(--ui-text-secondary)]">{t('שורה בפסקה')}</dt>
              <dd>{info.lineInParagraph} {t('מתוך')} {info.paragraphLinesOnPage}</dd>
              {info.fontSizePt && (<><dt className="text-[var(--ui-text-secondary)]">{t('גודל אות')}</dt><dd>{Math.round(info.fontSizePt * 10) / 10} pt</dd></>)}
            </dl>
          ) : (
            <p className="text-[var(--ui-text-muted)]">{t('לחצו על מילה בעמוד כדי לראות את השורה שלה.')}</p>
          )}
          <div className="border-t border-[var(--ui-border)] pt-2 space-y-2">
            <div className="font-semibold text-[var(--ui-text-primary)]">{t('גבולות כלי השורות')}</div>
            <label className="block">
              <span className="flex justify-between"><span>{t('רווח מילים מינימלי')}</span><b>{wsMin}%</b></span>
              <input type="range" min={50} max={100} step={5} value={wsMin} className="w-full" data-testid="line-tool-wsmin"
                onChange={e => setSpec('just.wordSpaceMin', Number(e.target.value), 'רווח מילים מינימלי')} />
            </label>
            <label className="block">
              <span className="flex justify-between"><span>{t('הרחבת אותיות מרבית')}</span><b>{glyphMax}%</b></span>
              <input type="range" min={0} max={6} step={0.5} value={glyphMax} className="w-full"
                onChange={e => setSpec('linetool.glyphMax', Number(e.target.value), 'הרחבת אותיות מרבית')} />
            </label>
            <p className="text-[10.5px] text-[var(--ui-text-muted)]">{t('כשמהדקים, רווחי המילים מצטמצמים עד המינימום. כשמרווחים, האותיות מורחבות קודם עד המרבית, ואז הרווחים. אם היעד לא אפשרי בגבולות האלה, נשמרת הספירה הקרובה ביותר.')}</p>
          </div>
        </div>
      )}
    </div>
  );
};
