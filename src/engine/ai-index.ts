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

const stripLabel = (x: string) => x.replace(/\[|\]|עמ(?:וד|ו?')?|דף|page|p\./gi, '').replace(/["״׳']/g, '').replace(/\s+/g, '').trim();
const GEM: Array<[number, string]> = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
function gematria(n: number): string {
  let out = '';
  while (n >= 400) { out += 'ת'; n -= 400; }
  for (const [v, c] of GEM) {
    if (n === 15 || n === 16) return out + (n === 15 ? 'טו' : 'טז');
    while (n >= v) { out += c; n -= v; }
  }
  return out;
}
/** The page label a reply names (exact, without quotes / "עמוד", or a number). */
export function matchLabel(raw: string, validLabels: Set<string>): string | undefined {
  const x = raw.trim();
  if (validLabels.has(x)) return x;
  const k = stripLabel(x);
  for (const l of validLabels) if (stripLabel(l) === k) return l;
  if (/^\d+$/.test(k)) {
    const g = gematria(Number(k));
    for (const l of validLabels) if (stripLabel(l) === g || l === k) return l;
  }
  return undefined;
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
    // v0.10.91 — the model often writes "עמוד ט", "ט׳", "[[ט]]" or the page
    // number: each is matched to the label as it stands in the markers
    // (an exact match only used to throw every page — and entry — away)
    const pages = [...new Set(pagesRaw.map(x => matchLabel(String(x), validLabels)).filter((x): x is string => !!x))];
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

// ---------------------------------------------------------------------------
// v0.10.85 (the user's document: "check that the indexes of topics, names and
// sources work") — indexes built on this computer, with no AI key: the
// index toggles in the book settings now produce real index pages.
//   sources  — citations in brackets that open with a known book name
//              ("(ויקרא כב)", "(ברכות ב.)", "(רמב״ם הלכות שבת ה)");
//   names    — "רבי / רב / ר׳ / רבן / רבינו" and the name after it;
//   subjects — the book's headings (chapter, heading, siman …) and the
//              pages they open on.
// The AI builder (above) stays the richer option when a key is set.

const SOURCE_BOOKS = [
  'בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים', 'יהושע', 'שופטים', 'שמואל', 'מלכים', 'ישעיה', 'ישעיהו', 'ירמיה', 'ירמיהו', 'יחזקאל',
  'הושע', 'יואל', 'עמוס', 'עובדיה', 'יונה', 'מיכה', 'נחום', 'חבקוק', 'צפניה', 'חגי', 'זכריה', 'מלאכי', 'תהלים', 'תהילים', 'משלי', 'איוב',
  'שיר השירים', 'רות', 'איכה', 'קהלת', 'אסתר', 'דניאל', 'עזרא', 'נחמיה', 'דברי הימים',
  'ברכות', 'פאה', 'דמאי', 'כלאים', 'שביעית', 'תרומות', 'מעשרות', 'מעשר שני', 'חלה', 'ערלה', 'ביכורים', 'שבת', 'עירובין', 'פסחים', 'שקלים',
  'יומא', 'סוכה', 'ביצה', 'ראש השנה', 'תענית', 'מגילה', 'מועד קטן', 'חגיגה', 'יבמות', 'כתובות', 'נדרים', 'נזיר', 'סוטה', 'גיטין', 'קידושין',
  'בבא קמא', 'בבא מציעא', 'בבא בתרא', 'סנהדרין', 'מכות', 'שבועות', 'עדויות', 'עבודה זרה', 'אבות', 'הוריות', 'זבחים', 'מנחות', 'חולין',
  'בכורות', 'ערכין', 'תמורה', 'כריתות', 'מעילה', 'תמיד', 'מידות', 'קינים', 'כלים', 'אהלות', 'נגעים', 'פרה', 'טהרות', 'מקואות', 'נדה',
  'מכשירין', 'זבים', 'טבול יום', 'ידים', 'עוקצין',
  'רמב"ם', 'רמב״ם', 'שו"ע', 'שו״ע', 'שולחן ערוך', 'טור', 'מדרש רבה', 'בראשית רבה', 'ויקרא רבה', 'תנחומא', 'ספרי', 'ספרא', 'מכילתא', 'זוהר', 'ירושלמי', 'תוספתא',
];
const SOURCE_RE = new RegExp(`^(?:עי'|ע'|וע'|ועי'|ראה|כמ"ש|במס'|מס'|מסכת|פ'|פרק)?\\s*(${SOURCE_BOOKS.map(b => b.replace(/["״]/g, '["״]')).join('|')})(?=[\\s,.:]|$)([^()]{0,30})$`);
const NAME_RE = /(?:^|[\s(])[וד]?(רבי|רבן|רבינו|רב|ר['׳])\s+([א-ת][א-ת"״׳']{1,12})(?:\s+(בן|בר)\s+([א-ת][א-ת"״׳']{1,12}))?/g;
const NAME_STOP = new Set(['אמר', 'אומר', 'הוא', 'היה', 'לא', 'כי', 'אם', 'גם', 'על', 'של', 'את', 'זה', 'כל', 'מה', 'ולא', 'אבל', 'וכו', "וכו'", 'פליג', 'סבר', 'דאמר']);
// a name is indexed only when the word after the title is a known first
// name (or "X בן Y"): "רב" is also "much" (רב טוב, רב חסד) and "רבינו" is
// mostly followed by a verb or a preposition (רבינו מביא, רבינו בענין)
const FIRST_NAMES = new Set(('אליעזר יהושע עקיבא טרפון ישמעאל מאיר יהודה יוסי שמעון אלעזר נתן חנינא יוחנן גמליאל דוסא זירא אבא אבהו אמי אסי ' +
  'הונא חסדא נחמן ששת יוסף פפא אשי רבינא ספרא כהנא זביד מרי חייא אושעיא הושעיא יהודה ינאי לוי שמואל ירמיה ירמיהו יצחק אחא חלבו ' +
  'ביבי דימי אידי נחמיה פנחס חזקיה חזקיהו יונתן בנימין משה אהרן דוד שלמה ישראל יעקב אברהם מנחם מנשה צדוק תנחום תנחומא יהודא ' +
  'עזרא נחום חנניה חנינה חיים צבי זאב דב אריה מרדכי שניאור אלימלך זושא מנדל ברוך שלום נפתלי אשר גרשון אפרים פנחס עובדיה ' +
  'סעדיה האי שרירא נסים חננאל יונה בחיי ניסים אלחנן יחזקאל שמשון אליהו אלכסנדרי חלפתא אילעאי פרידא תחליפא אחאי יואש עמרם').split(' '));
const HEADING_ROLES = new Set(['chapter', 'heading', 'subheading', 'siman', 'main_title']);

function normalizeSource(book: string, rest: string): string {
  const b = book.replace(/"/g, '״');
  const loc = rest.replace(/[\s,]+/g, ' ').trim().split(' ').slice(0, 3).join(' ').replace(/[:.]$/, m => m);
  return (loc ? `${b} ${loc}` : b).trim();
}

/** Builds an index on this computer (no AI). */
export function buildLocalIndex(kind: AiIndexKind, pages: PageTypesetResult[]): AiIndex {
  const found = new Map<string, string[]>();
  const order: string[] = [];
  const add = (term: string, label: string) => {
    const t = term.replace(/\s+/g, ' ').trim();
    if (!t) return;
    let list = found.get(t);
    if (!list) { list = []; found.set(t, list); }
    if (!list.includes(label)) list.push(label);
  };
  for (const p of pages) {
    const f = p as PageTypesetResult & { isFrontMatter?: boolean; isTitlePage?: boolean; aiIndexKind?: string };
    if (f.isFrontMatter || f.isTitlePage || f.aiIndexKind) continue;
    const label = pageLabel(p);
    order.push(label);
    if (kind === 'subjects') {
      const all = [p.sourceLines, p.column2Lines, p.rashiLines, p.tosafotLines, p.tertiaryLines].flatMap(l => l ?? []);
      // a section title Word left as a plain paragraph: one centred line
      // of a few words that is its whole paragraph
      const unitLines = new Map<string, number>();
      for (const line of all) if (line.unitId) unitLines.set(line.unitId, (unitLines.get(line.unitId) ?? 0) + 1);
      const titleLike = (line: (typeof all)[number]) => {
        const al = String((line as { paragraphAlignment?: string }).paragraphAlignment ?? (line as { alignment?: string }).alignment ?? '');
        const words = line.words.filter(w => !w.isSpace && w.text.trim()).length;
        const text = line.words.filter(w => !w.isSpace).map(w => w.text).join(' ');
        return /center/.test(al) && words > 0 && words <= 8 && unitLines.get(line.unitId ?? '') === 1 && !/[.:;,]\s*$|וכו/.test(text);
      };
      for (const line of all) {
        if (!HEADING_ROLES.has(String((line as { role?: string }).role)) && !titleLike(line)) continue;
        const t = line.words.filter(w => !w.isSpace).map(w => w.text).join(' ').trim();
        if (t && t.length <= 60) add(t, label);
      }
      continue;
    }
    const text = pageText(p);
    if (kind === 'sources') {
      for (const m of text.matchAll(/\(([^()\n]{2,48})\)/g)) {
        const sm = SOURCE_RE.exec(m[1].trim());
        if (sm) add(normalizeSource(sm[1], sm[2] ?? ''), label);
      }
    } else {
      for (const m of text.matchAll(NAME_RE)) {
        if (NAME_STOP.has(m[2])) continue;
        if (!m[3] && !FIRST_NAMES.has(m[2].replace(/["״׳']/g, ''))) continue;
        const title = m[1].startsWith('ר') && m[1].length <= 2 ? 'רבי' : m[1];
        add(m[3] ? `${title} ${m[2]} ${m[3]} ${m[4]}` : `${title} ${m[2]}`, label);
      }
    }
  }
  const entries = [...found.entries()]
    .map(([term, ps]) => ({ term, pages: ps.sort((a, b) => order.indexOf(a) - order.indexOf(b)) }))
    .sort((a, b) => a.term.localeCompare(b.term, 'he'));
  return { kind, title: AI_INDEX_TITLES[kind], entries, generatedAt: Date.now() };
}

/** The indexes the book's settings ask for (built locally when none was built). */
export function requestedIndexes(s: ProfessionalDesignSettings | undefined, bodyPages: PageTypesetResult[]): AiIndex[] {
  const stored = getAiIndexes(s).filter(i => i.entries.length > 0);
  const spec = (s?.bookSpec ?? {}) as Record<string, unknown>;
  const want: Array<[AiIndexKind, string]> = [['sources', 'special.indexSources'], ['subjects', 'special.indexTopics'], ['names', 'special.indexNames']];
  const out: AiIndex[] = [];
  for (const [kind, id] of want) {
    const have = stored.find(i => i.kind === kind);
    if (have) out.push(have);
    else if (spec[id] === true) {
      const local = buildLocalIndex(kind, bodyPages);
      if (local.entries.length) out.push(local);
    }
  }
  return out;
}
