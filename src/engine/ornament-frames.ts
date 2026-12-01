/**
 * Keter — ornamental frames (v0.10.37).
 *
 * ONE generator for the decorative frames Keter draws: the title-page
 * borders AND the box around the first word of a Gemara. The same path
 * commands are rendered by the editor (SVG), the PDF preview (canvas) and
 * the PDF itself (vector), so all three look the same.
 *
 * The styles are original vector drawings in the spirit of the user's
 * sample frames (2026-12-01): bands of curling scrolls with dots and small
 * diamonds, filigree corner pieces, a lace band of mirrored scrolls, and an
 * oval cartouche of beads. Nothing is traced or copied — every curve is
 * computed here (spirals, waves, beads).
 *
 * Coordinates are points, origin top-left, y down, inside a frame box
 * (x, y, w, h). Curves keep their shape at any box size (no stretching).
 */

export type Pt = [number, number];

export interface OrnamentCommand {
  /** SVG path data with absolute M / L / C / Z only. */
  d: string;
  /** Filled shape (dots, diamonds, leaves) or a stroked line. */
  filled: boolean;
  /** Stroke weight relative to the frame thickness (1 = the thickness). */
  weight: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A smooth curve through the points (Catmull-Rom → cubic Bézier). */
export function smoothPath(points: Pt[], closed = false): string {
  if (points.length < 2) return '';
  const p = closed ? [points[points.length - 1], ...points, points[0], points[1]] : [points[0], ...points, points[points.length - 1]];
  let d = `M ${r2(p[1][0])} ${r2(p[1][1])}`;
  const end = closed ? p.length - 2 : p.length - 2;
  for (let i = 1; i < end; i++) {
    const [x0, y0] = p[i - 1];
    const [x1, y1] = p[i];
    const [x2, y2] = p[i + 1];
    const [x3, y3] = p[i + 2];
    const c1x = x1 + (x2 - x0) / 6;
    const c1y = y1 + (y2 - y0) / 6;
    const c2x = x2 - (x3 - x1) / 6;
    const c2y = y2 - (y3 - y1) / 6;
    d += ` C ${r2(c1x)} ${r2(c1y)} ${r2(c2x)} ${r2(c2y)} ${r2(x2)} ${r2(y2)}`;
  }
  return closed ? `${d} Z` : d;
}

/** A filled circle (four cubic arcs). */
export function circlePath(cx: number, cy: number, r: number): string {
  const k = 0.5523 * r;
  return `M ${r2(cx + r)} ${r2(cy)} C ${r2(cx + r)} ${r2(cy + k)} ${r2(cx + k)} ${r2(cy + r)} ${r2(cx)} ${r2(cy + r)} C ${r2(cx - k)} ${r2(cy + r)} ${r2(cx - r)} ${r2(cy + k)} ${r2(cx - r)} ${r2(cy)} C ${r2(cx - r)} ${r2(cy - k)} ${r2(cx - k)} ${r2(cy - r)} ${r2(cx)} ${r2(cy - r)} C ${r2(cx + k)} ${r2(cy - r)} ${r2(cx + r)} ${r2(cy - k)} ${r2(cx + r)} ${r2(cy)} Z`;
}

/** A filled diamond (lozenge) with slightly concave sides, like a printer's flower. */
export function diamondPath(cx: number, cy: number, rx: number, ry: number): string {
  const k = 0.18;
  return `M ${r2(cx)} ${r2(cy - ry)} C ${r2(cx + rx * k)} ${r2(cy - ry * k)} ${r2(cx + rx * k)} ${r2(cy - ry * k)} ${r2(cx + rx)} ${r2(cy)} C ${r2(cx + rx * k)} ${r2(cy + ry * k)} ${r2(cx + rx * k)} ${r2(cy + ry * k)} ${r2(cx)} ${r2(cy + ry)} C ${r2(cx - rx * k)} ${r2(cy + ry * k)} ${r2(cx - rx * k)} ${r2(cy + ry * k)} ${r2(cx - rx)} ${r2(cy)} C ${r2(cx - rx * k)} ${r2(cy - ry * k)} ${r2(cx - rx * k)} ${r2(cy - ry * k)} ${r2(cx)} ${r2(cy - ry)} Z`;
}

/**
 * Points of a curl: starts at angle a0 on radius r0 around (cx, cy) and
 * winds `turns` times inward to radius r1, in direction dir (+1 / −1).
 */
export function spiralPoints(cx: number, cy: number, r0: number, r1: number, a0: number, turns: number, dir: 1 | -1, steps = 22): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = a0 + dir * t * turns * Math.PI * 2;
    const r = r0 + (r1 - r0) * Math.pow(t, 1.25);
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** The ellipse as a closed smooth path. */
function ellipsePoints(cx: number, cy: number, rx: number, ry: number, n = 48): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
}

// ── placing a motif along an edge ─────────────────────────────────────────

type Edge = 'top' | 'bottom' | 'left' | 'right';

/** Local (u along the edge, v inward from it) → page point. */
function edgeMapper(edge: Edge, x: number, y: number, w: number, h: number) {
  switch (edge) {
    case 'top': return (u: number, v: number): Pt => [x + u, y + v];
    case 'bottom': return (u: number, v: number): Pt => [x + w - u, y + h - v];
    case 'left': return (u: number, v: number): Pt => [x + v, y + h - u];
    case 'right': return (u: number, v: number): Pt => [x + w - v, y + u];
  }
}

/** Local corner coordinates (both axes inward) → page point, for each corner. */
function cornerMappers(x: number, y: number, w: number, h: number): Array<(u: number, v: number) => Pt> {
  return [
    (u, v) => [x + u, y + v],
    (u, v) => [x + w - u, y + v],
    (u, v) => [x + w - u, y + h - v],
    (u, v) => [x + u, y + h - v],
  ];
}

const mapPts = (pts: Pt[], m: (u: number, v: number) => Pt) => pts.map(([u, v]) => m(u, v));

// ── motifs ────────────────────────────────────────────────────────────────

/**
 * One S-scroll along an edge (length L, band depth D, starting at u0): a
 * spiral at each end joined by a stem — the left one curls over the top,
 * the right one under the bottom — a bud where neighbouring scrolls meet,
 * and on the inner side a row of dots with a small diamond in the middle.
 */
function swirlUnit(u0: number, L: number, D: number, m: (u: number, v: number) => Pt, out: OrnamentCommand[], dots = true) {
  const R = Math.min(D * 0.34, L * 0.25);
  const cl: Pt = [u0 + L * 0.27, D * 0.4];
  const cr: Pt = [u0 + L * 0.73, D * 0.6];
  const left = spiralPoints(cl[0], cl[1], R, R * 0.2, 0.5, 1.45, -1, 30).reverse();
  const right = spiralPoints(cr[0], cr[1], R, R * 0.2, Math.PI + 0.5, 1.45, -1, 30);
  out.push({ d: smoothPath(mapPts([...left, [u0 + L * 0.5, D * 0.5], ...right], m)), filled: false, weight: 2.2 });
  // the curls end in round buds
  out.push({ d: circlePath(...m(...left[0]), D * 0.055), filled: true, weight: 1 });
  out.push({ d: circlePath(...m(...right[right.length - 1]), D * 0.055), filled: true, weight: 1 });
  // a bud on the outer edge where this scroll meets the next
  const bu = u0 + L;
  out.push({ d: smoothPath(mapPts([[bu, D * 0.02], [bu + D * 0.07, D * 0.12], [bu, D * 0.3], [bu - D * 0.07, D * 0.12]], m), true), filled: true, weight: 1 });
  if (dots) {
    const vIn = D * 1.08;
    for (const t of [0.3, 0.38, 0.62, 0.7]) out.push({ d: circlePath(...m(u0 + t * L, vIn), D * 0.045), filled: true, weight: 1 });
    out.push({ d: diamondPath(...m(u0 + 0.5 * L, vIn), D * 0.13, D * 0.15), filled: true, weight: 1 });
  }
}

/** A corner fleuron: a quatrefoil of dots around a diamond, plus a closing curl. */
function cornerFleuron(m: (u: number, v: number) => Pt, D: number, out: OrnamentCommand[]) {
  const c = D * 0.5;
  out.push({ d: diamondPath(...m(c, c), D * 0.16, D * 0.16), filled: true, weight: 1 });
  for (const [du, dv] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) out.push({ d: circlePath(...m(c + du * D * 0.3, c + dv * D * 0.3), D * 0.07), filled: true, weight: 1 });
  out.push({ d: smoothPath(mapPts(spiralPoints(c + D * 0.62, c + D * 0.62, D * 0.26, D * 0.05, Math.PI, 1.2, 1), m)), filled: false, weight: 2 });
}

/**
 * A filigree corner piece: two mirrored scroll arms leaving the corner
 * along each edge (they meet in a heart at the corner), curls on each arm,
 * a bud, and a diamond on the diagonal. S = the piece's size.
 */
function filigreeCorner(m0: (u: number, v: number) => Pt, S: number, out: OrnamentCommand[], inset = 0) {
  // the piece sits inside the frame's rules
  const m = (u: number, v: number) => m0(u + inset, v + inset);
  for (const swap of [false, true]) {
    const mm = swap ? (u: number, v: number) => m(v, u) : m;
    // the arm: from the corner flower out along the edge, ending in a curl
    const arm: Pt[] = [[S * 0.2, S * 0.08], [S * 0.42, S * 0.06], [S * 0.62, S * 0.1]];
    const curl = spiralPoints(S * 0.72, S * 0.26, S * 0.15, S * 0.03, -Math.PI / 2 - 0.6, 1.25, 1, 26);
    out.push({ d: smoothPath(mapPts([...arm, ...curl], mm)), filled: false, weight: 2.1 });
    // a second, smaller curl turning back toward the corner
    const back = spiralPoints(S * 0.36, S * 0.24, S * 0.1, S * 0.02, -Math.PI / 2 + 0.4, 1.2, -1, 22);
    out.push({ d: smoothPath(mapPts([[S * 0.48, S * 0.07], ...back], mm)), filled: false, weight: 1.6 });
    // a teardrop leaf along the arm, and two dots past the curl
    out.push({ d: smoothPath(mapPts([[S * 0.5, S * 0.17], [S * 0.56, S * 0.21], [S * 0.6, S * 0.3], [S * 0.53, S * 0.25]], mm), true), filled: true, weight: 1 });
    for (const t of [0.93, 1.0]) out.push({ d: circlePath(...mm(S * t, S * 0.1), S * 0.022), filled: true, weight: 1 });
  }
  // the corner flower: a diamond with a dot on each side
  out.push({ d: diamondPath(...m(S * 0.15, S * 0.15), S * 0.07, S * 0.07), filled: true, weight: 1 });
  for (const [du, dv] of [[0.27, 0.15], [0.15, 0.27]] as const) out.push({ d: circlePath(...m(S * du, S * dv), S * 0.025), filled: true, weight: 1 });
}

/** Lace unit: two mirrored C-scrolls meeting in a heart, between two rules. */
function laceUnit(u0: number, L: number, D: number, m: (u: number, v: number) => Pt, out: OrnamentCommand[]) {
  const mid = D * 0.5;
  for (const s of [1, -1] as const) {
    const cu = u0 + L * 0.5 + s * L * 0.22;
    const pts: Pt[] = [[u0 + L * 0.5, mid + D * 0.28], [u0 + L * 0.5 + s * L * 0.12, mid + D * 0.05], ...spiralPoints(cu, mid - D * 0.02, D * 0.22, D * 0.05, s > 0 ? Math.PI : 0, 1.1, s > 0 ? 1 : -1)];
    out.push({ d: smoothPath(mapPts(pts, m)), filled: false, weight: 1.2 });
  }
  out.push({ d: diamondPath(...m(u0 + L * 0.5, mid - D * 0.22), D * 0.07, D * 0.1), filled: true, weight: 1 });
  out.push({ d: circlePath(...m(u0, mid), D * 0.06), filled: true, weight: 1 });
}

// ── the frames ─────────────────────────────────────────────────────────────

export type OrnamentFrameStyle =
  | 'swirl_scroll' //     a band of curling scrolls with dots and diamonds (samples 1, 3)
  | 'filigree_corners' // double rules with large filigree corner pieces (sample 2)
  | 'lace_band' //        a lace band of mirrored scrolls between two rules (samples 4, 5)
  | 'oval_cartouche' //   an oval of beads inside a frame (samples 4, 5)
  | 'scroll_corners'; //  thin double rules, curled corners only — light, for small boxes

export const ORNAMENT_FRAME_STYLES: ReadonlyArray<{ id: OrnamentFrameStyle; nameHe: string; nameEn: string; descriptionHe: string; descriptionEn: string }> = [
  { id: 'swirl_scroll', nameHe: 'סלסולים ונקודות', nameEn: 'Swirl scrolls', descriptionHe: 'רצועת סלסולים מתפתלים עם שורת נקודות ומעוינים קטנים, ופרח בכל פינה.', descriptionEn: 'A band of curling scrolls with a row of dots and small diamonds, a flower in each corner.' },
  { id: 'filigree_corners', nameHe: 'פינות פיליגרן', nameEn: 'Filigree corners', descriptionHe: 'מסגרת כפולה עם פינות גדולות של סלסולים, עלים ולב.', descriptionEn: 'A double frame with large corners of scrolls, leaves and a heart.' },
  { id: 'lace_band', nameHe: 'רצועת תחרה', nameEn: 'Lace band', descriptionHe: 'סלסולים זוגיים כמו תחרה בין שני קווים.', descriptionEn: 'Paired scrolls like lace between two rules.' },
  { id: 'oval_cartouche', nameHe: 'קרטוש אליפטי', nameEn: 'Oval cartouche', descriptionHe: 'אליפסה של חרוזים בתוך מסגרת עם פינות פיליגרן.', descriptionEn: 'An oval of beads inside a frame with filigree corners.' },
  { id: 'scroll_corners', nameHe: 'פינות מסולסלות', nameEn: 'Curled corners', descriptionHe: 'מסגרת כפולה דקה עם סלסול קטן בכל פינה.', descriptionEn: 'A thin double frame with a small curl in each corner.' },
];

export function isOrnamentFrameStyle(v: string): v is OrnamentFrameStyle {
  return ORNAMENT_FRAME_STYLES.some(s => s.id === v);
}

const rectPath = (x: number, y: number, w: number, h: number) => `M ${r2(x)} ${r2(y)} L ${r2(x + w)} ${r2(y)} L ${r2(x + w)} ${r2(y + h)} L ${r2(x)} ${r2(y + h)} Z`;

/** Repeat a unit along each edge so whole units fit between the corners. */
function alongEdges(
  x: number, y: number, w: number, h: number, D: number, corner: number, target: number,
  unit: (u0: number, L: number, m: (u: number, v: number) => Pt) => void
) {
  for (const edge of ['top', 'bottom', 'left', 'right'] as const) {
    const len = edge === 'top' || edge === 'bottom' ? w : h;
    const span = len - 2 * corner;
    if (span < target * 0.6) continue;
    const n = Math.max(1, Math.round(span / target));
    const L = span / n;
    const m = edgeMapper(edge, x, y, w, h);
    for (let i = 0; i < n; i++) unit(corner + i * L, L, m);
  }
  void D;
}

/**
 * The frame's commands in the box (x, y, w, h), points. `depth` is the band
 * depth (default from the box size), so the same style works for a page
 * and for the small box around a Gemara's first word.
 */
export function ornamentFrameCommands(style: OrnamentFrameStyle, x: number, y: number, w: number, h: number, depth?: number): OrnamentCommand[] {
  const out: OrnamentCommand[] = [];
  const small = Math.min(w, h);
  const D = depth ?? Math.max(6, Math.min(small * 0.09, 46));
  switch (style) {
    case 'swirl_scroll': {
      alongEdges(x, y, w, h, D, D, D * 1.75, (u0, L, m) => swirlUnit(u0, L, D, m, out));
      for (const m of cornerMappers(x, y, w, h)) cornerFleuron(m, D, out);
      break;
    }
    case 'filigree_corners': {
      const S = Math.min(small * 0.32, D * 4.5);
      const g = D * 0.28;
      out.push({ d: rectPath(x + D * 0.2, y + D * 0.2, w - D * 0.4, h - D * 0.4), filled: false, weight: 1.1 });
      out.push({ d: rectPath(x + D * 0.2 + g, y + D * 0.2 + g, w - D * 0.4 - 2 * g, h - D * 0.4 - 2 * g), filled: false, weight: 0.6 });
      for (const m of cornerMappers(x, y, w, h)) filigreeCorner(m, S, out, D * 0.2 + g + D * 0.1);
      // a small motif in the middle of each long edge
      for (const edge of ['top', 'bottom', 'left', 'right'] as const) {
        const len = edge === 'top' || edge === 'bottom' ? w : h;
        if (len < S * 3) continue;
        const m = edgeMapper(edge, x, y, w, h);
        out.push({ d: diamondPath(...m(len / 2, D * 0.2 + g / 2), D * 0.22, D * 0.22), filled: true, weight: 1 });
        for (const s of [-1, 1]) out.push({ d: smoothPath(mapPts(spiralPoints(len / 2 + s * D * 0.75, D * 0.2 + g + D * 0.42, D * 0.3, D * 0.06, -Math.PI / 2, 1.15, s > 0 ? 1 : -1), m)), filled: false, weight: 1.5 });
      }
      break;
    }
    case 'lace_band': {
      const inset = D * 0.12;
      out.push({ d: rectPath(x + inset, y + inset, w - 2 * inset, h - 2 * inset), filled: false, weight: 1 });
      out.push({ d: rectPath(x + D, y + D, w - 2 * D, h - 2 * D), filled: false, weight: 1 });
      alongEdges(x, y, w, h, D, D, D * 1.6, (u0, L, m) => laceUnit(u0, L, D, m, out));
      for (const m of cornerMappers(x, y, w, h)) {
        out.push({ d: diamondPath(...m(D * 0.56, D * 0.56), D * 0.24, D * 0.24), filled: true, weight: 1 });
        out.push({ d: circlePath(...m(D * 0.56, D * 0.56), D * 0.36), filled: false, weight: 0.8 } as OrnamentCommand);
      }
      break;
    }
    case 'oval_cartouche': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2 - D * 0.9;
      const ry = h / 2 - D * 0.9;
      out.push({ d: smoothPath(ellipsePoints(cx, cy, rx, ry), true), filled: false, weight: 1.2 });
      out.push({ d: smoothPath(ellipsePoints(cx, cy, rx - D * 0.55, ry - D * 0.55), true), filled: false, weight: 0.7 });
      // beads between the two ovals
      const per = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
      const n = Math.max(16, Math.round(per / (D * 0.55)));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push({ d: circlePath(cx + (rx - D * 0.27) * Math.cos(a), cy + (ry - D * 0.27) * Math.sin(a), D * (i % 2 ? 0.08 : 0.12)), filled: true, weight: 1 });
      }
      out.push({ d: rectPath(x + D * 0.15, y + D * 0.15, w - D * 0.3, h - D * 0.3), filled: false, weight: 0.8 });
      const S = Math.min(small * 0.3, D * 3.2);
      for (const m of cornerMappers(x, y, w, h)) filigreeCorner(m, S, out, D * 0.3);
      break;
    }
    case 'scroll_corners': {
      const g = Math.max(1.6, D * 0.3);
      out.push({ d: rectPath(x, y, w, h), filled: false, weight: 1 });
      out.push({ d: rectPath(x + g, y + g, w - 2 * g, h - 2 * g), filled: false, weight: 0.55 });
      const s = Math.min(small * 0.28, D * 1.3);
      for (const m of cornerMappers(x, y, w, h)) {
        out.push({ d: smoothPath(mapPts([[g, g + s * 1.4], [g + s * 0.15, g + s * 0.5], [g + s * 0.55, g + s * 0.15], ...spiralPoints(g + s * 1.05, g + s * 0.45, s * 0.32, s * 0.07, -Math.PI / 2 - 0.4, 1.1, 1)], m)), filled: false, weight: 0.9 });
        out.push({ d: circlePath(...m(g + s * 0.35, g + s * 0.35), s * 0.09), filled: true, weight: 1 });
      }
      break;
    }
  }
  return out;
}

/**
 * The inner area free of ornament (for placing text or the first word),
 * as insets from the box edges.
 */
export function ornamentFrameInnerInset(style: OrnamentFrameStyle, w: number, h: number, depth?: number): number {
  const D = depth ?? Math.max(6, Math.min(Math.min(w, h) * 0.09, 46));
  switch (style) {
    case 'swirl_scroll': return D * 1.25;
    case 'filigree_corners': return D * 0.7;
    case 'lace_band': return D * 1.15;
    case 'oval_cartouche': return D * 1.6;
    case 'scroll_corners': return Math.max(1.6, D * 0.3) + 2;
  }
}

/** SVG markup for the commands (own geometry only — no user text). */
export function ornamentCommandsToSvg(cmds: OrnamentCommand[], color: string, thickness: number): string {
  return cmds
    .map(c => (c.filled
      ? `<path d="${c.d}" fill="${color}" stroke="none"/>`
      : `<path d="${c.d}" fill="none" stroke="${color}" stroke-width="${r2(thickness * c.weight)}" stroke-linecap="round" stroke-linejoin="round"/>`))
    .join('');
}

/** Draw the commands on a 2D canvas (in the context's current units). */
export function drawOrnamentCommandsOnCanvas(ctx: CanvasRenderingContext2D, cmds: OrnamentCommand[], color: string, thickness: number): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const c of cmds) {
    tracePathOnCanvas(ctx, c.d);
    if (c.filled) ctx.fill();
    else {
      ctx.lineWidth = thickness * c.weight;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Trace absolute path data (M / L / H / V / Q / C / Z) as the context's
 * current path — plain canvas calls, so it works where Path2D does not
 * exist (the PDF renderer in Node).
 */
export function tracePathOnCanvas(ctx: CanvasRenderingContext2D, d: string): void {
  const tokens = d.match(/[MLHVQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  const num = () => Number(tokens[i++]);
  ctx.beginPath();
  while (i < tokens.length) {
    const op = tokens[i++].toUpperCase();
    if (op === 'M') { cx = num(); cy = num(); ctx.moveTo(cx, cy); }
    else if (op === 'L') { cx = num(); cy = num(); ctx.lineTo(cx, cy); }
    else if (op === 'H') { cx = num(); ctx.lineTo(cx, cy); }
    else if (op === 'V') { cy = num(); ctx.lineTo(cx, cy); }
    else if (op === 'Q') { const qx = num(), qy = num(); cx = num(); cy = num(); ctx.quadraticCurveTo(qx, qy, cx, cy); }
    else if (op === 'C') { const a = num(), b = num(), c2 = num(), d2 = num(); cx = num(); cy = num(); ctx.bezierCurveTo(a, b, c2, d2, cx, cy); }
    else if (op === 'Z') ctx.closePath();
  }
}

/**
 * Draw the commands into a jsPDF document as vector paths (M / L / C / Z,
 * absolute points; `dx`, `dy` shift them).
 */
export function drawOrnamentCommandsOnPdf(
  doc: { setDrawColor: (...a: number[]) => unknown; setFillColor: (...a: number[]) => unknown; setLineWidth: (w: number) => unknown; lines: (...a: unknown[]) => unknown; setLineCap?: (c: string | number) => unknown; setLineJoin?: (j: string | number) => unknown },
  cmds: OrnamentCommand[],
  rgb: [number, number, number],
  thickness: number,
  dx = 0,
  dy = 0
): void {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  try { doc.setLineCap?.('round'); doc.setLineJoin?.('round'); } catch { /* older jsPDF */ }
  for (const c of cmds) {
    if (!c.filled) doc.setLineWidth(Math.max(0.2, thickness * c.weight));
    for (const sub of pathToPdfSegments(c.d, dx, dy)) {
      doc.lines(sub.segments, sub.startX, sub.startY, [1, 1], c.filled ? 'F' : 'S', sub.closed);
    }
  }
}

/**
 * Absolute M / L / H / V / Q / C / Z path data → jsPDF `lines()` legs
 * (relative to the current point). Every subpath starts at its own M.
 */
export function pathToPdfSegments(d: string, dx = 0, dy = 0): Array<{ startX: number; startY: number; segments: number[][]; closed: boolean }> {
  const tokens = d.match(/[MLHVQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const out: Array<{ startX: number; startY: number; segments: number[][]; closed: boolean }> = [];
  let cur: { startX: number; startY: number; segments: number[][]; closed: boolean } | null = null;
  let cx = 0;
  let cy = 0;
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const op = tokens[i++].toUpperCase();
    if (op === 'M') {
      if (cur && cur.segments.length) out.push(cur);
      cx = num() + dx;
      cy = num() + dy;
      cur = { startX: cx, startY: cy, segments: [], closed: false };
    } else if (!cur) {
      continue;
    } else if (op === 'L') {
      const x = num() + dx, y = num() + dy;
      cur.segments.push([x - cx, y - cy]); cx = x; cy = y;
    } else if (op === 'H') {
      const x = num() + dx;
      cur.segments.push([x - cx, 0]); cx = x;
    } else if (op === 'V') {
      const y = num() + dy;
      cur.segments.push([0, y - cy]); cy = y;
    } else if (op === 'Q') {
      const qx = num() + dx, qy = num() + dy, x = num() + dx, y = num() + dy;
      const c1x = cx + (2 / 3) * (qx - cx), c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x), c2y = y + (2 / 3) * (qy - y);
      cur.segments.push([c1x - cx, c1y - cy, c2x - cx, c2y - cy, x - cx, y - cy]); cx = x; cy = y;
    } else if (op === 'C') {
      const c1x = num() + dx, c1y = num() + dy, c2x = num() + dx, c2y = num() + dy, x = num() + dx, y = num() + dy;
      cur.segments.push([c1x - cx, c1y - cy, c2x - cx, c2y - cy, x - cx, y - cy]); cx = x; cy = y;
    } else if (op === 'Z') {
      cur.closed = true;
      cx = cur.startX;
      cy = cur.startY;
    }
  }
  if (cur && cur.segments.length) out.push(cur);
  return out;
}

// ── the box around the first word of a Gemara (and of a perek / sefer) ────

/** Every first-word box style; the last five are the ornament frames above. */
export const OPENING_BOX_STYLES = [
  'simple_frame', 'double_ornate', 'crown_panel', 'chumash_cartouche', 'patterned_rect', 'stepped_frame', 'corner_ornament',
  'swirl_scroll', 'filigree_corners', 'lace_band', 'oval_cartouche', 'scroll_corners',
] as const;
export type OpeningBoxStyle = (typeof OPENING_BOX_STYLES)[number];

/** The band depth of an ornament frame drawn as a small first-word box. */
const boxDepth = (w: number, h: number) => Math.max(4, Math.min(h * 0.2, w * 0.1));

/**
 * The frame of the first-word box (x, y, w, h in points) as path commands —
 * the ONE drawing the editor, the PDF preview and the PDF all use. The box
 * background is filled by the caller first. Weights are relative to the
 * frame thickness (the design panel's "thickness", default 1.1 pt).
 */
export function openingBoxCommands(style: string, x: number, y: number, w: number, h: number, thicknessPt = 1.1): OrnamentCommand[] {
  if (isOrnamentFrameStyle(style)) {
    // the ornament frames are drawn with their own heavier strokes: scale
    // them to the box so a 1.1 pt setting gives the same look as a page
    const k = 0.55 / Math.max(0.4, thicknessPt);
    return ornamentFrameCommands(style, x, y, w, h, boxDepth(w, h)).map(c => ({ ...c, weight: c.weight * k * Math.max(0.6, thicknessPt) }));
  }
  const t = Math.max(0.4, thicknessPt);
  const rel = (pt: number) => pt / t; // an absolute stroke in pt → a weight
  const out: OrnamentCommand[] = [];
  const outer = style === 'chumash_cartouche'
    ? `M ${r2(x + 6)} ${r2(y)} L ${r2(x + w - 6)} ${r2(y)} C ${r2(x + w - 2.7)} ${r2(y)} ${r2(x + w)} ${r2(y + 2.7)} ${r2(x + w)} ${r2(y + 6)} L ${r2(x + w)} ${r2(y + h - 6)} C ${r2(x + w)} ${r2(y + h - 2.7)} ${r2(x + w - 2.7)} ${r2(y + h)} ${r2(x + w - 6)} ${r2(y + h)} L ${r2(x + 6)} ${r2(y + h)} C ${r2(x + 2.7)} ${r2(y + h)} ${r2(x)} ${r2(y + h - 2.7)} ${r2(x)} ${r2(y + h - 6)} L ${r2(x)} ${r2(y + 6)} C ${r2(x)} ${r2(y + 2.7)} ${r2(x + 2.7)} ${r2(y)} ${r2(x + 6)} ${r2(y)} Z`
    : rectPath(x, y, w, h);
  out.push({ d: outer, filled: false, weight: 1 });
  const ix = x + 3.5, iy = y + 3.5, iw = Math.max(4, w - 7), ih = Math.max(4, h - 7);
  if (style !== 'simple_frame' && style !== 'stepped_frame') out.push({ d: rectPath(ix, iy, iw, ih), filled: false, weight: rel(0.6) });
  switch (style) {
    case 'patterned_rect':
      for (let tx = ix + 9; tx < ix + iw - 2; tx += 9) {
        out.push({ d: `M ${r2(tx)} ${r2(iy)} L ${r2(tx)} ${r2(iy + 3)}`, filled: false, weight: rel(0.6) });
        out.push({ d: `M ${r2(tx)} ${r2(iy + ih)} L ${r2(tx)} ${r2(iy + ih - 3)}`, filled: false, weight: rel(0.6) });
      }
      break;
    case 'stepped_frame': {
      const s = 5;
      out.push({ d: `M ${r2(ix + s)} ${r2(iy)} L ${r2(ix + iw - s)} ${r2(iy)} L ${r2(ix + iw - s)} ${r2(iy + s)} L ${r2(ix + iw)} ${r2(iy + s)} L ${r2(ix + iw)} ${r2(iy + ih - s)} L ${r2(ix + iw - s)} ${r2(iy + ih - s)} L ${r2(ix + iw - s)} ${r2(iy + ih)} L ${r2(ix + s)} ${r2(iy + ih)} L ${r2(ix + s)} ${r2(iy + ih - s)} L ${r2(ix)} ${r2(iy + ih - s)} L ${r2(ix)} ${r2(iy + s)} L ${r2(ix + s)} ${r2(iy + s)} Z`, filled: false, weight: rel(0.6) });
      break;
    }
    case 'corner_ornament': {
      const q = (ax: number, ay: number, cx: number, cy: number, bx: number, by: number) =>
        `M ${r2(ax)} ${r2(ay)} C ${r2(ax + (2 / 3) * (cx - ax))} ${r2(ay + (2 / 3) * (cy - ay))} ${r2(bx + (2 / 3) * (cx - bx))} ${r2(by + (2 / 3) * (cy - by))} ${r2(bx)} ${r2(by)}`;
      out.push({ d: q(ix, y + 11, ix, iy, x + 11, iy), filled: false, weight: rel(0.7) });
      out.push({ d: q(x + w - 11, iy, ix + iw, iy, ix + iw, y + 11), filled: false, weight: rel(0.7) });
      out.push({ d: q(ix + iw, y + h - 11, ix + iw, iy + ih, x + w - 11, iy + ih), filled: false, weight: rel(0.7) });
      out.push({ d: q(x + 11, iy + ih, ix, iy + ih, ix, y + h - 11), filled: false, weight: rel(0.7) });
      break;
    }
    case 'crown_panel': {
      const mx = x + w / 2;
      out.push({ d: `M ${r2(mx - 16)} ${r2(y)} C ${r2(mx - 16 + (2 / 3) * 16)} ${r2(y - (2 / 3) * 8)} ${r2(mx + 16 - (2 / 3) * 16)} ${r2(y - (2 / 3) * 8)} ${r2(mx + 16)} ${r2(y)}`, filled: false, weight: rel(0.9) });
      out.push({ d: circlePath(mx, y - 5, 1.5), filled: true, weight: 1 });
      break;
    }
    case 'double_ornate':
      for (const [cx, cy] of [[ix, iy], [ix + iw, iy], [ix, iy + ih], [ix + iw, iy + ih]] as const) out.push({ d: circlePath(cx, cy, 1.6), filled: true, weight: 1 });
      break;
    default:
      break;
  }
  return out;
}

/** The area inside the first-word box free of ornament (for the word). */
export function openingBoxTextArea(style: string, x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  if (!isOrnamentFrameStyle(style)) return { x, y, w, h };
  const ins = ornamentFrameInnerInset(style, w, h, boxDepth(w, h));
  const insX = style === 'oval_cartouche' ? ins + w * 0.08 : ins;
  return { x: x + insX, y: y + ins, w: Math.max(8, w - 2 * insX), h: Math.max(8, h - 2 * ins) };
}

/** The framed word's size: as large as fits the free area (same rule everywhere). */
export function openingBoxFontPt(style: string, x: number, y: number, w: number, h: number, text: string): number {
  const a = openingBoxTextArea(style, x, y, w, h);
  const orn = isOrnamentFrameStyle(style);
  // (vowel points and cantillation take no width: count the letters)
  const letters = orn ? text.replace(/[\u0591-\u05C7]/g, '').length : text.length;
  return Math.max(orn ? 8 : 10, Math.min(a.h * (orn ? 0.78 : 0.52), (a.w * 0.72) / Math.max(2, letters * (orn ? 0.55 : 0.52))));
}

/** Scale absolute path data (M / L / H / V / Q / C / Z) by sx, sy. */
export function scalePathData(d: string, sx: number, sy: number): string {
  const tokens = d.match(/[MLHVQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const out: string[] = [];
  let op = '';
  let k = 0; // index within the current command's numbers
  for (const tok of tokens) {
    if (/^[A-Za-z]$/.test(tok)) { op = tok.toUpperCase(); k = 0; out.push(op); continue; }
    const n = Number(tok);
    const v = op === 'H' ? n * sx : op === 'V' ? n * sy : (k % 2 === 0 ? n * sx : n * sy);
    k++;
    out.push(String(Math.round(v * 1000) / 1000));
  }
  return out.join(' ');
}
