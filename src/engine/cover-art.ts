/**
 * Keter — silver cover art (v0.10.67).
 *
 * Full-page artwork for title pages and covers in the silver / gray
 * style of the user's sample covers (2026-12-18): a damask or striped or
 * marble ground, a light centre panel with a lace or bead edge, a title
 * plaque with curling ends, ribbon bands and filigree corners.
 *
 * Everything here is drawn from scratch: the scrolls are computed
 * spirals, the lace is a row of computed bumps along the panel outline,
 * the damask tile is built from mirrored scrolls. Nothing is traced or
 * copied from the samples or from any other product.
 *
 * Output is one SVG document (own generated geometry, no user text) in a
 * 1000-unit-wide viewBox whose height keeps the page aspect, so circles
 * stay round on every page size. The preview shows the SVG; the PDF
 * prints a raster of the same SVG (see `rasterizeCoverArt`).
 *
 * The plaque and the lower band follow the real title and publisher rows
 * (`opts.title` / `opts.publisher`) so the frame always sits around the
 * text, whatever the page size or font size.
 */

import { circlePath, smoothPath } from './ornament-frames';

export type CoverArtStyleId =
  | 'silver_damask'
  | 'silver_stripes_lace'
  | 'silver_stripes_beads'
  | 'silver_marble_arch'
  | 'silver_sheen';

export interface CoverArtStyleInfo {
  id: CoverArtStyleId;
  nameHe: string;
  nameEn: string;
}

export const COVER_ART_STYLES: CoverArtStyleInfo[] = [
  { id: 'silver_damask', nameHe: 'דמשק כסוף עם חלון מקושת', nameEn: 'Silver damask with arched window' },
  { id: 'silver_stripes_lace', nameHe: 'פסים כסופים עם תחרה', nameEn: 'Silver stripes with lace panel' },
  { id: 'silver_stripes_beads', nameHe: 'פסים כסופים עם שרשרת פנינים', nameEn: 'Silver stripes with bead chain' },
  { id: 'silver_marble_arch', nameHe: 'שיש אפור עם קשת תחרה', nameEn: 'Gray marble with lace arch' },
  { id: 'silver_sheen', nameHe: 'ברק כסוף עם סלסולים בצדדים', nameEn: 'Silver sheen with side filigree' },
];

const STYLE_IDS = new Set<string>(COVER_ART_STYLES.map(s => s.id));

export function isCoverArtStyleId(v: unknown): v is CoverArtStyleId {
  return typeof v === 'string' && STYLE_IDS.has(v);
}

export interface CoverArtRow {
  baselinePt: number;
  fontSizePt: number;
}

export interface CoverArtOptions {
  widthPt: number;
  heightPt: number;
  /** The title row: the plaque is drawn around it. */
  title?: CoverArtRow;
  /** The publisher row: the lower band / plaque is drawn around it. */
  publisher?: CoverArtRow;
}

/** Where the art leaves room for text, in viewBox units (for tests). */
export interface CoverArtLayout {
  viewW: number;
  viewH: number;
  /** The title plaque / window box. */
  titleBox: { x: number; y: number; w: number; h: number };
  /** The light panel the text sits on. */
  panel: { x: number; y: number; w: number; h: number };
}

type P = [number, number];
const r1 = (n: number) => Math.round(n * 10) / 10;

// ── Palette (silver) ──────────────────────────────────────────────────────
const INK = '#5f6165';
const MID = '#8c8e92';
const SOFT = '#b4b6b9';
const PALE = '#dcdddf';
const HI = '#ffffff';

// ── Geometry helpers ─────────────────────────────────────────────────────

/** A dense polyline of a rounded rectangle (clockwise from top-left). */
function rrectPoints(x: number, y: number, w: number, h: number, r: number, n = 10): P[] {
  const rr = Math.min(r, w / 2, h / 2);
  const pts: P[] = [];
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + (Math.PI / 2) * (i / n);
      pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
  };
  arc(x + w - rr, y + rr, -Math.PI / 2);
  arc(x + w - rr, y + h - rr, 0);
  arc(x + rr, y + h - rr, Math.PI / 2);
  arc(x + rr, y + rr, Math.PI);
  return pts;
}

/** An arch-topped panel: half-ellipse top of height `archH`, straight sides and foot. */
function archPoints(x: number, y: number, w: number, h: number, archH: number, footR = 0, n = 40): P[] {
  const pts: P[] = [];
  const cx = x + w / 2;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + Math.PI * (i / n);
    pts.push([cx + (w / 2) * Math.cos(a), y + archH + archH * Math.sin(a)]);
  }
  if (footR > 0) {
    for (let i = 0; i <= 8; i++) {
      const a = (Math.PI / 2) * (i / 8);
      pts.push([x + w - footR + footR * Math.cos(a), y + h - footR + footR * Math.sin(a)]);
    }
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI / 2 + (Math.PI / 2) * (i / 8);
      pts.push([x + footR + footR * Math.cos(a), y + h - footR + footR * Math.sin(a)]);
    }
  } else {
    pts.push([x + w, y + h], [x, y + h]);
  }
  return pts;
}

/** A super-ellipse (cushion / oval-rectangle). */
function cushionPoints(cx: number, cy: number, a: number, b: number, e = 3.2, n = 220): P[] {
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n;
    const c = Math.cos(t);
    const s = Math.sin(t);
    pts.push([
      cx + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / e),
      cy + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / e),
    ]);
  }
  return pts;
}

function polyD(pts: P[], closed = true): string {
  return 'M ' + pts.map(p => `${r1(p[0])} ${r1(p[1])}`).join(' L ') + (closed ? ' Z' : '');
}

/** Evenly spaced samples (point + unit tangent) along a closed polyline. */
function sampleClosed(pts: P[], count: number): Array<{ p: P; t: P }> {
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push(l);
    total += l;
  }
  const out: Array<{ p: P; t: P }> = [];
  let seg = 0;
  let acc = 0;
  for (let k = 0; k < count; k++) {
    const target = (total * k) / count;
    while (seg < segs.length - 1 && acc + segs[seg] < target) {
      acc += segs[seg];
      seg++;
    }
    const a = pts[seg];
    const b = pts[(seg + 1) % pts.length];
    const l = segs[seg] || 1;
    const f = (target - acc) / l;
    out.push({
      p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f],
      t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    });
  }
  return out;
}

function perimeter(pts: P[]): number {
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return total;
}

function centroid(pts: P[]): P {
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p[0];
    sy += p[1];
  }
  return [sx / pts.length, sy / pts.length];
}

/** The outward normal at a sample (away from the shape's centre). */
function outward(s: { p: P; t: P }, c: P): P {
  let nx = s.t[1];
  let ny = -s.t[0];
  if ((s.p[0] - c[0]) * nx + (s.p[1] - c[1]) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [nx, ny];
}

// ── The scroll ────────────────────────────────────────────────────────────

/** One curling scroll in unit space: a stem that sweeps out and rolls
 *  into a spiral, with a side tendril. Points are [x, y], y up = negative. */
function scrollUnit(): { stem: P[]; tendril: P[]; leaf: P[] } {
  const stem: P[] = [];
  // Stem: gentle S into a logarithmic spiral.
  stem.push([0, 0], [0.18, -0.02], [0.36, -0.08], [0.54, -0.2]);
  const cx = 0.66;
  const cy = -0.42;
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const a = -Math.PI * 0.62 + t * Math.PI * 2.05;
    const r = 0.27 * Math.pow(0.32, t);
    stem.push([cx + r * Math.cos(a) * 1.05, cy - r * Math.sin(a)]);
  }
  const tendril: P[] = [];
  const tx = 0.5;
  const ty = 0.08;
  tendril.push([0.3, -0.06]);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = Math.PI * 0.85 - t * Math.PI * 1.9;
    const r = 0.14 * Math.pow(0.35, t);
    tendril.push([tx + r * Math.cos(a), ty + r * Math.sin(a) * 0.9]);
  }
  const leaf: P[] = [
    [0.12, -0.03], [0.2, -0.16], [0.32, -0.25], [0.44, -0.27], [0.38, -0.16], [0.26, -0.07],
  ];
  return { stem, tendril, leaf };
}

const SCROLL = scrollUnit();

/** Transform unit points: scale `s`, mirror (fx, fy = ±1), rotate `rot` rad, translate. */
function xf(pts: P[], x: number, y: number, s: number, rot = 0, fx = 1, fy = 1): P[] {
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  return pts.map(([px, py]) => {
    const ux = px * s * fx;
    const uy = py * s * fy;
    return [x + ux * c - uy * sn, y + ux * sn + uy * c] as P;
  });
}

/** Catmull-Rom densify (k samples per segment). */
function densify(pts: P[], k = 6): P[] {
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** A tapered stroke along `pts` as a filled outline: `w0` wide at the
 *  start, `w1` at the end, slightly swelling in the middle (pen-drawn). */
function taper(pts: P[], w0: number, w1: number): string {
  const d = densify(pts);
  const left: P[] = [];
  const right: P[] = [];
  for (let i = 0; i < d.length; i++) {
    const a = d[Math.max(0, i - 1)];
    const b = d[Math.min(d.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    const t = i / (d.length - 1);
    const w = (w0 * (1 - t) + w1 * t) * (1 + 0.35 * Math.sin(Math.PI * t)) / 2;
    left.push([d[i][0] + nx * w, d[i][1] + ny * w]);
    right.push([d[i][0] - nx * w, d[i][1] - ny * w]);
  }
  return polyD([...left, ...right.reverse()]);
}

/** SVG markup of one scroll: a pen-tapered stem rolling into a spiral,
 *  a side tendril and a leaf, in silver (dark body, light centre line). */
function scroll(
  x: number,
  y: number,
  s: number,
  rot = 0,
  fx = 1,
  fy = 1,
  opts: { ink?: string; hi?: string; w?: number; leaf?: boolean } = {}
): string {
  const ink = opts.ink ?? INK;
  const hi = opts.hi ?? HI;
  const w = opts.w ?? Math.max(0.8, s * 0.045);
  const stemPts = xf(SCROLL.stem, x, y, s, rot, fx, fy);
  const tenPts = xf(SCROLL.tendril, x, y, s, rot, fx, fy);
  const end = stemPts[stemPts.length - 1];
  const tEnd = tenPts[tenPts.length - 1];
  const parts = [
    `<path d="${taper(stemPts, w * 1.6, w * 0.45)} ${taper(tenPts, w * 1.0, w * 0.35)}" fill="${ink}"/>`,
    `<path d="${smoothPath(stemPts.slice(1, -4))}" fill="none" stroke="${hi}" stroke-width="${r1(Math.max(0.4, w * 0.32))}" stroke-linecap="round" opacity="0.85"/>`,
    `<path d="${circlePath(end[0], end[1], w * 0.9)} ${circlePath(tEnd[0], tEnd[1], w * 0.6)}" fill="${ink}"/>`,
  ];
  if (opts.leaf !== false) {
    const leaf = xf(SCROLL.leaf, x, y, s, rot, fx, fy);
    parts.push(`<path d="${smoothPath(leaf, true)}" fill="${ink}" opacity="0.8"/>`);
    parts.push(`<path d="${smoothPath([leaf[0], leaf[2], leaf[3]])}" fill="none" stroke="${hi}" stroke-width="${r1(Math.max(0.3, w * 0.25))}" opacity="0.8"/>`);
  }
  return parts.join('');
}

/** A filigree spray: one large scroll with two smaller scrolls branching
 *  off it and a pearl — the building block of corners and crests. */
function spray(x: number, y: number, s: number, rot = 0, fx = 1, fy = 1, opts: { ink?: string; hi?: string } = {}): string {
  const at = (u: P) => xf([u], x, y, s, rot, fx, fy)[0];
  const b1 = at([0.36, -0.08]);
  const b2 = at([0.18, -0.02]);
  return [
    scroll(x, y, s, rot, fx, fy, opts),
    scroll(b1[0], b1[1], s * 0.42, rot + fx * fy * -0.9, fx, -fy, { ...opts, leaf: false }),
    scroll(b2[0], b2[1], s * 0.3, rot + fx * fy * 0.5, fx, fy, { ...opts, leaf: true }),
  ].join('');
}

/** A pair of scrolls mirrored about a vertical axis at x (a crest). */
function crest(x: number, y: number, s: number, up = true, opts: { ink?: string; hi?: string } = {}): string {
  const fy = up ? 1 : -1;
  return [
    scroll(x + s * 0.05, y, s, 0, 1, fy, opts),
    scroll(x - s * 0.05, y, s, 0, -1, fy, opts),
    `<path d="${circlePath(x, y - fy * s * 0.12, s * 0.07)}" fill="${opts.ink ?? INK}"/>`,
    pearl(x, y + fy * s * 0.02, s * 0.09),
  ].join('');
}

/** A shaded pearl. */
function pearl(x: number, y: number, r: number): string {
  return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="url(#ca-pearl)" stroke="${MID}" stroke-width="${r1(Math.max(0.6, r * 0.12))}"/>`;
}

/** A filigree corner: two sprays along the two edges and a pearl. `qx`, `qy` = direction into the page (±1). */
function corner(x: number, y: number, s: number, qx: number, qy: number, opts: { ink?: string; hi?: string } = {}): string {
  return [
    spray(x + qx * s * 0.2, y + qy * s * 0.05, s, 0, qx, -qy, opts),
    spray(x + qx * s * 0.05, y + qy * s * 0.2, s, Math.PI / 2, qy, qx, opts),
    pearl(x + qx * s * 0.08, y + qy * s * 0.08, s * 0.065),
  ].join('');
}

// ── Edges ─────────────────────────────────────────────────────────────────

/** A scalloped lace edge around a closed outline: bumps with a pearl at
 *  each crest, an inner rule, and a small scroll pair every few bumps. */
function laceEdge(pts: P[], bump: number, opts: { curlEvery?: number; curlSize?: number } = {}): string {
  const n = Math.max(12, Math.round(perimeter(pts) / (bump * 2)));
  const samples = sampleClosed(pts, n);
  const c = centroid(pts);
  let d = '';
  let dHi = '';
  const dots: string[] = [];
  const curls: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const mid: P = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2];
    const nrm = outward(a, c);
    const ctrl: P = [mid[0] + nrm[0] * bump * 1.5, mid[1] + nrm[1] * bump * 1.5];
    if (i === 0) d += `M ${r1(a.p[0])} ${r1(a.p[1])}`;
    d += ` Q ${r1(ctrl[0])} ${r1(ctrl[1])} ${r1(b.p[0])} ${r1(b.p[1])}`;
    const ctrlHi: P = [mid[0] + nrm[0] * bump * 1.1, mid[1] + nrm[1] * bump * 1.1];
    if (i === 0) dHi += `M ${r1(a.p[0])} ${r1(a.p[1])}`;
    dHi += ` Q ${r1(ctrlHi[0])} ${r1(ctrlHi[1])} ${r1(b.p[0])} ${r1(b.p[1])}`;
    const apex: P = [mid[0] + nrm[0] * bump * 1.05, mid[1] + nrm[1] * bump * 1.05];
    dots.push(`M ${r1(apex[0] + bump * 0.22)} ${r1(apex[1])} A ${r1(bump * 0.22)} ${r1(bump * 0.22)} 0 1 0 ${r1(apex[0] - bump * 0.22)} ${r1(apex[1])} A ${r1(bump * 0.22)} ${r1(bump * 0.22)} 0 1 0 ${r1(apex[0] + bump * 0.22)} ${r1(apex[1])} Z`);
    const every = opts.curlEvery ?? 0;
    if (every > 0 && i % every === 0) {
      const rot = Math.atan2(a.t[1], a.t[0]);
      const cs = opts.curlSize ?? bump * 2.4;
      const base: P = [a.p[0] - nrm[0] * bump * 0.9, a.p[1] - nrm[1] * bump * 0.9];
      // Two small scrolls curling away from each other along the edge, pointing inward.
      const inSign = (nrm[0] * -Math.sin(rot) + nrm[1] * Math.cos(rot)) > 0 ? 1 : -1;
      curls.push(scroll(base[0], base[1], cs, rot, 1, inSign, { w: cs * 0.045, leaf: false }));
      curls.push(scroll(base[0], base[1], cs, rot, -1, inSign, { w: cs * 0.045, leaf: false }));
    }
  }
  return [
    `<path d="${d} Z" fill="none" stroke="${MID}" stroke-width="${r1(bump * 0.32)}"/>`,
    `<path d="${dHi} Z" fill="none" stroke="${HI}" stroke-width="${r1(bump * 0.16)}"/>`,
    `<path d="${dots.join(' ')}" fill="${HI}" stroke="${MID}" stroke-width="${r1(bump * 0.08)}"/>`,
    `<path d="${polyD(pts)}" fill="none" stroke="${SOFT}" stroke-width="${r1(bump * 0.14)}"/>`,
    curls.join(''),
  ].join('');
}

/** A bead chain along a closed outline: oval beads along the tangent
 *  alternating with pearls, over a twisted double rope. */
function beadChain(pts: P[], step: number): string {
  const n = Math.max(16, Math.round(perimeter(pts) / step));
  const s = sampleClosed(pts, n * 2);
  const c = centroid(pts);
  const out: string[] = [];
  // Rope: two sinusoids crossing along the outline.
  const ropeA: P[] = [];
  const ropeB: P[] = [];
  for (let i = 0; i < s.length; i++) {
    const nrm = outward(s[i], c);
    const k = Math.sin((i / 2) * Math.PI) * step * 0.28;
    ropeA.push([s[i].p[0] + nrm[0] * k, s[i].p[1] + nrm[1] * k]);
    ropeB.push([s[i].p[0] - nrm[0] * k, s[i].p[1] - nrm[1] * k]);
  }
  out.push(`<path d="${smoothPath(ropeA, true)}" fill="none" stroke="${MID}" stroke-width="${r1(step * 0.09)}"/>`);
  out.push(`<path d="${smoothPath(ropeB, true)}" fill="none" stroke="${MID}" stroke-width="${r1(step * 0.09)}"/>`);
  for (let i = 0; i < s.length; i += 2) {
    const { p, t } = s[i];
    const ang = (Math.atan2(t[1], t[0]) * 180) / Math.PI;
    if ((i / 2) % 2 === 0) {
      out.push(`<ellipse cx="${r1(p[0])}" cy="${r1(p[1])}" rx="${r1(step * 0.34)}" ry="${r1(step * 0.17)}" transform="rotate(${r1(ang)} ${r1(p[0])} ${r1(p[1])})" fill="url(#ca-pearl)" stroke="${INK}" stroke-width="${r1(step * 0.05)}"/>`);
    } else {
      out.push(pearl(p[0], p[1], step * 0.13));
    }
    // A small loop outward between beads.
    const nrm = outward(s[i], c);
    const q = s[(i + 1) % s.length].p;
    out.push(`<circle cx="${r1(q[0] + nrm[0] * step * 0.42)}" cy="${r1(q[1] + nrm[1] * step * 0.42)}" r="${r1(step * 0.07)}" fill="${MID}"/>`);
  }
  return out.join('');
}

/** A row of pearls along an outline (the page-edge beading). */
function pearlRow(pts: P[], step: number, r: number): string {
  const n = Math.max(8, Math.round(perimeter(pts) / step));
  return sampleClosed(pts, n)
    .map(s => `<circle cx="${r1(s.p[0])}" cy="${r1(s.p[1])}" r="${r1(r)}" fill="${HI}" stroke="${SOFT}" stroke-width="${r1(r * 0.35)}"/>`)
    .join('');
}

/** A plaque (rounded box) with scroll ends, for the title or the imprint. */
function plaque(x: number, y: number, w: number, h: number, opts: { ends?: boolean } = {}): string {
  const r = h * 0.28;
  const out = [
    `<rect x="${r1(x + 3)}" y="${r1(y + 5)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(r)}" fill="#000" opacity="0.13" filter="url(#ca-blur)"/>`,
    `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(r)}" fill="url(#ca-plaque)" stroke="${INK}" stroke-width="3"/>`,
    `<rect x="${r1(x + 7)}" y="${r1(y + 7)}" width="${r1(w - 14)}" height="${r1(h - 14)}" rx="${r1(Math.max(2, r - 6))}" fill="none" stroke="${SOFT}" stroke-width="1.6"/>`,
  ];
  if (opts.ends !== false) {
    const cy = y + h / 2;
    const s = h * 0.72;
    out.push(scroll(x + 2, cy, s, 0, -1, 1, { leaf: false }));
    out.push(scroll(x + 2, cy, s, 0, -1, -1, { leaf: false }));
    out.push(scroll(x + w - 2, cy, s, 0, 1, 1, { leaf: false }));
    out.push(scroll(x + w - 2, cy, s, 0, 1, -1, { leaf: false }));
    out.push(pearl(x - s * 0.08, cy, h * 0.075));
    out.push(pearl(x + w + s * 0.08, cy, h * 0.075));
  }
  return out.join('');
}

// ── Grounds ───────────────────────────────────────────────────────────────

/** One damask motif (centred at 0,0, about 150 × 210): mirrored scrolls
 *  around a stem, a top bud and a bottom drop. */
function damaskMotif(ink: string, hi: string): string {
  const o = { ink, hi, w: 2.2 };
  const parts: string[] = [];
  for (const fx of [1, -1]) {
    parts.push(scroll(0, 30, 70, -0.55 * fx, fx, 1, o));
    parts.push(scroll(0, -18, 52, -0.9 * fx, fx, 1, o));
    parts.push(scroll(0, 62, 44, 0.5 * fx, fx, -1, o));
  }
  parts.push(`<path d="M 0 -92 C 14 -70 14 -50 0 -36 C -14 -50 -14 -70 0 -92 Z" fill="${hi}" opacity="0.55" stroke="${ink}" stroke-width="1.6"/>`);
  parts.push(`<path d="M 0 -36 L 0 92" stroke="${ink}" stroke-width="2"/>`);
  parts.push(`<path d="M 0 92 C 9 100 9 110 0 116 C -9 110 -9 100 0 92 Z" fill="${ink}"/>`);
  return parts.join('');
}

function defs(viewH: number): string {
  return [
    '<defs>',
    `<radialGradient id="ca-vignette" cx="50%" cy="48%" r="70%"><stop offset="0" stop-color="#eeeff0"/><stop offset="0.65" stop-color="#cfd0d3"/><stop offset="1" stop-color="#9c9ea2"/></radialGradient>`,
    `<radialGradient id="ca-glow" cx="50%" cy="50%" r="62%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.72" stop-color="#fbfbfb"/><stop offset="1" stop-color="#d9dadc"/></radialGradient>`,
    `<radialGradient id="ca-pearl" cx="35%" cy="32%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#e3e4e6"/><stop offset="1" stop-color="#9fa1a5"/></radialGradient>`,
    `<linearGradient id="ca-plaque" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f7f7f8"/><stop offset="1" stop-color="#e2e3e5"/></linearGradient>`,
    `<linearGradient id="ca-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8f9195"/><stop offset="0.2" stop-color="#c9cacd"/><stop offset="0.5" stop-color="#f4f4f5"/><stop offset="0.8" stop-color="#c9cacd"/><stop offset="1" stop-color="#8f9195"/></linearGradient>`,
    `<filter id="ca-drop" x="-10%" y="-5%" width="120%" height="110%"><feDropShadow dx="3" dy="4" stdDeviation="1.5" flood-color="#45474b" flood-opacity="0.45"/></filter>`,
    `<filter id="ca-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter>`,
    `<filter id="ca-marble" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0035 0.007" numOctaves="5" seed="11"/><feColorMatrix type="matrix" values="0 0 0 0 0.52  0 0 0 0 0.53  0 0 0 0 0.56  0 0 0 -2.4 1.35"/></filter>`,
    `<filter id="ca-veins" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency="0.006 0.012" numOctaves="3" seed="4"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -9 1.5"/></filter>`,
    // Diagonal stripes (the striped grounds).
    `<pattern id="ca-stripes" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="44" height="44" fill="#d3d4d7"/><rect width="20" height="44" fill="#e5e6e8"/><rect x="20" width="2.2" height="44" fill="#ffffff" opacity="0.9"/><rect x="42" width="1.4" height="44" fill="#b9bbbe"/></pattern>`,
    `<pattern id="ca-fine" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="12" height="12" fill="#eeeef0"/><rect width="5" height="12" fill="#ffffff"/></pattern>`,
    // Vertical sheen bands.
    `<pattern id="ca-vbands" width="64" height="${r1(viewH)}" patternUnits="userSpaceOnUse"><rect width="64" height="${r1(viewH)}" fill="#ffffff" opacity="0"/><rect x="6" width="3" height="${r1(viewH)}" fill="#ffffff" opacity="0.55"/><rect x="22" width="12" height="${r1(viewH)}" fill="#ffffff" opacity="0.18"/><rect x="44" width="2" height="${r1(viewH)}" fill="#7d7f83" opacity="0.18"/><rect x="52" width="6" height="${r1(viewH)}" fill="#ffffff" opacity="0.3"/></pattern>`,
    // Damask: two motifs per tile, half-drop.
    `<pattern id="ca-damask" width="190" height="250" patternUnits="userSpaceOnUse"><g transform="translate(95 125)">${damaskMotif('#9a9ca0', '#f6f6f7')}</g><g transform="translate(0 0)">${damaskMotif('#9a9ca0', '#f6f6f7')}</g><g transform="translate(190 0)">${damaskMotif('#9a9ca0', '#f6f6f7')}</g><g transform="translate(0 250)">${damaskMotif('#9a9ca0', '#f6f6f7')}</g><g transform="translate(190 250)">${damaskMotif('#9a9ca0', '#f6f6f7')}</g></pattern>`,
    // Lace fill: a small tile of four scrolls round a pearl.
    `<pattern id="ca-lace" width="56" height="56" patternUnits="userSpaceOnUse"><rect width="56" height="56" fill="#f2f2f3"/>${[0, 1, 2, 3].map(k => scroll(28, 28, 26, (k * Math.PI) / 2, 1, 1, { ink: '#a3a5a9', hi: '#ffffff', w: 1.3, leaf: false })).join('')}<circle cx="28" cy="28" r="3" fill="#a3a5a9"/><circle cx="0" cy="0" r="2.2" fill="#b4b6b9"/><circle cx="56" cy="0" r="2.2" fill="#b4b6b9"/><circle cx="0" cy="56" r="2.2" fill="#b4b6b9"/><circle cx="56" cy="56" r="2.2" fill="#b4b6b9"/></pattern>`,
    '</defs>',
  ].join('');
}

// ── Styles ────────────────────────────────────────────────────────────────

interface Frame {
  W: number;
  H: number;
  /** Title plaque centre y and height, from the title row. */
  tY: number;
  tH: number;
  /** Publisher band centre y and height. */
  pY: number;
  pH: number;
}

function frameFor(o: CoverArtOptions): Frame {
  const W = 1000;
  const H = (1000 * o.heightPt) / Math.max(1, o.widthPt);
  const u = 1000 / Math.max(1, o.widthPt); // viewBox units per point
  const t = o.title ?? { baselinePt: o.heightPt * 0.3, fontSizePt: 34 };
  const p = o.publisher ?? { baselinePt: o.heightPt * 0.84, fontSizePt: 12 };
  return {
    W,
    H,
    tY: (t.baselinePt - t.fontSizePt * 0.34) * u,
    tH: Math.max(70, t.fontSizePt * 1.65 * u),
    pY: (p.baselinePt - p.fontSizePt * 0.32) * u,
    pH: Math.max(46, p.fontSizePt * 2.6 * u),
  };
}

function styleDamask(f: Frame): { body: string; layout: Omit<CoverArtLayout, 'viewW' | 'viewH'> } {
  const { W, H } = f;
  const px = 58;
  const py = H * 0.038;
  const pw = W - 2 * px;
  const ph = H - 2 * py;
  const win = { x: 245, y: f.tY - f.tH * 1.45, w: 510, h: f.tH * 3.6 };
  win.h = Math.max(win.h, H * 0.3);
  const bandY = f.tY - f.tH * 0.85;
  const bandH = f.tH * 1.7;
  const body = [
    `<rect width="${W}" height="${r1(H)}" fill="url(#ca-vignette)"/>`,
    `<rect width="${W}" height="${r1(H)}" fill="url(#ca-damask)" opacity="0.7"/>`,
    // Light panel with a double rule.
    `<rect x="${px}" y="${r1(py)}" width="${pw}" height="${r1(ph)}" fill="#ffffff" opacity="0.3"/>`,
    `<rect x="${px}" y="${r1(py)}" width="${pw}" height="${r1(ph)}" fill="none" stroke="${MID}" stroke-width="3"/>`,
    `<rect x="${px + 10}" y="${r1(py + 10)}" width="${pw - 20}" height="${r1(ph - 20)}" fill="none" stroke="${HI}" stroke-width="2.4"/>`,
    corner(px, py, 105, 1, 1),
    corner(px + pw, py, 105, -1, 1),
    corner(px, py + ph, 105, 1, -1),
    corner(px + pw, py + ph, 105, -1, -1),
    // Ribbon band through the title.
    `<rect x="${px + 10}" y="${r1(bandY)}" width="${pw - 20}" height="${r1(bandH)}" fill="url(#ca-fine)" opacity="0.92"/>`,
    `<path d="M ${px + 10} ${r1(bandY)} H ${px + pw - 10} M ${px + 10} ${r1(bandY + bandH)} H ${px + pw - 10}" stroke="${MID}" stroke-width="2.4"/>`,
    `<path d="M ${px + 10} ${r1(bandY + 6)} H ${px + pw - 10} M ${px + 10} ${r1(bandY + bandH - 6)} H ${px + pw - 10}" stroke="${HI}" stroke-width="1.6"/>`,
    pearl(px + 40, bandY + bandH / 2, 9),
    pearl(px + pw - 40, bandY + bandH / 2, 9),
    spray(px + 58, bandY + bandH / 2, 78, 0, 1, 1),
    spray(px + 58, bandY + bandH / 2, 78, 0, 1, -1),
    spray(px + pw - 58, bandY + bandH / 2, 78, 0, -1, 1),
    spray(px + pw - 58, bandY + bandH / 2, 78, 0, -1, -1),
    // Arched title window.
    `<path d="${polyD(archPoints(win.x + 4, win.y + 8, win.w, win.h, 70))}" fill="#000" opacity="0.16" filter="url(#ca-blur)"/>`,
    `<path d="${polyD(archPoints(win.x, win.y, win.w, win.h, 70))}" fill="url(#ca-glow)" stroke="${INK}" stroke-width="3.4"/>`,
    `<path d="${polyD(archPoints(win.x + 12, win.y + 12, win.w - 24, win.h - 24, 62))}" fill="none" stroke="${SOFT}" stroke-width="1.8"/>`,
    crest(W / 2, win.y - 4, 58, true),
    scroll(win.x + 22, win.y + win.h - 22, 46, -Math.PI / 4, 1, 1, { leaf: true }),
    scroll(win.x + win.w - 22, win.y + win.h - 22, 46, Math.PI / 4, -1, 1, { leaf: true }),
    // Lower band with the imprint plaque.
    `<rect x="${px + 10}" y="${r1(f.pY - f.pH * 0.75)}" width="${pw - 20}" height="${r1(f.pH * 1.5)}" fill="url(#ca-fine)" opacity="0.92"/>`,
    `<path d="M ${px + 10} ${r1(f.pY - f.pH * 0.75)} H ${px + pw - 10} M ${px + 10} ${r1(f.pY + f.pH * 0.75)} H ${px + pw - 10}" stroke="${MID}" stroke-width="2.2"/>`,
    plaque(320, f.pY - f.pH / 2, 360, f.pH),
  ].join('');
  return { body, layout: { titleBox: win, panel: { x: px, y: py, w: pw, h: ph } } };
}

function stripedGround(W: number, H: number): string {
  const edge = rrectPoints(14, 14, W - 28, H - 28, 46);
  return [
    `<rect width="${W}" height="${r1(H)}" fill="#ffffff"/>`,
    `<path d="${polyD(edge)}" fill="url(#ca-stripes)"/>`,
    `<path d="${polyD(edge)}" fill="url(#ca-vignette)" opacity="0.35"/>`,
    `<path d="${polyD(edge)}" fill="none" stroke="${SOFT}" stroke-width="2"/>`,
    pearlRow(rrectPoints(26, 26, W - 52, H - 52, 38), 15, 3.4),
  ].join('');
}

function styleStripesLace(f: Frame): { body: string; layout: Omit<CoverArtLayout, 'viewW' | 'viewH'> } {
  const { W, H } = f;
  const panel = { x: 165, y: H * 0.125, w: 670, h: H * 0.755 };
  const pts = rrectPoints(panel.x, panel.y, panel.w, panel.h, 80);
  const tb = { x: 238, y: f.tY - f.tH / 2, w: 524, h: f.tH };
  const body = [
    stripedGround(W, H),
    `<path d="${polyD(rrectPoints(panel.x - 6, panel.y + 4, panel.w + 12, panel.h + 12, 84))}" fill="#000" opacity="0.18" filter="url(#ca-blur)"/>`,
    `<path d="${polyD(pts)}" fill="url(#ca-glow)"/>`,
    laceEdge(pts, 11, { curlEvery: 9, curlSize: 34 }),
    crest(W / 2, panel.y - 10, 70, true),
    crest(W / 2, panel.y + panel.h + 10, 70, false),
    plaque(tb.x, tb.y, tb.w, tb.h),
  ].join('');
  return { body, layout: { titleBox: tb, panel } };
}

function styleStripesBeads(f: Frame): { body: string; layout: Omit<CoverArtLayout, 'viewW' | 'viewH'> } {
  const { W, H } = f;
  const cx = W / 2;
  const cy = H * 0.5;
  const a = 345;
  const b = H * 0.385;
  const pts = cushionPoints(cx, cy, a, b, 3.4);
  const body = [
    stripedGround(W, H),
    `<path d="${polyD(cushionPoints(cx + 4, cy + 8, a + 10, b + 10, 3.4))}" fill="#000" opacity="0.18" filter="url(#ca-blur)"/>`,
    `<path d="${polyD(pts)}" fill="url(#ca-glow)"/>`,
    `<path d="${polyD(cushionPoints(cx, cy, a - 22, b - 22, 3.4))}" fill="none" stroke="${PALE}" stroke-width="2"/>`,
    beadChain(pts, 40),
  ].join('');
  return {
    body,
    layout: { titleBox: { x: cx - a * 0.7, y: f.tY - f.tH / 2, w: a * 1.4, h: f.tH }, panel: { x: cx - a, y: cy - b, w: 2 * a, h: 2 * b } },
  };
}

function styleMarbleArch(f: Frame): { body: string; layout: Omit<CoverArtLayout, 'viewW' | 'viewH'> } {
  const { W, H } = f;
  const panel = { x: 132, y: H * 0.1, w: 736, h: H * 0.8 };
  const win = { x: 196, y: panel.y + 64, w: 608, h: panel.h - 128 };
  const seams = [H * 0.24, H * 0.76];
  const body = [
    `<rect width="${W}" height="${r1(H)}" fill="#e4e5e7"/>`,
    `<rect width="${W}" height="${r1(H)}" filter="url(#ca-marble)"/>`,
    `<rect width="${W}" height="${r1(H)}" filter="url(#ca-veins)" opacity="0.45"/>`,
    ...seams.map(y => `<path d="M 0 ${r1(y)} H ${W}" stroke="#ffffff" stroke-width="3" opacity="0.9"/><path d="M 0 ${r1(y + 3)} H ${W}" stroke="#a6a8ac" stroke-width="1.4" opacity="0.7"/>`),
    `<path d="M ${W / 2} 0 V ${r1(seams[0])} M ${W / 2} ${r1(seams[1])} V ${r1(H)}" stroke="#ffffff" stroke-width="2.4" opacity="0.7"/>`,
    `<rect x="${panel.x + 6}" y="${r1(panel.y + 10)}" width="${panel.w}" height="${r1(panel.h)}" fill="#000" opacity="0.2" filter="url(#ca-blur)"/>`,
    `<rect x="${panel.x}" y="${r1(panel.y)}" width="${panel.w}" height="${r1(panel.h)}" fill="url(#ca-lace)"/>`,
    `<rect x="${panel.x}" y="${r1(panel.y)}" width="${panel.w}" height="${r1(panel.h)}" fill="none" stroke="${MID}" stroke-width="3"/>`,
    `<rect x="${panel.x + 12}" y="${r1(panel.y + 12)}" width="${panel.w - 24}" height="${r1(panel.h - 24)}" fill="none" stroke="${SOFT}" stroke-width="1.6"/>`,
    `<path d="${polyD(archPoints(win.x - 10, win.y - 10, win.w + 20, win.h + 20, (win.w + 20) / 2))}" fill="none" stroke="${HI}" stroke-width="5"/>`,
    `<path d="${polyD(archPoints(win.x, win.y, win.w, win.h, win.w / 2))}" fill="#ffffff" stroke="${MID}" stroke-width="2.6"/>`,
    `<path d="${polyD(archPoints(win.x + 10, win.y + 10, win.w - 20, win.h - 20, (win.w - 20) / 2))}" fill="none" stroke="${PALE}" stroke-width="1.6"/>`,
  ].join('');
  return { body, layout: { titleBox: win, panel } };
}

function styleSheen(f: Frame): { body: string; layout: Omit<CoverArtLayout, 'viewW' | 'viewH'> } {
  const { W, H } = f;
  const colW = 170;
  const step = 230;
  // A climbing vine down each side: a wavy stem with a scroll at every
  // swing, white with a soft shadow (embossed silver).
  const side = (x0: number, fx: number) => {
    const cx = x0 + fx * colW * 0.5;
    const lam = 210;
    const A = 30;
    const draw = (dx: number, dy: number, ink: string, hi: string) => {
      const stem: P[] = [];
      for (let y = -40; y <= H + 40; y += 12) stem.push([cx + dx + A * Math.sin((2 * Math.PI * y) / lam), y + dy]);
      const out = [`<path d="${taper(stem, 5, 5)}" fill="${ink}"/>`];
      for (let k = -1; k * (lam / 2) < H + lam; k++) {
        const y = lam / 4 + k * (lam / 2);
        const side = k % 2 === 0 ? 1 : -1;
        const px = cx + dx + A * side;
        out.push(scroll(px, y + dy, 80, side > 0 ? 0.5 : Math.PI - 0.5, 1, side > 0 ? 1 : -1, { ink, hi }));
        out.push(scroll(px, y + dy, 58, side > 0 ? -1.1 : Math.PI + 1.1, 1, side > 0 ? -1 : 1, { ink, hi, leaf: false }));
      }
      return out.join('');
    };
    const id = fx > 0 ? 'ca-colL' : 'ca-colR';
    const clip = `<clipPath id="${id}"><rect x="${fx > 0 ? 0 : W - colW + 4}" y="0" width="${colW - 4}" height="${r1(H)}"/></clipPath>`;
    return `${clip}<g clip-path="url(#${id})"><g filter="url(#ca-drop)">${draw(0, 0, '#f7f7f8', '#a9abaf')}</g></g>`;
  };
  const body = [
    `<rect width="${W}" height="${r1(H)}" fill="url(#ca-sheen)"/>`,
    `<rect width="${W}" height="${r1(H)}" fill="url(#ca-vbands)"/>`,
    `<rect x="${colW}" width="${W - 2 * colW}" height="${r1(H)}" fill="#ffffff" opacity="0.35"/>`,
    `<path d="M ${colW} 0 V ${r1(H)} M ${W - colW} 0 V ${r1(H)}" stroke="${MID}" stroke-width="2.4"/>`,
    `<path d="M ${colW + 8} 0 V ${r1(H)} M ${W - colW - 8} 0 V ${r1(H)}" stroke="${HI}" stroke-width="2"/>`,
    side(0, 1),
    side(W, -1),
  ].join('');
  return {
    body,
    layout: { titleBox: { x: colW, y: f.tY - f.tH / 2, w: W - 2 * colW, h: f.tH }, panel: { x: colW, y: 0, w: W - 2 * colW, h: H } },
  };
}

/** Build the art and its text layout (viewBox units). */
export function buildCoverArt(styleId: CoverArtStyleId, opts: CoverArtOptions): { svg: string; layout: CoverArtLayout } {
  const f = frameFor(opts);
  const built =
    styleId === 'silver_damask' ? styleDamask(f)
    : styleId === 'silver_stripes_lace' ? styleStripesLace(f)
    : styleId === 'silver_stripes_beads' ? styleStripesBeads(f)
    : styleId === 'silver_marble_arch' ? styleMarbleArch(f)
    : styleSheen(f);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.W} ${r1(f.H)}" width="${r1(opts.widthPt)}" height="${r1(opts.heightPt)}" preserveAspectRatio="none">` +
    defs(f.H) +
    built.body +
    '</svg>';
  return { svg, layout: { viewW: f.W, viewH: f.H, ...built.layout } };
}

/** The art as an SVG document string. */
export function buildCoverArtSvg(styleId: CoverArtStyleId, opts: CoverArtOptions): string {
  return buildCoverArt(styleId, opts).svg;
}

export function coverArtDataUrl(styleId: CoverArtStyleId, opts: CoverArtOptions): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildCoverArtSvg(styleId, opts))}`;
}

// ── Raster for the PDF ───────────────────────────────────────────────────

const rasterCache = new Map<string, string>();

function rasterKey(styleId: CoverArtStyleId, opts: CoverArtOptions): string {
  return [
    styleId,
    r1(opts.widthPt),
    r1(opts.heightPt),
    opts.title ? `${r1(opts.title.baselinePt)}/${r1(opts.title.fontSizePt)}` : '-',
    opts.publisher ? `${r1(opts.publisher.baselinePt)}/${r1(opts.publisher.fontSizePt)}` : '-',
  ].join('|');
}

/** A raster already made by `rasterizeCoverArt` (sync, for the PDF writer). */
export function getRasterizedCoverArt(styleId: CoverArtStyleId, opts: CoverArtOptions): string | null {
  return rasterCache.get(rasterKey(styleId, opts)) ?? null;
}

/**
 * Raster the art to a JPEG data URL at `dpi` (default 220) so the PDF can
 * embed it. Needs a DOM (browser / Electron); returns null where there is
 * none or the image fails, and the PDF then falls back to a flat silver
 * fill — an export never fails over the art.
 */
export async function rasterizeCoverArt(
  styleId: CoverArtStyleId,
  opts: CoverArtOptions,
  dpi = 220
): Promise<string | null> {
  const key = rasterKey(styleId, opts);
  const hit = rasterCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const url = coverArtDataUrl(styleId, opts);
  const img = await new Promise<HTMLImageElement | null>(resolve => {
    const im = new Image();
    const timer = setTimeout(() => resolve(null), 8000);
    im.onload = () => { clearTimeout(timer); resolve(im); };
    im.onerror = () => { clearTimeout(timer); resolve(null); };
    im.src = url;
  });
  if (!img) return null;
  try {
    const wPx = Math.max(1, Math.round((opts.widthPt / 72) * dpi));
    const hPx = Math.max(1, Math.round((opts.heightPt / 72) * dpi));
    const canvas = document.createElement('canvas');
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, wPx, hPx);
    ctx.drawImage(img, 0, 0, wPx, hPx);
    const out = canvas.toDataURL('image/jpeg', 0.93);
    rasterCache.set(key, out);
    if (rasterCache.size > 24) rasterCache.delete(rasterCache.keys().next().value as string);
    return out;
  } catch {
    return null;
  }
}
