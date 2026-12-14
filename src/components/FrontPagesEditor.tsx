import React from 'react';
import { FilePlus2, FileText, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { getFrontPages, withFrontPages, type FrontPageSpec } from '../engine/front-pages';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.59 (client item 37) — "Add custom blank / front pages": the
 * user's own pages after the title page (a haskama, a dedication, an
 * introduction, or a blank page). Replaces the fixed haskamot settings.
 */
export const FrontPagesEditor: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onUpdateDesignSettings: (next: ProfessionalDesignSettings) => void;
}> = ({ designSettings, onUpdateDesignSettings }) => {
  const { t } = useLanguage();
  const pages = getFrontPages(designSettings);
  const save = (next: FrontPageSpec[]) => onUpdateDesignSettings(withFrontPages(designSettings, next));
  const add = (kind: FrontPageSpec['kind']) =>
    save([...pages, { id: `fp${Date.now().toString(36)}`, kind, title: kind === 'text' ? t('הקדמה') : '', text: '' }]);
  const patch = (id: string, p: Partial<FrontPageSpec>) => save(pages.map(x => (x.id === id ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= pages.length) return;
    const next = [...pages];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  return (
    <div data-testid="front-pages-editor" className="mt-4 space-y-2 p-3 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)]">
      <div className="text-[12px] font-bold text-[var(--ui-text-primary)]">{t('עמודים בתחילת הספר')}</div>
      <p className="text-[11px] text-[var(--ui-text-secondary)]">
        {t('עמודים משלכם אחרי השער ולפני הספר — הסכמה, הקדשה, הקדמה, או עמוד ריק. בלי כותרת רצה ובלי מספר עמוד.')}
      </p>
      {pages.map((p, i) => (
        <div key={p.id} data-testid="front-page-item" className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="font-semibold flex-1">
              {i + 1}. {p.kind === 'blank' ? t('עמוד ריק') : t('עמוד טקסט')}
            </span>
            <button type="button" title={t('למעלה')} disabled={i === 0} onClick={() => move(i, -1)} className="p-1 rounded hover:bg-[var(--ui-hover)] disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
            <button type="button" title={t('למטה')} disabled={i === pages.length - 1} onClick={() => move(i, 1)} className="p-1 rounded hover:bg-[var(--ui-hover)] disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
            <button type="button" data-testid="front-page-remove" title={t('הסרת העמוד')} onClick={() => save(pages.filter(x => x.id !== p.id))} className="p-1 rounded hover:bg-[var(--ui-hover)] text-[var(--ui-danger,#b42318)]"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
          {p.kind === 'text' && (
            <>
              <input
                type="text"
                dir="rtl"
                data-testid="front-page-title"
                placeholder={t('כותרת (לא חובה)')}
                defaultValue={p.title}
                onBlur={e => e.target.value !== p.title && patch(p.id, { title: e.target.value })}
                className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-1 text-xs"
              />
              <textarea
                dir="rtl"
                rows={5}
                data-testid="front-page-text"
                placeholder={t('הטקסט של העמוד. שורה חדשה = פסקה חדשה.')}
                defaultValue={p.text}
                onBlur={e => e.target.value !== p.text && patch(p.id, { text: e.target.value })}
                className="w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-1 text-xs"
              />
            </>
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <button type="button" data-testid="front-page-add-text" onClick={() => add('text')} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border border-[var(--ui-border)] hover:bg-[var(--ui-hover)] text-[11px] font-semibold">
          <FileText className="w-3.5 h-3.5" /> {t('הוספת עמוד טקסט')}
        </button>
        <button type="button" data-testid="front-page-add-blank" onClick={() => add('blank')} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border border-[var(--ui-border)] hover:bg-[var(--ui-hover)] text-[11px] font-semibold">
          <FilePlus2 className="w-3.5 h-3.5" /> {t('הוספת עמוד ריק')}
        </button>
      </div>
    </div>
  );
};
