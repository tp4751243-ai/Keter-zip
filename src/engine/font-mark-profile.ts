/**
 * v0.10.66 — per-font mark positioning. Every Hebrew font puts its nikud
 * and teamim at its own height and size: a zarka in Taamey Frank sits
 * higher than in Frank Ruhl, a tipcha in Ezra SIL hangs lower. The ink
 * clearance between lines, and the glyph offsets the engine reports, are
 * read from each font's own profile instead of one global rule.
 *
 * A profile is measured from the font (reference letters with their
 * highest and lowest marks) and cached per font; where nothing can be
 * measured a table of known fonts is used. The user can correct a font in
 * the design settings (`fontMarkTuning`): how much higher the teamim
 * reach, how much lower the nikud reach (in em), and the size of the
 * marks' reach (100% = as measured).
 */

export interface FontMarkTuning {
  /** extra reach of the marks above the letters, in em (+ = higher) */
  aboveEm?: number;
  /** extra reach of the marks below the letters, in em (+ = lower) */
  belowEm?: number;
  /** how far the marks reach from the letters, in % of the measured reach */
  markScalePct?: number;
}

export interface FontMarkProfile {
  /** top of a plain letter above the baseline, in em */
  letterAscentEm: number;
  /** bottom of a plain letter below the baseline, in em */
  letterDescentEm: number;
  /** top of the highest mark (teamim above, holam) above the baseline, in em */
  aboveEm: number;
  /** bottom of the lowest mark (nikud, teamim below) below the baseline, in em */
  belowEm: number;
  /** where the profile came from */
  source: 'measured' | 'table' | 'default';
}

/** Known fonts, measured once with the same reference clusters (em). */
const TABLE: Record<string, Omit<FontMarkProfile, 'source'>> = {
  'frank ruhl libre': { letterAscentEm: 0.5, letterDescentEm: 0.0, aboveEm: 0.86, belowEm: 0.3 },
  'taamey frank clm': { letterAscentEm: 0.47, letterDescentEm: 0.0, aboveEm: 0.92, belowEm: 0.34 },
  'ezra sil': { letterAscentEm: 0.52, letterDescentEm: 0.0, aboveEm: 0.98, belowEm: 0.4 },
  'sbl hebrew': { letterAscentEm: 0.5, letterDescentEm: 0.0, aboveEm: 0.95, belowEm: 0.38 },
  'noto serif hebrew': { letterAscentEm: 0.52, letterDescentEm: 0.0, aboveEm: 0.88, belowEm: 0.32 },
  'noto rashi hebrew': { letterAscentEm: 0.48, letterDescentEm: 0.0, aboveEm: 0.8, belowEm: 0.28 },
};
const DEFAULT: Omit<FontMarkProfile, 'source'> = { letterAscentEm: 0.5, letterDescentEm: 0.0, aboveEm: 0.9, belowEm: 0.33 };

/** Reference clusters: the letter bet with the marks that reach highest and lowest. */
const PLAIN = 'ב';
const HIGH = ['ב\u05AE', 'ב\u0599', 'ב\u05A8', 'ב\u059C', 'ב\u05B9', 'ב\u0597'];
const LOW = ['ב\u05A5', 'ב\u0596', 'ב\u05B8', 'ב\u05BB', 'ב\u05B6', 'ב\u05A4'];
const REF_SIZE = 100;

let ctx: CanvasRenderingContext2D | null | undefined;
function context(): CanvasRenderingContext2D | null {
  if (ctx !== undefined) return ctx;
  try {
    const c = (globalThis as { document?: Document }).document?.createElement('canvas');
    ctx = (c?.getContext('2d') as CanvasRenderingContext2D) ?? null;
  } catch {
    ctx = null;
  }
  return ctx;
}

const profiles = new Map<string, FontMarkProfile>();

function measure(family: string, weight: number): FontMarkProfile | null {
  const c = context();
  if (!c) return null;
  c.font = `${weight} ${REF_SIZE}px "${family}"`;
  const box = (t: string) => {
    const m = c.measureText(t);
    return Number.isFinite(m.actualBoundingBoxAscent) && Number.isFinite(m.actualBoundingBoxDescent)
      ? { a: m.actualBoundingBoxAscent / REF_SIZE, d: m.actualBoundingBoxDescent / REF_SIZE }
      : null;
  };
  const plain = box(PLAIN);
  if (!plain || plain.a <= 0) return null;
  let above = plain.a;
  let below = plain.d;
  for (const t of HIGH) {
    const b = box(t);
    if (b) above = Math.max(above, b.a);
  }
  for (const t of LOW) {
    const b = box(t);
    if (b) below = Math.max(below, b.d);
  }
  // a font without marks (or a fallback face) measures no reach: not a real profile
  if (above - plain.a < 0.02 && below - plain.d < 0.02) return null;
  return { letterAscentEm: plain.a, letterDescentEm: plain.d, aboveEm: above, belowEm: below, source: 'measured' };
}

/** The mark profile of a font (measured once, then cached). */
export function fontMarkProfile(family: string, weight = 400): FontMarkProfile {
  const key = `${family.toLowerCase()}|${weight}`;
  const hit = profiles.get(key);
  if (hit) return hit;
  const p =
    measure(family, weight) ??
    (TABLE[family.toLowerCase()] ? { ...TABLE[family.toLowerCase()], source: 'table' as const } : { ...DEFAULT, source: 'default' as const });
  profiles.set(key, p);
  return p;
}

/** Forget measured profiles (a web font finished loading). */
export function clearFontMarkProfiles(): void {
  profiles.clear();
  ctx = undefined;
}

// ── the user's corrections, per font ───────────────────────────────────────

let tuning: Record<string, FontMarkTuning> = {};
let tuningVersion = 0;
let tuningKey = '{}';

/** Set the per-font corrections (from the design settings). Returns true when they changed. */
export function setFontMarkTuning(map: Record<string, FontMarkTuning> | undefined): boolean {
  const k = JSON.stringify(map ?? {});
  if (k === tuningKey) return false;
  tuningKey = k;
  tuning = {};
  for (const [f, t] of Object.entries(map ?? {})) tuning[f.toLowerCase()] = t;
  tuningVersion++;
  return true;
}

export function fontMarkTuningVersion(): number {
  return tuningVersion;
}

export function fontMarkTuningFor(family: string): FontMarkTuning | undefined {
  return tuning[family.toLowerCase()];
}

/**
 * The ink of a cluster with the font's corrections applied: the reach of
 * the marks beyond the letter is scaled, then moved by the font's offsets.
 * `hasMarks` = the cluster carries nikud or teamim.
 */
export function tuneInk(
  ink: { ascent: number; descent: number },
  family: string,
  sizePt: number,
  weight: number,
  hasMarks: boolean
): { ascent: number; descent: number } {
  const t = tuning[family.toLowerCase()];
  if (!t || !hasMarks) return ink;
  const p = fontMarkProfile(family, weight);
  const scale = (t.markScalePct ?? 100) / 100;
  const letterA = p.letterAscentEm * sizePt;
  const letterD = p.letterDescentEm * sizePt;
  let ascent = ink.ascent;
  let descent = ink.descent;
  if (ascent > letterA + 0.01) ascent = letterA + (ascent - letterA) * scale + (t.aboveEm ?? 0) * sizePt;
  if (descent > letterD + 0.01) descent = letterD + (descent - letterD) * scale + (t.belowEm ?? 0) * sizePt;
  return { ascent: Math.max(0, ascent), descent: Math.max(0, descent) };
}

/**
 * The vertical offset (pt, + = down) of a mark for the glyph report: the
 * font's own profile, with its corrections, instead of one global rule.
 *   kind 'above' — holam, shin dot, teamim above;  'below' — nikud, teamim below;
 *   'inside' — dagesh / mappiq.
 */
export function markOffsetPt(family: string, weight: number, sizePt: number, kind: 'above' | 'below' | 'inside'): number {
  const p = fontMarkProfile(family, weight);
  const t = tuning[family.toLowerCase()];
  const scale = (t?.markScalePct ?? 100) / 100;
  if (kind === 'inside') return -p.letterAscentEm * 0.6 * sizePt;
  if (kind === 'above') {
    const reach = Math.max(0, p.aboveEm - p.letterAscentEm) * scale + (t?.aboveEm ?? 0);
    return -(p.letterAscentEm + reach * 0.7) * sizePt;
  }
  const reach = Math.max(0, p.belowEm - p.letterDescentEm) * scale + (t?.belowEm ?? 0);
  return (p.letterDescentEm + reach * 0.6) * sizePt;
}
