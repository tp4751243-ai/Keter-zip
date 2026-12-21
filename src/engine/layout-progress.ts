/**
 * v0.10.81 — how far a long layout has got, for the "laying out…" notice.
 * A page engine that knows its progress reports a fraction (0–1); the
 * layout worker forwards it to the window. Nothing listens on the main
 * thread or in tests, so reporting costs nothing there.
 */
let sink: ((fraction: number) => void) | null = null;
let last = -1;

export function setLayoutProgressSink(fn: ((fraction: number) => void) | null): void {
  sink = fn;
  last = -1;
}

/** Report progress; only whole-percent changes are passed on. */
export function reportLayoutProgress(fraction: number): void {
  if (!sink) return;
  const pct = Math.max(0, Math.min(100, Math.floor(fraction * 100)));
  if (pct === last) return;
  last = pct;
  sink(pct / 100);
}
