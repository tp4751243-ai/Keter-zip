import React, { useMemo } from 'react';
import { Scale, X, Plus, Minus, RotateCcw } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { bookStreamStats, nudgeStream, pageStreamLines, type StreamLines } from '../engine/stream-balance';
import type { PageTypesetResult } from '../types/typesetter';

/**
 * v0.10.66 — the balance helper: how many lines each text takes on this
 * page (and on the pages around it), against the book's average, with ±1
 * line buttons that loosen or tighten the paragraph that ends the text on
 * this page.
 */

interface StreamBalancePanelProps {
  pages: PageTypesetResult[];
  pageIndex: number;
  lineAdjust: Record<string, number> | undefined;
  onChangeLineAdjust: (next: Record<string, number>, label: string) => void;
  onClose: () => void;
}

export const StreamBalancePanel: React.FC<StreamBalancePanelProps> = ({
  pages,
  pageIndex,
  lineAdjust,
  onChangeLineAdjust,
  onClose,
}) => {
  const { t, tf, lang, dir } = useLanguage();
  const page = pages[pageIndex];
  const streams = useMemo(() => pageStreamLines(page), [page]);
  const prev = useMemo(() => pageStreamLines(pages[pageIndex - 1]), [pages, pageIndex]);
  const next = useMemo(() => pageStreamLines(pages[pageIndex + 1]), [pages, pageIndex]);
  const stats = useMemo(() => bookStreamStats(pages), [pages]);
  const linesOf = (list: StreamLines[], key: string) => list.find(s => s.key === key)?.lines;
  const label = (s: { labelHe: string; labelEn: string }) => (lang === 'en' ? s.labelEn : s.labelHe);
  const adjustedHere = streams.filter(s => s.lastUnitId && lineAdjust?.[s.lastUnitId]);

  const nudge = (s: StreamLines, d: 1 | -1) => {
    const m = nudgeStream(lineAdjust, s, d);
    if (m) onChangeLineAdjust(m, d > 0 ? t('איזון: שורה יותר') : t('איזון: שורה פחות'));
  };

  return (
    <div
      dir={dir}
      data-testid="stream-balance-panel"
      className="fixed bottom-11 inset-e-5 w-[30rem] max-w-[calc(100vw-2.5rem)] max-h-[70vh] flex flex-col bg-[var(--ui-surface)] border border-[var(--ui-border)] shadow-[var(--ui-floating-shadow)] rounded-xl z-50 overflow-hidden text-[var(--ui-text-primary)]"
    >
      <div className="h-10 shrink-0 bg-[var(--ui-surface-subtle)] border-b border-[var(--ui-border)] flex items-center justify-between px-3.5">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[var(--ui-accent)]" />
          <span className="text-xs font-semibold">{t('איזון הטקסטים בעמוד')}</span>
          <span className="text-[11px] text-[var(--ui-text-secondary)]">{tf('עמוד {n}', { n: page?.pageNumber ?? pageIndex + 1 })}</span>
        </div>
        <button onClick={onClose} className="p-1 hover:bg-[var(--ui-surface-hover)] rounded text-[var(--ui-text-secondary)]" title={t('סגירה')}>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="overflow-auto p-3 text-xs">
        {streams.length === 0 ? (
          <p className="text-[var(--ui-text-secondary)]">{t('אין טקסט בעמוד הזה')}</p>
        ) : (
          <table className="w-full border-collapse" data-testid="stream-balance-table">
            <thead>
              <tr className="text-[var(--ui-text-secondary)] text-[11px]">
                <th className="text-start font-medium py-1">{t('טקסט')}</th>
                <th className="font-medium">{t('עמוד קודם')}</th>
                <th className="font-medium">{t('בעמוד הזה')}</th>
                <th className="font-medium">{t('עמוד הבא')}</th>
                <th className="font-medium">{t('ממוצע בספר')}</th>
                <th className="font-medium">{t('שורה ±1')}</th>
              </tr>
            </thead>
            <tbody>
              {streams.map(s => {
                const st = stats.find(x => x.key === s.key);
                const adj = s.lastUnitId ? lineAdjust?.[s.lastUnitId] ?? 0 : 0;
                return (
                  <tr key={s.key} className="border-t border-[var(--ui-border)]" data-testid={`stream-row-${s.key}`}>
                    <td className="py-1.5">{label(s)}</td>
                    <td className="text-center text-[var(--ui-text-secondary)]">{linesOf(prev, s.key) ?? '—'}</td>
                    <td className="text-center font-semibold" data-testid={`stream-lines-${s.key}`}>{s.lines}</td>
                    <td className="text-center text-[var(--ui-text-secondary)]">{linesOf(next, s.key) ?? '—'}</td>
                    <td className="text-center text-[var(--ui-text-secondary)]">{st ? st.avgLines : '—'}</td>
                    <td className="text-center whitespace-nowrap">
                      <button
                        onClick={() => nudge(s, -1)}
                        disabled={!s.lastUnitId || adj <= -3}
                        className="p-1 rounded hover:bg-[var(--ui-surface-hover)] disabled:opacity-30"
                        title={t('שורה פחות לפסקה שמסיימת את הטקסט בעמוד')}
                        data-testid={`stream-minus-${s.key}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span dir="ltr" className="inline-block w-6 text-center text-[11px]">{adj > 0 ? `+${adj}` : adj || ''}</span>
                      <button
                        onClick={() => nudge(s, 1)}
                        disabled={!s.lastUnitId || adj >= 3}
                        className="p-1 rounded hover:bg-[var(--ui-surface-hover)] disabled:opacity-30"
                        title={t('שורה יותר לפסקה שמסיימת את הטקסט בעמוד')}
                        data-testid={`stream-plus-${s.key}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-[11px] text-[var(--ui-text-secondary)] leading-relaxed">
          {t('״שורה יותר״ מרווחת מעט את הפסקה האחרונה של הטקסט בעמוד כדי שתתפוס שורה נוספת; ״שורה פחות״ מצופפת אותה. העמודים שאחריו מסתדרים מחדש. בפסקה עם חלון (מילה פותחת גדולה) השורות לא משתנות.')}
        </p>
      </div>

      {adjustedHere.length > 0 && (
        <div className="shrink-0 border-t border-[var(--ui-border)] p-2 flex justify-end">
          <button
            onClick={() => {
              const m = { ...(lineAdjust ?? {}) };
              for (const s of adjustedHere) if (s.lastUnitId) delete m[s.lastUnitId];
              onChangeLineAdjust(m, t('איזון: איפוס'));
            }}
            className="flex items-center gap-1.5 text-[11px] px-2 py-1 rounded hover:bg-[var(--ui-surface-hover)]"
          >
            <RotateCcw className="w-3 h-3" />
            {t('איפוס השינויים בעמוד הזה')}
          </button>
        </div>
      )}
    </div>
  );
};
