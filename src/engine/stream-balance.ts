/**
 * v0.10.66 — multi-text balancing as live data. For every page: how many
 * lines each text (main text, commentaries, second column, footnotes,
 * margin streams) takes, and which paragraph of that text ends the page,
 * so the balance helper can show the numbers and nudge a text by ±1 line
 * (through the line tool's per-paragraph adjustment).
 */
import type { PageTypesetResult, TypesetLine } from '../types/typesetter';

export type StreamKey =
  | 'source'
  | 'column2'
  | 'rashi'
  | 'tosafot'
  | 'tertiary'
  | 'footnotes'
  | 'sideNotes'
  | 'margin'
  | `peripheral:${string}`;

export interface StreamLines {
  key: StreamKey;
  labelHe: string;
  labelEn: string;
  lines: number;
  /** the paragraph whose line ends this text on the page (nudged by ±1) */
  lastUnitId: string | null;
  /** paragraphs of this text on the page, in order, with their line counts */
  units: Array<{ unitId: string; lines: number }>;
}

const FIXED: Array<{ key: StreamKey; field: keyof PageTypesetResult; he: string; en: string }> = [
  { key: 'source', field: 'sourceLines', he: 'טקסט ראשי', en: 'Main text' },
  { key: 'column2', field: 'column2Lines', he: 'טור שני', en: 'Second column' },
  { key: 'rashi', field: 'rashiLines', he: 'פירוש ראשון', en: 'First commentary' },
  { key: 'tosafot', field: 'tosafotLines', he: 'פירוש שני', en: 'Second commentary' },
  { key: 'tertiary', field: 'tertiaryLines', he: 'פירוש שלישי', en: 'Third commentary' },
  { key: 'footnotes', field: 'footnoteLines', he: 'הערות שוליים', en: 'Footnotes' },
  { key: 'sideNotes', field: 'sideNoteLines', he: 'הערות צד', en: 'Side notes' },
  { key: 'margin', field: 'marginLines', he: 'שוליים', en: 'Margin' },
];

/** Lines that carry text (not empty spacer lines). */
const textLines = (lines: TypesetLine[] | undefined) =>
  (lines ?? []).filter(l => l.words?.some(w => !w.isSpace && w.text?.trim()));

function summarize(key: StreamKey, he: string, en: string, lines: TypesetLine[] | undefined): StreamLines | null {
  const ls = textLines(lines);
  if (ls.length === 0) return null;
  const units: Array<{ unitId: string; lines: number }> = [];
  for (const l of ls) {
    const u = l.unitId ?? l.words.find(w => w.unitId)?.unitId ?? '';
    const last = units[units.length - 1];
    if (last && last.unitId === u) last.lines++;
    else units.push({ unitId: u, lines: 1 });
  }
  const lastUnitId = [...units].reverse().find(u => u.unitId)?.unitId ?? null;
  return { key, labelHe: he, labelEn: en, lines: ls.length, lastUnitId, units };
}

/** Lines per text on one page. */
export function pageStreamLines(page: PageTypesetResult | null | undefined): StreamLines[] {
  if (!page) return [];
  const out: StreamLines[] = [];
  for (const f of FIXED) {
    const s = summarize(f.key, f.he, f.en, page[f.field] as TypesetLine[] | undefined);
    if (s) out.push(s);
  }
  for (const p of page.peripheralStreams ?? []) {
    const s = summarize(`peripheral:${p.stream}`, p.labelHe, p.labelEn, p.lines);
    if (s) out.push(s);
  }
  return out;
}

export interface StreamBookStats {
  key: StreamKey;
  labelHe: string;
  labelEn: string;
  pages: number;
  totalLines: number;
  avgLines: number;
  minLines: number;
  maxLines: number;
}

/** Per text across the book: on how many pages it appears, average/min/max lines. */
export function bookStreamStats(pages: PageTypesetResult[]): StreamBookStats[] {
  const m = new Map<StreamKey, StreamBookStats>();
  for (const p of pages) {
    for (const s of pageStreamLines(p)) {
      const st = m.get(s.key) ?? {
        key: s.key,
        labelHe: s.labelHe,
        labelEn: s.labelEn,
        pages: 0,
        totalLines: 0,
        avgLines: 0,
        minLines: Infinity,
        maxLines: 0,
      };
      st.pages++;
      st.totalLines += s.lines;
      st.minLines = Math.min(st.minLines, s.lines);
      st.maxLines = Math.max(st.maxLines, s.lines);
      m.set(s.key, st);
    }
  }
  return [...m.values()].map(s => ({ ...s, avgLines: Math.round((s.totalLines / Math.max(1, s.pages)) * 10) / 10 }));
}

/**
 * The line-tool change that moves a text by `delta` lines on a page:
 * +1 = one more line of this paragraph (the text grows by a line here),
 * −1 = one line fewer. Returns the next lineAdjust map.
 */
export function nudgeStream(
  lineAdjust: Record<string, number> | undefined,
  stream: StreamLines,
  delta: 1 | -1
): Record<string, number> | null {
  if (!stream.lastUnitId) return null;
  const next = { ...(lineAdjust ?? {}) };
  const v = Math.max(-3, Math.min(3, (next[stream.lastUnitId] ?? 0) + delta));
  if (v === 0) delete next[stream.lastUnitId];
  else next[stream.lastUnitId] = v;
  return next;
}
