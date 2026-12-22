import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { ContentRole } from '../types/typesetter';
import {
  formatSectionNumber,
  type PageSection,
  type PageVariableSettings,
  type RunningHeadRule,
  type SectionNumberStyle,
} from '../engine/page-variables';

/**
 * v0.10.64 — Book Design › Headings and numbering: running heads filled
 * from the book's headings (per page side), and section numbering.
 */
const SOURCES: Array<{ v: '' | ContentRole; he: string; en: string }> = [
  { v: '', he: 'קבוע (שם הספר / הטקסט שהוגדר)', en: 'Fixed (book title / set text)' },
  { v: 'chapter', he: 'פרק', en: 'Chapter (perek)' },
  { v: 'heading', he: 'כותרת', en: 'Heading' },
  { v: 'subheading', he: 'כותרת משנית', en: 'Subheading' },
  { v: 'subtitle', he: 'כותרת משנה', en: 'Subtitle' },
  { v: 'siman', he: 'סימן', en: 'Siman' },
];
const STYLES: Array<{ v: SectionNumberStyle; he: string; en: string }> = [
  { v: 'hebrew', he: 'א ב ג', en: 'א ב ג (Hebrew)' },
  { v: 'arabic', he: '1 2 3', en: '1 2 3' },
  { v: 'roman', he: 'i ii iii', en: 'i ii iii' },
  { v: 'none', he: 'בלי מספר', en: 'No number' },
];

export const PageVariablesPanel: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  he: boolean;
  /** v0.10.83 — the section numbering is no longer offered (book settings). */
  hideSections?: boolean;
}> = ({ designSettings, onApply, he, hideSections = false }) => {
  const cfg: PageVariableSettings = designSettings.pageVariables ?? {};
  const rules = cfg.runningHeads ?? [];
  const sections = cfg.sections ?? [];
  const save = (next: PageVariableSettings, label: string) => onApply({ ...designSettings, pageVariables: next }, label);
  const ruleFor = (side: 'right' | 'left') => rules.find(r => r.slot === 'center' && r.side === side);
  const shared = rules[0];
  const pick = shared?.pick ?? 'first';
  const fallback = shared?.fallbackPrevious ?? true;
  const setSide = (side: 'right' | 'left', role: '' | ContentRole) => {
    const rest = rules.filter(r => !(r.slot === 'center' && r.side === side));
    const next: RunningHeadRule[] = role
      ? [...rest, { slot: 'center', side, roles: role === 'chapter' ? ['chapter'] : [role], pick, fallbackPrevious: fallback, before: shared?.before ?? '', after: shared?.after ?? '' }]
      : rest;
    save({ ...cfg, runningHeads: next }, he ? 'כותרת רצה מהכותרות' : 'Running head from headings');
  };
  const setAll = (patch: Partial<RunningHeadRule>) =>
    save({ ...cfg, runningHeads: rules.map(r => ({ ...r, ...patch })) }, he ? 'כותרת רצה מהכותרות' : 'Running head from headings');
  const setSection = (i: number, patch: Partial<PageSection>) =>
    save({ ...cfg, sections: sections.map((s, k) => (k === i ? { ...s, ...patch } : s)) }, he ? 'מספור מקטעים' : 'Section numbering');

  const box = 'rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 mb-3 space-y-3';
  const sel = 'px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm';
  const inp = 'px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm';
  return (
    <div data-testid="page-variables-panel">
      <div className={box}>
        <div className="font-bold text-[var(--ui-text-primary)]">{he ? 'כותרת רצה מתוך הכותרות שבספר' : 'Running head from the book’s headings'}</div>
        <p className="text-sm text-[var(--ui-text-secondary)]">
          {he
            ? 'בכל עמוד מופיע שם הפרק (או כותרת אחרת) שבעמוד. אפשר לבחור לכל צד של הגיליון מה יופיע.'
            : 'Each page shows the chapter (or another heading) on it. Choose what each side of the spread shows.'}
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          {(['right', 'left'] as const).map(side => (
            <label key={side} className="flex flex-col gap-1 text-sm">
              <span className="font-semibold">{side === 'right' ? (he ? 'עמוד ימין' : 'Right-hand page') : he ? 'עמוד שמאל' : 'Left-hand page'}</span>
              <select
                className={sel}
                data-testid={`page-vars-head-${side}`}
                value={ruleFor(side)?.roles[0] ?? ''}
                onChange={e => setSide(side, e.target.value as '' | ContentRole)}
              >
                {SOURCES.map(o => (
                  <option key={o.v} value={o.v}>{he ? o.he : o.en}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {rules.length > 0 && (
          <div className="flex flex-wrap gap-4 text-sm items-end">
            <label className="flex flex-col gap-1">
              <span>{he ? 'כשיש כמה בעמוד' : 'When a page has several'}</span>
              <select className={sel} value={pick} onChange={e => setAll({ pick: e.target.value as 'first' | 'last' })}>
                <option value="first">{he ? 'הראשונה בעמוד' : 'The first on the page'}</option>
                <option value="last">{he ? 'האחרונה בעמוד' : 'The last on the page'}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>{he ? 'בעמוד בלי כותרת' : 'On a page without one'}</span>
              <select className={sel} value={fallback ? 'prev' : 'none'} onChange={e => setAll({ fallbackPrevious: e.target.value === 'prev' })}>
                <option value="prev">{he ? 'הכותרת מהעמוד הקודם' : 'The heading from the page before'}</option>
                <option value="none">{he ? 'שם הספר' : 'The book title'}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>{he ? 'טקסט לפני' : 'Text before'}</span>
              <input className={`${inp} w-24`} value={shared?.before ?? ''} onChange={e => setAll({ before: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span>{he ? 'טקסט אחרי' : 'Text after'}</span>
              <input className={`${inp} w-24`} value={shared?.after ?? ''} onChange={e => setAll({ after: e.target.value })} />
            </label>
          </div>
        )}
      </div>

      {!hideSections && (
      <div className={box}>
        <div className="font-bold text-[var(--ui-text-primary)]">{he ? 'מספור מקטעים' : 'Section numbering'}</div>
        <p className="text-sm text-[var(--ui-text-secondary)]">
          {he
            ? 'מעמוד מסוים המספור מתחיל מחדש, בסגנון אחר. למשל: ההקדמה באותיות והספר מ-1.'
            : 'From a given page the numbering starts again, in another style. For example: the introduction in letters and the book from 1.'}
        </p>
        {sections.map((s, i) => (
          <div key={i} className="flex flex-wrap gap-2 items-end text-sm" data-testid="page-vars-section">
            <label className="flex flex-col gap-1">
              <span>{he ? 'מעמוד' : 'From page'}</span>
              <input type="number" min={1} className={`${inp} w-20`} value={s.startPage} onChange={e => setSection(i, { startPage: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
            <label className="flex flex-col gap-1">
              <span>{he ? 'מתחיל ב' : 'Starts at'}</span>
              <input type="number" min={1} className={`${inp} w-20`} value={s.startNumber} onChange={e => setSection(i, { startNumber: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
            <label className="flex flex-col gap-1">
              <span>{he ? 'סגנון' : 'Style'}</span>
              <select className={sel} value={s.style} onChange={e => setSection(i, { style: e.target.value as SectionNumberStyle })}>
                {STYLES.map(o => (
                  <option key={o.v} value={o.v}>{he ? o.he : o.en}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>{he ? 'קידומת' : 'Prefix'}</span>
              <input className={`${inp} w-20`} value={s.prefix ?? ''} onChange={e => setSection(i, { prefix: e.target.value })} />
            </label>
            <span className="pb-2 text-[var(--ui-text-secondary)]">
              {he ? 'דוגמה:' : 'Sample:'}{' '}
              <b>{[0, 1, 2].map(k => `${s.prefix ?? ''}${formatSectionNumber(s.startNumber + k, s.style, false)}`).join(', ') || '—'}</b>
            </span>
            <button type="button" className="p-2 text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)]" title={he ? 'הסר' : 'Remove'}
              onClick={() => save({ ...cfg, sections: sections.filter((_, k) => k !== i) }, he ? 'מספור מקטעים' : 'Section numbering')}>
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          data-testid="page-vars-add-section"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-hover)] text-sm"
          onClick={() =>
            save(
              { ...cfg, sections: [...sections, { startPage: sections.length ? sections[sections.length - 1].startPage + 1 : 1, startNumber: 1, style: sections.length ? 'arabic' : 'hebrew' }] },
              he ? 'מספור מקטעים' : 'Section numbering'
            )
          }
        >
          <Plus className="w-4 h-4" />
          {he ? 'הוסף מקטע' : 'Add a section'}
        </button>
      </div>
      )}
    </div>
  );
};
