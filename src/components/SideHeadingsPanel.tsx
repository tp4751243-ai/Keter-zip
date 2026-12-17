import React from 'react';
import type { ProfessionalDesignSettings, SideHeadingSettings } from '../types/design-settings';

/**
 * v0.10.64 — Book Design › Headings and numbering: side headings. Chosen
 * heading types are set in the outer margin beside the paragraph after
 * them (one-column books).
 */
const ROLES: Array<{ role: string; he: string; en: string }> = [
  { role: 'chapter', he: 'פרק', en: 'Chapter' },
  { role: 'heading', he: 'כותרת', en: 'Heading' },
  { role: 'subheading', he: 'כותרת משנית', en: 'Subheading' },
  { role: 'subtitle', he: 'כותרת משנה', en: 'Subtitle' },
  { role: 'siman', he: 'סימן', en: 'Siman' },
  { role: 'seif', he: 'סעיף', en: 'Seif' },
];
const DEFAULTS: SideHeadingSettings = { roles: [], widthMm: 22, gapMm: 3, align: 'toward' };

export const SideHeadingsPanel: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  he: boolean;
}> = ({ designSettings, onApply, he }) => {
  const cfg: SideHeadingSettings = { ...DEFAULTS, ...(designSettings.sideHeadings ?? {}) };
  const save = (patch: Partial<SideHeadingSettings>) =>
    onApply({ ...designSettings, sideHeadings: { ...cfg, ...patch } }, he ? 'כותרות צד' : 'Side headings');
  const oneColumn = designSettings.layout?.layoutType === 'single_column';
  // the typesetter keeps side headings in the text when the margin is too narrow
  const outsideMm = Math.round((Number(designSettings.pageLayout?.marginOutsidePt) || 0) / (72 / 25.4));
  const needMm = Math.ceil(14 + Math.max(0, cfg.gapMm) + 6 / (72 / 25.4));
  const tooNarrow = oneColumn && outsideMm > 0 && outsideMm < needMm;
  const inp = 'w-20 px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm';
  return (
    <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 mb-3 space-y-3" data-testid="side-headings-panel">
      <div className="font-bold text-[var(--ui-text-primary)]">{he ? 'כותרות צד' : 'Side headings'}</div>
      <p className="text-sm text-[var(--ui-text-secondary)]">
        {he
          ? 'הכותרות שתבחרו יוצבו בשוליים החיצוניים, ליד תחילת הפסקה שאחריהן, במקום בשורה משלהן.'
          : 'The heading types you choose are set in the outer margin, beside the start of the paragraph after them, instead of on a line of their own.'}
        {!oneColumn && (
          <b className="block mt-1 text-[var(--ui-warning)]">
            {he ? 'זמין בספרים בטור אחד בלבד.' : 'Available in one-column books only.'}
          </b>
        )}
        {tooNarrow && cfg.roles.length > 0 && (
          <b className="block mt-1 text-[var(--ui-warning)]" data-testid="side-headings-narrow">
            {he
              ? `השוליים החיצוניים (${outsideMm} מ״מ) צרים מדי — צריך לפחות ${needMm} מ״מ. עד אז הכותרות נשארות בטקסט.`
              : `The outer margin (${outsideMm} mm) is too narrow — it needs at least ${needMm} mm. Until then the headings stay in the text.`}
          </b>
        )}
      </p>
      <div className="flex flex-wrap gap-3">
        {ROLES.map(r => (
          <label key={r.role} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              data-testid={`side-heading-${r.role}`}
              checked={cfg.roles.includes(r.role)}
              onChange={e => save({ roles: e.target.checked ? [...cfg.roles, r.role] : cfg.roles.filter(x => x !== r.role) })}
            />
            {he ? r.he : r.en}
          </label>
        ))}
      </div>
      {cfg.roles.length > 0 && (
        <div className="flex flex-wrap gap-4 items-end text-sm">
          <label className="flex flex-col gap-1">
            <span>{he ? 'רוחב (מ״מ)' : 'Width (mm)'}</span>
            <input type="number" min={8} max={60} step={1} className={inp} value={cfg.widthMm} onChange={e => save({ widthMm: Number(e.target.value) || DEFAULTS.widthMm })} />
          </label>
          <label className="flex flex-col gap-1">
            <span>{he ? 'מרחק מהטקסט (מ״מ)' : 'Gap from the text (mm)'}</span>
            <input type="number" min={0} max={20} step={0.5} className={inp} value={cfg.gapMm} onChange={e => save({ gapMm: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span>{he ? 'יישור' : 'Alignment'}</span>
            <select className="px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm" value={cfg.align} onChange={e => save({ align: e.target.value as SideHeadingSettings['align'] })}>
              <option value="toward">{he ? 'צמוד לטקסט' : 'Toward the text'}</option>
              <option value="away">{he ? 'צמוד לקצה הדף' : 'Toward the page edge'}</option>
              <option value="center">{he ? 'ממורכז' : 'Centred'}</option>
            </select>
          </label>
          <span className="text-[var(--ui-text-muted)] text-xs pb-2">
            {he ? 'הרוחב מוגבל לשוליים החיצוניים. להרחבה, הגדילו את השוליים החיצוניים.' : 'The width is limited by the outer margin; widen the outer margin for more room.'}
          </span>
        </div>
      )}
    </div>
  );
};
