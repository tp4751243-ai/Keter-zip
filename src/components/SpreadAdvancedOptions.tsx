import React, { useEffect, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import type { CustomLayoutBox, CustomLayoutBoxRole, DesignAlignment, ProfessionalDesignSettings } from '../types/design-settings';
import { readSpec, type SpecCategoryId, type SpecItem, type SpecValue } from '../engine/book-spec';
import { BOOK_TYPE_LOCKED_SPEC_IDS, SETTINGS_TAB_SECTIONS } from '../engine/settings-tabs';
import {
  FOOTNOTES_STREAM_ID,
  linkBoxToStream,
  linkableStreams,
  setStreamStyle,
  streamChain,
  updateBox,
  type CustomSpreadLayout,
  type SpreadSide,
} from '../engine/custom-spread';
import { CUSTOM_LAYOUT_BOX_ROLE_LABELS_EN, CUSTOM_LAYOUT_BOX_ROLE_LABELS_HE } from '../engine/custom-layout-engine';
import { SpecControls } from './SpecControls';

/**
 * v0.10.43 — the studio's Advanced Options, under the canvas. It replaces
 * the sixteen locked steps of the old custom-sefer wizard: only what
 * applies is shown, grouped, and every change re-lays the preview at once
 * (no "confirm and continue"). A selected box scopes Typography to its
 * stream; with nothing selected, the page-level settings lead.
 */

const PAGE_IDS = new Set(['page.width', 'page.height', 'page.orientation', 'page.facing', 'page.orphans', 'page.widows']);
const isTalmudHead = (it: SpecItem) => it.id.startsWith('theader.') || it.id.startsWith('tnum.') || it.id === 'num.dafPrefix' || it.id === 'num.startDaf';

type GroupId = 'page' | 'typography' | 'header' | 'footnotes' | 'matter';

export const SpreadAdvancedOptions: React.FC<{
  spread: CustomSpreadLayout;
  onSpread: (next: CustomSpreadLayout) => void;
  settings: ProfessionalDesignSettings;
  onSpec: (id: string, v: SpecValue) => void;
  specError: string | null;
  selected: { side: SpreadSide; box: CustomLayoutBox } | null;
  fonts: string[];
  he: boolean;
  testId: string;
}> = ({ spread, onSpread, settings, onSpec, specError, selected, fonts, he, testId }) => {
  const [open, setOpen] = useState<Record<GroupId, boolean>>({ page: true, typography: false, header: false, footnotes: false, matter: false });
  const [showMatter, setShowMatter] = useState(false);
  // a selected box opens its typography; the page background opens the page
  useEffect(() => {
    setOpen(o => (selected ? { ...o, typography: true } : { ...o, page: true }));
  }, [selected?.box.id]);

  const read = (id: string) => readSpec(settings, id);
  const specBlock = (category: SpecCategoryId, filter?: (it: SpecItem) => boolean) => (
    <SpecControls
      category={category}
      itemFilter={filter}
      read={read}
      onChange={onSpec}
      fonts={fonts}
      liveOnly
      lockedIds={BOOK_TYPE_LOCKED_SPEC_IDS}
      searchable={false}
      testIdPrefix={`${testId}-spec`}
    />
  );
  const hasFootnotes =
    spread.rightPageBoxes.some(b => b.role === 'footnote') ||
    spread.leftPageBoxes.some(b => b.role === 'footnote') ||
    spread.boxStreams.some(s => s.extractedFootnotes.length > 0);

  const group = (id: GroupId, title: string, sub: string, body: React.ReactNode) => (
    <section className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)]" data-testid={`${testId}-group-${id}`}>
      <button
        type="button"
        onClick={() => setOpen(o => ({ ...o, [id]: !o[id] }))}
        aria-expanded={open[id]}
        data-testid={`${testId}-group-${id}-toggle`}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start"
      >
        <span className="min-w-0">
          <span className="block text-xs font-bold text-[var(--ui-text-primary)]">{title}</span>
          <span className="block text-[10.5px] text-[var(--ui-text-secondary)] truncate">{sub}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open[id] ? 'rotate-180' : ''}`} />
      </button>
      {open[id] && <div className="px-3 pb-3 pt-2 border-t border-[var(--ui-border)] space-y-3">{body}</div>}
    </section>
  );

  // ── Typography: the selected box's stream, or the whole book ────────────
  const box = selected?.box;
  const stream = box?.streamId ? spread.boxStreams.find(s => s.id === box.streamId) : undefined;
  const st = stream?.styleOverrides ?? {};
  const setStyle = (patch: Parameters<typeof setStreamStyle>[2]) => stream && onSpread(setStreamStyle(spread, stream.id, patch));
  const inputCls = 'w-full bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-1 text-xs text-[var(--ui-text-primary)]';
  const label = (t: string, el: React.ReactNode) => (
    <label className="block space-y-0.5">
      <span className="block text-[10.5px] font-semibold text-[var(--ui-text-secondary)]">{t}</span>
      {el}
    </label>
  );
  const chain = box?.streamId ? streamChain(spread, box.streamId) : [];
  const chainText = chain
    .map(c => `${stream?.name ?? ''} [${c.side === 'right' ? (he ? 'עמ׳ 1' : 'Page 1') : he ? 'עמ׳ 2' : 'Page 2'}]`)
    .join(' ➔ ');

  const boxTypography = box && selected ? (
    <div className="space-y-3" data-testid={`${testId}-box-typography`}>
      <div className="text-[11px] text-[var(--ui-text-secondary)]">
        {he ? 'התיבה הנבחרת: ' : 'Selected box: '}
        <span className="font-bold text-[var(--ui-text-primary)]">{stream?.name ?? box.labelHe ?? box.role}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {label(he ? 'סוג התיבה' : 'Box kind', (
          <select
            className={inputCls}
            value={box.role}
            data-testid={`${testId}-box-role`}
            onChange={e => {
              const role = e.target.value as CustomLayoutBoxRole;
              const { tier: _drop, ...rest } = box;
              const streamId = role === 'footnote' ? FOOTNOTES_STREAM_ID : role === 'header' ? undefined : box.streamId === FOOTNOTES_STREAM_ID ? undefined : box.streamId;
              const next = updateBox(spread, selected.side, { ...rest, role, streamId });
              // a box that now flows text and has no stream gets its own
              onSpread(role !== 'footnote' && role !== 'header' && !streamId ? linkBoxToStream(next, selected.side, box.id, 'new') : next);
            }}
          >
            {(Object.keys(CUSTOM_LAYOUT_BOX_ROLE_LABELS_HE) as CustomLayoutBoxRole[]).map(r => (
              <option key={r} value={r}>{he ? CUSTOM_LAYOUT_BOX_ROLE_LABELS_HE[r] : CUSTOM_LAYOUT_BOX_ROLE_LABELS_EN[r]}</option>
            ))}
          </select>
        ))}
        {box.role !== 'footnote' && box.role !== 'header' && label(he ? 'זרם הטקסט' : 'Text stream', (
          <select
            className={inputCls}
            value={box.streamId ?? 'new'}
            data-testid={`${testId}-box-stream`}
            onChange={e => onSpread(linkBoxToStream(spread, selected.side, box.id, e.target.value))}
          >
            {linkableStreams(spread).map(s => (
              <option key={s.id} value={s.id}>
                {s.id === box.streamId ? s.name : (he ? `המשך של: ${s.name}` : `Continue: ${s.name}`)}
              </option>
            ))}
            <option value="new">{he ? '+ זרם עצמאי חדש' : '+ New independent stream'}</option>
          </select>
        ))}
      </div>
      {chain.length > 1 && (
        <p className="text-[10.5px] text-[var(--ui-text-secondary)]" data-testid={`${testId}-stream-chain`}>
          {he ? 'הטקסט זורם: ' : 'The text flows: '}{chainText}
        </p>
      )}
      {stream && box.role !== 'header' && (
        <div className="grid grid-cols-2 gap-2">
          {label(he ? 'גופן' : 'Font', (
            <select className={inputCls} value={st.fontFamily ?? ''} data-testid={`${testId}-box-font`} onChange={e => setStyle({ fontFamily: e.target.value || undefined })}>
              <option value="">{he ? 'כגופן הספר' : 'As the book'}</option>
              {fonts.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          ))}
          {label(he ? 'גודל (נק׳)' : 'Size (pt)', (
            <input type="number" min={6} max={72} step={0.5} className={inputCls} value={st.fontSizePt ?? ''} placeholder={he ? 'אוטומטי' : 'Auto'} data-testid={`${testId}-box-size`}
              onChange={e => setStyle({ fontSizePt: e.target.value === '' ? undefined : Math.max(6, Math.min(72, Number(e.target.value))) })} />
          ))}
          {label(he ? 'מרווח שורות (×)' : 'Line spacing (×)', (
            <input type="number" min={1} max={2.2} step={0.05} className={inputCls} value={st.lineHeightRatio ?? ''} placeholder={he ? 'אוטומטי' : 'Auto'} data-testid={`${testId}-box-leading`}
              onChange={e => setStyle({ lineHeightRatio: e.target.value === '' ? undefined : Math.max(1, Math.min(2.2, Number(e.target.value))) })} />
          ))}
          {label(he ? 'יישור' : 'Alignment', (
            <select className={inputCls} value={st.alignment ?? ''} data-testid={`${testId}-box-align`} onChange={e => setStyle({ alignment: (e.target.value || undefined) as DesignAlignment | undefined })}>
              <option value="">{he ? 'אוטומטי (מיושר)' : 'Auto (justified)'}</option>
              <option value="justify">{he ? 'מיושר לשני הצדדים' : 'Justified'}</option>
              <option value="right">{he ? 'לימין' : 'Right'}</option>
              <option value="center">{he ? 'למרכז' : 'Centre'}</option>
              <option value="left">{he ? 'לשמאל' : 'Left'}</option>
            </select>
          ))}
        </div>
      )}
      <p className="text-[10px] text-[var(--ui-text-muted)]">
        {he ? 'לחיצה על רקע העמוד מציגה את הגדרות הספר כולו.' : 'Click the page background for the whole book\'s settings.'}
      </p>
    </div>
  ) : null;

  const globalTypography = (
    <div className="space-y-3">
      {[...SETTINGS_TAB_SECTIONS.typography, ...SETTINGS_TAB_SECTIONS.paragraph].map(sec => (
        <div key={`${sec.category}-${sec.he ?? ''}`} className="space-y-1.5">
          <div className="text-[11px] font-bold text-[var(--ui-text-primary)]">{he ? sec.he ?? '' : sec.en ?? ''}</div>
          {specBlock(sec.category, sec.filter)}
        </div>
      ))}
    </div>
  );

  const typography = group(
    'typography',
    he ? 'טיפוגרפיה ופסקה' : 'Typography & Paragraph',
    box ? (he ? `לתיבה: ${stream?.name ?? box.labelHe ?? ''}` : `For the box: ${stream?.name ?? box.labelEn ?? ''}`) : he ? 'לכל הספר — בחרו תיבה כדי לעצב רק אותה' : 'For the whole book — select a box to style just it',
    boxTypography ?? globalTypography
  );

  const page = group(
    'page',
    he ? 'עמוד ושוליים' : 'Page & Margins',
    he ? 'גודל הדף, שוליים, שולי הכריכה, מרווח הגלישה' : 'Page size, margins, spine gutter, Rav-Text gutter',
    <div className="space-y-3">
      {specBlock('page_layout', it => PAGE_IDS.has(it.id))}
      {specBlock('margins', it => it.id.startsWith('margin.'))}
      <div className="rounded-md border border-[var(--ui-border)] p-2 space-y-1.5" data-testid={`${testId}-ravtext`}>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ui-text-primary)]">
          <input
            type="checkbox"
            checked={spread.ravTextConfig.enabled}
            data-testid={`${testId}-ravtext-enabled`}
            onChange={e => onSpread({ ...spread, ravTextConfig: { ...spread.ravTextConfig, enabled: e.target.checked } })}
          />
          {he ? 'גלישת רב-טקסט: טקסט ארוך מתרחב מתחת לטקסט קצר' : 'Rav-Text wrap: a longer stream widens under a shorter one'}
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[var(--ui-text-secondary)]">
          {he ? 'מרווח הגלישה (נק׳)' : 'Rav-Text gutter (pt)'}
          <input
            type="number"
            min={0}
            max={72}
            step={1}
            value={spread.ravTextConfig.gutterPt}
            disabled={!spread.ravTextConfig.enabled}
            data-testid={`${testId}-ravtext-gutter`}
            onChange={e => onSpread({ ...spread, ravTextConfig: { ...spread.ravTextConfig, gutterPt: Math.max(0, Math.min(72, Number(e.target.value) || 0)) } })}
            className="w-20 bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-0.5 text-xs disabled:opacity-50"
          />
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[var(--ui-text-secondary)]">
          {he ? 'רשת הצמדה (נק׳, 0 = כבויה)' : 'Snap grid (pt, 0 = off)'}
          <input
            type="number"
            min={0}
            max={36}
            step={1}
            value={spread.gridSizePt}
            data-testid={`${testId}-grid`}
            onChange={e => onSpread({ ...spread, gridSizePt: Math.max(0, Math.min(36, Number(e.target.value) || 0)) })}
            className="w-20 bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-2 py-0.5 text-xs"
          />
        </label>
      </div>
    </div>
  );

  const header = group(
    'header',
    he ? 'כותרת עליונה, תחתונה ומספור עמודים' : 'Header, Footer & Page Numbering',
    he ? 'כותרת רצה, שורת תחתית, מספרי הדפים' : 'Running head, footer line, folios',
    <div className="space-y-3">
      {specBlock('header', it => !isTalmudHead(it))}
      {specBlock('footer')}
      {specBlock('page_numbering', it => !isTalmudHead(it))}
    </div>
  );

  const footnotes = hasFootnotes
    ? group('footnotes', he ? 'הערות שוליים' : 'Footnotes', he ? 'גודל, קו מפריד, מקום' : 'Size, separator, placement', specBlock('footnotes'))
    : null;

  const matter = showMatter
    ? group(
        'matter',
        he ? 'שער, הקדמות וסוף הספר' : 'Front & Back Matter',
        he ? 'שער, שער פנימי, הקדמה, הסכמות, תודות' : 'Title page, inner title, hakdama, haskamot, credits',
        <div className="space-y-3">
          {(['title_page', 'inner_title_page', 'hakdama', 'haskama', 'back_credits'] as SpecCategoryId[]).map(c => (
            <div key={c}>{specBlock(c)}</div>
          ))}
        </div>
      )
    : null;

  return (
    <div className="space-y-2" data-testid={testId}>
      <div className="text-xs font-bold text-[var(--ui-text-primary)]">{he ? 'אפשרויות מתקדמות' : 'Advanced Options'}</div>
      {box ? (
        <>{typography}{page}</>
      ) : (
        <>{page}{typography}</>
      )}
      {header}
      {footnotes}
      {matter}
      {!showMatter && (
        <button
          type="button"
          onClick={() => { setShowMatter(true); setOpen(o => ({ ...o, matter: true })); }}
          data-testid={`${testId}-add-sections`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-dashed border-[var(--ui-border)] text-[11px] text-[var(--ui-accent)] hover:bg-[var(--ui-surface-hover)]"
        >
          <Plus className="w-3 h-3" />
          {he ? 'הוסף חלקי ספר (שער, הקדמה, הסכמות…)' : 'Add Book Sections (title page, hakdama, haskamot…)'}
        </button>
      )}
      {specError && <p className="text-[11px] text-red-600" dir="auto" data-testid={`${testId}-error`}>{specError}</p>}
    </div>
  );
};
