import React, { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import { specItemsIn, type SpecCategoryId, type SpecItem, type SpecValue } from '../engine/book-spec';
import { useLanguage } from '../i18n/LanguageContext';
import { specExplanation } from '../engine/book-spec-explain';

/**
 * v0.10.39 — the controls for one category of the book specification
 * (engine/book-spec.ts), shared by the custom-sefer setup and the editor.
 * Settings are grouped by the user's sheet categories; a setting no engine
 * reads yet says so (it is saved with the book and travels as a string).
 */
const UNIT_HE: Record<string, string> = { mm: 'מ״מ', pt: 'נק׳', '%': '%', 'em/1000': '‰ em', lines: 'שורות', pages: 'עמודים', words: 'מילים', dpi: 'DPI' };

export const SpecControls: React.FC<{
  category: SpecCategoryId;
  read: (id: string) => SpecValue | undefined;
  onChange: (id: string, value: SpecValue) => void;
  fonts?: string[];
  /** Show only settings the engines already read. */
  liveOnly?: boolean;
  testIdPrefix?: string;
  /** The setting being looked at or changed (drives the live preview). */
  onFocusItem?: (id: string) => void;
  focusId?: string;
}> = ({ category, read, onChange: onChangeRaw, fonts = [], liveOnly = false, testIdPrefix = 'spec', onFocusItem, focusId }) => {
  const onChange = (id: string, v: SpecValue) => { onFocusItem?.(id); onChangeRaw(id, v); };
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const [query, setQuery] = useState('');
  const items = useMemo(() => specItemsIn(category).filter(i => !liveOnly || i.status !== 'planned'), [category, liveOnly]);
  const shown = items.filter(i => !query.trim() || `${i.he} ${i.en} ${i.id}`.toLowerCase().includes(query.trim().toLowerCase()));
  const groups = new Map<string, SpecItem[]>();
  for (const i of shown) {
    const g = 'sheetCategory' in i.source ? i.source.sheetCategory : he ? 'הגדרות כתר' : 'Keter settings';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(i);
  }
  const input = 'w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-1 text-xs text-[var(--ui-text-primary)]';

  const control = (it: SpecItem) => {
    const v = read(it.id);
    const tid = `${testIdPrefix}-${it.id}`;
    switch (it.type) {
      case 'boolean':
        return <input type="checkbox" data-testid={tid} checked={v === true} onChange={e => onChange(it.id, e.target.checked)} className="accent-[var(--ui-accent)]" />;
      case 'number':
        return (
          <span className="flex items-center gap-1">
            <input type="number" step="any" data-testid={tid} value={v === undefined ? '' : String(v)} onChange={e => e.target.value !== '' && onChange(it.id, Number(e.target.value))} className={`${input} w-24`} />
            {it.unit && <span className="text-[10px] text-[var(--ui-text-muted)] shrink-0">{he ? UNIT_HE[it.unit] ?? it.unit : it.unit}</span>}
          </span>
        );
      case 'choice':
        return (
          <select data-testid={tid} value={v === undefined ? '' : String(v)} onChange={e => onChange(it.id, e.target.value)} className={input}>
            {v === undefined && <option value="">—</option>}
            {it.choices!.map(c => <option key={c.value} value={c.value}>{he ? c.he : c.en}</option>)}
          </select>
        );
      case 'font':
        return (
          <select data-testid={tid} value={v === undefined ? '' : String(v)} onChange={e => onChange(it.id, e.target.value)} className={input}>
            <option value="">—</option>
            {[...new Set([...(v ? [String(v)] : []), ...fonts])].map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        );
      case 'color':
        return <input type="color" data-testid={tid} value={typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '#121214'} onChange={e => onChange(it.id, e.target.value)} />;
      default:
        return <input type="text" data-testid={tid} defaultValue={v === undefined ? '' : String(v)} onBlur={e => e.target.value !== String(v ?? '') && onChange(it.id, e.target.value)} className={input} />;
    }
  };

  return (
    <div className="space-y-3 text-xs" data-testid={`${testIdPrefix}-category-${category}`}>
      {items.length > 8 && (
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={he ? 'חיפוש הגדרה…' : 'Find a setting…'} className={input} />
      )}
      {[...groups].map(([g, list]) => (
        <div key={g} className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ui-text-muted)]">{g}</div>
          {list.map(it => (
            <div
              key={it.id}
              data-testid={`${testIdPrefix}-row-${it.id}`}
              onMouseEnter={() => onFocusItem?.(it.id)}
              onFocusCapture={() => onFocusItem?.(it.id)}
              className={`grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start gap-2 py-1 px-1 rounded ${focusId === it.id ? 'bg-amber-50 ring-1 ring-amber-300' : ''}`}
              title={`${it.id}(${read(it.id) ?? '…'})`}
            >
              <label className="min-w-0 leading-tight">
                <span className="text-[var(--ui-text-primary)] font-medium">{he ? it.he : it.en}</span>
                {it.important && <Star className="inline w-3 h-3 ms-1 text-amber-500 fill-amber-400" aria-label={he ? 'חשוב מאוד' : 'very important'} />}
                <span className="block text-[10.5px] leading-snug text-[var(--ui-text-secondary)] mt-0.5" data-testid={`${testIdPrefix}-explain-${it.id}`}>{specExplanation(it.id, he ? 'he' : 'en')}</span>
                {it.status === 'planned' && (
                  <span className="block text-[9px] text-[var(--ui-text-muted)]">{he ? 'נשמר עם הספר · עוד לא משפיע על העימוד' : 'saved with the book · not used in the layout yet'}</span>
                )}
                {it.status === 'builtin' && (
                  <span className="block text-[9px] text-[var(--ui-text-muted)]">{he ? 'כך המנוע עושה תמיד' : 'the engine always does this'}</span>
                )}
              </label>
              <div className="min-w-0">{control(it)}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
