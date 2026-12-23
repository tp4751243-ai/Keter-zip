/// <reference lib="webworker" />
/**
 * Background layout. The whole-book layout (PaginationEngine) runs here,
 * off the main thread, so the window never freezes — a whole Shas
 * tractate takes about a minute to lay out, and every edit re-lays the
 * book out.
 *
 * Measurement must match the main thread exactly, so the worker measures
 * with an OffscreenCanvas and the SAME font files (sent as bytes by the
 * app: the bundled faces and every font the user added).
 *
 * Messages in:  { type: 'fonts', fonts: [{ family, weight, data }] }
 *               { type: 'layout', id, input }
 * Messages out: { type: 'fonts-ready' }
 *               { type: 'done', id, doc, ms, reused, timing } | { type: 'error', id, message }
 *               (reused: indices of pages left out of `doc` — the same as
 *               in this worker's last flowing layout)
 */

// The engine creates measuring canvases through document.createElement:
// in a worker that is an OffscreenCanvas (same text engine, same fonts).
(self as unknown as { document: unknown }).document = {
  createElement: (tag: string) => {
    if (tag !== 'canvas') throw new Error(`layout worker: no <${tag}> element`);
    const c = new OffscreenCanvas(1, 1) as unknown as HTMLCanvasElement & { style: Record<string, string> };
    (c as unknown as { style: Record<string, string> }).style = {};
    (c as unknown as { setAttribute: () => void }).setAttribute = () => {};
    return c;
  },
  baseURI: self.location?.href ?? '',
};

import { packPages } from './layout-transport';
import { PaginationEngine, clearAmudLayoutCache, type PaginationInput } from './pagination-engine';
import type { BookTypesetDocument } from '../types/typesetter';
import { HarfBuzzShaperEngine } from './harfbuzz-emulator';
import { clearInkCache } from './ink-clearance';
import { clearParagraphLineCache, hashString, paragraphLineCacheStats } from './typesetter-core';
import { pageSignature } from './page-signature';
import { setLayoutProgressSink } from './layout-progress';

type InMessage =
  | { type: 'fonts'; fonts: Array<{ family: string; weight?: string; data: ArrayBuffer }> }
  | { type: 'input'; id: number; input: PaginationInput }
  | { type: 'layout'; id: number; chunk?: number; amudSubset?: string[]; input?: PaginationInput; baseOk?: boolean; forceFlow?: boolean };

// v0.10.66 — the last flowing layout this worker sent (page signatures)
let lastFlow: { settingsKey: string; sigs: string[] } | null = null;

// the book of the latest layout request (sent once; shares refer to it)
let currentInput: { id: number; input: PaginationInput } | null = null;

const scope = self as unknown as DedicatedWorkerGlobalScope & { fonts: FontFaceSet };

/**
 * T14 (performance) — the same word in the same style has the same glyph
 * records wherever it occurs; they were sent (and kept) once per
 * occurrence — most of a laid-out book's size (a tractate: ~250 MB, and
 * copying it to the window stalled the window for 1–2 s). Equal glyph
 * arrays now share one array; the copy to the window keeps the sharing.
 * Glyph records are never changed after shaping.
 */
function shareGlyphArrays(doc: BookTypesetDocument): void {
  const seen = new Map<string, unknown>();
  for (const pg of doc.pages) {
    if (!pg) continue;
    for (const ls of [pg.sourceLines, pg.rashiLines, pg.tosafotLines, pg.footnoteLines, pg.tertiaryLines, pg.sideNoteLines, pg.column2Lines, pg.marginLines]) {
      if (!ls) continue;
      for (const l of ls) {
        for (const w of l.words) {
          if (!w.glyphs || w.glyphs.length === 0) continue;
          // v0.10.85 — a cheap key (the shaping inputs), not the whole glyph
          // array as JSON (9 s on a whole Orach Chaim)
          const key = `${l.fontFamily ?? ''}|${w.fontSizePt ?? l.fontSizePt ?? ''}|${w.fontWeight ?? (w.isBold ? 7 : 4)}|${w.glyphs.length}|${w.text}`;
          const prev = seen.get(key);
          if (prev) (w as { glyphs: unknown }).glyphs = prev;
          else seen.set(key, w.glyphs);
        }
      }
    }
  }
}

scope.onmessage = async (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  if (msg.type === 'fonts') {
    for (const f of msg.fonts) {
      try {
        const face = new FontFace(f.family, f.data, f.weight ? { weight: f.weight } : undefined);
        await face.load();
        scope.fonts.add(face);
      } catch {
        // a face that cannot load is measured in a fallback, as on screen
      }
    }
    HarfBuzzShaperEngine.clearMetricCache();
    clearInkCache();
    clearAmudLayoutCache();
    clearParagraphLineCache();
    lastFlow = null;
    scope.postMessage({ type: 'fonts-ready' });
    return;
  }
  if (msg.type === 'input') {
    currentInput = { id: msg.id, input: msg.input };
    return;
  }
  if (msg.type === 'layout') {
    const t0 = performance.now();
    try {
      const base0 = msg.input ?? (currentInput && currentInput.id === msg.id ? currentInput.input : null);
      if (!base0) throw new Error('layout worker: no book for this request');
      // v0.10.85 — a Talmud book whose amudim leave pages half empty flows
      const base = msg.forceFlow && base0.designSettings
        ? { ...base0, designSettings: { ...base0.designSettings, ravText: { ...(base0.designSettings.ravText ?? {}), amudPerPage: false } } as PaginationInput['designSettings'] }
        : base0;
      paragraphLineCacheStats(true);
      // v0.10.81 — a long book tells the window how far it has got
      setLayoutProgressSink(fraction => scope.postMessage({ type: 'progress', id: msg.id, chunk: msg.chunk, fraction }));
      let doc;
      try {
        doc = PaginationEngine.paginateDocument(msg.amudSubset ? { ...base, amudSubset: msg.amudSubset } : base);
      } finally {
        setLayoutProgressSink(null);
      }
      const layoutMs = Math.round(performance.now() - t0);
      const para = paragraphLineCacheStats();
      // v0.10.66 — a flowing book: send only the pages that changed since
      // this worker's last layout (the window keeps the others).
      let out = doc;
      let reused: number[] = [];
      if (!msg.amudSubset) {
        const settingsKey = hashString(JSON.stringify(base.designSettings ?? null, (k, v) => (k === 'updatedAt' ? undefined : v)));
        const sigs = doc.pages.map(pageSignature);
        if (lastFlow && lastFlow.settingsKey === settingsKey && msg.baseOk) {
          const prev = lastFlow.sigs;
          const pages = doc.pages.map((p, i) => {
            if (prev[i] === sigs[i]) {
              reused.push(i);
              return null as unknown as typeof p;
            }
            return p;
          });
          out = { ...doc, pages };
        } else reused = [];
        lastFlow = { settingsKey, sigs };
      }
      shareGlyphArrays(out);
      // v0.10.85 (the user's document: "the program froze and closed") — a
      // big book is sent in slices of pages: the window takes each slice in
      // its own short task (one message of a whole 500-page book kept the
      // window busy for seconds, long enough to look frozen)
      // v0.10.86 — pages go out packed (layout-transport.ts): a third of
      // the size, so taking them in no longer freezes the window
      const SLICE = 24;
      if (out.pages.length > SLICE * 2) {
        for (let start = 0; start < out.pages.length; start += SLICE) {
          scope.postMessage({ type: 'pages', id: msg.id, chunk: msg.chunk, start, pages: packPages(out.pages.slice(start, start + SLICE)) });
        }
        out = { ...out, pages: new Array(out.pages.length).fill(null) as typeof out.pages };
      }
      scope.postMessage({
        type: 'done', id: msg.id, chunk: msg.chunk, doc: { ...out, pages: packPages(out.pages) }, reused, ms: Math.round(performance.now() - t0),
        timing: { layoutMs, paragraphsReused: para.hits, paragraphsLaidOut: para.misses, pagesSent: doc.pages.length - reused.length, pagesKept: reused.length },
      });
    } catch (err) {
      scope.postMessage({ type: 'error', id: msg.id, chunk: msg.chunk, message: String((err as Error)?.message ?? err) });
    }
  }
};
