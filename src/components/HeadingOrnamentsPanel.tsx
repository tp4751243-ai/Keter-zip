import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { HeadingOrnamentRule, ProfessionalDesignSettings } from '../types/design-settings';
import { BUILTIN_ORNAMENTS } from '../engine/ornament-library';

/**
 * v0.10.64 — Book Design › Ornaments and frames: an ornament with every
 * heading of a type (above, below, or at the end of each chapter). The
 * layout makes room for it in the heading's spacing.
 */
const ROLES: Array<{ role: string; he: string; en: string }> = [
  { role: 'chapter', he: 'פרק', en: 'Chapter' },
  { role: 'heading', he: 'כותרת', en: 'Heading' },
  { role: 'subheading', he: 'כותרת משנית', en: 'Subheading' },
  { role: 'siman', he: 'סימן', en: 'Siman' },
  { role: 'main_title', he: 'שם הספר', en: 'Book title' },
];
const POSITIONS: Array<{ v: HeadingOrnamentRule['position']; he: string; en: string }> = [
  { v: 'above', he: 'מעל הכותרת', en: 'Above the heading' },
  { v: 'below', he: 'מתחת לכותרת', en: 'Below the heading' },
  { v: 'chapter_end', he: 'בסוף כל פרק', en: 'At the end of each chapter' },
];
// v0.10.85 (the user's document, item 30) — every original divider the app
// draws can go with a heading (it was two).
const ORN_LABEL: Record<string, [string, string]> = {
  'orn-vilna-crown': ['כתר (פס עם קשת)', 'Crown banner'],
  'orn-sugya-diamond': ['יהלום (מפריד)', 'Diamond flourish'],
  'orn-siman-scroll': ['מגילה (מסגרת סימן)', 'Scroll'],
  'orn-header-bar': ['פס דק מסולסל', 'Thin flourish bar'],
  'orn-hadran-finial': ['חותם סיום', 'Closing finial'],
  'orn-tp-leaf-divider': ['עלים', 'Leaves'],
  'orn-tp-ring-divider': ['טבעות', 'Rings'],
  'orn-tp-pearl-curl': ['סלסול ופנינה', 'Curl and pearl'],
  'orn-tp-knot-curl': ['קשר וסלסול', 'Knot and curl'],
};
const ORNAMENTS = BUILTIN_ORNAMENTS.filter(o => o.id in ORN_LABEL);

export const HeadingOrnamentsPanel: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  he: boolean;
}> = ({ designSettings, onApply, he }) => {
  const rules = designSettings.headingOrnaments ?? [];
  const save = (next: HeadingOrnamentRule[]) => onApply({ ...designSettings, headingOrnaments: next }, he ? 'עיטורי כותרות' : 'Heading ornaments');
  const set = (i: number, patch: Partial<HeadingOrnamentRule>) => save(rules.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const sel = 'px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm';
  return (
    <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 mb-3 space-y-3" data-testid="heading-ornaments-panel">
      <div className="font-bold text-[var(--ui-text-primary)]">{he ? 'עיטורים לכותרות' : 'Ornaments with headings'}</div>
      <p className="text-sm text-[var(--ui-text-secondary)]">
        {he
          ? 'עיטור שיופיע אוטומטית עם כל כותרת מהסוג שתבחרו. העימוד מפנה לו מקום, כך שהוא לא עולה על הטקסט.'
          : 'An ornament set automatically with every heading of the type you choose. The layout makes room for it, so it never sits on text.'}
      </p>
      {rules.map((r, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2 text-sm" data-testid="heading-ornament-rule">
          <label className="flex flex-col gap-1">
            <span>{he ? 'כותרת' : 'Heading'}</span>
            <select className={sel} value={r.role} onChange={e => set(i, { role: e.target.value })}>
              {ROLES.map(o => (
                <option key={o.role} value={o.role}>{he ? o.he : o.en}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span>{he ? 'מיקום' : 'Position'}</span>
            <select className={sel} value={r.position} onChange={e => set(i, { position: e.target.value as HeadingOrnamentRule['position'] })}>
              {POSITIONS.map(o => (
                <option key={o.v} value={o.v}>{he ? o.he : o.en}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span>{he ? 'עיטור' : 'Ornament'}</span>
            <select className={sel} value={r.ornamentId} onChange={e => set(i, { ornamentId: e.target.value })}>
              {ORNAMENTS.map(o => (
                <option key={o.id} value={o.id}>{(ORN_LABEL[o.id] ?? [o.name, o.name])[he ? 0 : 1]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span>{he ? 'גובה (נק׳)' : 'Height (pt)'}</span>
            <input
              type="number"
              min={6}
              max={60}
              className={`${sel} w-20`}
              value={r.heightPt ?? ORNAMENTS.find(o => o.id === r.ornamentId)?.heightPt ?? 16}
              onChange={e => set(i, { heightPt: Math.max(6, Math.min(60, Number(e.target.value) || 16)) })}
            />
          </label>
          <button type="button" className="p-2 text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)]" title={he ? 'הסר' : 'Remove'} onClick={() => save(rules.filter((_, k) => k !== i))}>
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        data-testid="heading-ornament-add"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-hover)] text-sm"
        onClick={() => save([...rules, { role: 'chapter', position: rules.length ? 'chapter_end' : 'above', ornamentId: rules.length ? 'orn-sugya-diamond' : 'orn-vilna-crown' }])}
      >
        <Plus className="w-4 h-4" />
        {he ? 'הוסף עיטור לכותרת' : 'Add a heading ornament'}
      </button>
    </div>
  );
};
