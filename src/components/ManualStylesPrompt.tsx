/**
 * v0.10.94 — the user's notes on 0.10.92, item 6: new paragraph and
 * character styles.
 *
 *  - ManualStylesPrompt: after a Word import, the paragraphs formatted by
 *    hand (no Word style on them) are shown by look, and the user is asked
 *    whether to make a style for each look (and whether they are headings).
 *  - NewStyleDialog: a new style, from the selected paragraph or from a
 *    book style.
 *  - CustomStylesPanel: the book's own styles in the book settings, to
 *    change (every paragraph that carries the style follows) or delete.
 */
import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { ContentRole } from '../types/typesetter';
import type { CharacterStyleSettings, CustomStyleDefinition, ProfessionalDesignSettings } from '../types/design-settings';
import type { ManualFormattingGroup } from '../engine/custom-styles';
import { customStylesOf, deleteCustomStyle, unitsWithCustomStyle, updateCustomStyle } from '../engine/custom-styles';
import { useLanguage } from '../i18n/LanguageContext';

const overlay = 'fixed inset-0 z-[80] flex items-center justify-center bg-black/30';
const card = 'w-[min(560px,94vw)] max-h-[86vh] overflow-y-auto rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface,#fff)] p-4 shadow-2xl text-[var(--ui-text-primary)]';
const btn = 'rounded-lg px-3 py-1.5 text-sm font-bold';
const input = 'rounded-md border border-[var(--ui-border)] bg-[var(--ui-input-bg,#fff)] px-2 py-1 text-sm';

export const ManualStylesPrompt: React.FC<{
  groups: ManualFormattingGroup[];
  onAccept: (group: ManualFormattingGroup, name: string, asHeading: boolean) => void;
  onClose: () => void;
}> = ({ groups, onAccept, onClose }) => {
  const { t, lang, dir } = useLanguage();
  const [left, setLeft] = useState(groups);
  const [names, setNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map((g, i) => [g.key, `${t('סגנון')} ${i + 1} — ${lang === 'en' ? g.labelEn : g.labelHe}`])),
  );
  const [heads, setHeads] = useState<Record<string, boolean>>(() => Object.fromEntries(groups.map(g => [g.key, g.looksLikeHeading])));
  const done = (key: string) => {
    const next = left.filter(g => g.key !== key);
    setLeft(next);
    if (!next.length) onClose();
  };
  return (
    <div className={overlay} dir={dir} data-testid="manual-styles-prompt">
      <div className={card}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-bold">{t('נמצא טקסט שעוצב ידנית בוורד')}</h2>
          <button type="button" onClick={onClose} aria-label={t('סגירה')} className="rounded p-1 hover:bg-[var(--ui-surface-hover)]"><X className="h-4 w-4" /></button>
        </div>
        <p className="mb-3 text-sm text-[var(--ui-text-secondary)]">
          {t('בקובץ יש פסקאות בלי סגנון של וורד שעוצבו ביד. ליצור לכל עיצוב כזה סגנון חדש? כל הפסקאות שעוצבו כך יקבלו אותו, ושינוי בסגנון ישנה את כולן.')}
        </p>
        {left.map(g => (
          <div key={g.key} className="mb-3 rounded-xl border border-[var(--ui-border)] p-3" data-testid="manual-style-group">
            <div className="text-sm font-bold">
              {lang === 'en' ? g.labelEn : g.labelHe} · {g.unitIds.length} {t('פסקאות')}
            </div>
            <div className="my-1 truncate text-sm text-[var(--ui-text-secondary)]" dir="auto" style={{ fontWeight: g.character.isBold ? 700 : 400, fontStyle: g.character.isItalic ? 'italic' : 'normal' }}>
              “{g.sample}”
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <span className="shrink-0">{t('שם הסגנון')}</span>
              <input className={`${input} min-w-0 flex-1`} value={names[g.key] ?? ''} onChange={e => setNames(n => ({ ...n, [g.key]: e.target.value }))} data-testid="manual-style-name" />
            </label>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!heads[g.key]} onChange={e => setHeads(h => ({ ...h, [g.key]: e.target.checked }))} data-testid="manual-style-heading" />
              {t('אלה כותרות (יופיעו בתוכן העניינים)')}
            </label>
            <div className="mt-2 flex gap-2">
              <button type="button" className={`${btn} bg-[var(--ui-accent)] text-white`} data-testid="manual-style-accept" onClick={() => { onAccept(g, names[g.key] ?? g.labelHe, !!heads[g.key]); done(g.key); }}>
                {t('צור סגנון')}
              </button>
              <button type="button" className={`${btn} border border-[var(--ui-border)]`} data-testid="manual-style-skip" onClick={() => done(g.key)}>
                {t('לא, תודה')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export interface NewStyleDraft {
  name: string;
  kind: 'paragraph' | 'character';
  character: Partial<CharacterStyleSettings>;
}

export const NewStyleDialog: React.FC<{
  base: { fontSizePt: number; isBold: boolean; isItalic: boolean; fontFamily: string };
  fonts: string[];
  onSave: (d: NewStyleDraft) => void;
  onClose: () => void;
}> = ({ base, fonts, onSave, onClose }) => {
  const { t, dir } = useLanguage();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'paragraph' | 'character'>('paragraph');
  const [size, setSize] = useState(base.fontSizePt);
  const [bold, setBold] = useState(base.isBold);
  const [italic, setItalic] = useState(base.isItalic);
  const [font, setFont] = useState(base.fontFamily);
  return (
    <div className={overlay} dir={dir} data-testid="new-style-dialog" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={card}>
        <h2 className="mb-3 text-base font-bold">{t('סגנון חדש')}</h2>
        <div className="grid gap-2 text-sm">
          <label className="flex items-center gap-2"><span className="w-24 shrink-0">{t('שם הסגנון')}</span><input autoFocus className={`${input} flex-1`} value={name} onChange={e => setName(e.target.value)} data-testid="new-style-name" /></label>
          <div className="flex items-center gap-2">
            <span className="w-24 shrink-0">{t('סוג')}</span>
            <label className="flex items-center gap-1"><input type="radio" checked={kind === 'paragraph'} onChange={() => setKind('paragraph')} />{t('סגנון פסקה')}</label>
            <label className="flex items-center gap-1"><input type="radio" checked={kind === 'character'} onChange={() => setKind('character')} />{t('סגנון תו')}</label>
          </div>
          <label className="flex items-center gap-2"><span className="w-24 shrink-0">{t('גופן')}</span>
            <select className={`${input} flex-1`} value={font} onChange={e => setFont(e.target.value)}>
              {[...new Set([base.fontFamily, ...fonts])].map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><span className="w-24 shrink-0">{t('גודל (נק׳)')}</span><input type="number" min={5} max={72} step={0.5} className={`${input} w-24`} value={size} onChange={e => setSize(Number(e.target.value) || base.fontSizePt)} data-testid="new-style-size" /></label>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-1"><input type="checkbox" checked={bold} onChange={e => setBold(e.target.checked)} data-testid="new-style-bold" />{t('מודגש')}</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={italic} onChange={e => setItalic(e.target.checked)} />{t('נטוי')}</label>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className={`${btn} bg-[var(--ui-accent)] text-white disabled:opacity-40`}
            disabled={!name.trim()}
            data-testid="new-style-save"
            onClick={() => onSave({ name: name.trim(), kind, character: { fontSizePt: size, isBold: bold, isItalic: italic, fontFamily: font } })}
          >
            {t('צור והחל על הפסקה')}
          </button>
          <button type="button" className={`${btn} border border-[var(--ui-border)]`} onClick={onClose}>{t('ביטול')}</button>
        </div>
      </div>
    </div>
  );
};

/** the book's own styles, in the book settings' styles area */
export const CustomStylesPanel: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  roleName: (r: ContentRole) => string;
}> = ({ designSettings, onApply, roleName }) => {
  const { t } = useLanguage();
  const list = customStylesOf(designSettings);
  const set = (s: CustomStyleDefinition, character: Partial<CharacterStyleSettings>) =>
    onApply(updateCustomStyle(designSettings, s.id, { character }), `${t('עדכון סגנון')}: ${s.name}`);
  return (
    <div className="rounded-2xl border border-[var(--ui-border)] p-3" data-testid="custom-styles-panel">
      <div className="mb-1 text-sm font-bold">{t('הסגנונות שיצרתם')}</div>
      {!list.length && (
        <p className="text-xs text-[var(--ui-text-muted)]">
          {t('עדיין אין. כדי ליצור סגנון: לחיצה ימנית על פסקה בעמוד ← "סגנון חדש מהפסקה הזו…". בייבוא מוורד התוכנה גם שואלת על טקסט שעוצב ידנית.')}
        </p>
      )}
      {list.map(s => (
        <div key={s.id} className="mb-2 rounded-lg border border-[var(--ui-border)] p-2 text-sm" data-testid="custom-style-row">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold" style={{ fontWeight: s.character.isBold ? 800 : 600, fontStyle: s.character.isItalic ? 'italic' : 'normal', fontFamily: s.character.fontFamily ? `"${s.character.fontFamily}", serif` : undefined }}>{s.name}</span>
            <button type="button" title={t('מחיקת הסגנון')} className="rounded p-1 hover:bg-[var(--ui-surface-hover)]" onClick={() => onApply(deleteCustomStyle(designSettings, s.id), `${t('מחיקת סגנון')}: ${s.name}`)}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="text-[11px] text-[var(--ui-text-muted)]">
            {s.kind === 'paragraph' ? t('סגנון פסקה') : t('סגנון תו')} · {t('מבוסס על')} {roleName(s.basedOn)} · {unitsWithCustomStyle(designSettings, s.id).length} {t('פסקאות')}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1">{t('גודל')}
              <input type="number" min={5} max={72} step={0.5} className={`${input} w-16`} defaultValue={s.character.fontSizePt ?? ''} placeholder="—"
                onBlur={e => { const v = Number(e.target.value); if (v > 0 && v !== s.character.fontSizePt) set(s, { fontSizePt: v }); }} />
            </label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!s.character.isBold} onChange={e => set(s, { isBold: e.target.checked, fontWeight: e.target.checked ? 700 : 400 })} />{t('מודגש')}</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!s.character.isItalic} onChange={e => set(s, { isItalic: e.target.checked, fontStyle: e.target.checked ? 'italic' : 'normal' })} />{t('נטוי')}</label>
          </div>
        </div>
      ))}
      <div className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ui-text-muted)]"><Plus className="h-3 w-3" />{t('סגנון חדש: לחיצה ימנית על פסקה בעמוד')}</div>
    </div>
  );
};
