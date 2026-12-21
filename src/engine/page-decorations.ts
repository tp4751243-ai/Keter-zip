/**
 * v0.10.67 — page decorations drawn behind / between the text lines of a
 * prose page, from the user's annotated one-column reference (Ateret Tzvi):
 *
 *  - a heading PLAQUE: a rounded, lightly shaded box around a paragraph
 *    (the sefer name on the first page) — `paragraph.plaque` on its role;
 *  - a SECTION DIVIDER: a small ornament in the space before each new perek
 *    / section that does not open its page — `pageElements.sectionDivider`.
 *
 * One computation, three renderers: the editor (PageCanvas, SVG), the
 * canvas render and the native PDF all draw what this returns. Coordinates
 * are content-relative (the same space as the lines: x from the text
 * block's left edge, y from the top margin).
 */
import type { PageTypesetResult, TypesetLine } from '../types/typesetter';
import { OrnamentLibraryEngine } from './ornament-library';
import { openingBoxCommands, ornamentCommandsToSvg, drawOrnamentCommandsOnCanvas, drawOrnamentCommandsOnPdf } from './ornament-frames';

/**
 * The heading designs (the user's references, 2026-12-18):
 *  - 'rounded_shade': a rounded light-grey plaque (the sefer name, Ateret Tzvi);
 *  - 'tab': a grey tab behind a section title on the right, a rule under it
 *    across the column (the "ישועת הבן" heads of the Pidyon HaBen sefer);
 *  - 'frame': the title in a framed cartouche (its "סעודת פדיון הבן" title),
 *    drawn with one of the first-word box frames.
 */
export type HeadingPlaqueKind = 'rounded_shade' | 'tab' | 'frame';
export const HEADING_PLAQUE_KINDS: ReadonlyArray<HeadingPlaqueKind> = ['rounded_shade', 'tab', 'frame'];

export interface HeadingPlaque {
  kind: HeadingPlaqueKind;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  unitId: string;
  /** 'tab': the rule under it runs from x0 to x0 + ruleW */
  ruleX?: number;
  ruleW?: number;
  /** 'frame': the first-word box style drawn round it */
  frameStyle?: string;
}

/** v0.10.67 — a grey band behind the running head (the user's reference heads). */
export interface HeadBand {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** v0.10.70 — the rule under the running head (content coordinates), with an optional small diamond in its middle. */
export interface HeadRule {
  x: number;
  y: number;
  w: number;
  diamond: boolean;
}

export interface SectionDivider {
  ornamentId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageDecorations {
  plaques: HeadingPlaque[];
  dividers: SectionDivider[];
  headBand?: HeadBand;
  headRule?: HeadRule;
}

/** Plaque colours: a light grey fill with a soft shadow and a thin rim. */
export const PLAQUE_FILL = '#F1F0EE';
export const PLAQUE_SHADE = '#DAD8D4';
export const PLAQUE_RIM = '#9C9893';
export const DIVIDER_COLOR = '#2A2622';
export const TAB_FILL = '#E4E2DE';
export const TAB_RULE = '#3A3633';
export const FRAME_COLOR = '#1E1B18';
export const BAND_FILL = '#ECEAE7';
export const BAND_RULE = '#8E8A85';
export const HEAD_RULE_COLOR = '#2A2622';
export const HEAD_RULE_WIDTH = 0.6;
/** v0.10.70 — the rule's distance above the text block (0.6 of the body size, at least 6pt). */
export function headRuleGapPt(bodySizePt: number): number {
  return Math.max(6, Math.round(bodySizePt * 0.6 * 10) / 10);
}
/** half the diamond's width / height */
export const HEAD_RULE_DIAMOND = { w: 3.4, h: 2.4 };

const EMPTY: PageDecorations = Object.freeze({ plaques: [], dividers: [] }) as PageDecorations;

const isHeadingRole = (r: string | undefined) =>
  r === 'chapter' || r === 'heading' || r === 'subheading' || r === 'subtitle' || r === 'main_title';

type DesignLike = {
  roleStyles?: Record<string, { paragraph?: { plaque?: string; plaqueFrameStyle?: string } } | undefined>;
  pageElements?: { sectionDivider?: { ornamentId: string; widthPt?: number }; headBand?: boolean; headRule?: string };
};

const isPlaqueKind = (v: unknown): v is HeadingPlaqueKind => v === 'rounded_shade' || v === 'tab' || v === 'frame';

/** The decorations of one page (empty for a title / image page or a page without any). */
export function pageDecorations(page: PageTypesetResult): PageDecorations {
  if (page.isTitlePage || page.isImageOnlyPage) return EMPTY;
  const ds = page.designSettings as DesignLike | undefined;
  if (!ds) return EMPTY;
  const g = page.geometry;
  const contentW = g.pageWidth - g.marginInside - g.marginOutside;
  const lines: TypesetLine[] = [...(page.sourceLines ?? []), ...(page.column2Lines ?? [])];
  if (lines.length === 0) return EMPTY;

  const plaques: HeadingPlaque[] = [];
  const plaqueRoles = new Map<string, { kind: HeadingPlaqueKind; frameStyle?: string }>(
    Object.entries(ds.roleStyles ?? {})
      .filter(([, st]) => isPlaqueKind(st?.paragraph?.plaque))
      .map(([role, st]) => [role, { kind: st!.paragraph!.plaque as HeadingPlaqueKind, frameStyle: st!.paragraph!.plaqueFrameStyle }])
  );
  if (plaqueRoles.size > 0) {
    const groups = new Map<string, TypesetLine[]>();
    for (const l of lines) {
      if (!plaqueRoles.has(l.role) || !l.unitId) continue;
      const k = `${l.unitId}#${l.columnNumber ?? 1}`;
      const arr = groups.get(k) ?? [];
      arr.push(l);
      groups.set(k, arr);
    }
    for (const [, ls] of groups) {
      const fs = Math.max(...ls.map(l => l.fontSizePt ?? 16));
      let left = Infinity;
      let right = -Infinity;
      for (const l of ls) {
        const xl = l.xLeft ?? 0;
        const xr = l.xRight ?? contentW;
        const w = Math.min(xr - xl, Math.max(0, l.width || xr - xl));
        const align = l.alignment ?? l.paragraphAlignment ?? 'center';
        const cx = align === 'right' ? xr - w / 2 : align === 'left' ? xl + w / 2 : (xl + xr) / 2;
        left = Math.min(left, cx - w / 2);
        right = Math.max(right, cx + w / 2);
      }
      const top = Math.min(...ls.map(l => l.yTop ?? l.yBaseline - l.ascent));
      const bottom = Math.max(...ls.map(l => l.yBottom ?? l.yBaseline + l.descent));
      const spec = plaqueRoles.get(ls[0].role)!;
      const unitId = ls[0].unitId;
      if (spec.kind === 'tab') {
        // the column the heading stands in
        const colL = Math.min(...ls.map(l => l.xLeft ?? 0));
        const colR = Math.max(...ls.map(l => l.xRight ?? contentW));
        const padY = Math.max(3, fs * 0.3);
        const y = top - padY;
        const h = bottom - top + 2 * padY;
        const x = Math.max(colL, left - Math.max(14, fs * 1.4));
        plaques.push({ kind: 'tab', x, y, w: colR - x, h, r: h / 2, unitId, ruleX: colL, ruleW: colR - colL });
        continue;
      }
      if (spec.kind === 'frame') {
        const padX = Math.max(22, fs * 1.6);
        const padY = Math.max(8, fs * 0.6);
        const x = Math.max(0, left - padX);
        const w = Math.min(contentW, right + padX) - x;
        plaques.push({ kind: 'frame', x, y: top - padY, w, h: bottom - top + 2 * padY, r: 0, unitId, frameStyle: spec.frameStyle || 'chumash_cartouche' });
        continue;
      }
      const padX = Math.max(16, fs * 1.15);
      const padY = Math.max(5, fs * 0.42);
      const x = Math.max(0, left - padX);
      const w = Math.min(contentW, right + padX) - x;
      const y = top - padY;
      const h = bottom - top + 2 * padY;
      plaques.push({ kind: 'rounded_shade', x, y, w, h, r: Math.min(h / 2, fs * 0.9), unitId });
    }
  }

  const dividers: SectionDivider[] = [];
  const div = ds.pageElements?.sectionDivider;
  const vb = div ? OrnamentLibraryEngine.TITLE_PAGE_ORNAMENT_VIEWBOX[div.ornamentId] : undefined;
  if (div && vb) {
    const sorted = [...(page.sourceLines ?? [])].sort((a, b) => a.yBaseline - b.yBaseline);
    for (let i = 1; i < sorted.length; i++) {
      const l = sorted[i];
      const prev = sorted[i - 1];
      if (l.role !== 'chapter' || prev.unitId === l.unitId || isHeadingRole(prev.role)) continue;
      const top = prev.yBottom ?? prev.yBaseline + prev.descent;
      const bottom = l.yTop ?? l.yBaseline - l.ascent;
      const gap = bottom - top;
      let w = Math.min(div.widthPt ?? 86, contentW * 0.5);
      let h = (w * vb.h) / vb.w;
      if (gap < h + 4) {
        // a tight gap: a smaller ornament, or none
        h = gap - 4;
        w = (h * vb.w) / vb.h;
        if (w < 40) continue;
      }
      dividers.push({ ornamentId: div.ornamentId, x: contentW / 2 - w / 2, y: top + (gap - h) / 2, w, h });
    }
  }
  let headBand: HeadBand | undefined;
  if (ds.pageElements?.headBand && page.vilnaHeader?.items?.length) {
    const its = page.vilnaHeader.items;
    const top = Math.min(...its.map(i => i.yBaseline - i.fontSizePt)) - g.marginTop;
    const bottom = Math.max(...its.map(i => i.yBaseline + i.fontSizePt * 0.4)) - g.marginTop;
    const padY = 3.5;
    const y = top - padY;
    // never into the text block: the band ends a little above the first line
    const end = Math.min(bottom + padY, -2);
    headBand = { x: -6, y, w: contentW + 12, h: Math.max(4, end - y) };
  }
  let headRule: HeadRule | undefined;
  const hr = ds.pageElements?.headRule;
  if ((hr === 'plain' || hr === 'diamond') && page.vilnaHeader?.items?.length) {
    const body = (ds as { roleStyles?: Record<string, { character?: { fontSizePt?: number } } | undefined> }).roleStyles?.main_source?.character?.fontSizePt ?? 14.5;
    headRule = { x: 0, y: -headRuleGapPt(body), w: contentW, diamond: hr === 'diamond' };
  }
  if (plaques.length === 0 && dividers.length === 0 && !headBand && !headRule) return EMPTY;
  return { plaques, dividers, ...(headBand ? { headBand } : {}), ...(headRule ? { headRule } : {}) };
}

/** A rounded-rect path on a 2D canvas. */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** The tab: square on the right (the column edge), rounded on the left. */
function tabPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y + h, x + r, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/** The head band (call before the running head). */
export function drawHeadBandOnCanvas(ctx: CanvasRenderingContext2D, d: PageDecorations, ox: number, oy: number): void {
  const r = d.headRule;
  if (r) {
    ctx.save();
    ctx.strokeStyle = HEAD_RULE_COLOR;
    ctx.lineWidth = HEAD_RULE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(ox + r.x, oy + r.y);
    ctx.lineTo(ox + r.x + r.w, oy + r.y);
    ctx.stroke();
    if (r.diamond) {
      const cx = ox + r.x + r.w / 2, cy = oy + r.y, { w, h } = HEAD_RULE_DIAMOND;
      ctx.fillStyle = HEAD_RULE_COLOR;
      ctx.beginPath();
      ctx.moveTo(cx - w, cy);
      ctx.lineTo(cx, cy - h);
      ctx.lineTo(cx + w, cy);
      ctx.lineTo(cx, cy + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  const b = d.headBand;
  if (!b) return;
  ctx.save();
  roundRectPath(ctx, ox + b.x, oy + b.y, b.w, b.h, Math.min(6, b.h / 2));
  ctx.fillStyle = BAND_FILL;
  ctx.fill();
  ctx.strokeStyle = BAND_RULE;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(ox + b.x + 4, oy + b.y + b.h + 2);
  ctx.lineTo(ox + b.x + b.w - 4, oy + b.y + b.h + 2);
  ctx.stroke();
  ctx.restore();
}

/** Plaques (call before the text) on a 2D canvas whose origin is the page; (ox, oy) = the text block's corner. */
export function drawPlaquesOnCanvas(ctx: CanvasRenderingContext2D, d: PageDecorations, ox: number, oy: number): void {
  for (const p of d.plaques) {
    if (p.kind === 'tab') {
      ctx.save();
      tabPath(ctx, ox + p.x, oy + p.y, p.w, p.h);
      ctx.fillStyle = TAB_FILL;
      ctx.fill();
      ctx.strokeStyle = TAB_RULE;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(ox + (p.ruleX ?? p.x), oy + p.y + p.h);
      ctx.lineTo(ox + (p.ruleX ?? p.x) + (p.ruleW ?? p.w), oy + p.y + p.h);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (p.kind === 'frame') {
      drawOrnamentCommandsOnCanvas(ctx, openingBoxCommands(p.frameStyle ?? 'chumash_cartouche', ox + p.x, oy + p.y, p.w, p.h, 1.1), FRAME_COLOR, 1.1);
      continue;
    }
    ctx.save();
    roundRectPath(ctx, ox + p.x + 1.2, oy + p.y + 1.6, p.w, p.h, p.r);
    ctx.fillStyle = PLAQUE_SHADE;
    ctx.fill();
    roundRectPath(ctx, ox + p.x, oy + p.y, p.w, p.h, p.r);
    ctx.fillStyle = PLAQUE_FILL;
    ctx.fill();
    ctx.setLineDash([1.2, 1.6]);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = PLAQUE_RIM;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawDividersOnCanvas(ctx: CanvasRenderingContext2D, d: PageDecorations, ox: number, oy: number): void {
  for (const v of d.dividers) {
    OrnamentLibraryEngine.drawTitlePageOrnamentOnCanvas(ctx, v.ornamentId, ox + v.x, oy + v.y, v.w, v.h, DIVIDER_COLOR);
  }
}

/** jsPDF rounded rect with the same look (no dash support needed). */
export function drawPlaquesOnPdf(doc: any, d: PageDecorations, ox: number, oy: number, blackOnly = false): void {
  const rgb = (hex: string): [number, number, number] => {
    const n = parseInt(hex.slice(1), 16);
    const c: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    if (!blackOnly) return c;
    const y = Math.round(c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11);
    return [y, y, y];
  };
  for (const p of d.plaques) {
    if (p.kind === 'tab') {
      const r = p.h / 2;
      const X = ox + p.x, Y = oy + p.y;
      doc.setFillColor(...rgb(TAB_FILL));
      // the square right part, then the round left end
      doc.rect(X + r, Y, p.w - r, p.h, 'F');
      doc.circle(X + r, Y + r, r, 'F');
      doc.setDrawColor(...rgb(TAB_RULE));
      doc.setLineWidth(0.9);
      doc.line(ox + (p.ruleX ?? p.x), Y + p.h, ox + (p.ruleX ?? p.x) + (p.ruleW ?? p.w), Y + p.h);
      continue;
    }
    if (p.kind === 'frame') {
      drawOrnamentCommandsOnPdf(doc, openingBoxCommands(p.frameStyle ?? 'chumash_cartouche', p.x, p.y, p.w, p.h, 1.1), rgb(FRAME_COLOR), 1.1, ox, oy);
      continue;
    }
    doc.setFillColor(...rgb(PLAQUE_SHADE));
    doc.roundedRect(ox + p.x + 1.2, oy + p.y + 1.6, p.w, p.h, p.r, p.r, 'F');
    doc.setFillColor(...rgb(PLAQUE_FILL));
    doc.setDrawColor(...rgb(PLAQUE_RIM));
    doc.setLineWidth(0.6);
    try {
      doc.setLineDashPattern([1.2, 1.6], 0);
    } catch {
      /* a build without dashes draws a solid rim */
    }
    doc.roundedRect(ox + p.x, oy + p.y, p.w, p.h, p.r, p.r, 'FD');
    try {
      doc.setLineDashPattern([], 0);
    } catch {
      /* ignore */
    }
  }
}

export function drawDividersOnPdf(doc: any, d: PageDecorations, ox: number, oy: number): void {
  for (const v of d.dividers) {
    OrnamentLibraryEngine.drawTitlePageOrnamentOnPdf(doc, v.ornamentId, ox + v.x, oy + v.y, v.w, v.h, DIVIDER_COLOR);
  }
}

export function drawHeadBandOnPdf(doc: any, d: PageDecorations, ox: number, oy: number, blackOnly = false): void {
  const hr = d.headRule;
  if (hr) {
    const n = parseInt(HEAD_RULE_COLOR.slice(1), 16);
    const c: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    doc.setDrawColor(...c);
    doc.setLineWidth(HEAD_RULE_WIDTH);
    doc.line(ox + hr.x, oy + hr.y, ox + hr.x + hr.w, oy + hr.y);
    if (hr.diamond) {
      const cx = ox + hr.x + hr.w / 2, cy = oy + hr.y, { w, h } = HEAD_RULE_DIAMOND;
      doc.setFillColor(...c);
      // two triangles (jsPDF has no polygon fill in every build)
      doc.triangle(cx - w, cy, cx, cy - h, cx + w, cy, 'F');
      doc.triangle(cx - w, cy, cx, cy + h, cx + w, cy, 'F');
    }
  }
  const b = d.headBand;
  if (!b) return;
  const rgb = (hex: string): [number, number, number] => {
    const n = parseInt(hex.slice(1), 16);
    const c: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    if (!blackOnly) return c;
    const y = Math.round(c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11);
    return [y, y, y];
  };
  const r = Math.min(6, b.h / 2);
  doc.setFillColor(...rgb(BAND_FILL));
  doc.roundedRect(ox + b.x, oy + b.y, b.w, b.h, r, r, 'F');
  doc.setDrawColor(...rgb(BAND_RULE));
  doc.setLineWidth(0.6);
  doc.line(ox + b.x + 4, oy + b.y + b.h + 2, ox + b.x + b.w - 4, oy + b.y + b.h + 2);
}

/** SVG markup (content coordinates × scale) for the editor: plaques, or the head band. */
export function plaqueSvgMarkup(p: HeadingPlaque, scale: number): string {
  const S = (v: number) => Math.round(v * scale * 100) / 100;
  if (p.kind === 'tab') {
    const r = p.h / 2;
    const d = `M ${S(p.x + p.w)} ${S(p.y)} L ${S(p.x + r)} ${S(p.y)} Q ${S(p.x)} ${S(p.y)} ${S(p.x)} ${S(p.y + r)} Q ${S(p.x)} ${S(p.y + p.h)} ${S(p.x + r)} ${S(p.y + p.h)} L ${S(p.x + p.w)} ${S(p.y + p.h)} Z`;
    const rx = p.ruleX ?? p.x;
    return `<path d="${d}" fill="${TAB_FILL}"/><line x1="${S(rx)}" y1="${S(p.y + p.h)}" x2="${S(rx + (p.ruleW ?? p.w))}" y2="${S(p.y + p.h)}" stroke="${TAB_RULE}" stroke-width="${S(0.9)}"/>`;
  }
  if (p.kind === 'frame') {
    return `<g transform="scale(${scale})">${ornamentCommandsToSvg(openingBoxCommands(p.frameStyle ?? 'chumash_cartouche', p.x, p.y, p.w, p.h, 1.1), FRAME_COLOR, 1.1)}</g>`;
  }
  return `<rect x="${S(p.x + 1.2)}" y="${S(p.y + 1.6)}" width="${S(p.w)}" height="${S(p.h)}" rx="${S(p.r)}" fill="${PLAQUE_SHADE}"/>` +
    `<rect x="${S(p.x)}" y="${S(p.y)}" width="${S(p.w)}" height="${S(p.h)}" rx="${S(p.r)}" fill="${PLAQUE_FILL}" stroke="${PLAQUE_RIM}" stroke-width="${S(0.6)}" stroke-dasharray="${S(1.2)} ${S(1.6)}"/>`;
}

export function headBandSvgMarkup(b: HeadBand, scale: number): string {
  const S = (v: number) => Math.round(v * scale * 100) / 100;
  return `<rect x="${S(b.x)}" y="${S(b.y)}" width="${S(b.w)}" height="${S(b.h)}" rx="${S(Math.min(6, b.h / 2))}" fill="${BAND_FILL}"/>` +
    `<line x1="${S(b.x + 4)}" y1="${S(b.y + b.h + 2)}" x2="${S(b.x + b.w - 4)}" y2="${S(b.y + b.h + 2)}" stroke="${BAND_RULE}" stroke-width="${S(0.6)}"/>`;
}

/** v0.10.70 — SVG markup of the rule under the head (content coordinates × scale). */
export function headRuleSvgMarkup(r: HeadRule, scale: number): string {
  const S = (v: number) => Math.round(v * scale * 100) / 100;
  const line = `<line x1="${S(r.x)}" y1="${S(r.y)}" x2="${S(r.x + r.w)}" y2="${S(r.y)}" stroke="${HEAD_RULE_COLOR}" stroke-width="${S(HEAD_RULE_WIDTH)}"/>`;
  if (!r.diamond) return line;
  const cx = r.x + r.w / 2, { w, h } = HEAD_RULE_DIAMOND;
  return line + `<path d="M ${S(cx - w)} ${S(r.y)} L ${S(cx)} ${S(r.y - h)} L ${S(cx + w)} ${S(r.y)} L ${S(cx)} ${S(r.y + h)} Z" fill="${HEAD_RULE_COLOR}"/>`;
}
