/**
 * v0.10.49 — "checks before printing" with one-click fixes (from the
 * user's sample HTML): notes area too tall, a lone line at a column foot
 * or a page head. A fix changes one book setting; the book lays out again.
 */
import React, { useMemo } from 'react';
import { ShieldCheck, Wand2 } from 'lucide-react';
import type { BookTypesetDocument } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { runPrintChecks, groupPrintChecks } from '../engine/print-checks';
import { applySpecValues } from '../engine/book-spec';
import { DesignSettingsEngine } from '../engine/design-settings-engine';
import { useLanguage } from '../i18n/LanguageContext';

export function PrintChecksPanel({
  bookDoc,
  designSettings,
  onUpdateDesignSettings,
  onSelectPage,
}: {
  bookDoc: BookTypesetDocument;
  designSettings?: ProfessionalDesignSettings;
  onUpdateDesignSettings?: (next: ProfessionalDesignSettings, summaryHe?: string) => void;
  onSelectPage?: (idx: number) => void;
}) {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const groups = useMemo(
    () => groupPrintChecks(runPrintChecks(bookDoc, (designSettings?.bookSpec ?? {}) as Record<string, unknown>)),
    [bookDoc, designSettings?.bookSpec]
  );
  const fix = (values: Record<string, string | number | boolean>, label: string) => {
    if (!designSettings || !onUpdateDesignSettings) return;
    const { settings } = applySpecValues(designSettings, values);
    onUpdateDesignSettings(DesignSettingsEngine.sanitizeAndEnforceHardRules(settings).settings, label);
  };
  return (
    <div data-testid="print-checks" className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <ShieldCheck className="w-4 h-4 text-[var(--ui-accent)]" />
        <h2 className="text-sm font-bold">{he ? 'בדיקות לפני הדפסה' : 'Checks before printing'}</h2>
      </div>
      {groups.length === 0 ? (
        <p data-testid="print-checks-ok" className="text-xs text-emerald-700">
          {he ? 'הכול תקין: אזור ההערות בגודל המותר ואין שורות בודדות.' : 'All good: the notes fit their area and there are no lone lines.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {groups.map(g => (
            <li key={`${g.kind}-${g.first.id}`} data-testid={`print-check-${g.kind}`} className="flex flex-wrap items-center gap-2 text-xs">
              <span className="flex-1 min-w-[200px]">
                {he ? g.first.messageHe : g.first.messageEn}
                <span className="text-[var(--ui-text-muted)]">
                  {' · '}
                  {he ? 'עמודים' : 'pages'}{' '}
                  {g.pages.slice(0, 8).map((n, k) => (
                    <button key={n} type="button" className="underline mx-0.5" onClick={() => onSelectPage?.(bookDoc.pages.findIndex(p => p.pageNumber === n))}>
                      {n}{k < Math.min(g.pages.length, 8) - 1 ? ',' : ''}
                    </button>
                  ))}
                  {g.pages.length > 8 ? ` +${g.pages.length - 8}` : ''}
                </span>
              </span>
              {onUpdateDesignSettings && designSettings && (
                <button
                  type="button"
                  data-testid={`print-check-fix-${g.kind}`}
                  onClick={() => fix(g.first.fix.values, g.first.fix.labelHe)}
                  className="px-2.5 py-1 rounded-md bg-[var(--ui-accent)] text-white flex items-center gap-1 whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {he ? g.first.fix.labelHe : g.first.fix.labelEn}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
