import type { ContentRole, ContentUnit, TextRun } from '../types/typesetter';
import { DocxImporter } from './docx-importer';

/**
 * v0.10.64 — the Word import review step: what is in the file (counts), a
 * table of the file's Word styles and the paragraph type each becomes, and
 * text cleanup — applied to the imported paragraphs before the book is
 * laid out. The style table and cleanup choices can be saved as a preset.
 */

export interface ImportStats {
  paragraphs: number;
  words: number;
  characters: number;
  headings: number;
  footnotes: number;
  images: number;
  emptyParagraphs: number;
}

export interface StyleRow {
  styleName: string;
  count: number;
  /** the type most of its paragraphs were given */
  role: ContentRole;
  sample: string;
}

export interface ImportCleanup {
  /** two or more spaces become one */
  collapseSpaces: boolean;
  /** paragraphs with no text are dropped */
  dropEmpty: boolean;
  /** no space before . , : ; ) ? ! */
  spaceBeforePunct: boolean;
  /** " and ' between Hebrew letters become ״ and ׳ */
  hebrewQuotes: boolean;
  /** spaces at the start and end of a paragraph */
  trim: boolean;
}

export const DEFAULT_CLEANUP: ImportCleanup = { collapseSpaces: true, dropEmpty: true, spaceBeforePunct: false, hebrewQuotes: false, trim: true };

export interface ImportPreset {
  name: string;
  styleRoles: Record<string, ContentRole>;
  cleanup: ImportCleanup;
}

const HEADING_ROLES = new Set<ContentRole>(['main_title', 'chapter', 'heading', 'subheading', 'subtitle', 'siman']);
/** types the review may set (structural ones like footnotes and images stay as imported) */
export const REVIEW_ROLES: ContentRole[] = [
  'main_source', 'regular_paragraph', 'main_title', 'chapter', 'heading', 'subheading', 'subtitle', 'siman', 'seif',
  'primary_comment', 'secondary_comment', 'tertiary_comment', 'introduction', 'verse', 'bold_special', 'side_note',
];
const FIXED_ROLES = new Set<ContentRole>(['footnote', 'image', 'table', 'chart', 'caption']);

const styleKey = (u: ContentUnit) => (u.styleName || '').trim() || '(Normal)';

export function summarizeImport(units: ContentUnit[]): { stats: ImportStats; styles: StyleRow[] } {
  const stats: ImportStats = { paragraphs: 0, words: 0, characters: 0, headings: 0, footnotes: 0, images: 0, emptyParagraphs: 0 };
  const byStyle = new Map<string, { count: number; roles: Map<ContentRole, number>; sample: string }>();
  for (const u of units) {
    const text = (u.rawText ?? '').trim();
    if (u.role === 'footnote') stats.footnotes++;
    else if (u.role === 'image') stats.images++;
    else stats.paragraphs++;
    if (HEADING_ROLES.has(u.role)) stats.headings++;
    if (!text && u.role !== 'image') stats.emptyParagraphs++;
    stats.words += text ? text.split(/\s+/).length : 0;
    stats.characters += text.length;
    if (FIXED_ROLES.has(u.role)) continue;
    const k = styleKey(u);
    const row = byStyle.get(k) ?? { count: 0, roles: new Map(), sample: '' };
    row.count++;
    row.roles.set(u.role, (row.roles.get(u.role) ?? 0) + 1);
    if (!row.sample && text) row.sample = text.slice(0, 70);
    byStyle.set(k, row);
  }
  const styles: StyleRow[] = [...byStyle].map(([styleName, r]) => ({
    styleName,
    count: r.count,
    role: [...r.roles].sort((a, b) => b[1] - a[1])[0][0],
    sample: r.sample,
  }));
  styles.sort((a, b) => b.count - a.count);
  return { stats, styles };
}

function cleanText(t: string, c: ImportCleanup): string {
  let s = t;
  if (c.collapseSpaces) s = s.replace(/[ \u00A0\t]{2,}/g, ' ');
  if (c.spaceBeforePunct) s = s.replace(/[ \u00A0]+([.,:;)?!])/g, '$1');
  if (c.hebrewQuotes) s = s.replace(/([\u05D0-\u05EA])"(?=[\u05D0-\u05EA])/g, '$1\u05F4').replace(/([\u05D0-\u05EA])'(?![\u05D0-\u05EA])/g, '$1\u05F3');
  return s;
}

/** Apply the style → type table and the cleanup; returns new units (the input is not changed). */
export function applyImportReview(
  units: ContentUnit[],
  styleRoles: Record<string, ContentRole>,
  cleanup: ImportCleanup
): ContentUnit[] {
  const out: ContentUnit[] = [];
  for (const u0 of units) {
    let u: ContentUnit = { ...u0 };
    // the style table (only where the user changed the style's type)
    const want = styleRoles[styleKey(u)];
    if (want && want !== u.role && !FIXED_ROLES.has(u.role)) {
      u.role = want;
      if (!u.textRuns || !u.textRuns.some(r => r.isBold || r.isDibbur)) {
        u.textRuns = DocxImporter.buildRunsFromRawText(u.rawText, u.role, u.dibburHamatchil);
      }
    }
    // cleanup, run by run so formatting stays on its words
    if (u.textRuns && u.textRuns.length) {
      let runs: TextRun[] = u.textRuns.map(r => ({ ...r, text: cleanText(r.text, cleanup) }));
      if (cleanup.trim) {
        runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, '') };
        const li = runs.length - 1;
        runs[li] = { ...runs[li], text: runs[li].text.replace(/\s+$/, '') };
      }
      runs = runs.filter((r, i) => r.text.length > 0 || i === 0);
      u.textRuns = runs;
      const joined = runs.map(r => r.text).join('');
      const raw = cleanText(u.rawText ?? '', cleanup);
      u.rawText = cleanup.trim ? raw.trim() : raw;
      // keep runs and text in step when the runs held the whole text
      if (joined.replace(/\s+/g, ' ').trim() === u.rawText.replace(/\s+/g, ' ').trim()) u.rawText = joined;
    } else {
      const raw = cleanText(u.rawText ?? '', cleanup);
      u.rawText = cleanup.trim ? raw.trim() : raw;
    }
    if (cleanup.dropEmpty && !u.rawText.trim() && !FIXED_ROLES.has(u.role) && !u.imageData && !u.tableData) continue;
    out.push(u);
  }
  return out;
}

const PRESETS_KEY = 'keter.importPresets.v1';

export function loadImportPresets(): ImportPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter(p => p && typeof p.name === 'string' && p.styleRoles && p.cleanup).slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function saveImportPreset(p: ImportPreset): ImportPreset[] {
  const list = [p, ...loadImportPresets().filter(x => x.name !== p.name)].slice(0, 30);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
  } catch {
    /* storage blocked: the choices still apply to this import */
  }
  return list;
}

export function deleteImportPreset(name: string): ImportPreset[] {
  const list = loadImportPresets().filter(x => x.name !== name);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}
