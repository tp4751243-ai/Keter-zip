/**
 * v0.10.94 — the user's notes on 0.10.92, item 1: "I love the title pages
 * now — add an ornaments library made exactly the same way." The program's
 * ornaments as a gallery of drawings, in groups (as the title-page designs
 * are): pick one, then where it goes — with every heading of a kind (above,
 * below, on both sides, or at the end of each chapter), or between the text
 * and the notes. What is in use is marked.
 */
import React, { useMemo, useState } from 'react';
import type { HeadingOrnamentRule, ProfessionalDesignSettings } from '../types/design-settings';
import { BUILTIN_ORNAMENTS, OrnamentLibraryEngine } from '../engine/ornament-library';
import { FOOTNOTE_SEPARATOR_ORNAMENTS, type FootnoteSeparatorOrnament } from '../engine/footnote-separator';
import { ornamentColorOf } from '../engine/color-schemes';
import { ORN_LABEL } from './HeadingOrnamentsPanel';

type GroupId = 'heads' | 'dividers' | 'ends' | 'notes';
const GROUPS: Array<{ id: GroupId; he: string; en: string }> = [
  { id: 'heads', he: 'פתיחות וכותרות', en: 'Openings and headings' },
  { id: 'dividers', he: 'מפרידים', en: 'Dividers' },
  { id: 'ends', he: 'סיומים', en: 'Endings' },
  { id: 'notes', he: 'בין הטקסט להערות', en: 'Between text and notes' },
];
const GROUP_OF: Record<string, GroupId> = {
  'orn-vilna-crown': 'heads',
  'orn-siman-scroll': 'heads',
  'orn-header-bar': 'heads',
  'orn-sugya-diamond': 'dividers',
  'orn-tp-leaf-divider': 'dividers',
  'orn-tp-ring-divider': 'dividers',
  'orn-tp-pearl-curl': 'dividers',
  'orn-tp-knot-curl': 'dividers',
  'orn-hadran-finial': 'ends',
};
const HEAD_ROLES: Array<{ role: string; he: string; en: string }> = [
  { role: 'chapter', he: 'פרק', en: 'Chapter' },
  { role: 'heading', he: 'כותרת', en: 'Heading' },
  { role: 'subheading', he: 'כותרת משנית', en: 'Subheading' },
  { role: 'siman', he: 'סימן', en: 'Siman' },
];
const PLACES: Array<{ v: HeadingOrnamentRule['position']; he: string; en: string }> = [
  { v: 'above', he: 'מעל', en: 'Above' },
  { v: 'below', he: 'מתחת', en: 'Below' },
  { v: 'sides', he: 'משני הצדדים', en: 'Both sides' },
  { v: 'chapter_end', he: 'בסוף כל פרק', en: 'At each chapter end' },
];

const thumbCache = new Map<string, string>();
function ornamentThumb(id: string, color: string): string | null {
  const key = `${id}|${color}`;
  const hit = thumbCache.get(key);
  if (hit) return hit;
  const asset = BUILTIN_ORNAMENTS.find(o => o.id === id);
  if (!asset || typeof document === 'undefined') return null;
  try {
    const W = 220;
    const H = 90;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const ratio = asset.heightPt / Math.max(1, asset.widthPt);
    const w = W - 24;
    const h = Math.min(H - 20, w * ratio * 1.6);
    OrnamentLibraryEngine.drawOrnamentOnCanvas(ctx, { asset, x: 12, y: (H - h) / 2, width: w, height: h, color }, 0);
    const url = c.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export const OrnamentGallery: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  he: boolean;
}> = ({ designSettings, onApply, he }) => {
  const [group, setGroup] = useState<GroupId>('heads');
  const [picked, setPicked] = useState<string | null>(null);
  const [role, setRole] = useState('chapter');
  const rules = designSettings.headingOrnaments ?? [];
  const color = ornamentColorOf(undefined, designSettings);
  const inUse = useMemo(() => new Set(rules.map(r => r.ornamentId)), [rules]);
  const sep = designSettings.footnotes?.separatorOrnament ?? 'line';
  const ornaments = BUILTIN_ORNAMENTS.filter(o => GROUP_OF[o.id] === group);
  const label = (id: string) => (ORN_LABEL[id] ?? [id, id])[he ? 0 : 1];

  const place = (position: HeadingOrnamentRule['position']) => {
    if (!picked) return;
    // one ornament per heading kind and place: a new pick replaces the old
    const kept = rules.filter(r => !(r.role === role && r.position === position));
    onApply({ ...designSettings, headingOrnaments: [...kept, { role, position, ornamentId: picked }] }, he ? `עיטור: ${label(picked)}` : `Ornament: ${label(picked)}`);
    setPicked(null);
  };
  const setSeparator = (id: FootnoteSeparatorOrnament) =>
    onApply({ ...designSettings, footnotes: { ...designSettings.footnotes, separatorOrnament: id } }, he ? 'העיטור מעל ההערות' : 'Ornament above the notes');

  const tile = 'relative rounded-lg border p-1 transition-colors bg-white';
  return (
    <div data-testid="ornament-gallery" className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {GROUPS.map(g => (
          <button
            key={g.id}
            type="button"
            role="tab"
            aria-selected={group === g.id}
            data-testid={`ornament-group-${g.id}`}
            onClick={() => { setGroup(g.id); setPicked(null); }}
            className={`px-2.5 py-1 rounded-full border text-xs ${group === g.id ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)] text-[var(--ui-accent)] font-semibold' : 'border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]'}`}
          >
            {he ? g.he : g.en}{' '}
            <span className="opacity-60">({g.id === 'notes' ? FOOTNOTE_SEPARATOR_ORNAMENTS.length - 1 : BUILTIN_ORNAMENTS.filter(o => GROUP_OF[o.id] === g.id).length})</span>
          </button>
        ))}
      </div>

      {group === 'notes' ? (
        <div className="grid gap-2 grid-cols-3 sm:grid-cols-5">
          {FOOTNOTE_SEPARATOR_ORNAMENTS.filter(o => o.id !== 'none').map(o => (
            <button
              key={o.id}
              type="button"
              aria-pressed={sep === o.id}
              data-testid={`ornament-sep-${o.id}`}
              onClick={() => setSeparator(o.id)}
              title={he ? o.he : o.en}
              className={`${tile} ${sep === o.id ? 'border-[var(--ui-accent)] ring-2 ring-[var(--ui-accent)]/40' : 'border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]'}`}
            >
              <svg viewBox="0 0 100 16" className="block w-full h-10" style={{ color }} dangerouslySetInnerHTML={{ __html: o.previewSvg }} />
              <span className="block text-[10.5px] text-[var(--ui-text-secondary)] truncate">{he ? o.he : o.en}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
          {ornaments.map(o => {
            const src = ornamentThumb(o.id, color);
            const on = picked === o.id;
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                data-testid={`ornament-${o.id}`}
                onClick={() => setPicked(on ? null : o.id)}
                title={label(o.id)}
                className={`${tile} ${on ? 'border-[var(--ui-accent)] ring-2 ring-[var(--ui-accent)]/40' : 'border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]'}`}
              >
                {src ? <img src={src} alt="" draggable={false} className="block w-full" style={{ aspectRatio: '220 / 90' }} /> : <div style={{ aspectRatio: '220 / 90' }} />}
                <span className="block text-[10.5px] text-[var(--ui-text-secondary)] truncate">{label(o.id)}</span>
                {inUse.has(o.id) && (
                  <span className="absolute top-1 start-1 rounded bg-[var(--ui-accent)] px-1 text-[9px] font-bold text-white">{he ? 'בשימוש' : 'In use'}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {picked && group !== 'notes' && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--ui-border)] p-2 text-sm" data-testid="ornament-place">
          <span className="font-semibold">{he ? 'איפה?' : 'Where?'}</span>
          <select className="px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface)]" value={role} onChange={e => setRole(e.target.value)} data-testid="ornament-place-role">
            {HEAD_ROLES.map(r => <option key={r.role} value={r.role}>{he ? `עם כל ${r.he}` : `With every ${r.en.toLowerCase()}`}</option>)}
          </select>
          {PLACES.map(p => (
            <button key={p.v} type="button" data-testid={`ornament-place-${p.v}`} onClick={() => place(p.v)} className="px-2.5 py-1 rounded-md bg-[var(--ui-accent)] text-white text-xs font-bold hover:opacity-90">
              {he ? p.he : p.en}
            </button>
          ))}
        </div>
      )}
      <p className="text-[11px] text-[var(--ui-text-muted)]">
        {he ? 'העיטורים שבחרתם מופיעים למטה ב"עיטורים לכותרות", ושם אפשר לשנות גובה, מרחק וצבע.' : 'The ornaments you pick are listed below under "Ornaments with headings", where height, distance and colour can be changed.'}
      </p>
    </div>
  );
};
