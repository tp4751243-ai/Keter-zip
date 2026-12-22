/**
 * v0.10.57 — which book-spec settings the settings screens OFFER.
 *
 * The client's declutter list (items 10–14, 32, 33, 36–41): these
 * settings are no longer shown in the settings UI. They are NOT removed from
 * the engine — every SpecItem still exists, keeps its read/write, keeps its
 * default and keeps working in templates, saved projects, the AI assistant
 * and the tests. Only the screens filter them out, through this one module.
 */
import type { SpecItem } from './book-spec';
import { settingsAreaOf, type SettingsAreaId } from './settings-areas';

/** Whole areas of the book design screen that are no longer offered. */
export const HIDDEN_SETTINGS_AREAS: ReadonlySet<SettingsAreaId> = new Set<SettingsAreaId>([
  'niq', // Nikud, taamim and Divine Names (item 36)
  'streams', // Gemara, commentaries and streams (item 36)
  // v0.10.83 — the user's book-settings document: ornaments and frames,
  // title / introduction / indexes, and print and export are no longer
  // areas (the contents and templates have their own simple area)
  'designs',
  'front',
  'export',
]);

/** Sheet categories that are no longer offered, wherever they land. */
const HIDDEN_SHEET_CATEGORIES: ReadonlySet<string> = new Set([
  'שבירת עמודים', // Page breaks (item 40)
  'הערות צד', // Side notes (item 41)
  'שו״ע רמב״ם ומשניות', // Shulchan Aruch / Rambam / Mishnayot presets (item 38)
]);

/** Single settings that are no longer offered. */
const HIDDEN_IDS: ReadonlySet<string> = new Set([
  // Page (item 40)
  'page.bleed',
  'page.slug',
  'grid.baselineIncrement',
  'grid.baselineStart',
  // "Document and page" under Headings and numbering (item 38)
  'doc.startPage',
  'doc.startSide',
  // Thousands display (item 38)
  'num.thousands',
  // Underline, ligatures, OpenType (item 32)
  'char.underline',
  'char.ligatures',
  'char.otFeatures',
  // Quote / geresh / dash style and reversed brackets (item 33)
  'typo.quotes',
  'typo.geresh',
  'typo.maqaf',
  'typo.mirrorBrackets',
  // Abbreviations table, page-division table, approbation layout (item 37)
  'special.abbrevTable',
  'special.dafTable',
  'special.haskamot',
  // Decorations & frames: only the built-in frame designs stay (item 39)
  'para.ruleAbove',
  'para.ruleBelow',
  'para.shading',
  'para.border',
  'num.pageDecoration',
  'layout.separator',
  'layout.openingWordSize',
  'layout.openingFrame',
  'layout.openingLines',
  'layout.commentaryOpening',
  'design.paragraphSeparator',
  // The multi-line chalon (item 35b)
  'para.chalonLines',
  // v0.10.83 — the user's book-settings document
  'page.engine', // the book type is chosen with the files
  'para.rightIndent', // indents: the styles and the assistant
  'para.leftIndent',
  'para.direction',
  'para.tabs',
  'break.noBreakAbbrev', // breaking is always allowed
  'break.noBreakNumber',
  'break.noBreakList',
  'header.rule', // the heading underline
  'notes.textFont', // the notes have their own style
  'notes.spaceAbove',
  'notes.allowSplit',
  'notes.size',
  'notes.placement',
  'notes.separatorLength',
  'notes.separator',
  'hagah.scale',
  'typo.autoReplace', // the letters and typography are the styles now
  'typo.fallbackFont',
]);

/** Id prefixes that are no longer offered. */
const HIDDEN_PREFIXES: ReadonlyArray<string> = [
  'footer.', // Footer (item 38)
  'sidenotes.', // Side notes (item 41)
  'haskama.', // Approbation pages (item 37 — replaced by custom pages)
  'code.', // Shulchan Aruch / Rambam / Mishnayot presets (item 38)
  'dh.', // Dibbur-hamatchil links (item 14)
  'theader.', // v0.10.83 — the Torah running heads
  'tnum.', // v0.10.83 — the Torah numbering
];

/** Whether the settings screens offer this setting. */
export function isSpecItemOffered(it: SpecItem): boolean {
  // v0.10.59 (client item 37) — a setting the layout does not use yet
  // ("saved with the book · not used in the layout yet") is not offered:
  // a control that does nothing is a broken control.
  if (it.status === 'planned') return false;
  if (HIDDEN_IDS.has(it.id)) return false;
  if (HIDDEN_PREFIXES.some(p => it.id.startsWith(p))) return false;
  if ('sheetCategory' in it.source && HIDDEN_SHEET_CATEGORIES.has(it.source.sheetCategory)) return false;
  if (HIDDEN_SETTINGS_AREAS.has(settingsAreaOf(it))) return false;
  return true;
}

export function isSettingsAreaOffered(id: SettingsAreaId): boolean {
  return !HIDDEN_SETTINGS_AREAS.has(id);
}
