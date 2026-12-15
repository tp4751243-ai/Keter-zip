/**
 * v0.10.61 (client item 44) — AI-built indexes: Sources (מפתח מקורות),
 * Subjects (מפתח עניינים) and Names (מפתח שמות).
 *
 * The book's pages are read in chunks, each page marked with the label a
 * reader sees on it (its folio). The AI provider in use lists, for each
 * chunk, the citations / subjects / names and the page labels they appear
 * on; the chunks are merged, sorted, and stored in the design settings
 * (`aiIndexes`), so they are saved with the project. Each index is set as
 * pages at the end of the book, one entry per line: "term: pages" (a lone dash token is dropped by the line tokenizer).
 */
import type { BookLayoutType, PageTypesetResult } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { buildCustomFrontPages } from './front-pages';
import type { PaginationInput } from './pagination-engine';

export type AiIndexKind = 'sources' | 'subjects' | 'names';

export interface AiIndexEntry {
  term: string;
  pages: string[];
}

export interface AiIndex {
  kind: AiIndexKind;
  title: string;
  entries: AiIndexEntry[];
  generatedAt: number;
}

export const AI_INDEX_TITLES: Record<AiIndexKind, string> = {
  sources: 'מפתח מקורות',
  subjects: 'מפתח עניינים',
  names: 'מפתח שמות',
};

const KIND_INSTRUCTIONS: Record<AiIndexKind, string> = {
  sources:
    'List every citation of a source text (Tanach verse, Mishnah, Talmud folio, Midrash, Rambam, Shulchan Aruch, a named sefer, etc.). ' +
    'Normalize each to its standard Hebrew reference, e.g. "בראשית א, ב", "ברכות ב.", "רמב״ם הלכות שבת ה, א", "שו״ע או״ח רמב, א".',
  subjects:
    'List the main subjects (halachic and conceptual topics) discussed, as short Hebrew index headings of 1-4 words. ' +
    'Prefer the term a reader would look up; skip trivial mentions.',
  names:
    'List the names of people (Tannaim, Amoraim, Rishonim, Acharonim, biblical figures) and places mentioned, in their usual Hebrew form.',
};

export function getAiIndexes(s: ProfessionalDesignSettings | undefined): AiIndex[] {
  const raw = (s as { aiIndexes?: unknown } | undefined)?.aiIndexes;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (x): x is AiIndex =>
      !!x && typeof x === 'object' && (x as AiIndex).kind in AI_INDEX_TITLES && Array.isArray((x as AiIndex).entries)
  );
}

export function withAiIndex(s: ProfessionalDesignSettings, index: AiIndex | null, kind: AiIndexKind): ProfessionalDesignSettings {
  const rest = getAiIndexes(s).filter(i => i.kind !== kind);
  const next = index ? [...rest, index] : rest;
  const order: AiIndexKind[] = ['sources', 'subjects', 'names'];
  next.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { ...s, aiIndexes: next, version: (s.version ?? 0) + 1, updatedAt: Date.now(), lastModifiedBy: 'ai' } as ProfessionalDesignSettings;
}

/** The label a reader sees on a page. */
export function pageLabel(p: PageTypesetResult): string {
  const r = p as PageTypesetResult & { folioDisplay?: string; pageNumberHebrew?: string };
  return (r.folioDisplay || r.pageNumberHebrew || String(p.pageNumber)).trim();
}

/** Plain text of a page (every stream's lines), main text first. */
export function pageText(p: PageTypesetResult): string {
  const streams = [
    p.sourceLines,
    p.column2Lines,
    p.rashiLines,
    p.tosafotLines,
    p.tertiaryLines,
    p.marginLines,
    p.sideNoteLines,
    p.footnoteLines,
  ];
  const out: string[] = [];
  for (const lines of streams) {
    for (const line of lines ?? []) {
      const t = line.words.filter(w => !w.isSpace).map(w => w.text).join(' ').trim();
      if (t) out.push(t);
    }
  }
  return out.join('\n');
}

/** The body pages an index covers (no title, front or index pages). */
export function indexablePages(pages: PageTypesetResult[]): Array<{ label: string; text: string }> {
  const out: Array<{ label: string; text: string }> = [];
  for (const p of pages) {
    const f = p as PageTypesetResult & { isFrontMatter?: boolean; isTitlePage?: boolean; aiIndexKind?: string };
    if (f.isFrontMatter || f.isTitlePage || f.aiIndexKind) continue;
    const text = pageText(p).trim();
    if (text) out.push({ label: pageLabel(p), text });
  }
  return out;
}

/** Splits pages into prompts of at most `maxChars` characters. */
export function chunkPages(pages: Array<{ label: string; text: string }>, maxChars = 24000): string[] {
  const chunks: string[] = [];
  let cur = '';
  for (const p of pages) {
    const block = `[[עמוד ${p.label}]]\n${p.text}\n`;
    if (cur && cur.length + block.length > maxChars) {
      chunks.push(cur);
      cur = '';
    }
    cur += block.length > maxChars ? block.slice(0, maxChars) : block;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function indexPrompt(kind: AiIndexKind): string {
  return [
    `Build part of a Hebrew book index: ${AI_INDEX_TITLES[kind]}.`,
    KIND_INSTRUCTIONS[kind],
    'The text below is split into pages; each page starts with a marker [[עמוד LABEL]].',
    'For each entry give the LABELs of the pages it appears on, exactly as written in the markers.',
    'Reply with JSON only, no prose and no code fence: {"entries":[{"term":"...","pages":["LABEL", ...]}]}',
    'If nothing applies, reply {"entries":[]}.',
  ].join('\n');
}

/** Reads the model's reply; tolerant of code fences and prose around the JSON. */
export function parseIndexReply(raw: string, validLabels: Set<string>): AiIndexEntry[] {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return [];
  }
  const list = (parsed as { entries?: unknown })?.entries;
  if (!Array.isArray(list)) return [];
  const out: AiIndexEntry[] = [];
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const term = typeof (e as AiIndexEntry).term === 'string' ? (e as AiIndexEntry).term.replace(/\s+/g, ' ').trim() : '';
    const pagesRaw = (e as AiIndexEntry).pages;
    if (!term || term.length > 120 || !Array.isArray(pagesRaw)) continue;
    const pages = pagesRaw.map(x => String(x).trim()).filter(x => validLabels.has(x));
    if (pages.length) out.push({ term, pages });
  }
  return out;
}

/** Merges chunk results: one entry per term, pages in book order, entries sorted (Hebrew). */
export function mergeIndexEntries(parts: AiIndexEntry[][], labelOrder: string[]): AiIndexEntry[] {
  const rank = new Map(labelOrder.map((l, i) => [l, i]));
  const byTerm = new Map<string, { term: string; pages: Set<string> }>();
  for (const part of parts) {
    for (const e of part) {
      const key = e.term.replace(/[״"׳'.,:;־\-–—()]/g, '').replace(/\s+/g, ' ').trim();
      if (!key) continue;
      const cur = byTerm.get(key) ?? { term: e.term, pages: new Set<string>() };
      for (const p of e.pages) cur.pages.add(p);
      byTerm.set(key, cur);
    }
  }
  return [...byTerm.values()]
    .map(v => ({ term: v.term, pages: [...v.pages].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)) }))
    .sort((a, b) => a.term.localeCompare(b.term, 'he'));
}

/**
 * Builds one index with the given `ask` (the AI provider in use). Calls
 * `onProgress(done, total)` after each chunk. Throws if every chunk fails.
 */
export async function buildAiIndex(
  kind: AiIndexKind,
  pages: PageTypesetResult[],
  ask: (prompt: string, context: string) => Promise<string>,
  onProgress?: (done: number, total: number) => void
): Promise<AiIndex> {
  const src = indexablePages(pages);
  const labels = src.map(p => p.label);
  const valid = new Set(labels);
  const chunks = chunkPages(src);
  const parts: AiIndexEntry[][] = [];
  let failures = 0;
  let lastError: unknown = null;
  for (let i = 0; i < chunks.length; i++) {
    try {
      parts.push(parseIndexReply(await ask(indexPrompt(kind), chunks[i]), valid));
    } catch (err) {
      failures++;
      lastError = err;
    }
    onProgress?.(i + 1, chunks.length);
  }
  if (chunks.length && failures === chunks.length) throw lastError ?? new Error('index failed');
  return { kind, title: AI_INDEX_TITLES[kind], entries: mergeIndexEntries(parts, labels), generatedAt: Date.now() };
}

/** Index pages at the end of the book (set like a text front page, with folios). */
export function buildAiIndexPages(
  indexes: AiIndex[],
  base: Pick<PaginationInput, 'title' | 'geometry' | 'designSettings' | 'sourceFontSize' | 'rulesConfig'>,
  layoutType: BookLayoutType,
  blankPage: () => PageTypesetResult
): PageTypesetResult[] {
  const out: PageTypesetResult[] = [];
  for (const idx of indexes) {
    if (!idx.entries.length) continue;
    const text = idx.entries.map(e => `${e.term}: ${e.pages.join(', ')}`).join('\n');
    const pages = buildCustomFrontPages([{ id: `ai-index-${idx.kind}`, kind: 'text', title: idx.title, text }], base, layoutType, blankPage);
    for (const p of pages) {
      out.push({
        ...p,
        isTitlePage: false,
        isBackOfTitle: false,
        isFrontMatter: false,
        frontPageId: undefined,
        aiIndexKind: idx.kind,
      } as PageTypesetResult);
    }
  }
  return out;
}
