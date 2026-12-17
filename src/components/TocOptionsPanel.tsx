import React from 'react';
import type { ProfessionalDesignSettings, TocOptions } from '../types/design-settings';

/**
 * v0.10.64 — Book Design › Title, introduction and indexes: what the table
 * of contents lists (a level per heading type), the leader, the numbers,
 * and PDF bookmarks / links.
 */
const ROLES: Array<{ role: string; he: string; en: string; def: number }> = [
  { role: 'main_title', he: 'שם הספר', en: 'Book title', def: 0 },
  { role: 'chapter', he: 'פרק', en: 'Chapter', def: 1 },
  { role: 'siman', he: 'סימן', en: 'Siman', def: 2 },
  { role: 'heading', he: 'כותרת', en: 'Heading', def: 2 },
  { role: 'subheading', he: 'כותרת משנית', en: 'Subheading', def: 3 },
  { role: 'subtitle', he: 'כותרת משנה', en: 'Subtitle', def: 0 },
  { role: 'seif', he: 'סעיף', en: 'Seif', def: 0 },
];

export const TocOptionsPanel: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  he: boolean;
}> = ({ designSettings, onApply, he }) => {
  const o: TocOptions = designSettings.tocOptions ?? {};
  const save = (patch: Partial<TocOptions>) =>
    onApply({ ...designSettings, tocOptions: { ...o, ...patch } }, he ? 'אפשרויות תוכן העניינים' : 'Contents options');
  const levelOf = (r: (typeof ROLES)[number]) => o.roleLevels?.[r.role] ?? r.def;
  const sel = 'px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm';
  const check = (key: 'bookmarks' | 'links', label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={!!o[key]} onChange={e => save({ [key]: e.target.checked })} data-testid={`toc-opt-${key}`} />
      {label}
    </label>
  );
  return (
    <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 mb-3 space-y-3" data-testid="toc-options-panel">
      <div className="font-bold text-[var(--ui-text-primary)]">{he ? 'תוכן העניינים' : 'Table of contents'}</div>
      <p className="text-sm text-[var(--ui-text-secondary)]">
        {he ? 'אילו כותרות נכנסות לתוכן, ובאיזו רמה (רמה 2 מוזחת תחת רמה 1).' : 'Which headings are listed, and at what level (level 2 is indented under level 1).'}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {ROLES.map(r => (
          <label key={r.role} className="flex flex-col gap-1 text-sm">
            <span>{he ? r.he : r.en}</span>
            <select
              className={sel}
              data-testid={`toc-level-${r.role}`}
              value={levelOf(r)}
              onChange={e => save({ roleLevels: { ...(o.roleLevels ?? {}), [r.role]: Number(e.target.value) } })}
            >
              <option value={0}>{he ? 'לא בתוכן' : 'Not listed'}</option>
              {[1, 2, 3, 4].map(n => (
                <option key={n} value={n}>{he ? `רמה ${n}` : `Level ${n}`}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 items-end text-sm">
        <label className="flex flex-col gap-1">
          <span>{he ? 'בין הכותרת למספר' : 'Between title and number'}</span>
          <select className={sel} value={o.leader ?? 'dots'} onChange={e => save({ leader: e.target.value as TocOptions['leader'] })} data-testid="toc-opt-leader">
            <option value="dots">{he ? 'נקודות . . . .' : 'Dots . . . .'}</option>
            <option value="line">{he ? 'קו ———' : 'Line ———'}</option>
            <option value="none">{he ? 'רווח בלבד' : 'Space only'}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span>{he ? 'מספרי העמודים' : 'Page numbers'}</span>
          <select className={sel} value={o.numbers ?? 'folio'} onChange={e => save({ numbers: e.target.value as TocOptions['numbers'] })} data-testid="toc-opt-numbers">
            <option value="folio">{he ? 'כמו בעמוד (א ב ג)' : 'As printed (א ב ג)'}</option>
            <option value="arabic">1 2 3</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-5">
        {check('bookmarks', he ? 'סימניות PDF מהכותרות' : 'PDF bookmarks from the headings')}
        {check('links', he ? 'קישור מכל שורה בתוכן לעמוד שלה (PDF)' : 'Each contents line links to its page (PDF)')}
      </div>
    </div>
  );
};
