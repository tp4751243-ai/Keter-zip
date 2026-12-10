/**
 * v0.10.47 — the topics of the full-screen "book design" screen
 * (components/BookSettingsBrowser.tsx), after the user's sample page
 * ("כתר · עיצוב ספר"): ten plain-language areas a first-time typesetter
 * can find their way in. Every setting of the book specification
 * (engine/book-spec.ts) lands in exactly one area —
 * scripts/training/settings-areas-test.ts fails the build otherwise.
 */
import type { SpecItem } from './book-spec';

export type SettingsAreaId =
  | 'page' | 'text' | 'para' | 'niq' | 'streams' | 'notes' | 'head' | 'designs' | 'front' | 'export';

export interface SettingsArea { id: SettingsAreaId; he: string; en: string; descHe: string; descEn: string }

export const SETTINGS_AREAS: ReadonlyArray<SettingsArea> = Object.freeze([
  { id: 'page', he: 'עמוד ופריסה', en: 'Page and layout', descHe: 'גודל העמוד, השוליים והטורים: איפה הטקסט יושב בדף.', descEn: 'Page size, margins and columns: where the text sits on the page.' },
  { id: 'text', he: 'טקסט ואותיות', en: 'Text and letters', descHe: 'גופן, גודל, צבע, פיסוק ותווים מיוחדים.', descEn: 'Font, size, colour, punctuation and special characters.' },
  { id: 'para', he: 'פסקאות ושבירות', en: 'Paragraphs and breaks', descHe: 'יישור, הזחות, רווחים, ואיך שורות ועמודים נשברים.', descEn: 'Alignment, indents, spacing, and how lines and pages break.' },
  { id: 'niq', he: 'ניקוד, טעמים ושמות קודש', en: 'Nikud, taamim and Divine Names', descHe: 'איך מוצגים ניקוד וטעמים, ואיך מוצגים שמות קודש.', descEn: 'How nikud and taamim are shown, and how Divine Names are written.' },
  { id: 'streams', he: 'גמרא, מפרשים וזרמים', en: 'Gemara, commentaries and streams', descHe: 'המפרשים סביב הטקסט, דיבור המתחיל, וצורת הדף בספרי ש״ס ומפרשים.', descEn: 'Commentaries around the text, dibbur hamatchil, and the shape of a Shas-style page.' },
  { id: 'notes', he: 'הערות, ציונים ומראי מקום', en: 'Notes, markers and references', descHe: 'הערות שוליים והערות צד, סימני הפניה ומראי מקום.', descEn: 'Footnotes and side notes, reference marks and cross-references.' },
  { id: 'head', he: 'כותרות ומספור', en: 'Headings and numbering', descHe: 'כותרות רצות, מספרי עמודים, דף ועמוד וגימטריה.', descEn: 'Running heads, page numbers, daf and amud, and gematria.' },
  { id: 'designs', he: 'עיטורים ומסגרות', en: 'Ornaments and frames', descHe: 'מסגרות, עיטורים, קווים מפרידים ותיבת המילה הראשונה.', descEn: 'Frames, ornaments, separator rules and the first-word box.' },
  { id: 'front', he: 'שער, הקדמה ומפתחות', en: 'Title, introduction and indexes', descHe: 'עמוד השער, הסכמות, הקדמה, תוכן עניינים, קרדיטים ושדרה.', descEn: 'Title page, approbations, introduction, contents, credits and spine.' },
  { id: 'export', he: 'הדפסה וייצוא', en: 'Print and export', descHe: 'קובץ PDF להדפסה, סימני דפוס, ובדיקה לפני שליחה.', descEn: 'The print PDF, printer marks, and checks before sending.' },
]);

const has = (id: string, ...prefixes: string[]) => prefixes.some(p => id.startsWith(p));

/** Which area a setting belongs to (every setting lands in exactly one). */
export function settingsAreaOf(it: SpecItem): SettingsAreaId {
  const id = it.id;
  if (has(id, 'marks.', 'divine.')) return 'niq';
  if (has(id, 'char.', 'typo.')) return 'text';
  if (has(id, 'stream.', 'gemara.', 'mix.', 'dh.') || (has(id, 'layout.') && it.category !== 'designs')) return 'streams';
  if (has(id, 'anchor.', 'sidenotes.', 'ref.', 'hagah.')) return 'notes';
  switch (it.category) {
    case 'page_layout': case 'margins': return 'page';
    case 'paragraph_layout': case 'spacing': return 'para';
    case 'footnotes': return 'notes';
    case 'header': case 'footer': case 'page_numbering': return 'head';
    case 'designs': return 'designs';
    case 'hakdama': case 'haskama': case 'index': case 'title_page': case 'inner_title_page': case 'back_credits': case 'spine': return 'front';
    case 'export': return 'export';
  }
  return 'page';
}

