/**
 * v0.10.61 (client item 44) — AI indexes: Sources, Subjects, Names.
 * Each is built by the AI provider in use from the book's pages and set
 * at the end of the book; rebuild it after editing, or remove it.
 */
import React from 'react';
import { BookOpenText, Loader2, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { AI_INDEX_TITLES, getAiIndexes, type AiIndexKind } from '../engine/ai-index';

const KINDS: AiIndexKind[] = ['sources', 'subjects', 'names'];

interface AiIndexPanelProps {
  designSettings: ProfessionalDesignSettings;
  progress: { kind: AiIndexKind; done: number; total: number } | null;
  onBuild: (kind: AiIndexKind) => void;
  onRemove: (kind: AiIndexKind) => void;
}

export const AiIndexPanel: React.FC<AiIndexPanelProps> = ({ designSettings, progress, onBuild, onRemove }) => {
  const { t, tf } = useLanguage();
  const indexes = getAiIndexes(designSettings);
  return (
    <section className="mt-4 p-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)]" data-testid="ai-index-panel">
      <div className="flex items-center gap-2 mb-1">
        <BookOpenText className="w-4 h-4 text-[var(--ui-accent)]" />
        <h3 className="text-xs font-bold text-[var(--ui-text-primary)]">{t('מפתחות (AI)')}</h3>
      </div>
      <p className="text-[11px] text-[var(--ui-text-secondary)] leading-relaxed mb-2">
        {t('ה־AI סורק את דפי הספר, מזהה מקורות, נושאים ושמות, ובונה מפתח עם מספרי העמודים. המפתח נקבע בסוף הספר; בנה אותו מחדש אחרי עריכה.')}
      </p>
      <div className="space-y-1.5">
        {KINDS.map(kind => {
          const existing = indexes.find(i => i.kind === kind);
          const busy = progress?.kind === kind;
          return (
            <div key={kind} className="flex items-center gap-2 flex-wrap" data-testid={`ai-index-row-${kind}`}>
              <span className="text-xs font-medium text-[var(--ui-text-primary)] min-w-[6.5rem]">{t(AI_INDEX_TITLES[kind])}</span>
              <span className="text-[11px] text-[var(--ui-text-muted)] flex-1">
                {busy
                  ? tf('סורק {done}/{total}…', { done: progress!.done, total: progress!.total })
                  : existing
                    ? tf('{count} ערכים', { count: existing.entries.length })
                    : t('לא נבנה')}
              </span>
              <button
                type="button"
                disabled={!!progress}
                onClick={() => onBuild(kind)}
                data-testid={`ai-index-build-${kind}`}
                className="px-2 py-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : existing ? <RefreshCw className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                {existing ? t('בנה מחדש') : t('בנה')}
              </button>
              {existing && (
                <button
                  type="button"
                  disabled={!!progress}
                  onClick={() => onRemove(kind)}
                  data-testid={`ai-index-remove-${kind}`}
                  title={t('הסר')}
                  className="p-1 rounded-md border border-[var(--ui-border)] hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)] disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
