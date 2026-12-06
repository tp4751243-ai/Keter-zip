/**
 * v0.10.42 — the book specification's settings, by the design panel's
 * type tabs.
 *
 * The user: split "Settings by category" (sixteen numbered pills + export)
 * into the panel's own type tabs, without losing a single setting. Every
 * item of the book spec (engine/book-spec.ts) lands in exactly ONE tab
 * here; scripts/training/settings-tabs-test.ts fails the build if an item
 * is in no tab, or in two.
 *
 * Two items are read-only inside the editor: the page engine and the page
 * template ARE the book type, which is chosen once on the Home screen
 * (the custom-sefer setup still offers them, before the book exists).
 */
import { SPEC_CATEGORIES, SPEC_ITEMS, type SpecCategoryId, type SpecItem } from './book-spec';

export type SettingsTabId =
  | 'typography'
  | 'paragraph'
  | 'page_geometry'
  | 'rav_text'
  | 'footnotes'
  | 'title_page'
  | 'features';

/** One block of spec settings inside a tab: a category, optionally narrowed. */
export interface SettingsTabSection {
  category: SpecCategoryId;
  /** Narrows the category to some of its items (the rest live in another tab). */
  filter?: (item: SpecItem) => boolean;
  /** A heading for the block when the category name would mislead. */
  he?: string;
  en?: string;
}

const LETTER_PREFIXES = ['char.', 'marks.', 'typo.', 'dh.', 'divine.'];
const isLetters = (it: SpecItem) => LETTER_PREFIXES.some(p => it.id.startsWith(p));
const isStreamOrShape = (it: SpecItem) => it.id.startsWith('stream.') || it.id.startsWith('layout.');

export const SETTINGS_TAB_SECTIONS: Readonly<Record<SettingsTabId, ReadonlyArray<SettingsTabSection>>> = Object.freeze({
  typography: [
    { category: 'paragraph_layout', filter: isLetters, he: 'אותיות, ניקוד ודיבור המתחיל', en: 'Letters, nikud and dibbur hamatchil' },
  ],
  paragraph: [
    { category: 'paragraph_layout', filter: it => !isLetters(it), he: 'פסקה: יישור, הזחה, חלון ושבירת שורות', en: 'Paragraph: alignment, indent, chalon and line breaking' },
    { category: 'spacing' },
  ],
  page_geometry: [
    { category: 'page_layout', filter: it => !isStreamOrShape(it), he: 'גודל הדף, טורים ורשת', en: 'Page size, columns and grid' },
    { category: 'margins' },
    { category: 'header' },
    { category: 'footer' },
    { category: 'page_numbering' },
  ],
  rav_text: [
    { category: 'page_layout', filter: isStreamOrShape, he: 'זרמי הטקסט וצורת הדף', en: 'Text streams and the shape of the page' },
  ],
  footnotes: [
    { category: 'footnotes' },
  ],
  title_page: [
    { category: 'title_page' },
    { category: 'inner_title_page' },
    { category: 'hakdama' },
    { category: 'haskama' },
    { category: 'back_credits' },
  ],
  features: [
    { category: 'designs' },
    { category: 'index' },
    { category: 'spine' },
    { category: 'export' },
  ],
});

/** The order and names of the tabs that hold spec settings. */
export const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; he: string; en: string }> = Object.freeze([
  { id: 'typography', he: 'אותיות וגופן', en: 'Letters and font' },
  { id: 'paragraph', he: 'פסקה וריווח', en: 'Paragraph and spacing' },
  { id: 'page_geometry', he: 'עמוד ושוליים', en: 'Page and margins' },
  { id: 'rav_text', he: 'גמרא ומפרשים', en: 'Gemara and commentaries' },
  { id: 'footnotes', he: 'הערות שוליים', en: 'Footnotes' },
  { id: 'title_page', he: 'עמוד שער', en: 'Title page' },
  { id: 'features', he: 'תכונות הספר', en: 'Book features' },
]);

/** Settings that are the book type itself: shown, never changed in the editor. */
export const BOOK_TYPE_LOCKED_SPEC_IDS: ReadonlySet<string> = new Set(['page.engine', 'layout.template']);

/** The items of one section. */
export function sectionItems(section: SettingsTabSection): SpecItem[] {
  return SPEC_ITEMS.filter(it => it.category === section.category && (!section.filter || section.filter(it)));
}

/** Every item shown in a tab. */
export function tabItems(tab: SettingsTabId): SpecItem[] {
  return SETTINGS_TAB_SECTIONS[tab].flatMap(sectionItems);
}

/** The tab a setting lives in (the overview's search jumps there). */
export function tabForSpecItem(id: string): SettingsTabId | undefined {
  for (const t of SETTINGS_TABS) if (tabItems(t.id).some(it => it.id === id)) return t.id;
  return undefined;
}

/** The tabs a category's settings are spread over (the overview lists them). */
export function tabsForCategory(category: SpecCategoryId): SettingsTabId[] {
  return SETTINGS_TABS.filter(t => SETTINGS_TAB_SECTIONS[t.id].some(s => s.category === category && sectionItems(s).length > 0)).map(t => t.id);
}

/** Every category is placed somewhere (used by the test). */
export const ALL_SPEC_CATEGORY_IDS: ReadonlyArray<SpecCategoryId> = SPEC_CATEGORIES.map(c => c.id);
