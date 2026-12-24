import { CustomStylesPanel } from './ManualStylesPrompt';
import { OrnamentGallery } from './OrnamentGallery';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Search, Trash2 } from 'lucide-react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { ContentRole } from '../types/typesetter';
import {
  SPEC_ITEMS as ALL_SPEC_ITEMS,
  getSpecItem,
  readSpec,
  readSpecFor,
  writeSpecFor,
  applySpecValues,
  type SpecItem,
  type SpecValue,
} from '../engine/book-spec';
import { specExplanation } from '../engine/book-spec-explain';
import { BOOK_TYPE_LOCKED_SPEC_IDS } from '../engine/settings-tabs';
import { DesignSettingsEngine } from '../engine/design-settings-engine';
import { SETTINGS_AREAS as ALL_SETTINGS_AREAS, settingsAreaOf } from '../engine/settings-areas';
import { isSpecItemOffered } from '../engine/settings-visibility';
import { BOOK_SIZE_PRESETS } from '../engine/book-sizes';
import { FOOTNOTE_SEPARATOR_ORNAMENTS, type FootnoteSeparatorOrnament } from '../engine/footnote-separator';
import { PageVariablesPanel } from './PageVariablesPanel';
import { HeadingOrnamentsPanel } from './HeadingOrnamentsPanel';
import { TitlePageBorderPreview } from './TitlePageBorderPreview';
import { coverArtStyleOf } from '../engine/title-page-templates';
import { CoverDesignGallery } from './CoverDesignGallery';
import { COLOR_SCHEMES, applyColorScheme } from '../engine/color-schemes';
import { coverArtDataUrl } from '../engine/cover-art';
import { TocOptionsPanel } from './TocOptionsPanel';
import { SideHeadingsPanel } from './SideHeadingsPanel';
import { SpecValueControl } from './SpecControls';
import { NumberField } from './NumberField';
import { useLanguage } from '../i18n/LanguageContext';
import { headerOffsetOf } from '../engine/page-variables';
import { exportStyles, importStyles, stylesFromAny } from '../engine/style-library';

/**
 * v0.10.47 — "עיצוב הספר": every setting of the book.
 * v0.10.83 — arranged after the user's document "ממשק התוכנה – התחלה":
 *
 *  - Document and page: the size (width × height, the classic sizes, the
 *    orientation, facing pages) in one panel, the four margins in one panel
 *    with a drawing, the columns and the gap between them in one panel.
 *  - Styles: every style of the book (the source, each commentary, the
 *    notes, the headings… — from the Word styles of the files, or as the
 *    program divided the paragraphs); picking one opens all its properties.
 *  - Paragraphs: which style is being edited first, then alignment with the
 *    last line (drawn), the first-line indent, the window ("chalon") in
 *    words with the opening words, space before and after, letter
 *    stretching yes/no, and the word spacing under "advanced" (automatic).
 *  - Notes: the quick choices, the separator ornament and words in it.
 *  - Headings and numbering: page numbers, the running head.
 *  - Contents and templates: the table of contents, and saving this book's
 *    design as a template to start other books from.
 *
 * Every control writes the same book specification as before
 * (engine/book-spec.ts); nothing is removed from the engine.
 */

type AreaId = 'page' | 'styles' | 'para' | 'notes' | 'head' | 'title' | 'toc';

const AREAS: ReadonlyArray<{ id: AreaId; he: string; en: string; descHe: string; descEn: string }> = [
  { id: 'page', he: 'מסמך ועמוד', en: 'Document and page', descHe: 'גודל הדף, השוליים והטורים.', descEn: 'Page size, margins and columns.' },
  { id: 'styles', he: 'סגנונות', en: 'Styles', descHe: 'כל סגנונות הספר: גופן, גודל, מרווח שורות, צבע וכיוון לכל סגנון.', descEn: 'Every style of the book: font, size, leading, colour and direction.' },
  { id: 'para', he: 'פסקאות ושבירות', en: 'Paragraphs and breaks', descHe: 'יישור, כניסות, חלון, רווחים והרחבת אותיות — לפי סגנון.', descEn: 'Alignment, indents, window, spacing and letter stretching — per style.' },
  { id: 'notes', he: 'הערות ומראי מקומות', en: 'Notes and references', descHe: 'פריסת ההערות, הסימן, הסוגריים והעיטור המפריד.', descEn: 'Notes layout, mark, brackets and the separator ornament.' },
  { id: 'head', he: 'כותרות ומספור', en: 'Headings and numbering', descHe: 'מספרי העמודים והכותרת הרצה.', descEn: 'Page numbers and the running head.' },
  { id: 'title', he: 'שער ועיטורים', en: 'Title page and ornaments', descHe: 'עמודי שער מעוצבים לבחירה, עיטורים לכותרות וחבילות עיצוב.', descEn: 'Designed title pages to choose from, heading ornaments and design packs.' },
  { id: 'toc', he: 'תוכן עניינים ותבניות', en: 'Contents and templates', descHe: 'תוכן העניינים, ושמירת העיצוב כתבנית לספרים הבאים.', descEn: 'The table of contents, and saving the design as a template.' },
];

/** The ids each area shows (the search finds them too). */
const AREA_IDS: Record<AreaId, string[]> = {
  page: ['page.width', 'page.height', 'page.orientation', 'page.facing', 'margin.top', 'margin.bottom', 'margin.inside', 'margin.outside', 'page.columns', 'page.gutter'],
  styles: ['char.fontFamily', 'char.fontStyle', 'char.fontSize', 'char.leading', 'char.tracking', 'char.color', 'char.direction'],
  para: ['para.align', 'para.lastLineAlign', 'break.noSingleWordLastLine', 'para.firstIndent', 'para.chalonWords', 'para.openingWords', 'para.openingWordsScale', 'para.spaceBefore', 'para.spaceAfter', 'just.maxStretch', 'page.headingsInColumn', 'just.wordSpaceMin', 'just.wordSpaceMax', 'just.composer', 'page.strictWidows'],
  notes: ['notes.layout', 'notes.numberFormat', 'anchor.brackets', 'notes.restart', 'hagah.mark', 'notes.maxArea', 'sa.columnGap', 'sa.bandGap'],
  head: ['num.on', 'num.style', 'num.pagePosition', 'num.geresh', 'num.dafPrefix', 'num.startDaf', 'footer.catchword', 'header.on', 'header.type', 'header.position', 'header.font', 'header.size', 'header.centerText'],
  title: [],
  toc: ['special.toc'],
};

/** Settings that belong to a style (the paragraph and letter settings). */
const isStyleId = (id: string) => id.startsWith('char.') || id.startsWith('para.') || id === 'just.wordSpaceMax';

/** The styles a book can have, in the order they are listed. */
const STYLE_ORDER: ContentRole[] = [
  'main_source', 'verse', 'primary_comment', 'secondary_comment', 'tertiary_comment', 'regular_paragraph',
  'footnote', 'main_title', 'subtitle', 'chapter', 'heading', 'subheading', 'siman', 'seif', 'introduction',
  'dibbur_hamatchil', 'bold_special', 'side_note', 'cross_reference', 'caption', 'list_item',
];
const STYLE_NAMES: Partial<Record<ContentRole, [string, string]>> = {
  main_source: ['מקור עליון', 'Top source'],
  verse: ['פסוק / תרגום', 'Verse / Targum'],
  primary_comment: ['פירוש ראשי', 'Main commentary'],
  secondary_comment: ['פירוש שני', 'Second commentary'],
  tertiary_comment: ['פירוש קטן', 'Small commentary'],
  regular_paragraph: ['גוף טקסט', 'Body text'],
  footnote: ['הערות שוליים', 'Footnotes'],
  main_title: ['כותרת ראשית', 'Main title'],
  subtitle: ['כותרת משנה', 'Subtitle'],
  chapter: ['פרק', 'Chapter'],
  heading: ['כותרת', 'Heading'],
  subheading: ['כותרת משנית', 'Subheading'],
  siman: ['סימן', 'Siman'],
  seif: ['סעיף', 'Seif'],
  introduction: ['הקדמה', 'Introduction'],
  dibbur_hamatchil: ['דיבור המתחיל', 'Dibbur hamatchil'],
  bold_special: ['מודגש מיוחד', 'Bold special'],
  side_note: ['הערת צד', 'Side note'],
  cross_reference: ['מראה מקום', 'Reference'],
  caption: ['כיתוב', 'Caption'],
  list_item: ['פריט רשימה', 'List item'],
};
export const styleName = (role: ContentRole, he: boolean) => STYLE_NAMES[role]?.[he ? 0 : 1] ?? role;

// ---------------------------------------------------------------- templates
interface DesignTemplate { id: string; name: string; savedAt: number; settings: ProfessionalDesignSettings }
const TEMPLATES_KEY = 'tzura.designTemplates.v1';
function loadTemplates(): DesignTemplate[] {
  try {
    const v = JSON.parse(localStorage.getItem(TEMPLATES_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter(t => t && typeof t.id === 'string' && t.settings).slice(0, 30) : [];
  } catch {
    return [];
  }
}
function storeTemplates(list: DesignTemplate[]): boolean {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list.slice(0, 30)));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- drawings
const Lines: React.FC<{ rows: Array<[number, number]>; bold?: Array<[number, number, number]> }> = ({ rows, bold = [] }) => (
  <svg viewBox="0 0 40 30" className="w-10 h-8" aria-hidden="true">
    {rows.map(([x1, x2], i) => (
      <line key={i} x1={x1} x2={x2} y1={5 + i * 6.5} y2={5 + i * 6.5} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    ))}
    {bold.map(([x1, x2, y], i) => (
      <rect key={`b${i}`} x={x1} y={y} width={x2 - x1} height="5" rx="1" fill="currentColor" />
    ))}
  </svg>
);
// right-to-left drawings: a line "starts" at x = 36
const ALIGN_DRAW: Record<string, Array<[number, number]>> = {
  justify: [[4, 36], [4, 36], [4, 36], [4, 36]],
  right: [[10, 36], [4, 36], [14, 36], [8, 36]],
  center: [[9, 31], [4, 36], [12, 28], [7, 33]],
  left: [[4, 30], [4, 36], [4, 26], [4, 32]],
};
const LAST_DRAW: Record<string, Array<[number, number]>> = {
  right: [[4, 36], [4, 36], [4, 36], [18, 36]],
  center: [[4, 36], [4, 36], [4, 36], [11, 29]],
  justify: [[4, 36], [4, 36], [4, 36], [4, 36]],
};


// ---------------------------------------------------------------- controls
// (module-level components, so a number box keeps its focus while the book
// re-renders after each change)
interface Ctx {
  read: (id: string) => SpecValue | undefined;
  change: (id: string, v: SpecValue) => void;
  he: boolean;
}
const BsCtx = React.createContext<Ctx>({ read: () => undefined, change: () => {}, he: true });
const cardClass = 'bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-2xl';
const segClass = (on: boolean) =>
  `px-3 py-1.5 rounded-lg border text-sm transition-colors ${on
    ? 'bg-[var(--ui-accent)] border-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold'
    : 'bg-[var(--ui-surface)] border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-hover)]'}`;
const titleThumbs = new Map<string, string>();
function titleTemplateThumb(kind: Parameters<typeof coverArtStyleOf>[0]): string | null {
  const style = coverArtStyleOf(kind);
  if (!style) return null;
  let url = titleThumbs.get(style);
  if (!url) {
    url = coverArtDataUrl(style, { widthPt: 216, heightPt: 324 });
    titleThumbs.set(style, url);
  }
  return url;
}

/** v0.10.83 — where "more design packs" leads (set at build time; none = coming soon). */
const DESIGN_PACKS_URL: string = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_TZURA_DESIGN_PACKS_URL ?? '';

const PAGE_BACKGROUNDS: ReadonlyArray<{ id: string; he: string; en: string; color: string }> = [
  { id: 'none', he: 'בלי רקע', en: 'None', color: '' },
  { id: 'cream', he: 'שמנת', en: 'Cream', color: '#FBF7EC' },
  { id: 'ivory', he: 'שנהב', en: 'Ivory', color: '#F7F1E1' },
  { id: 'parchment', he: 'קלף', en: 'Parchment', color: '#F1E6CC' },
  { id: 'gray', he: 'אפור בהיר', en: 'Light gray', color: '#F2F2F0' },
];

const Panel: React.FC<{ title: string; hint?: string; testId?: string; children: React.ReactNode }> = ({ title, hint, testId, children }) => (
  <section className={`${cardClass} p-4 mb-3`} data-testid={testId}>
    <h2 className="font-bold text-[var(--ui-text-primary)]">{title}</h2>
    {hint && <p className="text-xs text-[var(--ui-text-secondary)] mt-0.5">{hint}</p>}
    <div className="mt-3">{children}</div>
  </section>
);
const Num: React.FC<{ id: string; label: string; min?: number; max?: number; step?: number; onCommit?: (n: number) => void; value?: number; unit?: string }> = ({ id, label, min = 0, max, step, onCommit, value, unit }) => {
  const { read, change, he } = React.useContext(BsCtx);
  const v = value ?? Number(read(id));
  const it = getSpecItem(id);
  const u = unit ?? it?.unit;
  const unitText = u === 'mm' ? (he ? 'מ״מ' : 'mm') : u === 'pt' ? (he ? 'נק׳' : 'pt') : u === 'words' ? (he ? 'מילים' : 'words') : u ?? '';
  return (
    <label className="flex flex-col gap-1 min-w-0">
      <span className="text-xs text-[var(--ui-text-secondary)]">{label}</span>
      <span className="flex items-center gap-1">
        <NumberField
          testId={`book-design-${id}`}
          value={Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined}
          min={min}
          max={max}
          step={step ?? (u === 'mm' || u === 'pt' ? 0.5 : 1)}
          onCommit={n => (onCommit ? onCommit(n) : change(id, n))}
          className="w-20 px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm text-center font-semibold focus:outline-none focus:border-[var(--ui-accent)]"
        />
        <span className="text-[11px] text-[var(--ui-text-muted)]">{unitText}</span>
      </span>
    </label>
  );
};
const YesNo: React.FC<{ id: string; label: string; value?: boolean; onSet?: (b: boolean) => void }> = ({ id, label, value, onSet }) => {
  const { read, change, he } = React.useContext(BsCtx);
  const v = value ?? read(id) === true;
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-sm text-[var(--ui-text-primary)]">{label}</span>
      <span className="inline-flex rounded-lg border border-[var(--ui-border-strong)] overflow-hidden text-sm shrink-0" role="group" data-testid={`book-design-${id}`}>
        {[true, false].map(b => (
          <button
            key={String(b)}
            type="button"
            aria-pressed={v === b}
            data-testid={`book-design-${id}-${b ? 'yes' : 'no'}`}
            onClick={() => (onSet ? onSet(b) : change(id, b))}
            className={`px-3.5 py-1 ${b ? '' : 'border-s border-[var(--ui-border-strong)]'} ${v === b ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold' : 'bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)]'}`}
          >
            {b ? (he ? 'כן' : 'Yes') : (he ? 'לא' : 'No')}
          </button>
        ))}
      </span>
    </div>
  );
};
const Choice: React.FC<{ id: string; label?: string; opts?: Array<[string, string]> }> = ({ id, label, opts }) => {
  const { read, change, he } = React.useContext(BsCtx);
  const it = getSpecItem(id);
  const v = String(read(id) ?? '');
  const list = opts ?? (it?.choices ?? []).map(c => [c.value, he ? c.he : c.en] as [string, string]);
  return (
    <div className="py-1.5">
      {label && <div className="text-xs text-[var(--ui-text-secondary)] mb-1">{label}</div>}
      <div className="flex flex-wrap gap-1.5" role="group">
        {list.map(([value, text]) => (
          <button key={value} type="button" aria-pressed={v === value} data-testid={`book-design-${id}-${value}`} onClick={() => change(id, value)} className={segClass(v === value)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
};

export const BookSettingsBrowser: React.FC<{
  designSettings: ProfessionalDesignSettings;
  onApply: (next: ProfessionalDesignSettings, summary: string) => void;
  fonts?: string[];
  bookTitle?: string;
  bookTypeLabel?: string;
  onClose: () => void;
  /** Opens on this area (else on the cards). Old area ids open the nearest one. */
  initialArea?: string | null;
  /** v0.10.83 — the style to open on (the selected paragraph's style). */
  initialRole?: ContentRole | null;
  /** v0.10.83 — opens the title page editor (fields, frame) on the canvas. */
  onEditTitlePage?: () => void;
  /** v0.10.83 — the styles the book's text uses (paragraph roles). */
  usedRoles?: ContentRole[];
  /** v0.10.89 — the book's commentaries (a Shulchan Aruch page), for each one's mark */
  commentaryBands?: Array<{ key: string; title: string; mark?: string }>;
  /** v0.10.83 — the Word styles each style came from (shown under its name). */
  wordStylesByRole?: Partial<Record<ContentRole, string[]>>;
  /** v0.10.83 — the language of the book ('yi' / 'he' → right to left). */
  bookLanguage?: string;
  /**
   * v0.10.85 — shown in the side panel beside the page (opened from the
   * canvas): the topics are a list one under another, the page stays in
   * view and shows every change.
   */
  docked?: boolean;
}> = ({ designSettings, onApply, fonts = [], bookTitle, bookTypeLabel, onClose, initialArea = null, initialRole = null, onEditTitlePage, usedRoles = [], wordStylesByRole = {}, bookLanguage, docked = false, commentaryBands = [] }) => {
  const { lang, dir } = useLanguage();
  const he = lang !== 'en';
  const toArea = (a: string | null): AreaId | null =>
    !a ? null : a === 'text' ? 'styles' : a === 'front' || a === 'export' ? 'toc' : (AREAS.some(x => x.id === a) ? (a as AreaId) : null);
  const [area, setArea] = useState<AreaId | null>(toArea(initialArea));
  const [query, setQuery] = useState('');
  const [styleRole, setStyleRole] = useState<ContentRole>(initialRole ?? 'main_source');
  const [notice, setNotice] = useState<{ text: string; warn: boolean } | null>(null);
  const [templates, setTemplates] = useState<DesignTemplate[]>(() => loadTemplates());
  const [templateName, setTemplateName] = useState('');
  const [linkMargins, setLinkMargins] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Docked beside the page: keys belong to the panel only while the
      // focus is in it (Escape in the page editor must not close it).
      if (docked && !rootRef.current?.contains(document.activeElement)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, docked]);
  useEffect(() => () => { if (noticeTimer.current) window.clearTimeout(noticeTimer.current); }, []);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [area]);

  const flash = (text: string, warn = false) => {
    setNotice({ text, warn });
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), warn ? 4000 : 1600);
  };
  const saved = (warnings: string[]) => (warnings.length ? flash(warnings.join(' · '), true) : flash(he ? 'נשמר בספר' : 'Saved to the book'));

  /** The styles listed: the main source, every style the text uses, the notes. */
  const styles = useMemo(() => {
    // v0.10.85 (the user's document) — only the styles this document uses.
    const set = new Set<ContentRole>(usedRoles.length ? usedRoles : ['main_source']);
    return STYLE_ORDER.filter(r => set.has(r)).concat([...set].filter(r => !STYLE_ORDER.includes(r)));
  }, [usedRoles]);

  const read = (id: string): SpecValue | undefined =>
    isStyleId(id) ? readSpecFor(designSettings, id, styleRole) : readSpec(designSettings, id);

  const change = (id: string, v: SpecValue) => {
    if (BOOK_TYPE_LOCKED_SPEC_IDS.has(id)) return;
    try {
      const next = isStyleId(id) ? writeSpecFor(designSettings, id, v, styleRole) : writeSpecFor(designSettings, id, v, 'main_source');
      const safety = DesignSettingsEngine.sanitizeAndEnforceHardRules(next);
      onApply(safety.settings, `${id}(${v})`);
      saved(safety.warnings);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    }
  };
  /** Several book settings as one change (width + height, the four margins). */
  const changeMany = (values: Record<string, SpecValue>, label: string) => {
    const allowed = Object.fromEntries(Object.entries(values).filter(([id]) => !BOOK_TYPE_LOCKED_SPEC_IDS.has(id)));
    const { settings, errors } = applySpecValues(designSettings, allowed);
    if (errors.length) { flash(errors.join(' · '), true); return; }
    const safety = DesignSettingsEngine.sanitizeAndEnforceHardRules(settings);
    onApply(safety.settings, label);
    saved(safety.warnings);
  };
  /** Several settings of the style being edited, as one change. */
  const changeStyleMany = (values: Record<string, SpecValue>, label: string) => {
    try {
      let next = designSettings;
      for (const [id, v] of Object.entries(values)) next = writeSpecFor(next, id, v, isStyleId(id) ? styleRole : 'main_source');
      const safety = DesignSettingsEngine.sanitizeAndEnforceHardRules(next);
      onApply(safety.settings, label);
      saved(safety.warnings);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    }
  };
  const clearSpec = (ids: string[], label: string) => {
    const spec = { ...(designSettings.bookSpec ?? {}) };
    ids.forEach(id => delete spec[id]);
    onApply({ ...designSettings, bookSpec: spec }, label);
    saved([]);
  };

  const q = query.trim().toLowerCase();
  const searchable: SpecItem[] = useMemo(() => {
    const ids = new Set(Object.values(AREA_IDS).flat());
    return ALL_SPEC_ITEMS.filter(i => ids.has(i.id) && (isSpecItemOffered(i) || isStyleId(i.id) || i.id.startsWith('just.')));
  }, []);
  const areaOfId = (id: string): AreaId => (Object.keys(AREA_IDS) as AreaId[]).find(a => AREA_IDS[a].includes(id)) ?? 'page';
  const hits = useMemo(
    () => (q ? searchable.filter(i => `${i.he} ${i.en} ${i.id}`.toLowerCase().includes(q)) : []),
    [q, searchable]
  );

  const Back = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const Forward = dir === 'rtl' ? ArrowLeft : ArrowRight;

  // ------------------------------------------------------------- building blocks
  const card = cardClass;
  const seg = segClass;
  const row = (it: SpecItem) => (
    <div key={it.id} data-testid={`book-design-row-${it.id}`} className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-x-4 gap-y-1.5 px-4 py-3 border-t border-[var(--ui-border)] first:border-t-0">
      <div className="min-w-0">
        <div className="font-semibold text-[var(--ui-text-primary)]">{he ? it.he : it.en}</div>
        <div className="text-xs text-[var(--ui-text-secondary)] leading-snug mt-0.5">{specExplanation(it.id, he ? 'he' : 'en')}</div>
      </div>
      <div className="min-w-0 sm:max-w-[280px]">
        <SpecValueControl item={it} value={read(it.id)} onChange={change} fonts={fonts} locked={BOOK_TYPE_LOCKED_SPEC_IDS.has(it.id)} testIdPrefix="book-design" roomy />
      </div>
    </div>
  );

  /** A14 — which style is being edited (the paragraph and letter settings). */
  const stylePicker = (
    <div className={`${card} p-3 mb-3 flex items-center gap-2 flex-wrap`} data-testid="book-design-style-picker">
      <span className="text-sm font-bold text-[var(--ui-text-primary)]">{he ? 'עורכים את הסגנון:' : 'Editing the style:'}</span>
      <select
        value={styleRole}
        onChange={e => setStyleRole(e.target.value as ContentRole)}
        data-testid="book-design-style-select"
        className="px-2.5 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm font-semibold"
      >
        {styles.map(r => <option key={r} value={r}>{styleName(r, he)}</option>)}
      </select>
      <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'כל שינוי כאן חל על כל הפסקאות בסגנון הזה.' : 'Every change here applies to every paragraph in this style.'}</span>
    </div>
  );

  // ------------------------------------------------------------- the areas
  const pageArea = () => {
    const w = Number(read('page.width')), h = Number(read('page.height'));
    const mt = Number(read('margin.top')), mb = Number(read('margin.bottom')), mi = Number(read('margin.inside')), mo = Number(read('margin.outside'));
    const cols = Number(read('page.columns'));
    const setMargin = (id: string, n: number) =>
      linkMargins
        ? changeMany({ 'margin.top': n, 'margin.bottom': n, 'margin.inside': n, 'margin.outside': n }, `margins(${n})`)
        : change(id, n);
    // the page drawing (to scale)
    const PH = 132, k = h > 0 ? PH / h : 0.5, PW = Math.max(40, w * k);
    return (
      <>
        <Panel title={he ? 'גודל הדף' : 'Page size'} testId="book-design-panel-size">
          <div className="flex flex-wrap gap-1.5 mb-3" role="group">
            {BOOK_SIZE_PRESETS.map(p => {
              const on = Math.abs(w - p.widthMm) < 0.6 && Math.abs(h - p.heightMm) < 0.6;
              return (
                <button key={p.id} type="button" aria-pressed={on} data-testid={`book-design-size-${p.id}`} onClick={() => changeMany({ 'page.width': p.widthMm, 'page.height': p.heightMm }, `page.size(${p.id})`)} className={seg(on)}>
                  {p.he} <span className="text-[10px] opacity-70 tabular-nums" dir="ltr">{p.widthMm}×{p.heightMm}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Num id="page.width" label={he ? 'רוחב' : 'Width'} min={60} max={500} />
            <span className="pb-2 text-[var(--ui-text-muted)]">×</span>
            <Num id="page.height" label={he ? 'גובה' : 'Height'} min={80} max={700} />
            <div className="flex flex-col gap-1">
              <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'כיוון' : 'Orientation'}</span>
              <div className="flex gap-1.5">
                {(['portrait', 'landscape'] as const).map(o => (
                  <button key={o} type="button" aria-pressed={read('page.orientation') === o} data-testid={`book-design-page.orientation-${o}`} onClick={() => change('page.orientation', o)} className={seg(read('page.orientation') === o)} title={o === 'portrait' ? (he ? 'לאורך' : 'Portrait') : he ? 'לרוחב' : 'Landscape'}>
                    <svg viewBox="0 0 20 20" className="w-4 h-4" aria-hidden="true"><rect x={o === 'portrait' ? 5 : 2} y={o === 'portrait' ? 2 : 5} width={o === 'portrait' ? 10 : 16} height={o === 'portrait' ? 16 : 10} fill="none" stroke="currentColor" strokeWidth="1.6" rx="1" /></svg>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <YesNo id="page.facing" label={he ? 'עמודים מנוגדים (ימין ושמאל, כמו בספר)' : 'Facing pages (left and right, as in a book)'} />
        </Panel>

        <Panel title={he ? 'שוליים' : 'Margins'} testId="book-design-panel-margins">
          <div className="flex flex-wrap items-center gap-5">
            <div className="relative shrink-0" style={{ width: PW, height: PH }} aria-hidden="true">
              <div className="absolute inset-0 bg-white border border-neutral-400 shadow-sm" />
              <div
                className="absolute border border-sky-400/80 bg-sky-50/60"
                style={{ top: mt * k, bottom: mb * k, right: mi * k, left: mo * k }}
              />
              <span className="absolute -right-1 top-1/2 -translate-y-1/2 translate-x-full text-[9px] text-[var(--ui-text-muted)] pe-1">{he ? 'שדרה' : 'spine'}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Num id="margin.top" label={he ? 'עליון' : 'Top'} onCommit={n => setMargin('margin.top', n)} value={mt} />
              <Num id="margin.bottom" label={he ? 'תחתון' : 'Bottom'} onCommit={n => setMargin('margin.bottom', n)} value={mb} />
              <Num id="margin.inside" label={he ? 'פנימי (שדרה)' : 'Inside (spine)'} onCommit={n => setMargin('margin.inside', n)} value={mi} />
              <Num id="margin.outside" label={he ? 'חיצוני' : 'Outside'} onCommit={n => setMargin('margin.outside', n)} value={mo} />
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer self-end">
              <input type="checkbox" checked={linkMargins} onChange={e => setLinkMargins(e.target.checked)} className="w-4 h-4 accent-[var(--ui-accent)]" data-testid="book-design-margins-link" />
              {he ? 'כל השוליים שווים' : 'All margins equal'}
            </label>
          </div>
        </Panel>

        <Panel title={he ? 'טורים' : 'Columns'} testId="book-design-panel-columns">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'מספר טורים' : 'Number of columns'}</span>
              <div className="flex gap-1.5" role="group">
                {[1, 2, 3].map(n => (
                  <button key={n} type="button" aria-pressed={cols === n} data-testid={`book-design-columns-${n}`} onClick={() => change('page.columns', n)} className={seg(cols === n)}>
                    <span className="inline-flex gap-0.5 items-end me-1" aria-hidden="true">
                      {Array.from({ length: n }, (_, i) => <span key={i} className="inline-block w-1.5 h-3.5 rounded-sm bg-current opacity-70" />)}
                    </span>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <Num id="page.gutter" label={he ? 'רווח בין הטורים' : 'Gap between columns'} min={0} max={40} />
          </div>
        </Panel>

        {/* v0.10.89 (the user's notes on 0.10.85) — colour schemes for
            sifrei kodesh: paper, headings and ornaments together. */}
        <Panel
          title={he ? 'ערכת צבעים' : 'Colour scheme'}
          hint={he ? 'צבע הנייר, הכותרות והעיטורים יחד. הטקסט נשאר שחור. עיטור שצבעו "אוטומטי" מקבל את צבע הערכה.' : 'The paper, the headings and the ornaments together. The text stays black. Ornaments set to "automatic" take the scheme\'s colour.'}
          testId="book-design-panel-colors"
        >
          <div className="grid grid-cols-2 gap-2" role="group">
            {COLOR_SCHEMES.map(c => {
              const active = designSettings.colorScheme?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`book-design-scheme-${c.id}`}
                  onClick={() => onApply(applyColorScheme(designSettings, c.id), `colour scheme(${c.id})`)}
                  className={`${seg(active)} flex items-center gap-2 text-start`}
                >
                  <span className="inline-flex items-center justify-center w-9 h-6 rounded border border-[var(--ui-border)] shrink-0" style={{ background: c.page || '#FFFFFF' }} aria-hidden="true">
                    <span className="block w-2.5 h-2.5 rotate-45" style={{ background: c.ornament }} />
                    <span className="block w-3 h-1 ms-1 rounded-sm" style={{ background: c.heading }} />
                  </span>
                  <span className="text-sm">{he ? c.he : c.en}</span>
                </button>
              );
            })}
          </div>
        </Panel>

        {/* v0.10.83 (the user's document, B6) — no page background by
            default; the book can pick one. */}
        <Panel title={he ? 'רקע העמוד' : 'Page background'} hint={he ? 'בלי רקע — דף לבן. אפשר לבחור צבע רקע לכל העמודים.' : 'None — white paper. You can pick a background colour for every page.'} testId="book-design-panel-background">
          <div className="flex flex-wrap items-center gap-2" role="group">
            {PAGE_BACKGROUNDS.map(b => {
              const cur = designSettings.pageBackground?.color ?? '';
              const active = cur.toLowerCase() === b.color.toLowerCase();
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`book-design-bg-${b.id}`}
                  onClick={() => onApply({ ...designSettings, pageBackground: b.color ? { color: b.color } : undefined }, `page background(${b.id})`)}
                  className={seg(active)}
                >
                  <span className="inline-block w-4 h-4 rounded-sm border border-[var(--ui-border)] me-1.5 align-middle" style={{ background: b.color || '#FFFFFF' }} aria-hidden="true" />
                  {he ? b.he : b.en}
                </button>
              );
            })}
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ui-text-secondary)]">
              {he ? 'צבע אחר:' : 'Other colour:'}
              <input
                type="color"
                data-testid="book-design-bg-custom"
                value={designSettings.pageBackground?.color || '#ffffff'}
                onChange={e => onApply({ ...designSettings, pageBackground: { color: e.target.value } }, 'page background(custom)')}
                className="w-8 h-7 rounded border border-[var(--ui-border)] bg-transparent"
              />
            </label>
          </div>
        </Panel>
      </>
    );
  };

  // v0.10.85 — save this book's styles / bring styles from another project
  const stylesFileRef = useRef<HTMLInputElement>(null);
  const saveStylesFile = () => {
    const file = exportStyles(designSettings, styles, bookTitle);
    const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(bookTitle || 'styles').replace(/[\\/:*?"<>|]+/g, '_')}.tzura-styles.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    flash(he ? `נשמרו ${file.roles.length} סגנונות לקובץ` : `${file.roles.length} styles saved to a file`);
  };
  const importStylesFile = async (f: File) => {
    try {
      let data: unknown;
      if (/\.keter$/i.test(f.name)) {
        const { ProjectPersistenceEngine } = await import('../engine/project-persistence');
        data = await ProjectPersistenceEngine.deserializeKeterArchive(f);
      } else {
        data = JSON.parse(await f.text());
      }
      const lib = stylesFromAny(data);
      if (!lib) { flash(he ? 'בקובץ הזה אין סגנונות' : 'This file has no styles', true); return; }
      const { settings, applied } = importStyles(designSettings, lib, styles);
      if (!applied.length) { flash(he ? 'אין בקובץ סגנונות שהספר הזה משתמש בהם' : 'The file has none of the styles this book uses', true); return; }
      onApply(settings, he ? `ייבוא סגנונות (${applied.length})` : `Import styles (${applied.length})`);
      flash(he ? `יובאו ${applied.length} סגנונות: ${applied.map(r => styleName(r as ContentRole, he)).join(', ')}` : `Imported ${applied.length} styles: ${applied.map(r => styleName(r as ContentRole, he)).join(', ')}`);
    } catch (e) {
      flash((he ? 'הייבוא נכשל: ' : 'Import failed: ') + (e instanceof Error ? e.message : String(e)), true);
    }
  };
  const stylesLibraryPanel = (
    <Panel
      title={he ? 'שמירה וייבוא של סגנונות' : 'Save and import styles'}
      hint={he ? 'שמרו את הסגנונות של הספר לקובץ, או הביאו סגנונות מפרויקט אחר (קובץ סגנונות או פרויקט ‎.keter). מיובאים רק סגנונות שיש בספר הזה.' : 'Save the book\'s styles to a file, or bring styles from another project (a styles file or a .keter project). Only styles this book uses are imported.'}
      testId="book-design-styles-library"
    >
      <div className="flex flex-wrap gap-2">
        <button type="button" data-testid="book-design-styles-save" onClick={saveStylesFile} className="px-3.5 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-sm">
          {he ? 'שמירת הסגנונות לקובץ' : 'Save styles to a file'}
        </button>
        <button type="button" data-testid="book-design-styles-import" onClick={() => stylesFileRef.current?.click()} className="px-3.5 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-sm">
          {he ? 'ייבוא סגנונות מפרויקט אחר…' : 'Import styles from another project…'}
        </button>
        <input ref={stylesFileRef} type="file" accept=".json,.keter" className="hidden" data-testid="book-design-styles-file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importStylesFile(f); }} />
      </div>
    </Panel>
  );

  const stylesArea = () => {
    const sel = styleRole;
    const from = wordStylesByRole[sel] ?? [];
    const dirDefault = bookLanguage === 'en' ? 'ltr' : 'rtl';
    return (
      <div className={docked ? 'grid gap-3' : 'grid gap-3 md:grid-cols-[230px_minmax(0,1fr)]'}>
        <nav className={`${card} p-2 h-fit ${docked ? 'flex flex-wrap gap-1' : ''}`} aria-label={he ? 'הסגנונות' : 'Styles'} data-testid="book-design-styles-list">
          {styles.map(r => {
            const st = DesignSettingsEngine.resolveStyle(designSettings, { role: r });
            return (
              <button
                key={r}
                type="button"
                aria-current={r === sel ? 'true' : undefined}
                data-testid={`book-design-style-${r}`}
                onClick={() => setStyleRole(r)}
                className={`${docked ? 'w-auto' : 'w-full'} text-start px-3 py-2 rounded-lg mb-0.5 ${r === sel ? 'bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)] font-bold' : 'hover:bg-[var(--ui-surface-hover)]'}`}
              >
                <div className="text-sm truncate" style={{ fontFamily: `"${st.character.fontFamily}", serif` }}>{styleName(r, he)}</div>
                <div className="text-[10.5px] text-[var(--ui-text-muted)] truncate" dir="auto">
                  {st.character.fontFamily} · {st.character.fontSizePt}{he ? ' נק׳' : 'pt'}
                </div>
              </button>
            );
          })}
        </nav>
        <div className="min-w-0">
          {stylesLibraryPanel}
          <Panel
            title={he ? `הסגנון: ${styleName(sel, he)}` : `Style: ${styleName(sel, he)}`}
            hint={
              from.length
                ? (he ? `יובא מסגנונות ה-Word: ${from.join(', ')}` : `Imported from the Word styles: ${from.join(', ')}`)
                : (he ? 'התוכנה חילקה את פסקאות הספר לסגנונות. כל שינוי כאן חל על כל הפסקאות בסגנון.' : 'The program divided the paragraphs into styles. A change here applies to every paragraph in the style.')
            }
            testId="book-design-style-props"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'גופן' : 'Font'}</span>
                <SpecValueControl item={getSpecItem('char.fontFamily')!} value={read('char.fontFamily')} onChange={change} fonts={fonts} testIdPrefix="book-design" roomy />
              </label>
              <div>
                <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'סגנון הגופן' : 'Font style'}</span>
                <Choice id="char.fontStyle" />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 mt-3">
              <Num id="char.fontSize" label={he ? 'גודל' : 'Size'} min={4} max={96} />
              <Num id="char.leading" label={he ? 'מרווח שורות' : 'Leading'} min={4} max={150} />
              <Num id="char.tracking" label={he ? 'ריווח אותיות' : 'Tracking'} min={-200} max={400} step={5} />
              <label className="flex flex-col gap-1">
                <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'צבע' : 'Colour'}</span>
                <SpecValueControl item={getSpecItem('char.color')!} value={read('char.color')} onChange={change} testIdPrefix="book-design" roomy />
              </label>
            </div>
            <div className="mt-3">
              <span className="text-xs text-[var(--ui-text-secondary)]">
                {he ? `כיוון הטקסט (ברירת המחדל לפי שפת הספר: ${dirDefault === 'rtl' ? 'מימין לשמאל' : 'משמאל לימין'})` : `Text direction (default from the book's language: ${dirDefault.toUpperCase()})`}
              </span>
              <Choice id="char.direction" opts={[['rtl', he ? 'מימין לשמאל' : 'Right to left'], ['ltr', he ? 'משמאל לימין' : 'Left to right']]} />
            </div>
            <button type="button" onClick={() => setArea('para')} className="mt-3 text-sm text-[var(--ui-accent)] hover:underline inline-flex items-center gap-1" data-testid="book-design-style-to-para">
              {he ? 'יישור, כניסות ורווחים של הסגנון' : 'Alignment, indents and spacing of the style'}
              <Forward className="w-3.5 h-3.5" />
            </button>
          </Panel>
          <div className="mt-3">
            <CustomStylesPanel designSettings={designSettings} onApply={onApply} roleName={r => styleName(r, he)} />
          </div>
        </div>
      </div>
    );
  };

  const paraArea = () => {
    const align = String(read('para.align') ?? 'justify');
    const last = String(read('para.lastLineAlign') ?? 'right');
    const first = Number(read('para.firstIndent')) || 0;
    const chalon = Number(read('para.chalonWords')) || 0;
    const opening = Number(read('para.openingWords')) || 0;
    const stretch = Number(read('just.maxStretch'));
    const stretchOn = !(Number.isFinite(stretch) && stretch === 0);
    const spacingAuto = !designSettings.bookSpec || !('just.wordSpaceMin' in designSettings.bookSpec || 'just.composer' in designSettings.bookSpec);
    const drawBtn = (on: boolean, onClick: () => void, rows: Array<[number, number]>, text: string, tid: string, bold?: Array<[number, number, number]>) => (
      <button type="button" aria-pressed={on} onClick={onClick} data-testid={tid} title={text} className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl border ${on ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)] text-[var(--ui-selected-text)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)]'}`}>
        <Lines rows={rows} bold={bold} />
        <span className="text-[11px]">{text}</span>
      </button>
    );
    return (
      <>
        {stylePicker}
        <Panel title={he ? 'יישור' : 'Alignment'} hint={he ? 'יישור הפסקה, ובפסקה מיושרת — איך נראית השורה האחרונה.' : 'How the paragraph is aligned, and in a justified paragraph, its last line.'} testId="book-design-panel-align">
          <div className="flex flex-wrap gap-2">
            {(['justify', 'right', 'center', 'left'] as const).map(a =>
              drawBtn(align === a, () => change('para.align', a), ALIGN_DRAW[a], he ? { justify: 'מיושר', right: 'ימין', center: 'מרכז', left: 'שמאל' }[a] : a, `book-design-align-${a}`)
            )}
          </div>
          {align === 'justify' && (
            <>
              <div className="text-xs text-[var(--ui-text-secondary)] mt-3 mb-1">{he ? 'השורה האחרונה' : 'The last line'}</div>
              <div className="flex flex-wrap gap-2">
                {(['right', 'center', 'justify'] as const).map(a =>
                  drawBtn(last === a, () => change('para.lastLineAlign', a), LAST_DRAW[a], he ? { right: 'לימין', center: 'במרכז', justify: 'ממלאת את השורה' }[a] : a, `book-design-last-${a}`)
                )}
              </div>
            </>
          )}
          <YesNo id="break.noSingleWordLastLine" label={he ? 'לא להשאיר מילה בודדת בשורה האחרונה' : 'Never leave one word alone on the last line'} />
        </Panel>

        <Panel title={he ? 'כניסה וחלון' : 'Indent and window'} hint={he ? 'איך מתחילה הפסקה: בלי כניסה, בכניסת שורה ראשונה, או בחלון — המילים הראשונות בולטות והשורה הבאה נכנסת תחתיהן.' : 'How a paragraph starts: flush, with a first-line indent, or with a window — the opening words stand out and the next line tucks under them.'} testId="book-design-panel-indent">
          <div className="flex flex-wrap gap-2">
            {drawBtn(first === 0 && chalon === 0, () => changeStyleMany({ 'para.chalonWords': 0, 'para.firstIndent': 0 }, 'indent(none)'), [[4, 36], [4, 36], [4, 36], [4, 36]], he ? 'בלי כניסה' : 'Flush', 'book-design-indent-none')}
            {drawBtn(first > 0 && chalon === 0, () => changeStyleMany({ 'para.chalonWords': 0, 'para.firstIndent': first > 0 ? first : 12 }, 'indent(first)'), [[4, 28], [4, 36], [4, 36], [4, 36]], he ? 'כניסת שורה ראשונה' : 'First-line indent', 'book-design-indent-first')}
            {drawBtn(chalon > 0, () => change('para.chalonWords', chalon > 0 ? chalon : 2), [[4, 20], [4, 26], [4, 36], [4, 36]], he ? 'חלון' : 'Window', 'book-design-indent-chalon', [[24, 36, 2.5]])}
          </div>
          {first > 0 && chalon === 0 && (
            <div className="mt-3"><Num id="para.firstIndent" label={he ? 'עומק הכניסה' : 'Indent depth'} min={0} max={72} /></div>
          )}
          {chalon > 0 && (
            <div className="mt-3 flex flex-wrap gap-4" data-testid="book-design-chalon">
              <Num id="para.chalonWords" label={he ? 'רוחב החלון (במילים)' : 'Window width (words)'} min={1} max={8} step={1} />
              <Num id="para.openingWordsScale" label={he ? 'הגדלת מילות הפתיחה' : 'Opening words enlarged'} min={100} max={300} step={5} />
            </div>
          )}
          <div className="mt-2 border-t border-[var(--ui-border)] pt-2">
            <YesNo id="para.openingWords" label={he ? 'מילות פתיחה מודגשות' : 'Bold opening words'} value={opening > 0} onSet={b => change('para.openingWords', b ? Math.max(1, opening || 1) : 0)} />
            {opening > 0 && <Num id="para.openingWords" label={he ? 'כמה מילים' : 'How many words'} min={1} max={12} step={1} />}
          </div>
        </Panel>

        <Panel title={he ? 'רווח לפני ואחרי הפסקה' : 'Space before and after'} testId="book-design-panel-space">
          <div className="flex flex-wrap gap-4">
            <Num id="para.spaceBefore" label={he ? 'לפני' : 'Before'} min={0} max={72} />
            <Num id="para.spaceAfter" label={he ? 'אחרי' : 'After'} min={0} max={72} />
          </div>
          {/* v0.10.85 (the user's document) — a page break before every paragraph of this style (a new chapter on a new page) */}
          <YesNo
            id="para.startOnNewPage"
            label={he ? `כל פסקה בסגנון "${styleName(styleRole, he)}" מתחילה בעמוד חדש` : `Every "${styleName(styleRole, he)}" paragraph starts on a new page`}
            value={DesignSettingsEngine.resolveStyle(designSettings, { role: styleRole }).paragraph.startOnNewPage === true}
            onSet={b => onApply(DesignSettingsEngine.updateRoleParagraphStyle(designSettings, styleRole, { startOnNewPage: b }), he ? 'מעבר עמוד לפני הסגנון' : 'Page break before the style')}
          />
        </Panel>

        <Panel title={he ? 'אותיות ושורות' : 'Letters and lines'} testId="book-design-panel-letters">
          <YesNo id="just.maxStretch" label={he ? 'הרחבת אותיות (למילוי השורה, כמו בדפוס הישן)' : 'Letter stretching (to fill the line, as in the old prints)'} value={stretchOn} onSet={b => (b ? clearSpec(['just.maxStretch'], 'just.maxStretch(auto)') : change('just.maxStretch', 0))} />
          <YesNo id="page.headingsInColumn" label={he ? 'כותרות בתוך הטור (לא לרוחב העמוד)' : 'Headings inside the column (not across the page)'} />
          {/* v0.10.89 (the user's notes on 0.10.85) — a hard rule */}
          <YesNo id="page.strictWidows" label={he ? 'איסור מוחלט על שורה יתומה או אלמנה (שורה בודדת של פסקה בסוף טור או בראשו)' : 'Never a widow or an orphan (a paragraph\'s lone line at a column foot or head)'} />
        </Panel>

        <details className={`${card} mb-3 overflow-hidden`} data-testid="book-design-advanced">
          <summary className="px-4 py-3 cursor-pointer font-bold text-[var(--ui-text-primary)] select-none hover:bg-[var(--ui-surface-hover)]">
            {he ? 'מתקדם: רווח בין מילים' : 'Advanced: word spacing'}
          </summary>
          <div className="px-4 pb-4 border-t border-[var(--ui-border)] pt-3">
            <div className="flex gap-1.5 mb-3" role="group">
              <button type="button" aria-pressed={spacingAuto} data-testid="book-design-spacing-auto" onClick={() => {
                const spec = { ...(designSettings.bookSpec ?? {}) };
                delete spec['just.wordSpaceMin'];
                delete spec['just.composer'];
                const { lineBreaking: _lb, ...rest } = designSettings;
                void _lb;
                onApply({ ...(rest as ProfessionalDesignSettings), bookSpec: spec }, 'word spacing(auto)');
                saved([]);
              }} className={seg(spacingAuto)}>
                {he ? 'אוטומטי (מומלץ)' : 'Automatic (recommended)'}
              </button>
              <button type="button" aria-pressed={!spacingAuto} data-testid="book-design-spacing-manual" onClick={() => change('just.wordSpaceMin', Number(read('just.wordSpaceMin')) || 70)} className={seg(!spacingAuto)}>
                {he ? 'ידני' : 'Manual'}
              </button>
            </div>
            {!spacingAuto && (
              <div className="flex flex-wrap gap-4 items-end">
                <Num id="just.wordSpaceMin" label={he ? 'רווח מילים מינימלי' : 'Least word space'} min={30} max={100} />
                <Num id="just.wordSpaceMax" label={he ? 'רווח מילים מרבי' : 'Most word space'} min={100} max={400} />
                <Num id="just.maxStretch" label={he ? 'הרחבת אות מרבית' : 'Most letter stretch'} min={0} max={6} step={0.5} />
                <div className="min-w-[220px]"><Choice id="just.composer" label={he ? 'שבירת השורות' : 'Line breaking'} /></div>
              </div>
            )}
          </div>
        </details>
      </>
    );
  };

  const notesArea = () => {
    const fn = designSettings.footnotes;
    const orn: FootnoteSeparatorOrnament = fn?.separatorOrnament ?? (fn?.showSeparatorRule === false ? 'none' : 'line');
    const setFn = (patch: Partial<NonNullable<ProfessionalDesignSettings['footnotes']>>, label: string) => {
      onApply({ ...designSettings, footnotes: { ...designSettings.footnotes, ...patch } }, label);
      saved([]);
    };
    return (
      <>
        <Panel title={he ? 'ההערות' : 'The notes'} testId="book-design-panel-notes">
          <Choice id="notes.layout" label={he ? 'פריסת ההערות' : 'Notes layout'} opts={[['עמודה', he ? 'טור אחד' : 'One column'], ['2', he ? 'שני טורים' : 'Two columns'], ['פסקה רציפה', he ? 'פסקה רציפה' : 'Run-on']]} />
          <Choice id="notes.numberFormat" label={he ? 'סימן ההערה' : 'Note mark'} opts={[['ספרות', '1, 2, 3'], ['אותיות', 'א, ב, ג'], ['כוכביות', '*, **, ***']]} />
          <Choice id="anchor.brackets" label={he ? 'סוגריים סביב הסימן' : 'Brackets round the mark'} opts={[['ללא', he ? 'בלי' : 'None'], ['( )', '(א)'], ['[ ]', '[א]']]} />
          <Choice id="notes.restart" label={he ? 'המספור מתחיל מחדש' : 'Numbering starts again'} opts={[['ללא', he ? 'אף פעם (רציף)' : 'Never (continuous)'], ['עמוד', he ? 'בכל עמוד' : 'Every page'], ['פרק', he ? 'בכל פרק' : 'Every chapter']]} />
          <Choice id="hagah.mark" label={he ? 'הגהות בתוך הטקסט' : 'Hagahos in the text'} opts={[['ללא', he ? 'כמו בקובץ' : 'As in the file'], ['סוגריים מרובעים', '[ ]'], ['עיגול', '( )'], ['מסולסלים', '{ }']]} />
          <Choice id="notes.maxArea" label={he ? 'שטח מרבי להערות (אחוז מהעמוד)' : 'Most of the page the notes may take'} opts={[20, 25, 33, 50].map(n => [String(n), `${n}%`] as [string, string])} />
          <button type="button" onClick={() => { setStyleRole('footnote'); setArea('styles'); }} className="mt-2 text-sm text-[var(--ui-accent)] hover:underline inline-flex items-center gap-1" data-testid="book-design-notes-style">
            {he ? 'הגופן והגודל של ההערות — בסגנון "הערות שוליים"' : 'The notes\' font and size — in the "Footnotes" style'}
            <Forward className="w-3.5 h-3.5" />
          </button>
        </Panel>
        {/* v0.10.89 (the user's notes on 0.10.85) — several commentaries on one
            text: each its own mark, and the space between them */}
        {commentaryBands.length > 0 && (
          <Panel
            title={he ? 'המפרשים' : 'The commentaries'}
            hint={he ? 'לכל מפרש סוג ציון משלו, והרווח בין מפרש למפרש.' : 'Each commentary its own kind of mark, and the space between commentaries.'}
            testId="book-design-panel-commentaries"
          >
            <div className="space-y-2">
              {commentaryBands.map(b => {
                const own = designSettings.pageElements?.commentaryMarkStyles?.[b.key];
                const cur = own && own !== 'auto' ? own : 'auto';
                const auto = b.mark ?? 'paren';
                const ex = (st: string) => (st === 'square' ? '[א]' : st === 'curly' ? '{א}' : st === 'half' ? 'א)' : st === 'plain' ? 'א' : '(א)');
                return (
                  <label key={b.key} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[var(--ui-text-primary)] truncate">{b.title}</span>
                    <select
                      data-testid={`book-design-mark-${b.key}`}
                      value={cur}
                      onChange={e => {
                        const nextMap = { ...(designSettings.pageElements?.commentaryMarkStyles ?? {}) };
                        if (e.target.value === 'auto') delete nextMap[b.key];
                        else nextMap[b.key] = e.target.value;
                        onApply({ ...designSettings, pageElements: { ...designSettings.pageElements, commentaryMarkStyles: nextMap } }, `commentary mark(${b.title}: ${e.target.value})`);
                      }}
                      className="px-2 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm"
                    >
                      <option value="auto">{he ? `אוטומטי — ${ex(auto)}` : `Automatic — ${ex(auto)}`}</option>
                      <option value="paren">{he ? 'סוגריים עגולים (א)' : 'Round brackets (א)'}</option>
                      <option value="square">{he ? 'סוגריים מרובעים [א]' : 'Square brackets [א]'}</option>
                      <option value="curly">{he ? 'סוגריים מסולסלים {א}' : 'Curly brackets {א}'}</option>
                      <option value="half">{he ? 'סוגר אחד א)' : 'One bracket א)'}</option>
                      <option value="plain">{he ? 'בלי סוגריים — האות לבד' : 'No brackets — the letter alone'}</option>
                    </select>
                  </label>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Num id="sa.columnGap" label={he ? 'רווח בין מפרשים זה לצד זה' : 'Space side by side'} min={2} max={40} />
              <Num id="sa.bandGap" label={he ? 'רווח בין מפרשים זה מעל זה' : 'Space one above the other'} min={0} max={40} />
            </div>
          </Panel>
        )}
        <Panel title={he ? 'העיטור בין הטקסט להערות' : 'The ornament between the text and the notes'} testId="book-design-panel-separator">
          <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(120px,1fr))]">
            {FOOTNOTE_SEPARATOR_ORNAMENTS.map(o => (
              <button
                key={o.id}
                type="button"
                aria-pressed={orn === o.id}
                data-testid={`book-design-separator-${o.id}`}
                onClick={() => setFn({ separatorOrnament: o.id, showSeparatorRule: o.id !== 'none', showSeparatorLine: o.id !== 'none' }, `notes.separatorOrnament(${o.id})`)}
                className={`rounded-xl border p-2 flex flex-col items-center gap-1 ${orn === o.id ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)]'}`}
              >
                <svg viewBox="0 0 100 16" className="w-full h-4 text-[var(--ui-text-primary)]" aria-hidden="true" dangerouslySetInnerHTML={{ __html: o.previewSvg }} />
                <span className="text-xs">{he ? o.he : o.en}</span>
              </button>
            ))}
          </div>
          {orn !== 'none' && orn !== 'line' && (
            <label className="flex flex-col gap-1 mt-3 max-w-sm">
              <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'מילים בתוך העיטור (לא חובה)' : 'Words inside the ornament (optional)'}</span>
              <input
                type="text"
                defaultValue={fn?.separatorWords ?? ''}
                placeholder={he ? 'למשל: הערות' : 'e.g. Notes'}
                data-testid="book-design-separator-words"
                onBlur={e => e.target.value !== (fn?.separatorWords ?? '') && setFn({ separatorWords: e.target.value.slice(0, 40) }, 'notes.separatorWords')}
                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm"
                dir="auto"
              />
            </label>
          )}
        </Panel>
      </>
    );
  };

  const headArea = () => (
    <>
      {/* v0.10.85 (the user's document, item 30) — heading ornaments here too */}
      <HeadingOrnamentsPanel designSettings={designSettings} onApply={onApply} he={he} />
      <Panel title={he ? 'מספרי העמודים' : 'Page numbers'} testId="book-design-panel-numbers">
        <YesNo id="num.on" label={he ? 'מספרי עמודים בספר' : 'Page numbers in the book'} />
        {read('num.on') !== false && (
          <>
            <Choice id="num.style" label={he ? 'כתיבת המספר' : 'How the number is written'} opts={[['hebrew', he ? 'אותיות (א, ב, י״א…)' : 'Hebrew letters'], ['numbers', he ? 'מספרים (1, 2, 3)' : 'Numbers (1, 2, 3)']]} />
            <Choice id="num.pagePosition" label={he ? 'מיקום המספר' : 'Where the number goes'} />
            {read('num.style') === 'hebrew' && <YesNo id="num.geresh" label={he ? 'גרש וגרשיים (י״א)' : 'Geresh and gershayim (י״א)'} />}
            <YesNo id="num.dafPrefix" label={he ? 'לפני המספר: "דף"' : 'Before the number: "Daf"'} />
            <div className="mt-1"><Num id="num.startDaf" label={he ? 'המספר הראשון' : 'The first number'} min={1} max={9999} step={1} /></div>
          </>
        )}
        {/* v0.10.89 (the user's notes on 0.10.85) — the catchword can be turned off */}
        <YesNo id="footer.catchword" label={he ? 'המילה הראשונה של העמוד הבא בתחתית העמוד (שומר)' : 'The next page\'s first word at the foot (catchword)'} />
      </Panel>
      <Panel title={he ? 'הכותרת הרצה (בראש העמוד)' : 'The running head (top of the page)'} testId="book-design-panel-header">
        <YesNo id="header.on" label={he ? 'כותרת בראש כל עמוד' : 'A head at the top of every page'} />
        {read('header.on') !== false && (
          <>
            <Choice id="header.type" label={he ? 'מה כתוב בה' : 'What it says'} />
            <Choice id="header.position" label={he ? 'סידור' : 'Arrangement'} />
            <div className="flex flex-wrap gap-4 items-end mt-1">
              <label className="flex flex-col gap-1 min-w-[180px]">
                <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'גופן' : 'Font'}</span>
                <SpecValueControl item={getSpecItem('header.font')!} value={read('header.font')} onChange={change} fonts={fonts} testIdPrefix="book-design" roomy />
              </label>
              <Num id="header.size" label={he ? 'גודל ביחס לטקסט' : 'Size vs. the text'} min={50} max={300} step={5} />
              {/* v0.10.85 (the user's document) — how far the head sits from the text; the head can also be dragged up / down on the page */}
              <Num
                id="header.offset"
                label={he ? 'מרחק נוסף מהטקסט (גם בגרירה על העמוד)' : 'Extra distance from the text (or drag it on the page)'}
                min={-24}
                max={72}
                step={0.5}
                unit="pt"
                value={headerOffsetOf(designSettings)}
                onCommit={n => onApply(DesignSettingsEngine.updatePageElementsSettings(designSettings, { headerOffsetPt: Math.max(-24, Math.min(72, n)) }, 'user'), he ? 'מרחק הכותרת העליונה' : 'Running head distance')}
              />
              <label className="flex flex-col gap-1 min-w-[180px]">
                <span className="text-xs text-[var(--ui-text-secondary)]">{he ? 'טקסט קבוע באמצע' : 'Fixed centre text'}</span>
                <SpecValueControl item={getSpecItem('header.centerText')!} value={read('header.centerText')} onChange={change} testIdPrefix="book-design" roomy />
              </label>
            </div>
          </>
        )}
      </Panel>
      <PageVariablesPanel designSettings={designSettings} onApply={onApply} he={he} hideSections />
      <SideHeadingsPanel designSettings={designSettings} onApply={onApply} he={he} />
    </>
  );

  // v0.10.83 (the user's document, B10) — designed title pages, heading
  // ornaments and design packs.
  const titleArea = () => {
    const tp = designSettings.titlePage;
    return (
      <>
        <Panel title={he ? 'עמוד שער' : 'Title page'} hint={he ? 'בחרו עיצוב — הוא ממלא את כל העמוד הראשון של הספר, והשם, המחבר והפרטים נכנסים למקומות שבעיצוב. גררו טקסט בדף כדי להזיז אותו, ולחיצה כפולה עורכת אותו.' : 'Pick a design — it fills the whole first page, and the title, author and details go into the design\'s own places. Drag any text on the page to move it; double-click it to edit.'} testId="book-design-panel-title">
          {/* v0.10.88 — the cover designs replace the old title-page templates */}
          <CoverDesignGallery titlePage={tp} he={he} onApply={(nextTp, summary) => onApply({ ...designSettings, titlePage: nextTp }, summary)} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {tp?.enabled && onEditTitlePage && (
              <button type="button" data-testid="book-design-title-edit" onClick={onEditTitlePage} className="px-3 py-1.5 rounded-lg bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] text-sm font-semibold hover:bg-[var(--ui-accent-hover)]">
                {he ? 'עריכת עמוד השער' : 'Edit the title page'}
              </button>
            )}
            {tp?.enabled && (
              <button type="button" data-testid="book-design-title-remove" onClick={() => onApply({ ...designSettings, titlePage: { ...tp, enabled: false } }, he ? 'בלי עמוד שער' : 'No title page')} className="px-3 py-1.5 rounded-lg border border-[var(--ui-border)] text-sm hover:bg-[var(--ui-hover)]">
                {he ? 'בלי עמוד שער' : 'No title page'}
              </button>
            )}
          </div>
        </Panel>

        <Panel title={he ? 'ספריית עיטורים' : 'Ornament library'} hint={he ? 'בחרו עיטור, ואז איפה הוא יופיע — עם כל פרק או כותרת, או בין הטקסט להערות.' : 'Pick an ornament, then where it goes — with every chapter or heading, or between the text and the notes.'} testId="book-design-panel-ornaments">
          <OrnamentGallery designSettings={designSettings} onApply={onApply} he={he} />
        </Panel>

        <HeadingOrnamentsPanel designSettings={designSettings} onApply={onApply} he={he} />

        <Panel title={he ? 'חבילות עיצוב' : 'Design packs'} hint={he ? 'עמודי שער, מסגרות ועיטורים נוספים, מעוצבים במיוחד — לרכישה.' : 'More title pages, frames and ornaments, specially designed — to buy.'} testId="book-design-panel-packs">
          <div className="flex flex-wrap items-center gap-3">
            {DESIGN_PACKS_URL ? (
              <a href={DESIGN_PACKS_URL} target="_blank" rel="noopener noreferrer" data-testid="book-design-packs-buy" className="px-3 py-1.5 rounded-lg bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] text-sm font-semibold hover:bg-[var(--ui-accent-hover)]">
                {he ? 'לרכישת חבילות עיצוב' : 'Buy design packs'}
              </a>
            ) : (
              <span data-testid="book-design-packs-soon" className="px-3 py-1.5 rounded-lg border border-dashed border-[var(--ui-border-strong)] text-sm text-[var(--ui-text-secondary)]">
                {he ? 'חבילות עיצוב לרכישה — בקרוב' : 'Design packs to buy — coming soon'}
              </span>
            )}
          </div>
        </Panel>
      </>
    );
  };

  const tocArea = () => (
    <>
      <Panel title={he ? 'תוכן העניינים' : 'Table of contents'} testId="book-design-panel-toc">
        <YesNo id="special.toc" label={he ? 'תוכן עניינים בספר' : 'A table of contents in the book'} />
        {read('special.toc') === true && <TocOptionsPanel designSettings={designSettings} onApply={onApply} he={he} />}
      </Panel>
      {/* v0.10.85 (the user's document) — the indexes really are built: from
          the book's text on this computer (or by the AI assistant when it
          has a key), set as pages at the end of the book. */}
      <Panel
        title={he ? 'מפתחות' : 'Indexes'}
        hint={he ? 'המפתחות נבנים מטקסט הספר ומתווספים כעמודים בסוף הספר: מקורות — מראי מקומות בסוגריים; שמות — רבי / רב / ר׳ והשם; עניינים — כותרות הספר.' : 'The indexes are built from the book\'s text and added as pages at the end: sources — references in brackets; names — Rabbi / Rav and the name; topics — the book\'s headings.'}
        testId="book-design-panel-indexes"
      >
        <YesNo id="special.indexSources" label={he ? 'מפתח מקורות' : 'Index of sources'} />
        <YesNo id="special.indexNames" label={he ? 'מפתח שמות' : 'Index of names'} />
        <YesNo id="special.indexTopics" label={he ? 'מפתח עניינים' : 'Index of topics'} />
      </Panel>
      <Panel title={he ? 'תבניות' : 'Templates'} hint={he ? 'שמרו את כל עיצוב הספר (גודל, שוליים, סגנונות, כותרות) כתבנית, והחילו אותה על ספר אחר בלחיצה.' : 'Save the whole design (size, margins, styles, heads) as a template, and apply it to another book in one click.'} testId="book-design-panel-templates">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={templateName}
            onChange={e => setTemplateName(e.target.value)}
            placeholder={he ? 'שם התבנית' : 'Template name'}
            data-testid="book-design-template-name"
            className="px-2.5 py-1.5 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm w-56"
          />
          <button
            type="button"
            data-testid="book-design-template-save"
            onClick={() => {
              const name = templateName.trim() || (bookTitle ? `${bookTitle}` : he ? 'תבנית' : 'Template');
              const { bookSpec: _drop, ...rest } = designSettings;
              void _drop;
              const list = [{ id: `t${Date.now()}`, name, savedAt: Date.now(), settings: { ...rest, bookSpec: designSettings.bookSpec } as ProfessionalDesignSettings }, ...templates.filter(t => t.name !== name)];
              if (storeTemplates(list)) { setTemplates(list); setTemplateName(''); flash(he ? 'התבנית נשמרה' : 'Template saved'); }
              else flash(he ? 'לא ניתן לשמור (אין מקום)' : 'Could not save (no room)', true);
            }}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold text-sm"
          >
            {he ? 'שמירת העיצוב כתבנית' : 'Save the design as a template'}
          </button>
        </div>
        {templates.length > 0 && (
          <ul className="mt-3 divide-y divide-[var(--ui-border)] border border-[var(--ui-border)] rounded-xl" data-testid="book-design-templates">
            {templates.map(tpl => (
              <li key={tpl.id} className="flex items-center gap-2 px-3 py-2">
                <span className="flex-1 min-w-0 truncate font-semibold text-sm">{tpl.name}</span>
                <span className="text-[11px] text-[var(--ui-text-muted)]">{new Date(tpl.savedAt).toLocaleDateString(he ? 'he-IL' : 'en-US')}</span>
                <button
                  type="button"
                  className="px-2.5 py-1 rounded-md border border-[var(--ui-border-strong)] text-xs hover:bg-[var(--ui-surface-hover)] inline-flex items-center gap-1"
                  onClick={() => {
                    // the book keeps its own type (layout); everything else is the template's
                    const next = { ...tpl.settings, layout: designSettings.layout } as ProfessionalDesignSettings;
                    const safety = DesignSettingsEngine.sanitizeAndEnforceHardRules(next);
                    onApply(safety.settings, he ? `תבנית: ${tpl.name}` : `Template: ${tpl.name}`);
                    saved(safety.warnings);
                  }}
                >
                  <Check className="w-3 h-3" />
                  {he ? 'החלה על הספר' : 'Apply to the book'}
                </button>
                <button
                  type="button"
                  title={he ? 'מחיקה' : 'Delete'}
                  className="p-1 text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)]"
                  onClick={() => { const list = templates.filter(t => t.id !== tpl.id); storeTemplates(list); setTemplates(list); }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );

  // ------------------------------------------------------------- screens
  const homeView = (
    <div data-testid="book-design-home">
      {!docked && <h1 className="text-2xl font-bold text-[var(--ui-text-primary)]">{he ? 'הגדרות הספר' : 'Book settings'}</h1>}
      <p className={`text-[var(--ui-text-secondary)] ${docked ? 'text-sm mb-3' : 'mt-1 mb-5'}`}>
        {he ? 'בחרו נושא. לא חייבים לשנות כלום — ברירות המחדל כבר מתאימות לספר.' : 'Pick a topic. You don\'t have to change anything — the defaults already suit the book.'}
      </p>
      <div className={docked ? 'flex flex-col gap-2' : 'grid gap-3 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]'}>
        {AREAS.map((a, ai) => (
          <button
            key={a.id}
            type="button"
            data-testid={`book-design-area-${a.id}`}
            onClick={() => { setQuery(''); setArea(a.id); }}
            className={`${card} ${docked ? 'p-3 min-h-0' : 'p-4 min-h-[112px]'} text-start flex flex-col gap-1.5 hover:border-[var(--ui-accent)] hover:shadow-[var(--ui-floating-shadow)] transition-all`}
          >
            <b className="text-base text-[var(--ui-text-primary)]">{docked && <span className="text-[var(--ui-accent)] me-1.5 tabular-nums">{ai + 1}.</span>}{he ? a.he : a.en}</b>
            <p className="text-sm text-[var(--ui-text-secondary)] leading-relaxed">{he ? a.descHe : a.descEn}</p>
            <span className="mt-auto text-xs text-[var(--ui-accent)] flex items-center gap-1">
              {he ? 'פתיחה' : 'Open'}
              <Forward className="w-3.5 h-3.5" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );

  const areaView = (() => {
    if (!area) return null;
    const a = AREAS.find(x => x.id === area)!;
    return (
      <div data-testid={`book-design-area-view-${area}`}>
        <div className="flex items-center gap-3 flex-wrap mb-2">
          <button type="button" data-testid="book-design-back" onClick={() => setArea(null)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)] text-sm">
            <Back className="w-4 h-4" />
            {he ? 'כל הנושאים' : 'All topics'}
          </button>
          <h1 className={`${docked ? 'text-lg' : 'text-2xl'} font-bold text-[var(--ui-text-primary)]`}>{he ? a.he : a.en}</h1>
        </div>
        <p className="text-[var(--ui-text-secondary)] mb-4">{he ? a.descHe : a.descEn}</p>
        {area === 'page' && pageArea()}
        {area === 'styles' && stylesArea()}
        {area === 'para' && paraArea()}
        {area === 'notes' && notesArea()}
        {area === 'head' && headArea()}
        {area === 'title' && titleArea()}
        {area === 'toc' && tocArea()}
      </div>
    );
  })();

  const searchView = (
    <div data-testid="book-design-results">
      <h1 className="text-2xl font-bold text-[var(--ui-text-primary)]">{he ? 'תוצאות חיפוש' : 'Search results'}</h1>
      <p className="text-[var(--ui-text-secondary)] mt-1 mb-4">
        {he ? `${hits.length} הגדרות עבור "${query.trim()}"` : `${hits.length} settings for "${query.trim()}"`}
      </p>
      {hits.some(i => isStyleId(i.id)) && stylePicker}
      {hits.length > 0 && (
        <div className={card}>
          {hits.map(it => (
            <div key={it.id}>
              <button type="button" className="px-4 pt-2.5 text-[11px] text-[var(--ui-accent)] hover:underline" onClick={() => { setQuery(''); setArea(areaOfId(it.id)); }}>
                {(() => { const a = AREAS.find(x => x.id === areaOfId(it.id))!; return he ? a.he : a.en; })()}
              </button>
              {row(it)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
  void ALL_SETTINGS_AREAS;
  void settingsAreaOf;

  return (
    <div
      ref={rootRef}
      dir={dir}
      role={docked ? 'complementary' : 'dialog'}
      aria-modal={docked ? undefined : true}
      aria-label={he ? 'הגדרות הספר' : 'Book settings'}
      data-testid={docked ? 'book-design-docked' : 'book-design'}
      className={docked
        ? 'h-full min-h-0 flex flex-col bg-[var(--ui-app-bg)] text-[14px] text-[var(--ui-text-primary)] border-s border-[var(--ui-border)]'
        : 'fixed inset-0 z-[60] flex flex-col bg-[var(--ui-app-bg)] text-[15px] text-[var(--ui-text-primary)] keter-view-enter'}
    >
      <BsCtx.Provider value={{ read, change, he }}>
      <header className="flex items-center gap-3 flex-wrap px-4 py-2.5 bg-[var(--ui-surface)] border-b border-[var(--ui-border)]">
        <span className="font-extrabold text-[var(--ui-accent)] text-[17px]">{he ? 'הגדרות הספר' : 'Book settings'}</span>
        {!docked && (bookTitle || bookTypeLabel) && (
          <span className="text-[13px] text-[var(--ui-text-secondary)] truncate max-w-[40vw]">
            {[bookTitle, bookTypeLabel].filter(Boolean).join(' · ')}
          </span>
        )}
        <span className="flex-1" />
        <label className="relative">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-2.5 text-[var(--ui-text-muted)] pointer-events-none" />
          <input
            type="search"
            value={query}
            ref={searchRef}
            onChange={e => setQuery(e.target.value)}
            data-testid="book-design-search"
            placeholder={he ? 'חיפוש בכל ההגדרות (Ctrl+K)' : 'Search all settings (Ctrl+K)'}
            aria-label={he ? 'חיפוש בכל ההגדרות' : 'Search all settings'}
            className={`${docked ? 'w-[min(200px,40vw)]' : 'w-[min(260px,60vw)]'} ps-8 pe-3 py-2 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-sm focus:outline-none focus:border-[var(--ui-accent)]`}
          />
        </label>
      </header>

      <main ref={mainRef} className={`flex-1 overflow-auto ${docked ? 'px-3 pt-3 pb-6' : 'px-4 sm:px-5 pt-6 pb-8'}`}>
        <div className={`mx-auto ${docked ? '' : area && !q ? 'max-w-[1220px] lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-6' : 'max-w-[1000px]'}`}>
          {area && !q && !docked && (
            <nav aria-label={he ? 'נושאים' : 'Topics'} data-testid="book-design-rail" className="hidden lg:block">
              <div className="sticky top-0 space-y-1">
                {AREAS.map(x => (
                  <button
                    key={x.id}
                    type="button"
                    aria-current={x.id === area ? 'page' : undefined}
                    data-testid={`book-design-rail-${x.id}`}
                    onClick={() => setArea(x.id)}
                    className={`w-full text-start px-3 py-2 rounded-lg text-sm ${x.id === area ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-bold' : 'hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)]'}`}
                  >
                    {he ? x.he : x.en}
                  </button>
                ))}
              </div>
            </nav>
          )}
          <div className="min-w-0">{q ? searchView : area ? areaView : homeView}</div>
        </div>
      </main>

      {/* A33 — "סיום" at the bottom */}
      <footer className="flex items-center justify-end gap-3 px-4 py-3 bg-[var(--ui-surface)] border-t border-[var(--ui-border)]">
        <span className="text-xs text-[var(--ui-text-secondary)] me-auto">{he ? 'כל שינוי נשמר בספר מיד.' : 'Every change is saved to the book at once.'}</span>
        <button type="button" data-testid="book-design-close" onClick={onClose} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] font-bold text-sm min-h-[42px]">
          <Check className="w-4 h-4" />
          {he ? 'סיום' : 'Done'}
        </button>
      </footer>

      <div
        aria-live="polite"
        className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-[62] max-w-[90vw] px-4 py-2.5 rounded-xl text-sm shadow-lg transition-opacity ${notice ? 'opacity-100' : 'opacity-0 pointer-events-none'} ${notice?.warn ? 'bg-[var(--ui-warning-bg)] text-[var(--ui-warning)] border border-[var(--ui-warning)]' : 'bg-[#1d1d1f] text-white'}`}
      >
        {notice?.text}
      </div>
      </BsCtx.Provider>
    </div>
  );
};
