import React from 'react';
import type { SpecValue } from '../engine/book-spec';
import type { SettingsAreaId } from '../engine/settings-areas';

/**
 * v0.10.48 — "quick start" cards at the top of a topic of the book-design
 * screen (ideas from the user's second sample, "Keter Typesetter"): the few
 * settings a beginner changes first, as visual controls — page-size presets,
 * a column switch, the four margins in one box, the letters that may stretch,
 * how the Divine Name is written, page numbering. Each control writes the
 * SAME book-specification ids as the full list below it (page.width,
 * margin.inside, just.stretchLetters …), so nothing here is a second setting.
 */

export interface PageSizePreset { id: string; he: string; en: string; subHe: string; subEn: string; width: number; height: number }

/** Common sefer trim sizes (mm). */
export const PAGE_SIZE_PRESETS: ReadonlyArray<PageSizePreset> = Object.freeze([
  { id: '170x240', he: '17×24 ס״מ', en: '17×24 cm', subHe: 'ספר קודש רגיל', subEn: 'Standard sefer', width: 170, height: 240 },
  { id: '160x230', he: '16×23 ס״מ', en: '16×23 cm', subHe: 'ספר קטן־בינוני', subEn: 'Smaller sefer', width: 160, height: 230 },
  { id: '210x297', he: 'A4', en: 'A4', subHe: 'ש״ס גדול · 21×29.7', subEn: 'Large Shas · 21×29.7', width: 210, height: 297 },
  { id: '135x210', he: '13.5×21 ס״מ', en: '13.5×21 cm', subHe: 'כיס / סידור', subEn: 'Pocket / siddur', width: 135, height: 210 },
]);

/** Letters that Hebrew typesetting traditionally stretches to fill a line. */
export const STRETCH_LETTERS: ReadonlyArray<string> = Object.freeze(['א', 'ה', 'ל', 'ם', 'ת', 'ד', 'ר', 'כ']);

/** Areas that have a quick card. */
export const QUICK_AREAS: ReadonlySet<SettingsAreaId> = new Set<SettingsAreaId>(['page', 'para', 'niq', 'head', 'notes', 'streams', 'export']);

export const BookDesignQuick: React.FC<{
  area: SettingsAreaId;
  read: (id: string) => SpecValue | undefined;
  /** Writes several settings as one change (page width + height together). */
  apply: (values: Record<string, SpecValue>, label: string) => void;
  he: boolean;
}> = ({ area, read, apply, he }) => {
  if (!QUICK_AREAS.has(area)) return null;
  const seg = (on: boolean) =>
    `px-3 py-1.5 rounded-lg border text-sm transition-colors ${on
      ? 'bg-[var(--ui-accent)] border-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold'
      : 'bg-[var(--ui-surface)] border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-hover)]'}`;
  const label = 'text-sm font-semibold text-[var(--ui-text-primary)] mb-1.5';
  const num = (id: string, caption: string) => (
    <label className="flex flex-col items-center gap-1 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] p-2">
      <span className="text-[11px] text-[var(--ui-text-secondary)]">{caption}</span>
      <input
        type="number"
        min={0}
        step="any"
        data-testid={`book-design-quick-${id}`}
        value={read(id) === undefined ? '' : String(read(id))}
        onChange={e => e.target.value !== '' && apply({ [id]: Number(e.target.value) }, `${id}(${e.target.value})`)}
        className="w-full text-center font-bold bg-transparent outline-none text-sm"
      />
    </label>
  );

  let body: React.ReactNode = null;
  if (area === 'page') {
    const w = Number(read('page.width')), h = Number(read('page.height'));
    const cols = Number(read('page.columns'));
    body = (
      <>
        <div>
          <div className={label}>{he ? 'גודל הדף' : 'Page size'}</div>
          <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
            {PAGE_SIZE_PRESETS.map(p => {
              const on = Math.abs(w - p.width) < 0.6 && Math.abs(h - p.height) < 0.6;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  data-testid={`book-design-quick-size-${p.id}`}
                  onClick={() => apply({ 'page.width': p.width, 'page.height': p.height }, `page.width(${p.width}) page.height(${p.height})`)}
                  className={`rounded-xl border p-2 text-center transition-colors ${on ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] font-bold' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)]'}`}
                >
                  <div className="text-sm">{he ? p.he : p.en}</div>
                  <div className="text-[11px] font-normal text-[var(--ui-text-secondary)]">{he ? p.subHe : p.subEn}</div>
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <div className={label}>{he ? 'מספר טורים' : 'Columns'}</div>
          <div className="flex gap-1.5" role="group">
            {[1, 2, 3].map(n => (
              <button key={n} type="button" aria-pressed={cols === n} data-testid={`book-design-quick-columns-${n}`} onClick={() => apply({ 'page.columns': n }, `page.columns(${n})`)} className={seg(cols === n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className={label}>{he ? 'שוליים (מ״מ)' : 'Margins (mm)'}</div>
          <div className="grid grid-cols-4 gap-2">
            {num('margin.top', he ? 'עליון' : 'Top')}
            {num('margin.bottom', he ? 'תחתון' : 'Bottom')}
            {num('margin.inside', he ? 'פנימי (שדרה)' : 'Inside (spine)')}
            {num('margin.outside', he ? 'חיצוני' : 'Outside')}
          </div>
        </div>
      </>
    );
  } else if (area === 'para') {
    const cur = String(read('just.stretchLetters') ?? '');
    const chosen = STRETCH_LETTERS.filter(ch => cur.includes(ch));
    const toggle = (ch: string) => {
      const next = chosen.includes(ch) ? chosen.filter(c => c !== ch) : STRETCH_LETTERS.filter(c => c === ch || chosen.includes(c));
      apply({ 'just.stretchLetters': next.join(' ') }, `just.stretchLetters(${next.join(' ')})`);
    };
    body = (
      <div>
        <div className={label}>{he ? 'אותיות שמותר להרחיב למילוי שורה' : 'Letters that may stretch to fill a line'}</div>
        <p className="text-xs text-[var(--ui-text-secondary)] mb-2">
          {he ? 'כמו בדפוס הישן: במקום רווחים גדולים בין המילים, אות רחבה ממלאת את השורה.' : 'As in the old prints: instead of wide gaps between words, a widened letter fills the line.'}
        </p>
        <div className="flex flex-wrap gap-1.5" role="group">
          {STRETCH_LETTERS.map(ch => (
            <button
              key={ch}
              type="button"
              aria-pressed={chosen.includes(ch)}
              data-testid={`book-design-quick-stretch-${ch}`}
              onClick={() => toggle(ch)}
              className={`w-10 h-10 rounded-lg border text-lg ${chosen.includes(ch) ? 'bg-[var(--ui-accent)] border-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold' : 'bg-[var(--ui-surface)] border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-hover)]'}`}
              style={{ fontFamily: '"Frank Ruhl Libre", serif' }}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>
    );
  } else if (area === 'niq') {
    const v = String(read('divine.display') ?? '');
    const opts: Array<[string, string]> = [['ה׳', he ? 'ה׳ (ה׳ יתברך)' : 'ה׳'], ['ד׳', he ? 'ד׳ (ד׳ יתברך)' : 'ד׳'], ['ה״', 'ה״'], ['יקוק', 'יקוק'], ['אלקים', 'אלקים'], ['מלא', he ? 'שם מלא' : 'Full name']];
    body = (
      <>
        <div>
          <div className={label}>{he ? 'איך נכתב שם ה׳' : 'How the Divine Name is written'}</div>
          <div className="flex flex-wrap gap-1.5" role="group">
            {opts.map(([value, text]) => (
              <button key={value} type="button" aria-pressed={v === value} data-testid={`book-design-quick-divine-${value}`} onClick={() => apply({ 'divine.display': value }, `divine.display(${value})`)} className={seg(v === value)}>
                {text}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {([['divine.noBreak', he ? 'לא לשבור שורה בתוך שם קודש' : 'Never break a line inside a Divine Name'], ['marks.showNiqqud', he ? 'הצג ניקוד' : 'Show nikud']] as const).map(([id, text]) => (
            <label key={id} className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" data-testid={`book-design-quick-${id}`} checked={read(id) === true} onChange={e => apply({ [id]: e.target.checked }, `${id}(${e.target.checked})`)} className="w-4 h-4 accent-[var(--ui-accent)]" />
              {text}
            </label>
          ))}
        </div>
      </>
    );
  } else if (area === 'notes') {
    // v0.10.49 — the notes area and reference marks (from the user's sample HTML)
    const group = (id: string, title: string, opts: Array<[string, string]>) => {
      const v = String(read(id) ?? '');
      return (
        <div key={id}>
          <div className={label}>{title}</div>
          <div className="flex flex-wrap gap-1.5" role="group">
            {opts.map(([value, text]) => (
              <button key={value} type="button" aria-pressed={v === value} data-testid={`book-design-quick-${id}-${value}`} onClick={() => apply({ [id]: value }, `${id}(${value})`)} className={seg(v === value)}>
                {text}
              </button>
            ))}
          </div>
        </div>
      );
    };
    body = (
      <>
        {group('notes.layout', he ? 'פריסת ההערות' : 'Notes layout', [['עמודה', he ? 'טור אחד' : 'One column'], ['2', he ? 'שני טורים' : 'Two columns'], ['פסקה רציפה', he ? 'פסקה רציפה' : 'Run-on']])}
        {group('notes.numberFormat', he ? 'סימן ההערה' : 'Note mark', [['ספרות', '1, 2, 3'], ['אותיות', 'א, ב, ג'], ['כוכביות', '*, **, ***']])}
        {group('anchor.brackets', he ? 'סוגריים סביב הסימן' : 'Brackets round the mark', [['ללא', he ? 'בלי' : 'None'], ['( )', '(א)'], ['[ ]', '[א]']])}
        {group('notes.restart', he ? 'המספור מתחיל מחדש' : 'Numbering starts again', [['ללא', he ? 'אף פעם (רציף)' : 'Never (continuous)'], ['עמוד', he ? 'בכל עמוד' : 'Every page'], ['פרק', he ? 'בכל פרק' : 'Every chapter']])}
        {group('hagah.mark', he ? 'הגהות בתוך הטקסט' : 'Hagahos in the text', [['ללא', he ? 'כמו בקובץ' : 'As in the file'], ['סוגריים מרובעים', '[ ]'], ['עיגול', '( )'], ['מסולסלים', '{ }']])}
        <div>
          <div className={label}>{he ? 'שטח מרבי להערות (אחוז מהעמוד)' : 'Most of the page the notes may take (%)'}</div>
          <div className="flex flex-wrap gap-1.5" role="group">
            {[20, 25, 33, 50].map(n => (
              <button key={n} type="button" aria-pressed={Number(read('notes.maxArea')) === n} data-testid={`book-design-quick-notes.maxArea-${n}`} onClick={() => apply({ 'notes.maxArea': n }, `notes.maxArea(${n})`)} className={seg(Number(read('notes.maxArea')) === n)}>
                {n}%
              </button>
            ))}
          </div>
        </div>
      </>
    );
  } else if (area === 'streams' || area === 'export') {
    const boxes: Array<[string, string]> =
      area === 'streams'
        ? [['gemara.keyPhrasesBold', he ? 'ביטויי מפתח בגמרא במודגש (תנו רבנן, אמר רבא, מתני׳, גמ׳)' : 'Gemara key phrases in bold (תנו רבנן, אמר רבא, מתני׳, גמ׳)'], ['dh.underline', he ? 'קו תחתון לדיבור המתחיל' : 'Underline the dibbur hamatchil']]
        : [['output.textBlack', he ? 'טקסט שחור 100% K עם הדפסת־על (לבית הדפוס)' : 'Text in 100% K black with overprint (for the press)']];
    body = (
      <div className="flex flex-col gap-2">
        {boxes.map(([id, text]) => (
          <label key={id} className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" data-testid={`book-design-quick-${id}`} checked={read(id) === true} onChange={e => apply({ [id]: e.target.checked }, `${id}(${e.target.checked})`)} className="w-4 h-4 accent-[var(--ui-accent)]" />
            {text}
          </label>
        ))}
      </div>
    );
  } else if (area === 'head') {
    const v = String(read('num.style') ?? '');
    body = (
      <div>
        <div className={label}>{he ? 'מספרי העמודים' : 'Page numbers'}</div>
        <div className="flex flex-wrap gap-1.5" role="group">
          {([['hebrew', he ? 'אותיות (א, ב, י״א…)' : 'Hebrew letters (א, ב, י״א…)'], ['numbers', he ? 'מספרים (1, 2, 3)' : 'Numbers (1, 2, 3)']] as const).map(([value, text]) => (
            <button key={value} type="button" aria-pressed={v === value} data-testid={`book-design-quick-num-${value}`} onClick={() => apply({ 'num.style': value }, `num.style(${value})`)} className={seg(v === value)}>
              {text}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section data-testid={`book-design-quick-${area}`} className="mb-4 rounded-2xl border border-[var(--ui-selected-border)] bg-[var(--ui-surface)] p-4 space-y-4">
      <div className="flex items-center gap-2">
        <span className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)]">{he ? 'התחלה מהירה' : 'Quick start'}</span>
        <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'ההגדרות שמשנים הכי הרבה. כל השאר ברשימה למטה.' : 'The settings changed most often. Everything else is in the list below.'}</span>
      </div>
      {body}
    </section>
  );
};
