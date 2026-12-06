import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lock, ChevronLeft, ChevronRight } from 'lucide-react';
import { SPEC_CATEGORIES, applySpecValues, readSpec, specItemsIn, type SpecValue, type SpecCategoryId } from '../engine/book-spec';
import { DesignSettingsEngine } from '../engine/design-settings-engine';
import type { BookLayoutType } from '../types/typesetter';
import { SpecControls } from './SpecControls';
import { SpecPreview } from './SpecPreview';
import type { CustomLayoutDesign } from '../types/design-settings';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.39 — setting up a custom sefer (the user: "when clicking custom
 * layout all the following options should come up and have to be selected
 * in order"): the sixteen categories of the book specification, one step
 * at a time, each confirmed before the next opens. The book can be laid
 * out only when all sixteen are confirmed. The export group is optional
 * and stays in the editor.
 */
export const CUSTOM_SEFER_STEPS = SPEC_CATEGORIES.filter(c => c.inWizard);

export const CustomSeferWizard: React.FC<{
  baseLayout: BookLayoutType;
  /** Values and whether all steps are confirmed, on every change. */
  onChange: (values: Record<string, SpecValue>, complete: boolean) => void;
  fonts?: string[];
  /** Extra content for a step (the box designer on the page-layout step). */
  stepExtra?: Partial<Record<SpecCategoryId, React.ReactNode>>;
  /** The drawn boxes (the preview lays them out as the book will be). */
  customLayout?: CustomLayoutDesign;
  testId?: string;
}> = ({ baseLayout, onChange, fonts, stepExtra, customLayout, testId = 'custom-sefer' }) => {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const [values, setValues] = useState<Record<string, SpecValue>>({});
  const [confirmed, setConfirmed] = useState<number>(0); // steps 0..confirmed-1 are done
  const [open, setOpen] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const [focusId, setFocusId] = useState<string | undefined>(undefined);
  const preview = useMemo(() => {
    let base = DesignSettingsEngine.createDefaultSettings({ layoutType: customLayout ? 'custom_layout' : baseLayout });
    if (customLayout) base = DesignSettingsEngine.setCustomLayout(base, customLayout, 'user').settings;
    return applySpecValues(base, values).settings;
  }, [baseLayout, values, customLayout]);

  const complete = confirmed >= CUSTOM_SEFER_STEPS.length;
  useEffect(() => { onChange(values, complete); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [values, complete]);

  const step = CUSTOM_SEFER_STEPS[open];
  const change = (id: string, v: SpecValue) => {
    const trial = applySpecValues(preview, { [id]: v });
    if (trial.errors.length) { setError(trial.errors.join(' · ')); return; }
    setError(null);
    setValues(prev => ({ ...prev, [id]: v }));
    // a change in a confirmed step re-opens it (and the ones after it)
    if (open < confirmed) setConfirmed(open);
  };
  const confirm = () => {
    const next = Math.max(confirmed, open + 1);
    setConfirmed(next);
    if (open + 1 < CUSTOM_SEFER_STEPS.length) setOpen(open + 1);
  };

  return (
    <div className="space-y-3" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold text-[var(--ui-text-primary)]">{he ? 'הגדרת ספר מותאם — שלב אחר שלב' : 'Setting up a custom sefer — step by step'}</div>
        <div className="text-[11px] text-[var(--ui-text-secondary)]" data-testid={`${testId}-progress`}>
          {he ? `${Math.min(confirmed, CUSTOM_SEFER_STEPS.length)} מתוך ${CUSTOM_SEFER_STEPS.length} שלבים אושרו` : `${Math.min(confirmed, CUSTOM_SEFER_STEPS.length)} of ${CUSTOM_SEFER_STEPS.length} steps confirmed`}
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--ui-surface-subtle)] overflow-hidden">
        <div className="h-full bg-[var(--ui-accent)] transition-all" style={{ width: `${(Math.min(confirmed, CUSTOM_SEFER_STEPS.length) / CUSTOM_SEFER_STEPS.length) * 100}%` }} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[12rem_minmax(0,1fr)_20rem] gap-3">
        <ol className="space-y-0.5" data-testid={`${testId}-steps`}>
          {CUSTOM_SEFER_STEPS.map((c, i) => {
            const done = i < confirmed;
            const locked = i > confirmed;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={locked}
                  data-testid={`${testId}-step-${c.id}`}
                  onClick={() => { setOpen(i); setFocusId(undefined); }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start text-xs ${i === open ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] font-semibold' : locked ? 'text-[var(--ui-text-muted)] cursor-not-allowed' : 'hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)]'}`}
                >
                  <span className="w-5 text-center shrink-0">
                    {done ? <CheckCircle2 className="w-4 h-4 text-[var(--ui-accent)] inline" /> : locked ? <Lock className="w-3.5 h-3.5 inline" /> : `${i + 1}`}
                  </span>
                  <span className="truncate">{he ? c.he : c.en}</span>
                  <span className="ms-auto text-[10px] text-[var(--ui-text-muted)]">{specItemsIn(c.id).length}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="min-w-0 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3 space-y-3" data-testid={`${testId}-panel-${step.id}`}>
          <div>
            <div className="text-sm font-bold text-[var(--ui-text-primary)]">{open + 1}. {he ? step.he : step.en}</div>
            <p className="text-[11px] text-[var(--ui-text-secondary)]">{he ? step.descHe : step.descEn}</p>
          </div>
          {stepExtra?.[step.id]}
          {/* the live preview sits above the settings on narrow screens */}
          <div className="xl:hidden">
            <SpecPreview settings={preview} category={step.id} focusId={focusId} width={260} />
          </div>
          <SpecControls category={step.id} read={id => readSpec(preview, id)} onChange={change} fonts={fonts} testIdPrefix={`${testId}-spec`} onFocusItem={setFocusId} focusId={focusId} />
          {error && <p className="text-[11px] text-red-600" dir="auto">{error}</p>}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--ui-border)] sticky bottom-0 bg-[var(--ui-surface)]">
            <button type="button" disabled={open === 0} onClick={() => setOpen(open - 1)} className="px-2 py-1 rounded-md text-xs text-[var(--ui-text-secondary)] disabled:opacity-40 inline-flex items-center gap-1">
              {he ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}{he ? 'הקודם' : 'Back'}
            </button>
            <button type="button" data-testid={`${testId}-confirm`} onClick={confirm} className="px-3 py-1.5 rounded-md bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] text-xs font-semibold inline-flex items-center gap-1">
              {open + 1 < CUSTOM_SEFER_STEPS.length ? (he ? 'אשר שלב והמשך' : 'Confirm and continue') : (he ? 'אשר את השלב האחרון' : 'Confirm the last step')}
              {open + 1 < CUSTOM_SEFER_STEPS.length && (he ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
            </button>
          </div>
        </div>
        <aside className="hidden xl:block" data-testid={`${testId}-preview`}>
          <div className="sticky top-2">
            <SpecPreview settings={preview} category={step.id} focusId={focusId} width={300} />
          </div>
        </aside>
      </div>
      {complete && (
        <p className="text-[11px] font-semibold text-[var(--ui-accent)]" data-testid={`${testId}-complete`}>
          {he ? 'כל השלבים אושרו — אפשר לעמד את הספר.' : 'All steps are confirmed — the book can be laid out.'}
        </p>
      )}
    </div>
  );
};
