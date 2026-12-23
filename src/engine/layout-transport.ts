/**
 * v0.10.86 (freeze fix) — how laid-out pages travel from the layout worker
 * to the window.
 *
 * A whole Orach Chaim is 538 pages and about 2.4 million word records. Sent
 * as they are, copying them into the window took seconds of frozen window
 * after every layout, and the memory they took made the window stall again
 * while it was cleaned up. Three things make them small:
 *
 *  - the per-letter shaping records: the window draws and exports from each
 *    word's text and width; only a few checks look at the combining marks
 *    (niqqud / teamim) and the first glyph, so a word keeps just those;
 *  - repeated strings (paragraph ids, roles, the words' text): each slice
 *    carries one table of strings and the words point into it;
 *  - the spaces (half of all words): identical spaces on a line are one
 *    record.
 *
 * The worker keeps its full pages; it sends packed copies. The window
 * unpacks each slice when it arrives (a short loop, no copying).
 */
import type { PageTypesetResult } from '../types/typesetter';

const STRING_KEYS = ['unitId', 'role', 'linkedSourceId', 'linkId', 'text', 'fontFamily'] as const;
const NO_GLYPHS: never[] = [];

export interface PackedPages {
  packed: 1;
  table: string[];
  pages: Array<PageTypesetResult | null>;
}

type AnyRecord = Record<string, unknown>;

function lineArrayKeys(pg: AnyRecord): string[] {
  const out: string[] = [];
  for (const k of Object.keys(pg)) {
    if (!k.endsWith('Lines')) continue;
    const v = pg[k];
    if (Array.isArray(v) && v.length > 0 && v[0] && typeof v[0] === 'object' && Array.isArray((v[0] as AnyRecord).words)) out.push(k);
  }
  return out;
}

/** Packed copies of `pages` for postMessage (the originals are not changed). */
export function packPages(pages: ReadonlyArray<PageTypesetResult | null | undefined>): PackedPages {
  const table: string[] = [];
  const index = new Map<string, number>();
  const intern = (s: string): number => {
    let i = index.get(s);
    if (i === undefined) {
      i = table.length;
      table.push(s);
      index.set(s, i);
    }
    return i;
  };
  const slimOf = new Map<unknown, unknown>();
  const slim = (g: unknown): unknown => {
    if (!Array.isArray(g) || g.length === 0) return NO_GLYPHS;
    let s = slimOf.get(g);
    if (s === undefined) {
      const hasMark = g.some(x => (x as { isMark?: boolean })?.isMark);
      s = hasMark ? g.filter((x, i) => i === 0 || (x as { isMark?: boolean })?.isMark) : NO_GLYPHS;
      slimOf.set(g, s);
    }
    return s;
  };

  const out = pages.map(pg => {
    if (!pg) return null;
    const src = pg as unknown as AnyRecord;
    const copy: AnyRecord = { ...src };
    for (const key of lineArrayKeys(src)) {
      copy[key] = (src[key] as AnyRecord[]).map(line => {
        const spaces = new Map<string, AnyRecord>();
        const words = (line.words as AnyRecord[]).map(w => {
          const o: AnyRecord = { ...w };
          if ('glyphs' in o) o.glyphs = slim(o.glyphs);
          for (const k of STRING_KEYS) {
            const v = o[k];
            if (typeof v === 'string') o[k] = intern(v);
          }
          if (o.isSpace === true) {
            let sig = '';
            for (const k in o) if (k !== 'glyphs') sig += `${k}=${String(o[k])}|`;
            const same = spaces.get(sig);
            if (same) return same;
            spaces.set(sig, o);
          }
          return o;
        });
        return { ...line, words };
      });
    }
    return copy as unknown as PageTypesetResult;
  });
  return { packed: 1, table, pages: out };
}

export function isPackedPages(v: unknown): v is PackedPages {
  return !!v && typeof v === 'object' && (v as PackedPages).packed === 1 && Array.isArray((v as PackedPages).table);
}

/** Puts the strings back into packed pages, in place; returns the pages. */
export function unpackPages(p: PackedPages): Array<PageTypesetResult | null> {
  const { table } = p;
  for (const pg of p.pages) {
    if (!pg) continue;
    const rec = pg as unknown as AnyRecord;
    for (const key of lineArrayKeys(rec)) {
      for (const line of rec[key] as AnyRecord[]) {
        for (const w of line.words as AnyRecord[]) {
          for (const k of STRING_KEYS) {
            const v = w[k];
            if (typeof v === 'number') w[k] = table[v];
          }
        }
      }
    }
  }
  return p.pages;
}
