/**
 * Feature strings — every layout rule Keter knows, as a small named,
 * reusable string ("chalon(pt=18)", "opening-words(count=1, scale=1.12)").
 *
 * The user (2026-12-01): "instead of me telling you what to do for every
 * sefer type … every feature that's in a sefer is a string which can also
 * be used in different sefer types, and these strings are also used when a
 * user edits a layout that's not an existing sefer type."
 *
 * So:
 *  - each trained sefer type is a LIST of feature strings
 *    (sefer-profiles.ts) — no per-type code;
 *  - the same string works on any book (a chalon on a Siddur, a split title
 *    head on a one-column sefer, …);
 *  - a custom layout / template carries its own list, applied the same way;
 *  - the Design panel reads the strings back from a book (`detectFeatures`)
 *    so the user sees, adds and removes them.
 *
 * Syntax: `id` or `id(key=value, key=value)`; a lone value fills the first
 * parameter (`engine(rav_text)`). Values are numbers, true/false, or text
 * (quotes optional). Several roles join with `+`
 * (`hanging-indent(roles=primary_comment+secondary_comment)`).
 */
import type { ProfessionalDesignSettings, ParagraphStyleSettings, CharacterStyleSettings } from '../types/design-settings';
import { DEFAULT_OPENING_DECORATION, DEFAULT_RUNNING_HEADER_SETTINGS } from '../types/design-settings';
import type { BookLayoutType, ContentRole, ParagraphIndentMode } from '../types/typesetter';
import { DesignSettingsEngine } from './design-settings-engine';
import { applyVilnaProportions } from './vilna-shas';
import { OPENING_BOX_STYLES } from './ornament-frames';
import { getSpecItem, specStrings, writeSpec } from './book-spec';
import type { SeferType } from './sefer-type';

export type FeatureValue = number | boolean | string;
export type FeatureParams = Record<string, FeatureValue>;

export type FeatureCategory =
  | 'text' //        letters: font, size, spacing between words / letters
  | 'paragraph' //   alignment, indents, chalon, opening words, spacing
  | 'headings' //    chapter / parsha / section titles
  | 'columns' //     columns, gutter, rule, headings in the column
  | 'head-foot' //   running head, catchword
  | 'folio' //       page numbers
  | 'talmud' //      Gemara-page rules (dibbur, frame, proportions)
  | 'page' //       page size and margins
  | 'engine'; //     which page engine and which sefer type

export interface FeatureParamDef {
  key: string;
  type: 'number' | 'boolean' | 'text' | 'choice' | 'roles';
  default?: FeatureValue;
  choices?: ReadonlyArray<string>;
  min?: number;
  max?: number;
  labelHe: string;
  labelEn: string;
}

export interface FeatureDef {
  id: string;
  category: FeatureCategory;
  labelHe: string;
  labelEn: string;
  descriptionHe: string;
  params: ReadonlyArray<FeatureParamDef>;
  apply: (s: ProfessionalDesignSettings, p: FeatureParams) => ProfessionalDesignSettings;
  /** Back to neutral (the Design panel's remove). Absent: it cannot be removed, only replaced. */
  remove?: (s: ProfessionalDesignSettings, p: FeatureParams) => ProfessionalDesignSettings;
  /** Is it on in these settings, and with what values? (null: off) */
  detect?: (s: ProfessionalDesignSettings) => FeatureParams | null;
  /** Bookkeeping, not offered in the Add list. */
  internal?: boolean;
}

const E = DesignSettingsEngine;
const PT_PER_MM = 72 / 25.4;
const COMMENTARY_ROLES = 'primary_comment+secondary_comment+tertiary_comment';
const ROLE_CHOICES = ['main_source', 'primary_comment', 'secondary_comment', 'tertiary_comment', 'chapter', 'heading', 'subtitle', 'main_title', 'verse', 'footnote'] as const;

const role = (def: string): FeatureParamDef => ({ key: 'role', type: 'choice', default: def, choices: ROLE_CHOICES, labelHe: 'סגנון', labelEn: 'Style' });
const roles = (def: string): FeatureParamDef => ({ key: 'roles', type: 'roles', default: def, labelHe: 'סגנונות', labelEn: 'Styles' });
const on: FeatureParamDef = { key: 'on', type: 'boolean', default: true, labelHe: 'פעיל', labelEn: 'On' };
const r = (p: FeatureParams, key = 'role') => String(p[key]) as ContentRole;
const rolesOf = (p: FeatureParams) => String(p.roles).split('+').map(x => x.trim()).filter(Boolean) as ContentRole[];
const para = (s: ProfessionalDesignSettings, rl: ContentRole | string) => E.resolveStyle(s, { role: rl as ContentRole }).paragraph;
const chr = (s: ProfessionalDesignSettings, rl: ContentRole | string) => E.resolveStyle(s, { role: rl as ContentRole }).character;
const num = (v: FeatureValue | undefined) => (typeof v === 'number' ? v : v === undefined || v === '' ? undefined : Number(v));
const round = (v: number, step = 100) => Math.round(v * step) / step;
const setPara = (s: ProfessionalDesignSettings, rl: ContentRole, patch: Partial<ParagraphStyleSettings>) => E.updateRoleParagraphStyle(s, rl, patch, 'ai');
const setChar = (s: ProfessionalDesignSettings, rl: ContentRole, patch: Partial<CharacterStyleSettings>) => E.updateRoleCharacterStyle(s, rl, patch, 'ai');

const CHALON_MODES: Record<string, ParagraphIndentMode> = {
  'second-line': 'chalon_second_line',
  window: 'chalon_window',
  all: 'chalon_all',
  // v0.10.50 — the window ends where the opening word ends
  'opening-word': 'chalon_opening_word',
};

export const FEATURES: ReadonlyArray<FeatureDef> = Object.freeze<FeatureDef[]>([
  // ── text ──────────────────────────────────────────────────────────────
  {
    id: 'body-font', category: 'text', labelHe: 'גופן וגודל', labelEn: 'Font and size',
    descriptionHe: 'הגופן והגודל של סגנון (גוף הטקסט כברירת מחדל).',
    params: [
      { key: 'family', type: 'text', labelHe: 'גופן', labelEn: 'Font' },
      { key: 'size', type: 'number', min: 6, max: 40, labelHe: 'גודל (pt)', labelEn: 'Size (pt)' },
      role('main_source'),
    ],
    apply: (s, p) => setChar(s, r(p), {
      ...(p.family ? { fontFamily: String(p.family) } : {}),
      ...(num(p.size) !== undefined ? { fontSizePt: num(p.size) } : {}),
    }),
    detect: s => ({ family: chr(s, 'main_source').fontFamily, size: chr(s, 'main_source').fontSizePt }),
  },
  {
    id: 'leading', category: 'text', labelHe: 'ריווח שורות', labelEn: 'Line spacing',
    descriptionHe: 'המרחק בין שורה לשורה בנקודות.',
    params: [{ key: 'pt', type: 'number', default: 16.5, min: 6, max: 60, labelHe: 'מרחק (pt)', labelEn: 'Pitch (pt)' }, role('main_source')],
    apply: (s, p) => {
      const pt = num(p.pt)!;
      const size = chr(s, r(p)).fontSizePt || 1;
      return setPara(s, r(p), { lineSpacingRatio: Math.round((pt / size) * 1000) / 1000, leadingPt: pt });
    },
    detect: s => { const l = para(s, 'main_source').leadingPt; return l ? { pt: l } : null; },
  },
  {
    id: 'kashya', category: 'text', labelHe: 'יישור במרווחי מילים (כשיא)', labelEn: 'Justify by word spacing (kashya)',
    descriptionHe: 'שורה מלאה מושגת בהרחבת הרווחים בין המילים — הספר הקלאסי.',
    params: [{ key: 'ratio', type: 'number', default: 1.15, min: 1, max: 2, labelHe: 'הרחבה מרבית', labelEn: 'Max widening' }],
    apply: (s, p) => setChar(s, 'main_source', { wordSpacingRatio: num(p.ratio), trackingEm: 0 }),
    remove: s => setChar(s, 'main_source', { wordSpacingRatio: 1 }),
    detect: s => { const c = chr(s, 'main_source'); return (c.wordSpacingRatio ?? 1) > 1 && !(c.trackingEm ?? 0) ? { ratio: c.wordSpacingRatio! } : null; },
  },
  {
    id: 'tracking', category: 'text', labelHe: 'ריווח אותיות', labelEn: 'Letter spacing (tracking)',
    descriptionHe: 'ריווח קבוע בין האותיות — מהדורה מודרנית.',
    params: [{ key: 'em', type: 'number', default: 0.02, min: 0, max: 0.2, labelHe: 'ריווח (em)', labelEn: 'Tracking (em)' }],
    apply: (s, p) => setChar(s, 'main_source', { wordSpacingRatio: 1, trackingEm: num(p.em) }),
    remove: s => setChar(s, 'main_source', { trackingEm: 0 }),
    detect: s => { const t = chr(s, 'main_source').trackingEm ?? 0; return t > 0 ? { em: t } : null; },
  },

  // ── paragraph ─────────────────────────────────────────────────────────
  {
    id: 'justify', category: 'paragraph', labelHe: 'יישור לשני הצדדים', labelEn: 'Justified',
    descriptionHe: 'בלוק מלא — השורות מגיעות לשני השוליים.',
    params: [role('main_source')],
    apply: (s, p) => E.applyTypographyRule(s, 'justify', r(p)),
    remove: (s, p) => setPara(s, r(p), { alignment: 'right' }),
    detect: s => (para(s, 'main_source').alignment === 'justify' ? { role: 'main_source' } : null),
  },
  {
    id: 'solid-block', category: 'paragraph', labelHe: 'בלוק אחיד', labelEn: 'Solid block',
    descriptionHe: 'בלוק מיושר אחד בלי הזחה, שורה אחרונה לימין (גוף הגמרא בווילנא).',
    params: [role('main_source')],
    apply: (s, p) => E.updateRoleStyle(s, r(p), { paragraph: { alignment: 'justify', lastLineAlignment: 'right', firstLineIndentPt: 0, hangingIndentPt: 0 } }, 'user', 'solid block').settings,
  },
  {
    id: 'no-indent', category: 'paragraph', labelHe: 'ללא הזחה', labelEn: 'No indent',
    descriptionHe: 'אין הזחה בשורה הראשונה ולא בשורות שאחריה.',
    params: [role('main_source')],
    apply: (s, p) => setPara(s, r(p), { firstLineIndentPt: 0, hangingIndentPt: 0 }),
  },
  {
    id: 'first-line-indent', category: 'paragraph', labelHe: 'הזחת שורה ראשונה', labelEn: 'First-line indent',
    descriptionHe: 'השורה הראשונה של כל פסקה פנימה (שו״ת, מוסר).',
    params: [{ key: 'pt', type: 'number', default: 12, min: 0, max: 72, labelHe: 'הזחה (pt)', labelEn: 'Indent (pt)' }, role('main_source')],
    apply: (s, p) => setPara(s, r(p), { firstLineIndentPt: num(p.pt), hangingIndentPt: 0 }),
    remove: (s, p) => setPara(s, r(p), { firstLineIndentPt: 0 }),
    detect: s => { const q = para(s, 'main_source'); return q.firstLineIndentPt > 0 && (q.indentMode ?? 'first_line') === 'first_line' ? { pt: q.firstLineIndentPt } : null; },
  },
  {
    id: 'hanging-indent', category: 'paragraph', labelHe: 'הזחה מהשורה השנייה', labelEn: 'Second-line (hanging) indent',
    descriptionHe: 'כל השורות אחרי הראשונה פנימה (המפרשים; פסוק במקראות גדולות).',
    params: [{ key: 'pt', type: 'number', default: 12, min: 0, max: 72, labelHe: 'הזחה (pt)', labelEn: 'Indent (pt)' }, roles(COMMENTARY_ROLES)],
    apply: (s, p) => {
      let next = s;
      for (const rl of rolesOf(p)) next = setPara(next, rl, { firstLineIndentPt: 0, hangingIndentPt: num(p.pt) });
      return next;
    },
    remove: (s, p) => {
      let next = s;
      for (const rl of rolesOf(p)) next = setPara(next, rl, { hangingIndentPt: 0 });
      return next;
    },
    detect: s => {
      const found = (['main_source', 'primary_comment', 'secondary_comment', 'tertiary_comment'] as const).filter(rl => para(s, rl).hangingIndentPt > 0 && !String(para(s, rl).indentMode ?? '').startsWith('chalon'));
      return found.length ? { pt: para(s, found[0]).hangingIndentPt, roles: found.join('+') } : null;
    },
  },
  {
    id: 'second-line-indent', category: 'paragraph', labelHe: 'הזחת שורה שנייה (12pt)', labelEn: 'Second-line indent (12pt)',
    descriptionHe: 'כלל הטיפוגרפיה הקבוע: הזחה תלויה של 12 נקודות.',
    params: [role('main_source')],
    apply: (s, p) => E.applyTypographyRule(s, 'second_line_indent', r(p)),
  },
  {
    id: 'chalon', category: 'paragraph', labelHe: 'חלון', labelEn: 'Chalon (window)',
    descriptionHe: 'השורה השנייה של הפסקה מתחילה מתחת למילה השנייה של השורה הראשונה — החלון ברוחב מילת הפתיחה, כמו בספרים (או הזחה קבועה, מספר שורות, או כולן).',
    params: [
      { key: 'pt', type: 'number', default: 18, min: 0, max: 72, labelHe: 'הזחה (pt)', labelEn: 'Indent (pt)' },
      { key: 'mode', type: 'choice', default: 'opening-word', choices: Object.keys(CHALON_MODES), labelHe: 'סוג', labelEn: 'Kind' },
      { key: 'lines', type: 'number', default: 2, min: 1, max: 6, labelHe: 'שורות', labelEn: 'Lines' },
      role('main_source'),
    ],
    apply: (s, p) => {
      const mode = CHALON_MODES[String(p.mode)] ?? 'chalon_opening_word';
      return setPara(s, r(p), { indentMode: mode, chalonIndentPt: num(p.pt), ...(mode === 'chalon_window' ? { chalonLineCount: num(p.lines) } : {}) });
    },
    remove: (s, p) => setPara(s, r(p), { indentMode: 'none', firstLineIndentPt: 0, hangingIndentPt: 0 }),
    detect: s => {
      const q = para(s, 'main_source');
      const mode = Object.entries(CHALON_MODES).find(([, v]) => v === q.indentMode)?.[0];
      return mode ? { pt: q.chalonIndentPt ?? 18, mode, ...(mode === 'window' ? { lines: q.chalonLineCount ?? 2 } : {}) } : null;
    },
  },
  {
    id: 'opening-words', category: 'paragraph', labelHe: 'מילות פתיחה', labelEn: 'Opening words',
    descriptionHe: 'המילים הראשונות של כל פסקה מודגשות, ואפשר גם גדולות יותר ובגופן אחר.',
    params: [
      { key: 'count', type: 'number', default: 1, min: 0, max: 6, labelHe: 'מילים', labelEn: 'Words' },
      { key: 'scale', type: 'number', min: 1, max: 1.6, labelHe: 'הגדלה', labelEn: 'Enlarge' },
      { key: 'font', type: 'text', labelHe: 'גופן', labelEn: 'Font' },
      role('main_source'),
    ],
    apply: (s, p) => setPara(s, r(p), {
      ...(p.font ? { openingWordsFontFamily: String(p.font) } : {}),
      ...(num(p.scale) !== undefined ? { openingWordsScale: num(p.scale) } : {}),
      openingWordsBold: num(p.count),
    }),
    remove: (s, p) => setPara(s, r(p), { openingWordsBold: 0, openingWordsScale: 1, openingWordsFontFamily: undefined }),
    detect: s => {
      const q = para(s, 'main_source');
      if (!(q.openingWordsBold ?? 0)) return null;
      return { count: q.openingWordsBold!, ...(q.openingWordsScale && q.openingWordsScale !== 1 ? { scale: q.openingWordsScale } : {}), ...(q.openingWordsFontFamily ? { font: q.openingWordsFontFamily } : {}) };
    },
  },
  {
    id: 'paragraph-space', category: 'paragraph', labelHe: 'רווח בין פסקאות', labelEn: 'Space between paragraphs',
    descriptionHe: 'רווח לפני ואחרי כל פסקה בנקודות (שורה ריקה = מרחק שורה).',
    params: [
      { key: 'before', type: 'number', min: 0, max: 60, labelHe: 'לפני (pt)', labelEn: 'Before (pt)' },
      { key: 'after', type: 'number', min: 0, max: 60, labelHe: 'אחרי (pt)', labelEn: 'After (pt)' },
      role('main_source'),
    ],
    apply: (s, p) => setPara(s, r(p), {
      ...(num(p.before) !== undefined ? { spaceBeforePt: num(p.before) } : {}),
      ...(num(p.after) !== undefined ? { spaceAfterPt: num(p.after) } : {}),
    }),
    remove: (s, p) => setPara(s, r(p), { spaceBeforePt: 0, spaceAfterPt: 0 }),
    detect: s => { const q = para(s, 'main_source'); return q.spaceAfterPt > 0 || q.spaceBeforePt > 0 ? { before: q.spaceBeforePt, after: q.spaceAfterPt } : null; },
  },
  {
    id: 'last-line', category: 'paragraph', labelHe: 'שורה אחרונה', labelEn: 'Last line',
    descriptionHe: 'יישור השורה האחרונה הקצרה של פסקה (ממורכזת תחת הפסקה).',
    params: [{ key: 'align', type: 'choice', default: 'center', choices: ['right', 'center', 'justify'], labelHe: 'יישור', labelEn: 'Alignment' }, role('main_source')],
    apply: (s, p) => setPara(s, r(p), { lastLineAlignment: String(p.align) as ParagraphStyleSettings['lastLineAlignment'] }),
    remove: (s, p) => setPara(s, r(p), { lastLineAlignment: 'right' }),
    detect: s => { const a = para(s, 'main_source').lastLineAlignment; return a && a !== 'right' ? { align: a } : null; },
  },

  {
    id: 'line-fill', category: 'paragraph', labelHe: 'מילוי שורה', labelEn: 'Line fill',
    descriptionHe: 'השורה האחרונה של טור בעמוד, כשהטקסט ממשיך בעמוד הבא, נפרסת עד סוף השורה (כמו בגמרא ובמקראות גדולות).',
    params: [on, { key: 'min', type: 'number', default: 0, min: 0, max: 100, labelHe: 'רק אם השורה מלאה לפחות (%)', labelEn: 'Only when at least this full (%)' }],
    apply: (s, p) => ({ ...s, pageLayout: { ...s.pageLayout, lineFill: { enabled: p.on !== false, minFillPercent: num(p.min) ?? 0 } } }),
    remove: s => ({ ...s, pageLayout: { ...s.pageLayout, lineFill: { enabled: false } } }),
    detect: s => { const lf = s.pageLayout?.lineFill; return lf?.enabled ? { on: true, min: lf.minFillPercent ?? 0 } : null; },
  },

  // ── headings ──────────────────────────────────────────────────────────
  {
    id: 'center-title', category: 'headings', labelHe: 'כותרת ממורכזת', labelEn: 'Centred title',
    descriptionHe: 'כותרת הפרק / הפרשה באמצע.',
    params: [role('chapter')],
    apply: (s, p) => E.applyTypographyRule(s, 'center_title', r(p)),
    remove: (s, p) => setPara(s, r(p), { alignment: 'right' }),
    detect: s => (para(s, 'chapter').alignment === 'center' ? { role: 'chapter' } : null),
  },
  {
    id: 'heading-style', category: 'headings', labelHe: 'סגנון כותרת', labelEn: 'Heading style',
    descriptionHe: 'גופן, גודל, הדגשה, צבע, יישור ורווחים של כותרת.',
    params: [
      role('heading'),
      { key: 'font', type: 'text', labelHe: 'גופן', labelEn: 'Font' },
      { key: 'size', type: 'number', min: 6, max: 60, labelHe: 'גודל (pt)', labelEn: 'Size (pt)' },
      { key: 'bold', type: 'boolean', labelHe: 'מודגש', labelEn: 'Bold' },
      { key: 'color', type: 'text', labelHe: 'צבע', labelEn: 'Colour' },
      { key: 'align', type: 'choice', choices: ['right', 'center', 'justify'], labelHe: 'יישור', labelEn: 'Alignment' },
      { key: 'before', type: 'number', min: 0, max: 60, labelHe: 'רווח לפני', labelEn: 'Space before' },
      { key: 'after', type: 'number', min: 0, max: 60, labelHe: 'רווח אחרי', labelEn: 'Space after' },
    ],
    apply: (s, p) => {
      const character: Partial<CharacterStyleSettings> = {
        ...(p.font ? { fontFamily: String(p.font) } : {}),
        ...(p.bold !== undefined ? { isBold: p.bold === true || p.bold === 'true' } : {}),
        ...(num(p.size) !== undefined ? { fontSizePt: num(p.size) } : {}),
        ...(p.color ? { textColor: String(p.color) } : {}),
      };
      const paragraph: Partial<ParagraphStyleSettings> = {
        ...(p.align ? { alignment: String(p.align) as ParagraphStyleSettings['alignment'] } : {}),
        ...(num(p.before) !== undefined ? { spaceBeforePt: num(p.before) } : {}),
        ...(num(p.after) !== undefined ? { spaceAfterPt: num(p.after) } : {}),
      };
      let next = s;
      if (Object.keys(character).length) next = setChar(next, r(p), character);
      if (Object.keys(paragraph).length) next = setPara(next, r(p), paragraph);
      return next;
    },
  },

  // ── columns ───────────────────────────────────────────────────────────
  {
    id: 'columns', category: 'columns', labelHe: 'טורים', labelEn: 'Columns',
    descriptionHe: 'מספר הטורים והמרווח ביניהם.',
    params: [
      { key: 'count', type: 'number', default: 2, min: 1, max: 3, labelHe: 'טורים', labelEn: 'Columns' },
      { key: 'gap', type: 'number', min: 6, max: 48, labelHe: 'מרווח (pt)', labelEn: 'Gap (pt)' },
    ],
    apply: (s, p) => E.updateColumnSettings(s, { columnCount: num(p.count) as 1 | 2 | 3, ...(num(p.gap) !== undefined ? { columnGapPt: num(p.gap) } : {}) }, 'ai'),
    detect: s => (s.columns?.columnCount ?? 1) > 1 ? { count: s.columns.columnCount, gap: round(s.columns.columnGapPt) } : null,
  },
  {
    id: 'headings-in-column', category: 'columns', labelHe: 'כותרות בתוך הטור', labelEn: 'Headings inside the column',
    descriptionHe: 'כותרת פרשה / סימן יושבת בתוך הטור והטקסט ממשיך, לא על פני שני הטורים.',
    params: [on],
    apply: (s, p) => E.updateColumnSettings(s, { headingsInColumn: p.on !== false }, 'ai'),
    remove: s => E.updateColumnSettings(s, { headingsInColumn: false }, 'ai'),
    detect: s => (s.columns?.headingsInColumn ? {} : null),
  },
  {
    id: 'column-rule', category: 'columns', labelHe: 'קו בין הטורים', labelEn: 'Rule between columns',
    descriptionHe: 'קו דק בין שני הטורים.',
    params: [on],
    apply: (s, p) => E.updateColumnSettings(s, { columnRule: p.on !== false } as Record<string, boolean>, 'ai'),
    remove: s => E.updateColumnSettings(s, { columnRule: false } as Record<string, boolean>, 'ai'),
    detect: s => ((s.columns as { columnRule?: boolean } | undefined)?.columnRule ? {} : null),
  },

  // ── running head and foot ─────────────────────────────────────────────
  {
    id: 'heading-plaque', category: 'headings', labelHe: 'לוח מעוגל סביב הכותרת', labelEn: 'Rounded plaque around a heading',
    descriptionHe: 'מסגרת מעוגלת ומוצללת קלות סביב הכותרת (כמו שם הספר בעמוד הראשון).',
    params: [
      role('main_title'),
      on,
      { key: 'style', type: 'choice', default: 'rounded', choices: ['rounded', 'tab', 'frame'], labelHe: 'צורה (מעוגל / לשונית / מסגרת)', labelEn: 'Look (rounded / tab / frame)' },
      { key: 'frame', type: 'choice', choices: OPENING_BOX_STYLES, labelHe: 'סוג המסגרת', labelEn: 'Frame' },
    ],
    apply: (s, p) => {
      const kind = p.on === false ? 'none' : p.style === 'tab' ? 'tab' : p.style === 'frame' ? 'frame' : 'rounded_shade';
      // room above and below for the design, so it never touches the text
      const st = (s.roleStyles as unknown as Record<string, { character?: { fontSizePt?: number }; paragraph?: ParagraphStyleSettings } | undefined>)[r(p)];
      const fs = st?.character?.fontSizePt ?? 16;
      const room = kind === 'frame' ? fs * 0.75 + 6 : kind === 'tab' ? fs * 0.35 + 3 : kind === 'rounded_shade' ? fs * 0.5 + 4 : 0;
      const before = Math.max(st?.paragraph?.spaceBeforePt ?? 0, Math.round(room));
      const after = Math.max(st?.paragraph?.spaceAfterPt ?? 0, Math.round(room));
      return setPara(s, r(p), {
        plaque: kind,
        ...(p.frame ? { plaqueFrameStyle: String(p.frame) } : {}),
        ...(room > 0 ? { spaceBeforePt: before, spaceAfterPt: after } : {}),
      });
    },
    remove: (s, p) => setPara(s, r(p), { plaque: 'none' }),
    detect: s => {
      const hit = (Object.entries(s.roleStyles ?? {}) as [string, { paragraph?: ParagraphStyleSettings }][]).find(([, st]) => !!st?.paragraph?.plaque && st.paragraph.plaque !== 'none');
      if (!hit) return null;
      const k = hit[1].paragraph!.plaque;
      return { role: hit[0], ...(k === 'tab' ? { style: 'tab' } : k === 'frame' ? { style: 'frame', ...(hit[1].paragraph!.plaqueFrameStyle ? { frame: hit[1].paragraph!.plaqueFrameStyle } : {}) } : {}) };
    },
  },
  {
    id: 'section-divider', category: 'headings', labelHe: 'עיטור בין פרקים', labelEn: 'Ornament between sections',
    descriptionHe: 'עיטור קטן ברווח שלפני כל פרק או חלק חדש (לא בראש עמוד).',
    params: [
      { key: 'ornament', type: 'choice', default: 'orn-tp-pearl-curl', choices: ['orn-tp-pearl-curl', 'orn-tp-knot-curl', 'orn-tp-leaf-divider', 'orn-tp-ring-divider'], labelHe: 'עיטור', labelEn: 'Ornament' },
      { key: 'width', type: 'number', default: 86, min: 40, max: 200, labelHe: 'רוחב (pt)', labelEn: 'Width (pt)' },
    ],
    apply: (s, p) => E.updatePageElementsSettings(s, { sectionDivider: { ornamentId: String(p.ornament ?? 'orn-tp-pearl-curl'), widthPt: num(p.width) ?? 86 } }, 'ai'),
    remove: s => E.updatePageElementsSettings(s, { sectionDivider: undefined }, 'ai'),
    detect: s => (s.pageElements?.sectionDivider ? { ornament: s.pageElements.sectionDivider.ornamentId, width: s.pageElements.sectionDivider.widthPt ?? 86 } : null),
  },
  {
    id: 'head-band', category: 'head-foot', labelHe: 'רצועה אפורה מאחורי הכותרת העליונה', labelEn: 'Grey band behind the running head',
    descriptionHe: 'רצועה אפורה בהירה מאחורי הכותרת העליונה, עם קו דק מתחתיה.',
    params: [on],
    apply: (s, p) => E.updatePageElementsSettings(s, { headBand: p.on !== false }, 'ai'),
    remove: s => E.updatePageElementsSettings(s, { headBand: false }, 'ai'),
    detect: s => (s.pageElements?.headBand ? {} : null),
  },
  {
    id: 'running-head', category: 'head-foot', labelHe: 'כותרת עליונה', labelEn: 'Running head',
    descriptionHe: 'שורת כותרת בראש כל עמוד, ואפשר בגופן משלה.',
    params: [on, { key: 'font', type: 'text', labelHe: 'גופן', labelEn: 'Font' }, { key: 'chapter', type: 'boolean', labelHe: 'עם שם הפרק', labelEn: 'With the perek' }],
    apply: (s, p) => {
      let next = E.updatePageElementsSettings(s, { showRunningHeader: p.on !== false }, 'ai');
      if (p.chapter !== undefined) next = E.updatePageElementsSettings(next, { chapterInHead: p.chapter === true || p.chapter === 'true' }, 'ai');
      if (p.font && next.pageElements.runningHeader) {
        next = E.updatePageElementsSettings(next, { runningHeader: { ...next.pageElements.runningHeader, fontFamily: String(p.font) } }, 'ai');
      }
      return next;
    },
    remove: s => E.updatePageElementsSettings(s, { showRunningHeader: false, chapterInHead: false }, 'ai'),
    detect: s => (s.pageElements?.showRunningHeader ? { ...(s.pageElements.runningHeader?.fontFamily ? { font: s.pageElements.runningHeader.fontFamily } : {}), ...(s.pageElements.chapterInHead ? { chapter: true } : {}) } : null),
  },
  {
    id: 'split-title-head', category: 'head-foot', labelHe: 'שם הספר מחולק מעל הטורים', labelEn: 'Split title head',
    descriptionHe: 'חצי שם הספר מעל כל טור, הנושא (פרשה / יום טוב) באמצע, מספר הדף בפינה.',
    params: [
      { key: 'scale', type: 'number', default: 1.3, min: 0.8, max: 2.2, labelHe: 'גודל ביחס לגוף', labelEn: 'Size vs. body' },
      { key: 'topic', type: 'number', default: 1, min: 0.6, max: 1, labelHe: 'גודל הנושא ביחס לשם', labelEn: 'Topic size vs. title' },
    ],
    apply: (s, p) => E.updatePageElementsSettings(s, { splitTitleHeader: true, headerScale: num(p.scale), ...(num(p.topic) !== undefined && (num(p.topic) !== 1 || s.pageElements?.headTopicScale !== undefined) ? { headTopicScale: num(p.topic) } : {}) }, 'ai'),
    remove: s => E.updatePageElementsSettings(s, { splitTitleHeader: false }, 'ai'),
    detect: s => (s.pageElements?.splitTitleHeader ? { scale: s.pageElements.headerScale ?? 1.3, ...(s.pageElements.headTopicScale !== undefined && s.pageElements.headTopicScale !== 1 ? { topic: s.pageElements.headTopicScale } : {}) } : null),
  },
  {
    id: 'head-rule', category: 'head-foot', labelHe: 'קו מתחת לכותרת', labelEn: 'Rule under the head',
    descriptionHe: 'קו דק לרוחב הטקסט מתחת לכותרת העליונה, עם מעוין קטן באמצע או בלי.',
    params: [{ key: 'style', type: 'choice', default: 'diamond', choices: ['diamond', 'plain'], labelHe: 'סגנון', labelEn: 'Style' }],
    apply: (s, p) => E.updatePageElementsSettings(s, { headRule: p.style === 'plain' ? 'plain' : 'diamond' }, 'ai'),
    remove: s => E.updatePageElementsSettings(s, { headRule: 'none' }, 'ai'),
    detect: s => (s.pageElements?.headRule && s.pageElements.headRule !== 'none' ? { style: s.pageElements.headRule } : null),
  },
  {
    id: 'book-toc', category: 'head-foot', labelHe: 'תוכן העניינים בספר', labelEn: 'Table of contents in the book',
    descriptionHe: 'עמודי תוכן העניינים נוספים לספר אוטומטית ומסודרים: שני טורים, נקודות מוליכות, ראשי פרקים מודגשים.',
    params: [
      { key: 'position', type: 'choice', default: 'start', choices: ['start', 'end'], labelHe: 'מיקום', labelEn: 'Position' },
      { key: 'columns', type: 'number', default: 2, min: 1, max: 2, labelHe: 'טורים', labelEn: 'Columns' },
      { key: 'levels', type: 'number', default: 2, min: 1, max: 4, labelHe: 'רמות', labelEn: 'Levels' },
    ],
    apply: (s, p) => ({ ...s, bookToc: { enabled: true, position: p.position === 'end' ? 'end' : 'start', columns: num(p.columns) === 1 ? 1 : 2, maxLevel: num(p.levels) ?? 2 } }),
    remove: s => ({ ...s, bookToc: { ...(s.bookToc ?? {}), enabled: false } }),
    detect: s => (s.bookToc?.enabled ? { position: s.bookToc.position ?? 'start', columns: s.bookToc.columns ?? 2, levels: s.bookToc.maxLevel ?? 2 } : null),
  },
  {
    id: 'catchword', category: 'head-foot', labelHe: 'מילת קישור (השומר)', labelEn: 'Catchword',
    descriptionHe: 'המילה הראשונה של העמוד הבא בתחתית העמוד, כבדפוסים הישנים.',
    params: [on],
    apply: (s, p) => E.updatePageElementsSettings(s, { catchword: p.on !== false }, 'ai'),
    remove: s => E.updatePageElementsSettings(s, { catchword: false }, 'ai'),
    detect: s => (s.pageElements?.catchword ? {} : null),
  },
  {
    id: 'vilna-running-head', category: 'head-foot', labelHe: 'כותרת וילנא', labelEn: 'Vilna running head',
    descriptionHe: 'שם הפרק, מספר הפרק ושם המסכת בראש הדף, הדף בפינה החיצונית.',
    params: [],
    apply: s => E.updatePageElementsSettings(s, { runningHeader: { ...DEFAULT_RUNNING_HEADER_SETTINGS, ...(s.pageElements?.runningHeader ?? {}), useStructuredVilnaHeader: true } }, 'user'),
    remove: s => E.updatePageElementsSettings(s, { runningHeader: { ...DEFAULT_RUNNING_HEADER_SETTINGS, ...(s.pageElements?.runningHeader ?? {}), useStructuredVilnaHeader: false } }, 'user'),
    detect: s => (s.pageElements?.runningHeader?.useStructuredVilnaHeader ? {} : null),
  },
  {
    id: 'design-version', category: 'head-foot', internal: true, labelHe: 'גרסת עיצוב', labelEn: 'Design version',
    descriptionHe: 'סימון פנימי של גרסת העיצוב המאומן (לשדרוג ספרים ישנים).',
    params: [{ key: 'two-column-sefer', type: 'number', default: 5, labelHe: 'ספר דו-טורי', labelEn: 'Two-column sefer' }],
    apply: (s, p) => E.updatePageElementsSettings(s, { twoColumnSeferVersion: num(p['two-column-sefer']) }, 'ai'),
  },

  // ── page numbers ──────────────────────────────────────────────────────
  {
    id: 'folio', category: 'folio', labelHe: 'מספרי עמודים', labelEn: 'Page numbers',
    descriptionHe: 'אותיות (א, ב…), דף ועמוד (ב. / ב:) או ספרות; ומיקום.',
    params: [
      { key: 'style', type: 'choice', default: 'hebrew', choices: ['hebrew', 'daf-amud', 'numbers'], labelHe: 'סוג', labelEn: 'Style' },
      { key: 'position', type: 'choice', choices: ['top_outside', 'top_inside', 'top_center', 'bottom_outside', 'bottom_center'], labelHe: 'מיקום', labelEn: 'Position' },
    ],
    apply: (s, p) => E.updatePageElementsSettings(s, {
      pageNumberStyle: p.style === 'numbers' ? 'numbers' : 'hebrew',
      showDafPrefix: p.style === 'daf-amud',
      showFolioNumber: true,
      ...(p.position ? { folioNumberPosition: String(p.position) as never } : {}),
    }, 'ai'),
    remove: s => E.updatePageElementsSettings(s, { showFolioNumber: false }, 'ai'),
    detect: s => (s.pageElements?.showFolioNumber
      ? { style: s.pageElements.pageNumberStyle === 'numbers' ? 'numbers' : s.pageElements.showDafPrefix ? 'daf-amud' : 'hebrew', position: s.pageElements.folioNumberPosition }
      : null),
  },

  // ── Gemara page ───────────────────────────────────────────────────────
  {
    id: 'dibbur-bold', category: 'talmud', labelHe: 'דיבור המתחיל מודגש', labelEn: 'Bold dibbur hamatchil',
    descriptionHe: 'מילות הדיבור המתחיל במפרשים מודגשות.',
    params: [on],
    apply: (s, p) => E.updateRavTextSettings(s, { dibburHamatchilBold: p.on !== false }, 'ai'),
    remove: s => E.updateRavTextSettings(s, { dibburHamatchilBold: false }, 'ai'),
    detect: s => (s.ravText?.dibburHamatchilBold ? {} : null),
  },
  {
    id: 'vilna-proportions', category: 'talmud', labelHe: 'פרופורציות וילנא', labelEn: 'Vilna proportions',
    descriptionHe: 'גודלי הגמרא והמפרשים וריווח השורות כפי שנמדדו בש״ס וילנא, לפי רוחב הדף.',
    params: [],
    apply: s => applyVilnaProportions(s),
  },
  {
    id: 'commentary-script-like', category: 'talmud', labelHe: 'מפרש בכתב של מפרש אחר', labelEn: 'Commentary in another commentary’s script',
    descriptionHe: 'תוספות באותיות רש״י כמו רש״י (בש״ס וילנא).',
    params: [role('secondary_comment'), { key: 'like', type: 'choice', default: 'primary_comment', choices: ROLE_CHOICES, labelHe: 'כמו', labelEn: 'Like' }],
    apply: (s, p) => {
      const family = chr(s, r(p, 'like')).fontFamily;
      return family ? E.updateRoleStyle(s, r(p), { character: { fontFamily: family } }, 'user', 'commentary script').settings : s;
    },
  },
  {
    id: 'opening-frame', category: 'talmud', labelHe: 'מסגרת למילה הפותחת', labelEn: 'Opening-word frame',
    descriptionHe: 'המילה הראשונה בתחילת המסכת בתוך מסגרת מעוטרת (בלי רצועת המכתב).',
    params: [
      { key: 'scope', type: 'choice', default: 'masechet_start', choices: ['masechet_start', 'chapter_start'], labelHe: 'מתי', labelEn: 'Where' },
      { key: 'style', type: 'choice', choices: OPENING_BOX_STYLES, labelHe: 'מסגרת', labelEn: 'Frame' },
    ],
    apply: (s, p) => E.updateRavTextSettings(s, {
      michtavEnabled: false,
      openingDecoration: { ...DEFAULT_OPENING_DECORATION, ...(s.ravText?.openingDecoration ?? {}), enabled: true, scope: String(p.scope) as never, ...(p.style ? { styleId: String(p.style) as never } : {}) },
    }, 'user'),
    remove: s => E.updateRavTextSettings(s, { openingDecoration: { ...DEFAULT_OPENING_DECORATION, ...(s.ravText?.openingDecoration ?? {}), enabled: false } }, 'user'),
    detect: s => (s.ravText?.openingDecoration?.enabled ? { scope: s.ravText.openingDecoration.scope ?? 'masechet_start', style: s.ravText.openingDecoration.styleId } : null),
  },

  // ── page ──────────────────────────────────────────────────────────────
  {
    id: 'page-size', category: 'page', labelHe: 'גודל הדף', labelEn: 'Page size',
    descriptionHe: 'רוחב וגובה הדף במילימטרים.',
    params: [
      { key: 'width', type: 'number', min: 80, max: 600, labelHe: 'רוחב (מ״מ)', labelEn: 'Width (mm)' },
      { key: 'height', type: 'number', min: 100, max: 800, labelHe: 'גובה (מ״מ)', labelEn: 'Height (mm)' },
    ],
    apply: (s, p) => E.updateLayoutSettings(s, { geometry: {
      ...(num(p.width) !== undefined ? { pageWidth: num(p.width)! * PT_PER_MM } : {}),
      ...(num(p.height) !== undefined ? { pageHeight: num(p.height)! * PT_PER_MM } : {}),
    } }, 'ai'),
    detect: s => ({ width: round(s.pageLayout.geometry.pageWidth / PT_PER_MM, 10), height: round(s.pageLayout.geometry.pageHeight / PT_PER_MM, 10) }),
  },
  {
    id: 'margins', category: 'page', labelHe: 'שוליים', labelEn: 'Margins',
    descriptionHe: 'השוליים העליונים, התחתונים, הפנימיים והחיצוניים במילימטרים.',
    params: (['top', 'bottom', 'inside', 'outside'] as const).map(k => ({ key: k, type: 'number' as const, min: 0, max: 100, labelHe: { top: 'עליון', bottom: 'תחתון', inside: 'פנימי', outside: 'חיצוני' }[k] + ' (מ״מ)', labelEn: `${k[0].toUpperCase()}${k.slice(1)} (mm)` })),
    apply: (s, p) => {
      const mm = (k: string) => (num(p[k]) !== undefined ? num(p[k])! * PT_PER_MM : undefined);
      const g = { marginTop: mm('top'), marginBottom: mm('bottom'), marginInside: mm('inside'), marginOutside: mm('outside') };
      return E.updateLayoutSettings(s, { geometry: Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)) }, 'ai');
    },
    detect: s => {
      const g = s.pageLayout.geometry;
      return { top: round(g.marginTop / PT_PER_MM, 10), bottom: round(g.marginBottom / PT_PER_MM, 10), inside: round(g.marginInside / PT_PER_MM, 10), outside: round(g.marginOutside / PT_PER_MM, 10) };
    },
  },

  {
    id: 'margin-ratios', category: 'page', labelHe: 'שוליים ביחס לעמוד', labelEn: 'Margins as a share of the page',
    descriptionHe: 'השוליים באחוזים מגובה העמוד (עליון, תחתון) ומרוחבו (פנימי, חיצוני) — יחסי הספר לדוגמה בכל גודל עמוד.',
    params: (['top', 'bottom', 'inside', 'outside'] as const).map(k => ({ key: k, type: 'number' as const, min: 0, max: 30, labelHe: { top: 'עליון', bottom: 'תחתון', inside: 'פנימי', outside: 'חיצוני' }[k] + ' (%)', labelEn: `${k[0].toUpperCase()}${k.slice(1)} (%)` })),
    apply: (s, p) => {
      const g0 = s.pageLayout.geometry;
      const pct = (k: string, of: number) => (num(p[k]) !== undefined ? Math.round(num(p[k])! * of) / 100 : undefined);
      const g = { marginTop: pct('top', g0.pageHeight), marginBottom: pct('bottom', g0.pageHeight), marginInside: pct('inside', g0.pageWidth), marginOutside: pct('outside', g0.pageWidth) };
      return E.updateLayoutSettings(s, { geometry: Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)) }, 'ai');
    },
    detect: () => null, // the margins themselves are detected by 'margins'
  },

  // ── engine ────────────────────────────────────────────────────────────
  {
    id: 'engine', category: 'engine', labelHe: 'מנוע עימוד', labelEn: 'Page engine',
    descriptionHe: 'איזה מנוע מסדר את הדף: גמרא עם ברכיים, מקראות גדולות, טור אחד, שני טורים…',
    params: [{ key: 'name', type: 'choice', default: 'single_column', choices: ['rav_text', 'mikraot_gedolot', 'source_top_commentary_bottom', 'two_column', 'single_column', 'yiddish_sefer', 'custom_layout'], labelHe: 'מנוע', labelEn: 'Engine' }],
    apply: (s, p) => E.updateLayoutSettings(s, { layoutType: String(p.name) as BookLayoutType }, 'ai'),
    detect: s => ({ name: s.layout?.layoutType ?? s.layoutType }),
  },
  {
    id: 'sefer-type', category: 'engine', labelHe: 'סוג ספר', labelEn: 'Sefer type',
    descriptionHe: 'כללי הסוג: בגמרא — כותרת וילנא, דף ועמוד, מסגרת פתיחה, גמ׳, עין משפט; בספר בטור אחד — מילת פתיחה מודגשת.',
    params: [{ key: 'type', type: 'choice', default: 'prose', choices: ['talmud', 'chumash', 'mishnah', 'halacha', 'siddur', 'yiddish', 'prose'], labelHe: 'סוג', labelEn: 'Type' }],
    apply: (s, p) => E.applySeferType(s, String(p.type) as SeferType),
    detect: s => (s.pageLayout?.seferType ? { type: s.pageLayout.seferType } : null),
  },
]);

const BY_ID = new Map(FEATURES.map(f => [f.id, f]));
export const getFeature = (id: string): FeatureDef | undefined => BY_ID.get(id);

// ── parsing and formatting ───────────────────────────────────────────────

export interface ParsedFeature {
  id: string;
  params: FeatureParams;
}

const parseValue = (raw: string): FeatureValue => {
  const v = raw.trim().replace(/^(['"])(.*)\1$/, '$2');
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
};

/** "chalon(pt=18, mode=second-line)" → { id, params } (defaults filled in). Throws on a bad string. */
export function parseFeatureString(text: string): ParsedFeature {
  const m = text.trim().match(/^([a-zA-Z][a-zA-Z0-9.-]*)\s*(?:\((.*)\))?$/s);
  if (!m) throw new Error(`"${text}" is not a feature string (expected name or name(key=value, …))`);
  const def = getFeature(m[1]);
  if (!def) {
    // v0.10.39 — every setting of the book specification is a string too:
    // "page.width(170)", "notes.restart(פרק)", "special.indexSources(true)"
    const spec = getSpecItem(m[1]);
    if (!spec) throw new Error(`unknown feature "${m[1]}"`);
    const raw = (m[2] ?? '').trim();
    const value = raw === '' ? (spec.type === 'boolean' ? true : '') : parseValue(raw.replace(/^value\s*=\s*/, ''));
    return { id: spec.id, params: { value } };
  }
  const params: FeatureParams = {};
  for (const p of def.params) if (p.default !== undefined) params[p.key] = p.default;
  const body = (m[2] ?? '').trim();
  if (body) {
    const parts = body.split(',').map(x => x.trim()).filter(Boolean);
    parts.forEach((part, i) => {
      const eq = part.indexOf('=');
      const key = eq < 0 ? def.params[i]?.key : part.slice(0, eq).trim();
      const val = eq < 0 ? part : part.slice(eq + 1);
      const pd = def.params.find(x => x.key === key);
      if (!pd) throw new Error(`feature "${def.id}" has no parameter "${eq < 0 ? `#${i + 1}` : key}"`);
      const v = parseValue(val);
      if (pd.type === 'number' && typeof v !== 'number') throw new Error(`"${def.id}": ${pd.key} must be a number`);
      if (pd.type === 'choice' && pd.choices && !pd.choices.includes(String(v))) throw new Error(`"${def.id}": ${pd.key} must be one of ${pd.choices.join(' / ')}`);
      params[pd.key] = v;
    });
  }
  return { id: def.id, params };
}

/** { id, params } → "id(key=value, …)", leaving out values equal to the defaults. */
export function formatFeatureString(id: string, params: FeatureParams = {}): string {
  const def = getFeature(id);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') continue;
    const pd = def?.params.find(x => x.key === k);
    if (pd && pd.default !== undefined && pd.default === v) continue;
    parts.push(`${k}=${typeof v === 'number' ? round(v, 1000) : v}`);
  }
  return parts.length ? `${id}(${parts.join(', ')})` : id;
}

// ── applying and reading back ────────────────────────────────────────────

/** Apply feature strings in order. Bad strings are skipped and reported, never half-applied. */
export function applyFeatureStrings(
  settings: ProfessionalDesignSettings,
  strings: ReadonlyArray<string>
): { settings: ProfessionalDesignSettings; errors: string[] } {
  let next = settings;
  const errors: string[] = [];
  for (const text of strings) {
    try {
      const { id, params } = parseFeatureString(text);
      const def = getFeature(id);
      next = def ? def.apply(next, params) : writeSpec(next, id, params.value);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { settings: next, errors };
}

/** Switch one feature off (back to neutral). */
export function removeFeatureString(settings: ProfessionalDesignSettings, text: string): ProfessionalDesignSettings {
  const { id, params } = parseFeatureString(text);
  const def = getFeature(id)!;
  return def.remove ? def.remove(settings, params) : settings;
}

/**
 * The feature strings that are on in these settings — what the Design
 * panel shows, and what a template saved from a custom layout carries.
 */
export function detectFeatures(settings: ProfessionalDesignSettings): string[] {
  const out: string[] = [];
  for (const f of FEATURES) {
    if (!f.detect || f.internal) continue;
    let p: FeatureParams | null = null;
    try { p = f.detect(settings); } catch { p = null; }
    if (!p) continue;
    const clean: FeatureParams = {};
    for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') clean[k] = v;
    out.push(formatFeatureString(f.id, clean));
  }
  // the book-specification values set on this book
  for (const sp of specStrings(settings)) if (!out.includes(sp)) out.push(sp);
  return out;
}
