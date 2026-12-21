/**
 * v0.10.67 — the SHULCHAN ARUCH / halacha page.
 *
 * Before this, a Shulchan Aruch book was laid out as plain two-column
 * prose: the Mechaber, the Rema and every commentary ran one after the
 * other. From the user's reference pages (2026-12-18: a modern Mishnah
 * Berurah page and a classic Orach Chaim folio) the page is built like
 * this:
 *
 *  ┌──────── head: BOOK · סימן X ─────────────────── folio (outer) ┐
 *  │                        סימן א                                   │
 *  │              (subtitle — the siman's topic, smaller)            │
 *  │ א MECHABER + REMA, full width, se'if by se'if   │ באר הגולה    │
 *  │   (each se'if a paragraph opening with its       │ (outer       │
 *  │    letter in bold)                               │  margin)     │
 *  ├──── שערי תשובה ────────────┬──── באר היטב ──────────────────────┤
 *  │ small commentaries side by side, each its own box               │
 *  ├──────────────────────── משנה ברורה ─────────────────────────────┤
 *  │ the major commentary: titled band in two balanced columns        │
 *  ├──────────────────────── שער הציון ──────────────────────────────┤
 *  │ the source notes: smallest type, two columns, under a rule       │
 *  └─────────────────────────────────────────────────────────────────┘
 *
 * Rules (as the prints do):
 *  - A page takes the LARGEST run of se'ifim whose commentaries all fit;
 *    a commentary prints on the page of its se'if. Every page starts with
 *    at least one se'if. A commentary too long for the page continues at
 *    the top of its band on the next page.
 *  - A siman's title (and its topic line) opens the siman wherever it
 *    falls on the page; the running head names the siman of the page.
 *  - Be'er HaGolah / Tziyunim sit in a narrow column on the OUTER side.
 *  - Two small commentaries (Sha'arei Teshuva, Be'er Hetev, Taz, Magen
 *    Avraham …) share one row, side by side; a single one becomes a
 *    normal two-column band.
 *  - No knee, no daf numbering (Talmud-only rules).
 *
 * Each uploaded commentary file is one band, titled from the file's own
 * first heading. Comments are anchored to a se'if by an explicit link,
 * else by the siman they sit under (spread evenly over its se'ifim when
 * the file has no se'if numbers), else by document order.
 */
import type {
  BookTypesetDocument,
  ContentUnit,
  DynamicKneeContour,
  PageGeometry,
  PageTypesetResult,
  RavTextLink,
  ShapedWord,
  TypesetLine,
} from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { TypesettingRulesConfig } from './typesetting-rules-engine';
import { TypesetterEngine } from './typesetter-core';
import { detectCommentator } from './auto-layout';
import { hebrewNumeralBare, parseHebrewNumeral } from './hebrew-numerals';
import { requiredPitch } from './ink-clearance';
import { centerShortLastLine, evenLineCount } from './column-balance';

/** Proportions measured from the reference pages (line pitch ratios). */
export const SA_FIT = {
  /** Marginal column (Be'er HaGolah) share of the text block. */
  marginShare: 0.15,
  commentaryToMain: 0.72,
  pairToMain: 0.66,
  footerToMain: 0.6,
  marginToMain: 0.6,
  simanTitleToMain: 1.45,
  simanSubtitleToMain: 0.9,
  lineSpacing: 1.22,
  columnGapPt: 10,
  bandGapPt: 6,
};

export type HalachaBandKind = 'margin' | 'pair' | 'major' | 'footer';

const COMMENT_ROLES = new Set([
  'primary_comment', 'secondary_comment', 'tertiary_comment', 'dibbur_hamatchil',
  'side_note', 'footnote', 'cross_reference', 'regular_paragraph',
]);
const HEADING_ROLES = new Set(['chapter', 'heading', 'main_title', 'subtitle']);

const NIKUD = /[\u0591-\u05C7]/g;
const SIMAN_RE = /(?:^|\s)סימן\s+([א-ת"״׳']{1,6})(?:\s|$|[.:,])/;

/** "סימן קטו" → 115 (a heading that names a siman), else null. */
export function simanOfHeading(text: string): number | null {
  const m = SIMAN_RE.exec(` ${text.replace(NIKUD, '').trim()} `);
  return m ? parseHebrewNumeral(m[1]) : null;
}

/** The band kind a commentary title belongs to (exported for tests). */
export function halachaBandKind(title: string, role?: string): HalachaBandKind {
  const t = title.replace(NIKUD, '').replace(/["״׳']/g, '');
  if (/באר הגולה|ציונים ומקורות|מקורות וציונים|עין משפט/.test(t)) return 'margin';
  if (/שער הציון|הגהות ותיקונים/.test(t) || role === 'footnote') return 'footer';
  if (/שערי תשובה|באר היטב|^טז$|טורי זהב|מגן אברהם|^שך$|שפתי כהן|פתחי תשובה|חלקת מחוקק|בית שמואל|ביאור הגרא|באור הגרא/.test(t)) return 'pair';
  return 'major';
}

const KIND_ORDER: Record<HalachaBandKind, number> = { margin: 0, pair: 1, major: 2, footer: 3 };

interface Band {
  key: string;
  title: string;
  kind: HalachaBandKind;
  firstSeen: number;
  fontFamily: string;
  sizePt: number;
  bySeif: Map<number, ContentUnit[]>;
}

export interface ShulchanAruchInput {
  title: string;
  units: ContentUnit[];
  links?: RavTextLink[];
  geometry: PageGeometry;
  designSettings?: ProfessionalDesignSettings;
  rulesConfig?: TypesettingRulesConfig;
}

/** A Shulchan Aruch book: a halacha main text WITH commentaries. A plain
 *  halacha book (no commentary) stays two-column prose. */
export function looksLikeShulchanAruch(units: ContentUnit[]): boolean {
  let main = 0;
  let comm = 0;
  for (const u of units) {
    if (!u.rawText?.trim()) continue;
    if (u.role === 'main_source') main++;
    // footnotes alone (a mussar sefer's sources) do not make a Shulchan Aruch page
    else if (COMMENT_ROLES.has(u.role) && u.role !== 'regular_paragraph' && u.role !== 'footnote') comm++;
  }
  return main > 0 && comm >= 2;
}

function emptyKnee(w: number, h: number): DynamicKneeContour {
  return {
    pageContentWidth: w,
    pageContentHeight: h,
    topY: 0,
    kneeJunctionY: h,
    bottomY: h,
    upperSourceWidth: w,
    lowerSourceWidth: w,
    innerXOffset: 0,
    isLeftStepped: false,
    rightCommentaryWidth: 0,
    leftCommentaryWidth: 0,
    gutterWidth: 0,
  };
}

/** "(א) text", "א. text", "סעיף א text" → the se'if number and the rest. */
function leadingSeifNumber(text: string): { n: number; rest: string } | null {
  const m = /^\s*(?:\(([א-ת"״׳']{1,4})\)|סעיף\s+([א-ת"״׳']{1,4})[.:]?|([א-ת]{1,3})[.]\s)\s*/.exec(text);
  if (!m) return null;
  const n = parseHebrewNumeral(m[1] ?? m[2] ?? m[3] ?? '');
  return n ? { n, rest: text.slice(m[0].length) } : null;
}

export function paginateShulchanAruch(input: ShulchanAruchInput): BookTypesetDocument {
  const { units, geometry, designSettings, rulesConfig } = input;
  const contentW = geometry.pageWidth - geometry.marginInside - geometry.marginOutside;
  const contentH = geometry.pageHeight - geometry.marginTop - geometry.marginBottom;

  // ── sizes and fonts ───────────────────────────────────────────────
  const rs = designSettings?.roleStyles;
  const mainSize = rs?.main_source?.character?.fontSizePt ?? 13;
  const mainFont = rs?.main_source?.character?.fontFamily || 'Frank Ruhl Libre';
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const comSize = r1(mainSize * SA_FIT.commentaryToMain);
  const pairSize = r1(mainSize * SA_FIT.pairToMain);
  const footSize = r1(mainSize * SA_FIT.footerToMain);
  const margSize = r1(mainSize * SA_FIT.marginToMain);
  const simanSize = r1(mainSize * SA_FIT.simanTitleToMain);
  const subSize = r1(mainSize * SA_FIT.simanSubtitleToMain);
  const rashiFont = rs?.primary_comment?.character?.fontFamily || 'Noto Rashi Hebrew';
  const otherFont = rs?.secondary_comment?.character?.fontFamily || rashiFont;
  const lh = (size: number) => Math.round(size * SA_FIT.lineSpacing * 100) / 100;
  const gap = SA_FIT.columnGapPt;

  // ── partition ─────────────────────────────────────────────────────
  const mainFile = units.find(x => x.role === 'main_source')?.importFileIndex;
  const seifim: ContentUnit[] = [];
  const seifLabel: string[] = [];
  const seifSiman: number[] = [];
  /** siman title + topic printed before se'if k. */
  const simanBefore = new Map<number, { title: string; subtitle?: string; siman: number }>();
  const commentaries: Array<{ unit: ContentUnit; order: number; siman: number; seif?: number }> = [];
  const fileTitle = new Map<number, string>();
  for (const u of units) {
    if (u.importFileIndex === undefined || u.importFileIndex === mainFile || fileTitle.has(u.importFileIndex)) continue;
    if (HEADING_ROLES.has(u.role)) {
      const t = u.rawText.replace(NIKUD, '').replace(/\s+על\s+.*$/, '').replace(/"/g, '״').trim();
      if (t && t.split(/\s+/).length <= 4 && simanOfHeading(t) === null) fileTitle.set(u.importFileIndex, t);
    }
  }

  let curSiman = 0;
  let seifInSiman = 0;
  let pendingTitle: { title: string; subtitle?: string; siman: number } | null = null;
  const simanByFile = new Map<number | string, number>();
  units.forEach((u, i) => {
    const text = u.rawText?.trim();
    if (!text) return;
    const fileKey = u.importFileIndex ?? 'doc';
    const isMainFile = u.importFileIndex === undefined || u.importFileIndex === mainFile;
    if (HEADING_ROLES.has(u.role)) {
      const s = simanOfHeading(text);
      if (s !== null) simanByFile.set(fileKey, s);
      if (!isMainFile) return;
      if (s !== null) {
        curSiman = s;
        seifInSiman = 0;
        pendingTitle = { title: text.replace(NIKUD, '').trim(), siman: s };
      } else if (pendingTitle && !pendingTitle.subtitle && text.split(/\s+/).length <= 16) {
        pendingTitle.subtitle = text;
      } else if (!pendingTitle) {
        pendingTitle = { title: text, siman: curSiman };
      }
      return;
    }
    if (u.role === 'main_source') {
      const lead = leadingSeifNumber(text);
      seifInSiman = lead ? lead.n : seifInSiman + 1;
      if (pendingTitle) {
        simanBefore.set(seifim.length, pendingTitle);
        pendingTitle = null;
      }
      seifim.push(lead ? { ...u, rawText: lead.rest, textRuns: undefined } : u);
      seifLabel.push(hebrewNumeralBare(seifInSiman));
      seifSiman.push(curSiman);
      return;
    }
    if (COMMENT_ROLES.has(u.role)) {
      const lead = leadingSeifNumber(text);
      commentaries.push({ unit: u, order: i, siman: simanByFile.get(fileKey) ?? 0, seif: lead?.n });
    }
  });
  if (seifim.length === 0) {
    return { title: input.title, layoutType: 'two_column', pages: [], totalPages: 0, geometry, designSettings, links: input.links } as BookTypesetDocument;
  }

  // ── anchor every comment to a se'if ───────────────────────────────
  const seifIdx = new Map(seifim.map((s, i) => [s.id, i]));
  const linkSource = new Map<string, string>();
  for (const l of input.links ?? []) linkSource.set(l.commentaryUnitId, l.sourceUnitId);
  const docOrderSeif = new Map<string, number>();
  {
    let last = 0;
    for (const u of units) {
      if (u.role === 'main_source') last = seifIdx.get(u.id) ?? last;
      else docOrderSeif.set(u.id, last);
    }
  }
  // se'ifim of each siman, in order
  const seifimOfSiman = new Map<number, number[]>();
  seifSiman.forEach((s, i) => seifimOfSiman.set(s, [...(seifimOfSiman.get(s) ?? []), i]));
  const hasSimanim = seifimOfSiman.size > 1 || (seifimOfSiman.size === 1 && !seifimOfSiman.has(0));
  // comments of each (file, siman), for the even spread
  const commentsOfGroup = new Map<string, number>();
  const groupKey = (c: { unit: ContentUnit; siman: number }) => `${c.unit.importFileIndex ?? 'doc'}|${c.siman}`;
  for (const c of commentaries) commentsOfGroup.set(groupKey(c), (commentsOfGroup.get(groupKey(c)) ?? 0) + 1);
  const seenOfGroup = new Map<string, number>();
  const anchorOf = (c: { unit: ContentUnit; siman: number; seif?: number }): number => {
    const src = linkSource.get(c.unit.id) ?? c.unit.linkedSourceId;
    if (src && seifIdx.has(src)) return seifIdx.get(src)!;
    const separateFile = c.unit.importFileIndex !== undefined && c.unit.importFileIndex !== mainFile;
    if (separateFile && hasSimanim && seifimOfSiman.has(c.siman)) {
      const list = seifimOfSiman.get(c.siman)!;
      const k = groupKey(c);
      const j = seenOfGroup.get(k) ?? 0;
      seenOfGroup.set(k, j + 1);
      const n = commentsOfGroup.get(k) ?? 1;
      return list[Math.min(list.length - 1, Math.floor((j * list.length) / n))];
    }
    return docOrderSeif.get(c.unit.id) ?? 0;
  };

  // ── bands ─────────────────────────────────────────────────────────
  const bands: Band[] = [];
  const bandByKey = new Map<string, Band>();
  for (const c of commentaries) {
    const { unit, order } = c;
    const author = detectCommentator(unit);
    const fileKey = unit.importFileIndex !== undefined ? `file:${unit.importFileIndex}` : undefined;
    const key = fileKey ?? author?.name ?? `role:${unit.role === 'dibbur_hamatchil' ? 'primary_comment' : unit.role}`;
    let band = bandByKey.get(key);
    if (!band) {
      const ft = unit.importFileIndex !== undefined ? fileTitle.get(unit.importFileIndex) : undefined;
      const title = ft ?? author?.nameHe ?? (unit.role === 'footnote' ? 'הערות' : unit.role === 'side_note' ? 'מקורות' : 'מפרשים');
      const kind = unit.role === 'side_note' && !ft && !author ? 'margin' : halachaBandKind(title, unit.role);
      band = {
        key,
        title,
        kind,
        firstSeen: order,
        fontFamily: kind === 'major' ? rashiFont : otherFont,
        sizePt: kind === 'margin' ? margSize : kind === 'pair' ? pairSize : kind === 'footer' ? footSize : comSize,
        bySeif: new Map(),
      };
      bandByKey.set(key, band);
      bands.push(band);
    }
    const k = anchorOf(c);
    band.bySeif.set(k, [...(band.bySeif.get(k) ?? []), unit]);
  }
  bands.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.firstSeen - b.firstSeen);
  const marginBand = bands.find(b => b.kind === 'margin');
  // Extra margin bands (rare) print as pairs.
  for (const b of bands) if (b.kind === 'margin' && b !== marginBand) b.kind = 'pair';
  const pairBands = bands.filter(b => b.kind === 'pair');
  const majorBands = bands.filter(b => b.kind === 'major');
  const footerBands = bands.filter(b => b.kind === 'footer');

  // ── typesetting helpers ───────────────────────────────────────────
  const engines = new Map<string, TypesetterEngine>();
  const engine = (size: number, family: string): TypesetterEngine => {
    const k = `${family}|${size}`;
    let e = engines.get(k);
    if (!e) {
      e = new TypesetterEngine(size, rulesConfig, undefined);
      e.getShaper().setFontFamily(family);
      engines.set(k, e);
    }
    return e;
  };
  const shapedCache = new Map<string, ShapedWord[]>();
  const shape = (u: ContentUnit, size: number, family: string): ShapedWord[] => {
    const k = `${u.id}|${size}|${family}`;
    let w = shapedCache.get(k);
    if (!w) {
      let src = u;
      // The dibbur hamatchil (up to the first period / dash) is bold when
      // the importer did not mark it.
      if (u.role !== 'main_source' && !u.dibburHamatchil && !u.textRuns?.some(r => r.isBold)) {
        const m = /^(?:\([א-ת"״׳']{1,4}\)\s*)?([^.:–—-]{2,50}?)\s*[.:–—-]\s/.exec(u.rawText);
        if (m) src = { ...src, dibburHamatchil: m[1] };
      }
      w = engine(size, family).shapeContentUnit(src);
      shapedCache.set(k, w);
    }
    return w;
  };
  const setLines = (words: ShapedWord[], width: number, size: number, family: string, role: ContentUnit['role'], unitId: string, runOn = true) =>
    engine(size, family)
      .typesetShapedWords(words, width, role, unitId, lh(size), runOn)
      .map(l => ({ ...l, unitBoundaryAfter: false, fontSizePt: size, fontFamily: family, role }));
  const textLine = (text: string, size: number, family: string, width: number, id: string): TypesetLine | undefined =>
    setLines(engine(size, family).shapeContentUnit({ id, role: 'heading', rawText: text, styleName: '', order: 0, hierarchyLevel: 0 } as ContentUnit), width, size, family, 'heading', id)[0];

  const margW = marginBand ? Math.round(contentW * SA_FIT.marginShare) : 0;
  const mainW = marginBand ? contentW - margW - gap : contentW;
  const halfW = (contentW - gap) / 2;
  const titleSize = (b: Band) => r1(b.sizePt + 1.5);

  /** Main text: each se'if its own paragraph, opening with its letter in bold. */
  const mainLinesFor = (k: number): TypesetLine[] => {
    const label = seifLabel[k];
    const words = shape(seifim[k], mainSize, mainFont);
    const lab = engine(mainSize, mainFont).shapeContentUnit({ id: `seif-label-${k}`, role: 'main_source', rawText: label, styleName: '', order: 0, hierarchyLevel: 0 } as ContentUnit)
      .map(w => ({ ...w, isBold: true, fontWeight: 800, unitId: seifim[k].id }));
    return setLines([...lab, ...words], mainW, mainSize, mainFont, 'main_source', seifim[k].id);
  };
  const mainCache = new Map<number, TypesetLine[]>();
  const mainLines = (k: number) => {
    let l = mainCache.get(k);
    if (!l) {
      l = mainLinesFor(k);
      mainCache.set(k, l);
    }
    return l;
  };

  interface Measured {
    mainLines: TypesetLine[];
    mainPitch: number;
    titles: Array<{ before: number; lines: number }>;
    marginLines: TypesetLine[];
    marginPitch: number;
    bandLines: Map<string, TypesetLine[]>;
    bandPitch: Map<string, number>;
    height: number;
  }
  const carry = new Map<string, TypesetLine[]>();
  const simanBlockH = (k: number) => {
    const t = simanBefore.get(k);
    if (!t) return 0;
    return lh(simanSize) + (t.subtitle ? lh(subSize) : 0) + 4;
  };

  const measure = (from: number, to: number): Measured => {
    const all: TypesetLine[] = [];
    let titleH = 0;
    const titles: Array<{ before: number; lines: number }> = [];
    for (let k = from; k < to; k++) {
      if (simanBefore.has(k)) {
        titles.push({ before: all.length, lines: 0 });
        titleH += simanBlockH(k);
      }
      all.push(...mainLines(k));
    }
    const mainPitch = Math.max(lh(mainSize), requiredPitch(all));
    let marginLines: TypesetLine[] = [];
    let marginPitch = lh(margSize);
    if (marginBand) {
      const us: ContentUnit[] = [];
      for (let k = from; k < to; k++) us.push(...(marginBand.bySeif.get(k) ?? []));
      const fresh = us.length ? setLines(us.flatMap(u => shape(u, margSize, otherFont)), margW, margSize, otherFont, us[0].role, us[0].id) : [];
      marginLines = [...(carry.get(marginBand.key) ?? []), ...fresh];
      marginPitch = Math.max(lh(margSize), requiredPitch(marginLines));
    }
    const mainH = titleH + all.length * mainPitch;
    const margH = marginLines.length ? lh(titleSize(marginBand!)) + marginLines.length * marginPitch : 0;
    let height = Math.max(mainH, Math.min(margH, mainH + 2 * marginPitch));
    // A margin column longer than the main text carries on (it never
    // pushes the page): count only what fits beside the main text.
    const bandLines = new Map<string, TypesetLine[]>();
    const bandPitch = new Map<string, number>();
    const linesOf = (b: Band, width: number, split = false) => {
      const us: ContentUnit[] = [];
      for (let k = from; k < to; k++) us.push(...(b.bySeif.get(k) ?? []));
      const fresh = us.length ? setLines(us.flatMap(u => shape(u, b.sizePt, b.fontFamily)), width, b.sizePt, b.fontFamily, us[0].role, us[0].id) : [];
      const raw = [...(carry.get(b.key) ?? []), ...fresh];
      // v0.10.77 — a band split in two columns ends level (even line count)
      const lines = split && raw.length
        ? evenLineCount(raw, width, (ws, w) => setLines(ws, w, b.sizePt, b.fontFamily, us[0]?.role ?? raw[0].role, us[0]?.id ?? raw[0].unitId))
        : raw;
      if (lines.length) {
        bandLines.set(b.key, lines);
        bandPitch.set(b.key, Math.max(lh(b.sizePt), requiredPitch(lines)));
      }
      return lines;
    };
    // Pairs: two per row, each one column of half width.
    const activePairs = pairBands.filter(b => linesOf(b, halfW).length > 0);
    for (let i = 0; i < activePairs.length; i += 2) {
      const a = activePairs[i];
      const b = activePairs[i + 1];
      if (!b) {
        // A lone small commentary: a normal two-column band.
        const ls = linesOf(a, halfW, true);
        height += SA_FIT.bandGapPt + lh(titleSize(a)) + Math.ceil(ls.length / 2) * bandPitch.get(a.key)!;
      } else {
        const ha = bandLines.get(a.key)!.length * bandPitch.get(a.key)!;
        const hb = bandLines.get(b.key)!.length * bandPitch.get(b.key)!;
        height += SA_FIT.bandGapPt + Math.max(lh(titleSize(a)), lh(titleSize(b))) + Math.max(ha, hb);
      }
    }
    for (const b of [...majorBands, ...footerBands]) {
      const ls = linesOf(b, halfW, true);
      if (!ls.length) continue;
      height += SA_FIT.bandGapPt + lh(titleSize(b)) + Math.ceil(ls.length / 2) * bandPitch.get(b.key)!;
    }
    return { mainLines: all, mainPitch, titles, marginLines, marginPitch, bandLines, bandPitch, height };
  };

  // ── paginate ──────────────────────────────────────────────────────
  const pages: PageTypesetResult[] = [];
  let cursor = 0;
  let p = 0;
  while ((cursor < seifim.length || [...carry.values()].some(l => l.length)) && p < 5000) {
    let best: Measured;
    let bestTo = cursor;
    if (cursor < seifim.length) {
      best = measure(cursor, cursor + 1);
      bestTo = cursor + 1;
      while (bestTo < seifim.length) {
        const next = measure(cursor, bestTo + 1);
        if (next.height > contentH) break;
        best = next;
        bestTo++;
      }
    } else {
      best = measure(cursor, cursor);
    }

    const recto = p % 2 === 0;
    // Margin column on the OUTER side: a recto's outer edge is its left.
    const margX: [number, number] = recto ? [0, margW] : [contentW - margW, contentW];
    const mainX: [number, number] = !marginBand ? [0, contentW] : recto ? [contentW - mainW, contentW] : [0, mainW];
    const sourceLines: TypesetLine[] = [];
    const extra: TypesetLine[] = [];
    const place = (l: TypesetLine, x: [number, number], y: number, size: number, pitch?: number) => {
      const asc = size * 0.8;
      const extraTop = pitch !== undefined ? Math.max(0, (pitch - lh(size)) / 2) : 0;
      y += extraTop;
      const out: TypesetLine = { ...l, words: l.words.map(w => ({ ...w })) };
      out.xLeft = x[0];
      out.xRight = x[1];
      out.targetWidth = Math.min(l.targetWidth || x[1] - x[0], x[1] - x[0]);
      out.yBaseline = y + asc;
      out.yTop = y;
      out.yBottom = y + size * 1.04;
      out.ascent = asc;
      out.descent = size * 0.24;
      return centerShortLastLine(out);
    };
    const centered = (l: TypesetLine | undefined, x: [number, number], y: number, size: number, weight = 700) => {
      if (!l) return;
      extra.push({ ...place(l, x, y, size), alignment: 'center', paragraphAlignment: 'center', isJustified: false, fontWeight: weight });
    };

    // Main text with the siman titles where a siman opens.
    let y = 0;
    let runningSiman = seifSiman[Math.min(cursor, seifim.length - 1)] ?? 0;
    {
      for (let k = cursor; k < bestTo; k++) {
        const t = simanBefore.get(k);
        if (t) {
          // At the top of the page the title spans the page; lower down it
          // spans the main column only (the margin column runs beside it).
          const tx: [number, number] = k === cursor ? [0, contentW] : mainX;
          centered(textLine(t.title, simanSize, mainFont, tx[1] - tx[0], `siman-${k}`), tx, y, simanSize, 800);
          y += lh(simanSize);
          if (t.subtitle) {
            centered(textLine(t.subtitle, subSize, mainFont, tx[1] - tx[0], `siman-sub-${k}`), tx, y, subSize, 400);
            y += lh(subSize);
          }
          y += 4;
          if (k === cursor) runningSiman = t.siman;
        }
        for (const l of mainLines(k)) {
          if (y + best.mainPitch > contentH + 0.5 && sourceLines.length > 0) break;
          sourceLines.push(place(l, mainX, y, mainSize, best.mainPitch));
          y += best.mainPitch;
        }
      }
    }
    const mainBottom = y;

    // Margin column beside the main text (outer side), never below it.
    carry.clear();
    if (marginBand && best.marginLines.length) {
      let ym = 0;
      const firstTitle = simanBefore.get(cursor);
      if (firstTitle) ym = simanBlockH(cursor);
      centered(textLine(marginBand.title, titleSize(marginBand), otherFont, margW, 'marg-title'), margX, ym, titleSize(marginBand));
      ym += lh(titleSize(marginBand));
      const limit = Math.max(mainBottom, ym + best.marginPitch * 2);
      let i = 0;
      for (; i < best.marginLines.length; i++) {
        if (ym + best.marginPitch > limit + 0.5) break;
        extra.push(place(best.marginLines[i], margX, ym, margSize, best.marginPitch));
        ym += best.marginPitch;
      }
      if (i < best.marginLines.length) carry.set(marginBand.key, best.marginLines.slice(i));
      y = Math.max(y, ym);
    }

    // Pairs: side by side, right box first.
    const activePairs = pairBands.filter(b => (best.bandLines.get(b.key)?.length ?? 0) > 0);
    const twoColumnBand = (b: Band) => {
      const lines = best.bandLines.get(b.key)!;
      const tl = lh(titleSize(b));
      const ll = best.bandPitch.get(b.key) ?? lh(b.sizePt);
      if (y + SA_FIT.bandGapPt + tl + ll > contentH) {
        carry.set(b.key, lines);
        return;
      }
      y += SA_FIT.bandGapPt;
      centered(textLine(b.title, titleSize(b), b.fontFamily, contentW, `band-title-${b.key}`), [0, contentW], y, titleSize(b));
      y += tl;
      const rowsFit = Math.max(0, Math.floor((contentH - y) / ll));
      const rows = Math.min(rowsFit, Math.ceil(lines.length / 2));
      const take = Math.min(lines.length, rows * 2);
      const right = lines.slice(0, Math.min(rows, take));
      const left = lines.slice(right.length, take);
      right.forEach((l, i) => extra.push(place(l, [contentW - halfW, contentW], y + i * ll, b.sizePt, ll)));
      left.forEach((l, i) => extra.push(place(l, [0, halfW], y + i * ll, b.sizePt, ll)));
      y += rows * ll;
      if (take < lines.length) carry.set(b.key, lines.slice(take));
    };
    for (let i = 0; i < activePairs.length; i += 2) {
      const a = activePairs[i];
      const b = activePairs[i + 1];
      if (!b) {
        twoColumnBand(a);
        continue;
      }
      const tl = Math.max(lh(titleSize(a)), lh(titleSize(b)));
      const pa = best.bandPitch.get(a.key)!;
      const pb = best.bandPitch.get(b.key)!;
      if (y + SA_FIT.bandGapPt + tl + Math.max(pa, pb) > contentH) {
        carry.set(a.key, best.bandLines.get(a.key)!);
        carry.set(b.key, best.bandLines.get(b.key)!);
        continue;
      }
      y += SA_FIT.bandGapPt;
      centered(textLine(a.title, titleSize(a), a.fontFamily, halfW, `band-title-${a.key}`), [contentW - halfW, contentW], y, titleSize(a));
      centered(textLine(b.title, titleSize(b), b.fontFamily, halfW, `band-title-${b.key}`), [0, halfW], y, titleSize(b));
      y += tl;
      let yEnd = y;
      for (const [band, x, pitch] of [[a, [contentW - halfW, contentW], pa], [b, [0, halfW], pb]] as Array<[Band, [number, number], number]>) {
        const lines = best.bandLines.get(band.key)!;
        const fit = Math.max(0, Math.floor((contentH - y) / pitch));
        const take = Math.min(fit, lines.length);
        lines.slice(0, take).forEach((l, j) => extra.push(place(l, x, y + j * pitch, band.sizePt, pitch)));
        yEnd = Math.max(yEnd, y + take * pitch);
        if (take < lines.length) carry.set(band.key, lines.slice(take));
      }
      y = yEnd;
    }
    for (const b of [...majorBands, ...footerBands]) {
      if (best.bandLines.get(b.key)?.length) twoColumnBand(b);
    }

    sourceLines.forEach((l, i) => (l.lineIndex = i));
    extra.forEach((l, i) => (l.lineIndex = sourceLines.length + i));

    pages.push({
      pageIndex: p,
      pageNumber: p + 1,
      pageNumberHebrew: '',
      headerTitle: input.title,
      layoutType: 'two_column',
      geometry: { ...geometry },
      sourceLines,
      rashiLines: [],
      tosafotLines: [],
      footnoteLines: [],
      marginLines: extra,
      knee: emptyKnee(contentW, contentH),
      designSettings,
      runningChapter: runningSiman > 0 ? `סימן ${hebrewNumeralBare(runningSiman)}` : undefined,
      halachaPage: true,
    } as PageTypesetResult);
    cursor = bestTo;
    p++;
  }
  return {
    title: input.title,
    layoutType: 'two_column',
    pages,
    totalPages: pages.length,
    geometry,
    designSettings,
    links: input.links,
  } as BookTypesetDocument;
}
