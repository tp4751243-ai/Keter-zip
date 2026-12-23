/**
 * v0.10.75 — the MISHNAH page (Mishnah with Bartenura, Tosafot Yom Tov …).
 *
 * The 'mishnah-classic' custom layout used to pour the book into fixed
 * boxes: every commentary box took any commentary, so Bartenura ran from
 * box to box and Tosafot Yom Tov only began when Bartenura ended (half the
 * book later); the commentary on a page had nothing to do with the
 * mishnayot above it; the commentary files' own structure lines (the file
 * title, the author line, "פרק א", "משנה א") were set as text in the
 * Mishnah box; and the header box swallowed the perek headings as body
 * text (the user's Berakhot, 2026-12-21).
 *
 * The page now is built as the Mishnayot prints build it:
 *
 *  ┌──── head: MASECHET · פרק X ─────────────────────── folio (outer) ┐
 *  │                         פרק א                                    │
 *  │ (א) MISHNAH in the large type, full measure, mishnah by mishnah    │
 *  ├────────────────────────── ברטנורא ───────────────────────────────┤
 *  │ the first commentary, full measure, dibburim in bold, run on       │
 *  ├──────────────────────── תוספות יום טוב ───────────────────────────┤
 *  │ each further commentary: a titled band in two balanced columns     │
 *  └───────────────────────────────────────────────────────────────────┘
 *
 * Rules:
 *  - A page takes the LARGEST run of mishnayot whose commentaries fit on
 *    it; a commentary is printed on the page of its mishnah. A commentary
 *    too long for its page goes on at the top of its band on the next
 *    page; when what goes on fills a page by itself, that page carries
 *    commentary only (no mishnah runs ahead of its commentary).
 *  - Each commentary is anchored by its own file's "פרק X" / "משנה Y"
 *    headings (the importer's link is a guess and was wrong for 40% of
 *    the user's Berakhot comments), else by its link, else spread evenly.
 *  - A commentary file's title names its band ("ברטנורא על משנה ברכות" →
 *    "ברטנורא"); its author line prints under that title once, on the
 *    band's first page; its perek / mishnah headings are not text.
 *  - Each mishnah's comments open with the mishnah's letter, in bold, so
 *    a reader finds them at a glance.
 *  - The running head names the perek of the page.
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
import { hebrewNumeralBare, parseHebrewNumeral } from './hebrew-numerals';
import { requiredPitch } from './ink-clearance';
import { fillByRebalancing } from './line-fill';
import { centerShortLastLine, evenLineCount } from './column-balance';

/** Proportions of the page (ratios to the Mishnah's type size). */
export const MISHNAH_FIT = {
  /** first commentary (Bartenura) type, when the book sets none */
  leadToMain: 0.73,
  /** further commentaries (Tosafot Yom Tov …) */
  bandToMain: 0.7,
  footToMain: 0.6,
  masechetTitleToMain: 1.6,
  perekTitleToMain: 1.15,
  bandTitleToBand: 1.1,
  mainLineSpacing: 1.32,
  commentaryLineSpacing: 1.3,
  columnGapPt: 12,
  /** the L: the Mishnah column's share of the measure (Bartenura beside it) */
  lMishnahShare: 0.62,
  bandGapPt: 7,
  /**
   * v0.10.85 (the user's document) — the white between the Mishnah and the
   * commentary beside it, and under it (it touched the Mishnah before), as
   * a share of the Mishnah's type size.
   */
  lColumnGapToMain: 1.25,
  lGapBelowToMain: 0.6,
};

/**
 * v0.10.85 (the user's document: "pages are left with empty space — this is
 * illegal") — a page less full than this takes the next mishnah with the
 * start of its commentaries (the rest goes on overleaf). Was 0.75.
 */
const MISHNAH_UNDERFULL = 0.93;
const NIKUD = /[\u0591-\u05C7]/g;
const COMMENT_ROLES = new Set([
  'primary_comment', 'secondary_comment', 'tertiary_comment', 'dibbur_hamatchil',
  'footnote', 'side_note', 'regular_paragraph',
]);
const HEADING_ROLES = new Set(['chapter', 'heading', 'subheading', 'main_title', 'subtitle']);
const ROLE_ORDER: Record<string, number> = { primary_comment: 0, dibbur_hamatchil: 0, secondary_comment: 1, tertiary_comment: 2, regular_paragraph: 3, side_note: 4, footnote: 5 };

/** "פרק א" / "פרק ראשון" → 1; "משנה ג" → 3 (a structure heading), else null. */
const ORDINALS: Record<string, number> = {
  ראשון: 1, שני: 2, שלישי: 3, רביעי: 4, חמישי: 5, ששי: 6, שישי: 6, שביעי: 7, שמיני: 8, תשיעי: 9, עשירי: 10,
};
export function structureNumber(text: string, word: 'פרק' | 'משנה'): number | null {
  const t = text.replace(NIKUD, '').replace(/\s+/g, ' ').trim();
  const m = new RegExp(`^${word}\\s+([א-ת"״׳']{1,6})(?:\\s|$|[.:,])`).exec(t + ' ');
  if (!m) return null;
  const raw = m[1].replace(/["״׳']/g, '');
  return ORDINALS[raw] ?? parseHebrewNumeral(m[1]);
}

/** "(א) text" → 1. */
function leadingMishnahNumber(text: string): number | null {
  const m = /^\s*\(([א-ת"״׳']{1,4})\)/.exec(text);
  return m ? parseHebrewNumeral(m[1]) : null;
}

/** A Mishnah book with commentaries: Mishnah text with ≥ 2 comments. */
export function looksLikeMishnahBook(units: ContentUnit[]): boolean {
  let main = 0;
  let comm = 0;
  for (const u of units) {
    if (!u.rawText?.trim()) continue;
    if (u.role === 'main_source') main++;
    else if (COMMENT_ROLES.has(u.role) && u.role !== 'footnote') comm++;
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

interface Band {
  key: string;
  title: string;
  byline?: string;
  /** full measure (the first commentary) or two columns */
  wide: boolean;
  role: ContentUnit['role'];
  order: number;
  fontFamily: string;
  sizePt: number;
  leadingPt: number;
  byMishnah: Map<number, ContentUnit[]>;
}

export interface MishnahPageInput {
  title: string;
  units: ContentUnit[];
  links?: RavTextLink[];
  geometry: PageGeometry;
  designSettings?: ProfessionalDesignSettings;
  rulesConfig?: TypesettingRulesConfig;
}

export function paginateMishnah(input: MishnahPageInput): BookTypesetDocument {
  const { units, geometry, designSettings, rulesConfig } = input;
  const contentW = geometry.pageWidth - geometry.marginInside - geometry.marginOutside;
  const contentH = geometry.pageHeight - geometry.marginTop - geometry.marginBottom;
  const r1 = (n: number) => Math.round(n * 10) / 10;

  // ── sizes and fonts (the book's own role styles first) ─────────────
  const rs = designSettings?.roleStyles;
  const styleOf = (role: string) => rs?.[role as keyof NonNullable<typeof rs>];
  const mainSize = styleOf('main_source')?.character?.fontSizePt ?? 15;
  const mainFont = styleOf('main_source')?.character?.fontFamily || 'Frank Ruhl Libre';
  const leading = (role: string, size: number, ratio: number) => {
    const l = styleOf(role)?.paragraph?.leadingPt;
    return l && l >= size * 1.06 && l <= size * 2 ? l : Math.round(size * ratio * 100) / 100;
  };
  const mainLead = leading('main_source', mainSize, MISHNAH_FIT.mainLineSpacing);
  const masechetSize = r1(mainSize * MISHNAH_FIT.masechetTitleToMain);
  const perekSize = r1(mainSize * MISHNAH_FIT.perekTitleToMain);
  const lh = (size: number) => Math.round(size * MISHNAH_FIT.commentaryLineSpacing * 100) / 100;

  // ── the Mishnah: mishnayot, perakim, the masechet title ────────────
  const mainFile = units.find(u => u.role === 'main_source')?.importFileIndex;
  const isMainFile = (u: ContentUnit) => u.importFileIndex === undefined || u.importFileIndex === mainFile;
  const mishnayot: ContentUnit[] = [];
  const mishnahPerek: number[] = [];
  const mishnahNumber: number[] = [];
  /** heading lines printed before mishnah k: the masechet title / the perek */
  const before = new Map<number, Array<{ text: string; kind: 'masechet' | 'perek' | 'heading'; unitId: string }>>();
  const perekName = new Map<number, string>();
  const indexOfKey = new Map<string, number>();
  /** structure units the page shows without setting their text (overset) */
  const absorbedBefore = new Map<number, string[]>();
  {
    let perek = 0;
    let n = 0;
    let pending: Array<{ text: string; kind: 'masechet' | 'perek' | 'heading'; unitId: string }> = [];
    const seenTitles = new Set<string>();
    for (const u of units) {
      const text = u.rawText?.trim();
      if (!text || !isMainFile(u)) continue;
      if (HEADING_ROLES.has(u.role)) {
        const p = structureNumber(text, 'פרק');
        if (p !== null) {
          perek = p;
          n = 0;
          perekName.set(p, text.replace(NIKUD, '').trim());
          pending.push({ text: text.replace(NIKUD, '').trim(), kind: 'perek', unitId: u.id });
        } else {
          const plain = text.replace(NIKUD, '').trim();
          // the masechet title comes as 'title' and again as 'heading1'
          if (seenTitles.has(plain)) {
            absorbedBefore.set(mishnayot.length, [...(absorbedBefore.get(mishnayot.length) ?? []), u.id]);
            continue;
          }
          seenTitles.add(plain);
          pending.push({ text: plain, kind: mishnayot.length === 0 && perek === 0 ? 'masechet' : 'heading', unitId: u.id });
        }
        continue;
      }
      if (u.role !== 'main_source') continue;
      const lead = leadingMishnahNumber(text);
      n = lead ?? n + 1;
      if (pending.length) {
        before.set(mishnayot.length, pending);
        pending = [];
      }
      indexOfKey.set(`${perek}|${n}`, mishnayot.length);
      mishnayot.push(u);
      mishnahPerek.push(perek);
      mishnahNumber.push(n);
    }
  }
  if (mishnayot.length === 0) {
    return { title: input.title, layoutType: 'custom_layout', pages: [], totalPages: 0, geometry, designSettings, links: input.links } as BookTypesetDocument;
  }
  const mishnahIdx = new Map(mishnayot.map((m, i) => [m.id, i]));

  // ── the commentaries: one band per file, anchored to a mishnah ──────
  const linkSource = new Map<string, string>();
  for (const l of input.links ?? []) linkSource.set(l.commentaryUnitId, l.sourceUnitId);
  interface Comment { unit: ContentUnit; fileKey: string; perek?: number; mishnah?: number; absorbed?: string[] }
  const comments: Comment[] = [];
  const fileTitle = new Map<string, string>();
  const fileByline = new Map<string, string>();
  const trailingAbsorbed: string[] = [];
  const structured = new Set<string>();
  {
    const state = new Map<string, { perek?: number; mishnah?: number; absorbed?: string[] }>();
    for (const u of units) {
      const text = u.rawText?.trim();
      if (!text || u.role === 'main_source') continue;
      // a commentary in the Mishnah's own file (interleaved): its comments
      // only — the Mishnah file's headings are the Mishnah's
      if (isMainFile(u) && !COMMENT_ROLES.has(u.role)) continue;
      const fk = u.importFileIndex !== undefined ? `file:${u.importFileIndex}` : `role:${u.role}`;
      const st = state.get(fk) ?? {};
      state.set(fk, st);
      const p = structureNumber(text, 'פרק');
      const m = structureNumber(text, 'משנה');
      const short = text.split(/\s+/).length <= 4;
      const absorb = () => (st.absorbed = [...(st.absorbed ?? []), u.id]);
      if (short && p !== null && (HEADING_ROLES.has(u.role) || text.length <= 12)) {
        st.perek = p;
        st.mishnah = undefined;
        structured.add(fk);
        absorb();
        continue;
      }
      if (short && m !== null && (HEADING_ROLES.has(u.role) || text.length <= 12)) {
        st.mishnah = m;
        structured.add(fk);
        absorb();
        continue;
      }
      if (HEADING_ROLES.has(u.role)) {
        if (!fileTitle.has(fk)) fileTitle.set(fk, text.replace(NIKUD, '').replace(/\s+על\s+.*$/, '').replace(/"/g, '״').trim());
        absorb();
        continue;
      }
      if (!COMMENT_ROLES.has(u.role)) continue;
      // the author line before the first perek: the band's byline
      if (!isMainFile(u) && st.perek === undefined && st.mishnah === undefined && text.split(/\s+/).length <= 8 && !fileByline.has(fk) && !/[.:]\s*$/.test(text)) {
        fileByline.set(fk, text);
        absorb();
        continue;
      }
      comments.push({ unit: u, fileKey: fk, perek: st.perek, mishnah: st.mishnah, absorbed: st.absorbed });
      st.absorbed = undefined;
    }
    // structure lines after a file's last comment
    for (const st of state.values()) if (st.absorbed?.length) trailingAbsorbed.push(...st.absorbed);
  }
  const absorbedOfComment = new Map(comments.filter(c => c.absorbed?.length).map(c => [c.unit.id, c.absorbed!]));
  const docOrderMishnah = new Map<string, number>();
  {
    let last = 0;
    for (const u of units) {
      if (u.role === 'main_source' && mishnahIdx.has(u.id)) last = mishnahIdx.get(u.id)!;
      else docOrderMishnah.set(u.id, last);
    }
  }
  const perFile = new Map<string, number>();
  for (const c of comments) perFile.set(c.fileKey, (perFile.get(c.fileKey) ?? 0) + 1);
  const seenInFile = new Map<string, number>();
  let lastAnchor = new Map<string, number>();
  const plainWords = (t: string) => t.replace(NIKUD, '').replace(/[^\u05D0-\u05EA\s]/g, ' ').split(/\s+/).filter(w => w.length > 0);
  const mishnahWords = mishnayot.map(m => plainWords(m.rawText).join(' '));
  /** The mishnah of `perek` (from `from` on) whose text holds the comment's dibbur hamatchil. */
  const matchDibbur = (text: string, perek: number, from?: number): number | undefined => {
    const head = /^(.{2,80}?)\s*(?:[–—]|\s-\s|[.:])/.exec(text.replace(NIKUD, ''))?.[1] ?? text.split(/\s+/).slice(0, 3).join(' ');
    const dw = plainWords(head).slice(0, 4);
    if (!dw.length) return undefined;
    const ks: number[] = [];
    for (let k = 0; k < mishnayot.length; k++) if (mishnahPerek[k] === perek) ks.push(k);
    const ordered = from === undefined ? ks : ks.filter(k => k >= from);
    for (let n = Math.min(dw.length, 3); n >= 2 || (n === 1 && dw[0].length >= 4); n--) {
      const needle = ` ${dw.slice(0, n).join(' ')} `;
      for (const k of ordered) if (` ${mishnahWords[k]} `.includes(needle)) return k;
      if (n === 1) break;
    }
    return undefined;
  };
  const anchorOf = (c: Comment): number => {
    const j = seenInFile.get(c.fileKey) ?? 0;
    seenInFile.set(c.fileKey, j + 1);
    const prevSeen = lastAnchor.get(c.fileKey);
    const prev = prevSeen ?? 0;
    let a: number | undefined;
    if (c.perek !== undefined && c.mishnah === undefined) {
      // a file numbered by perek only (Yachin: "פרק א", then "אות א, ב …"):
      // the mishnah of the perek whose text holds the comment's opening
      // words, going forward from the last comment's
      const from = prevSeen !== undefined && mishnahPerek[prevSeen] === c.perek ? prevSeen : undefined;
      a = matchDibbur(c.unit.rawText, c.perek, from);
      if (a === undefined && from !== undefined) a = from;
    }
    if (a === undefined && c.perek !== undefined) {
      a = indexOfKey.get(`${c.perek}|${c.mishnah ?? 1}`);
      // a mishnah number the Mishnah lacks: the perek's last mishnah so far
      if (a === undefined) {
        for (let k = mishnayot.length - 1; k >= 0; k--) if (mishnahPerek[k] === c.perek && (c.mishnah === undefined || mishnahNumber[k] <= c.mishnah)) { a = k; break; }
      }
    }
    if (a === undefined) {
      const src = linkSource.get(c.unit.id) ?? c.unit.linkedSourceId;
      if (src && mishnahIdx.has(src)) a = mishnahIdx.get(src)!;
    }
    if (a === undefined) {
      const separate = c.unit.importFileIndex !== undefined && c.unit.importFileIndex !== mainFile;
      a = separate && !structured.has(c.fileKey)
        ? Math.min(mishnayot.length - 1, Math.floor((j * mishnayot.length) / (perFile.get(c.fileKey) ?? 1)))
        : docOrderMishnah.get(c.unit.id) ?? 0;
    }
    // comments never go back in their own file
    a = Math.max(a, structured.has(c.fileKey) ? 0 : prev);
    lastAnchor.set(c.fileKey, a);
    return a;
  };
  lastAnchor = new Map();

  const bands: Band[] = [];
  const bandByKey = new Map<string, Band>();
  comments.forEach((c, i) => {
    let band = bandByKey.get(c.fileKey);
    if (!band) {
      const role = c.unit.role === 'dibbur_hamatchil' ? 'primary_comment' : c.unit.role;
      band = {
        key: c.fileKey,
        title: (() => {
          const imported = fileTitle.get(c.fileKey) ?? (role === 'footnote' ? 'הערות' : 'מפרשים');
          const own = designSettings?.pageElements?.commentaryTitles;
          return own?.[c.fileKey]?.trim() || own?.[imported]?.trim() || imported;
        })(),
        byline: fileByline.get(c.fileKey),
        wide: false,
        role,
        order: i,
        fontFamily: '',
        sizePt: 0,
        leadingPt: 0,
        byMishnah: new Map(),
      };
      bandByKey.set(c.fileKey, band);
      bands.push(band);
    }
    const k = anchorOf(c);
    band.byMishnah.set(k, [...(band.byMishnah.get(k) ?? []), c.unit]);
  });
  bands.sort((a, b) => (ROLE_ORDER[a.role] ?? 3) - (ROLE_ORDER[b.role] ?? 3) || a.order - b.order);
  bands.forEach((b, i) => {
    b.wide = i === 0 && b.role !== 'footnote';
    const roleStyle = styleOf(b.role);
    const ratio = b.role === 'footnote' ? MISHNAH_FIT.footToMain : b.wide ? MISHNAH_FIT.leadToMain : MISHNAH_FIT.bandToMain;
    b.sizePt = roleStyle?.character?.fontSizePt ?? r1(mainSize * ratio);
    b.fontFamily = roleStyle?.character?.fontFamily || (b.wide ? 'Noto Rashi Hebrew' : 'Frank Ruhl Libre');
    b.leadingPt = leading(b.role, b.sizePt, MISHNAH_FIT.commentaryLineSpacing);
  });

  // ── typesetting helpers ────────────────────────────────────────────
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
  const shapeText = (id: string, text: string, size: number, family: string, role: ContentUnit['role'] = 'heading') =>
    engine(size, family).shapeContentUnit({ id, role, rawText: text, styleName: '', order: 0, hierarchyLevel: 0 } as ContentUnit);
  const shape = (u: ContentUnit, size: number, family: string): ShapedWord[] => {
    let src = u;
    // a dibbur hamatchil (up to the first period) is bold when the
    // importer did not mark it (Tosafot Yom Tov comes as plain text)
    if (u.role !== 'main_source' && !u.dibburHamatchil && !u.textRuns?.some(r => r.isBold)) {
      const m = /^([^.:–—]{2,60}?)[.:–—]\s/.exec(u.rawText);
      if (m) src = { ...src, dibburHamatchil: m[1] };
    }
    return engine(size, family).shapeContentUnit(src);
  };
  const setLines = (words: ShapedWord[], width: number, size: number, family: string, role: ContentUnit['role'], unitId: string, leadPt: number) =>
    engine(size, family)
      .typesetShapedWords(words, width, role, unitId, leadPt, true)
      .map(l => ({ ...l, unitBoundaryAfter: false, fontSizePt: size, fontFamily: family, role }));
  // v0.10.85 — a title or author line is never cut: when it does not fit
  // its measure on one line, it is set a little smaller until it does
  const textLine = (text: string, size: number, family: string, width: number, id: string): TypesetLine | undefined => {
    let sz = size;
    for (let i = 0; i < 8; i++) {
      const ls = setLines(shapeText(id, text, sz, family), width, sz, family, 'heading', id, lh(sz));
      if (ls.length <= 1 || i === 7) return ls[0];
      sz = r1(sz * 0.93);
    }
    return undefined;
  };

  const gap = MISHNAH_FIT.columnGapPt;
  const halfW = (contentW - gap) / 2;
  const bandWidth = (b: Band) => (b.wide ? contentW : halfW);
  const titleSize = (b: Band) => r1(b.sizePt * MISHNAH_FIT.bandTitleToBand);
  // v0.10.76 — the L: the Mishnah in a column on the right, the first
  // commentary (Bartenura) beside it on the left and then full width
  // under it, as the user asked ("bartenura like an L shape around the
  // mishna, then the rest under that")
  const lMishnahW = Math.round(contentW * MISHNAH_FIT.lMishnahShare);
  const lGap = Math.max(gap, r1(mainSize * MISHNAH_FIT.lColumnGapToMain));
  const lGapBelow = r1(mainSize * MISHNAH_FIT.lGapBelowToMain);
  const lSideW = contentW - lMishnahW - lGap;
  const lOn = designSettings?.pageElements?.mishnahLShape !== false && lSideW >= 90;
  const wideBand = bands.find(b => b.wide);

  // v0.10.78 — the user: "even the last line in main text should fill the
  // paragraph, if you need space all the text of the paragraph to fill to
  // the end": the last line takes words from the lines above it, spacing
  // spread evenly over them, and is justified to the full measure
  const fillLast = (ls: TypesetLine[]): TypesetLine[] => {
    const i = ls.length - 1;
    if (i < 1 || ls[i].words.filter(w => !w.isSpace).length < 1) return ls;
    fillByRebalancing(ls, i);
    return ls;
  };
  // v0.10.78 — the mishnayot of a perek run on, one after another on the
  // same line (as in the printed Mishnayot), so the text fills its lines;
  // a run breaks only where a perek (or the masechet title) opens
  const runCache = new Map<string, TypesetLine[]>();
  const runLines = (k0: number, k1: number, width: number): TypesetLine[] => {
    if (k1 - k0 === 1) return mainLines(k0, width);
    const ck = `${k0}|${k1}|${width}`;
    let l = runCache.get(ck);
    if (!l) {
      const ws: ShapedWord[] = [];
      for (let k = k0; k < k1; k++) ws.push(...shape(mishnayot[k], mainSize, mainFont).map(w => ({ ...w, isParagraphEnd: false })));
      if (ws.length) ws[ws.length - 1] = { ...ws[ws.length - 1], isParagraphEnd: true };
      l = fillLast(setLines(ws, width, mainSize, mainFont, 'main_source', mishnayot[k0].id, mainLead));
      runCache.set(ck, l);
    }
    return l;
  };
  /** [k0, k1) stretches of the mishnayot from..to that run on together */
  const runsOf = (from: number, to: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let k = from; k < to; k++) {
      if (k === from || before.has(k)) out.push([k, k + 1]);
      else out[out.length - 1][1] = k + 1;
    }
    return out;
  };
  const mainCache = new Map<string, TypesetLine[]>();
  const mainLines = (k: number, width = contentW): TypesetLine[] => {
    const ck = `${k}|${width}`;
    let l = mainCache.get(ck);
    if (!l) {
      const ws = shape(mishnayot[k], mainSize, mainFont);
      l = fillLast(setLines(ws, width, mainSize, mainFont, 'main_source', mishnayot[k].id, mainLead));
      mainCache.set(ck, l);
    }
    return l;
  };
  /** A band's words for mishnayot [from, to): each mishnah's comments open with its letter. */
  const wordsCache = new Map<string, ShapedWord[]>();
  const freshBandWords = (b: Band, from: number, to: number): ShapedWord[] => {
    const ck = `${b.key}|${from}|${to}`;
    const hit = wordsCache.get(ck);
    if (hit) return hit;
    const words: ShapedWord[] = [];
    for (let k = from; k < to; k++) {
      const us = b.byMishnah.get(k);
      if (!us?.length) continue;
      const marker = `(${hebrewNumeralBare(mishnahNumber[k])})`;
      words.push(...shapeText(`mishnah-mark-${b.key}-${k}`, marker, b.sizePt, b.fontFamily, us[0].role).map(w => ({ ...w, isBold: true, fontWeight: 800, unitId: us[0].id, isParagraphEnd: false })));
      for (const u of us) words.push(...shape(u, b.sizePt, b.fontFamily).map(w => ({ ...w, isParagraphEnd: false })));
      // a new mishnah's comments start a new paragraph
      if (words.length) words[words.length - 1] = { ...words[words.length - 1], isParagraphEnd: true };
    }
    wordsCache.set(ck, words);
    return words;
  };
  const linesCache = new Map<string, TypesetLine[]>();
  const bandLinesOf = (b: Band, words: ShapedWord[], width: number, cacheKey?: string): TypesetLine[] => {
    if (!words.length) return [];
    const ck = cacheKey ? `${cacheKey}|${width}` : undefined;
    const hit = ck ? linesCache.get(ck) : undefined;
    if (hit) return hit;
    const firstId = words.find(w => w.unitId)?.unitId ?? b.key;
    const out = setLines(words, width, b.sizePt, b.fontFamily, b.role, firstId, b.leadingPt);
    if (ck) linesCache.set(ck, out);
    return out;
  };
  const wordsIn = (ls: TypesetLine[]) => ls.reduce((a, l) => a + l.words.filter(w => !w.isSpace).length, 0);
  // v0.10.77 — the two columns of a band end level ("the 2 columns should
  // finish same height"): an odd number of lines is set again a little
  // narrower until it takes one line more, and each line is then spread
  // back to the full column
  const evenCache = new Map<string, TypesetLine[]>();
  const evenLines = (b: Band, lines: TypesetLine[], width: number, cacheKey: string): TypesetLine[] => {
    if (lines.length < 3 || lines.length % 2 === 0) return lines;
    const hit = evenCache.get(cacheKey);
    if (hit) return hit;
    const out = evenLineCount(lines, width, (ws, w) => bandLinesOf(b, ws, w));
    evenCache.set(cacheKey, out);
    return out;
  };
  const headBlockH = (k: number) => {
    const hs = before.get(k);
    if (!hs) return 0;
    let h = 0;
    for (const x of hs) h += x.kind === 'masechet' ? lh(masechetSize) + 4 : lh(perekSize) + 2;
    return h + 3;
  };

  // ── measuring a page ───────────────────────────────────────────────
  const carry = new Map<string, TypesetLine[]>();
  /** the first commentary goes on as words (its lines change width in the L) */
  let wideCarry: ShapedWord[] = [];
  let mainCarry: TypesetLine[] = [];
  const bylineShown = new Set<string>();
  interface Measured {
    /** the page is an L (Mishnah column, Bartenura beside and under it) */
    L: boolean;
    mainWidth: number;
    mainPitch: number;
    /** headings above the Mishnah at the top of the page, full width */
    topHeadH: number;
    wideWords: ShapedWord[];
    /** L: Bartenura's lines beside the Mishnah, then under it */
    sideLines: TypesetLine[];
    underLines: TypesetLine[];
    widePitch: number;
    bandLines: Map<string, TypesetLine[]>;
    bandPitch: Map<string, number>;
    height: number;
    /** height with each band cut to 3 rows (a band may go on overleaf) */
    minHeight: number;
  }
  const bandHead = (b: Band) => MISHNAH_FIT.bandGapPt + lh(titleSize(b)) + (b.byline && !bylineShown.has(b.key) ? lh(b.sizePt) : 0);
  const measure = (from: number, to: number): Measured => {
    const topHeadH = mainCarry.length === 0 && to > from ? headBlockH(from) : 0;
    const mainBlock = (width: number) => {
      const all: TypesetLine[] = [...mainCarry];
      let headH = 0;
      for (const [k0, k1] of runsOf(from, to)) {
        if (k0 !== from || topHeadH === 0) headH += headBlockH(k0);
        all.push(...runLines(k0, k1, width));
      }
      const pitch = Math.max(mainLead, all.length ? requiredPitch(all) : 0);
      return { pitch, h: headH + all.length * pitch };
    };
    const wideWords = wideBand ? [...wideCarry, ...freshBandWords(wideBand, from, to)] : [];
    const wideKey = wideBand && wideCarry.length === 0 ? `wide|${from}|${to}` : undefined;
    let L = false;
    let mainWidth = contentW;
    let main = mainBlock(contentW);
    let sideLines: TypesetLine[] = [];
    let underLines: TypesetLine[] = [];
    let widePitch = wideBand?.leadingPt ?? 0;
    let height = topHeadH + main.h;
    let minHeight = height;
    if (wideBand && wideWords.length) {
      const fullLines = bandLinesOf(wideBand, wideWords, contentW, wideKey);
      widePitch = Math.max(wideBand.leadingPt, requiredPitch(fullLines));
      let fromL: { main: typeof main; side: TypesetLine[]; under: TypesetLine[] } | null = null;
      if (lOn && to > from && mainCarry.length === 0) {
        const m = mainBlock(lMishnahW);
        // v0.10.77 — the side column runs down to the Mishnah's foot (one
        // part line more rather than one short), so the lines under the
        // Mishnah go on at the next row with no wider gap where they widen
        // v0.10.85 — the side column starts on the Mishnah's first line (its
        // title above both), and runs a little past the Mishnah's foot, so
        // the full-measure lines keep clear of the Mishnah
        const rows = Math.ceil((m.h + lGapBelow) / widePitch - 0.25);
        const narrow = bandLinesOf(wideBand, wideWords, lSideW, wideKey);
        // only when Bartenura fills the column beside the Mishnah (and the
        // words come back one for one — then the rest can be set under it)
        if (rows >= 3 && narrow.length >= rows && wordsIn(narrow) === wideWords.length && topHeadH + m.h <= contentH) {
          const side = narrow.slice(0, rows);
          const rest = wideWords.slice(wordsIn(side));
          fromL = { main: m, side, under: rest.length ? bandLinesOf(wideBand, rest, contentW) : [] };
        }
      }
      if (fromL) {
        L = true;
        mainWidth = lMishnahW;
        main = fromL.main;
        sideLines = fromL.side;
        underLines = fromL.under;
        const sideH = sideLines.length * widePitch;
        const lead = Math.max(topHeadH, bandHead(wideBand) - MISHNAH_FIT.bandGapPt);
        height = lead + Math.max(main.h, sideH) + underLines.length * widePitch;
        minHeight = lead + Math.max(main.h, sideH) + Math.min(3, underLines.length) * widePitch;
      } else {
        underLines = fullLines;
        height = topHeadH + main.h + bandHead(wideBand) + fullLines.length * widePitch;
        minHeight = topHeadH + main.h + bandHead(wideBand) + Math.min(3, fullLines.length) * widePitch;
      }
    }
    const bandLines = new Map<string, TypesetLine[]>();
    const bandPitch = new Map<string, number>();
    for (const b of bands) {
      if (b === wideBand) continue;
      const raw = [...(carry.get(b.key) ?? []), ...bandLinesOf(b, freshBandWords(b, from, to), bandWidth(b), `${b.key}|${from}|${to}`)];
      if (!raw.length) continue;
      const lines = evenLines(b, raw, bandWidth(b), `${pages.length}|${b.key}|${from}|${to}`);
      const pitch = Math.max(b.leadingPt, requiredPitch(lines));
      bandLines.set(b.key, lines);
      bandPitch.set(b.key, pitch);
      const rows = Math.ceil(lines.length / 2);
      height += bandHead(b) + rows * pitch;
      minHeight += bandHead(b) + Math.min(rows, 3) * pitch;
    }
    return { L, mainWidth, mainPitch: main.pitch, topHeadH, wideWords, sideLines, underLines, widePitch, bandLines, bandPitch, height, minHeight };
  };

  // ── paginate ───────────────────────────────────────────────────────
  const pages: PageTypesetResult[] = [];
  let cursor = 0;
  let runningPerek = mishnahPerek[0];
  const pendingCarry = () => mainCarry.length > 0 || wideCarry.length > 0 || [...carry.values()].some(l => l.length);
  for (let p = 0; (cursor < mishnayot.length || pendingCarry()) && p < 5000; p++) {
    let to = cursor;
    let best = measure(cursor, cursor);
    // what goes on from the last page fills this one: commentary only
    const carryOnly = best.height > contentH * 0.85 && pendingCarry();
    if (cursor < mishnayot.length && !carryOnly) {
      to = cursor + 1;
      best = measure(cursor, to);
      while (to < mishnayot.length) {
        const next = measure(cursor, to + 1);
        // the whole run fits, or the page is still under three quarters
        // full and the next mishnah with the start of its comments fits
        const fits = next.height <= contentH || (best.height < contentH * MISHNAH_UNDERFULL && next.minHeight <= contentH);
        if (!fits) break;
        best = next;
        to++;
        if (next.height > contentH) break;
      }
    }

    const sourceLines: TypesetLine[] = [];
    const rashiLines: TypesetLine[] = [];
    const tosafotLines: TypesetLine[] = [];
    const footnoteLines: TypesetLine[] = [];
    const extra: TypesetLine[] = [];
    const place = (l: TypesetLine, x: [number, number], y: number, size: number, pitch: number) => {
      const asc = size * 0.8;
      const out: TypesetLine = { ...l, words: l.words.map(w => ({ ...w })) };
      out.xLeft = x[0];
      out.xRight = x[1];
      out.targetWidth = Math.min(l.targetWidth || x[1] - x[0], x[1] - x[0]);
      out.yTop = y + Math.max(0, (pitch - size * 1.25) / 2);
      out.yBaseline = out.yTop + asc;
      out.yBottom = out.yTop + size * 1.04;
      out.ascent = asc;
      out.descent = size * 0.24;
      out.height = pitch;
      return centerShortLastLine(out);
    };
    const centered = (into: TypesetLine[], l: TypesetLine | undefined, x: [number, number], y: number, size: number, weight: number, role: ContentUnit['role'], unitId?: string) => {
      if (!l) return;
      into.push({ ...place(l, x, y, size, lh(size)), alignment: 'center', paragraphAlignment: 'center', isJustified: false, extraSpacePerWord: 0, fontWeight: weight, role, ...(unitId ? { unitId, words: l.words.map(w => ({ ...w, unitId, role })) } : {}) });
    };
    const heads = (k: number, x: [number, number], y: number, perekX: [number, number] = x): number => {
      for (const h of before.get(k) ?? []) {
        const size = h.kind === 'masechet' ? masechetSize : perekSize;
        const hx = h.kind === 'perek' ? perekX : x;
        centered(sourceLines, textLine(h.text, size, mainFont, hx[1] - hx[0], `mishnah-head-${h.unitId}`), hx, y, size, 800, h.kind === 'perek' ? 'chapter' : 'heading', h.unitId);
        y += lh(size) + (h.kind === 'masechet' ? 4 : 2);
      }
      return before.has(k) ? y + 3 : y;
    };

    // the Mishnah, with the masechet title / perek where they open
    let y = 0;
    const full: [number, number] = [0, contentW];
    const mainX: [number, number] = best.L ? [contentW - lMishnahW, contentW] : full;
    for (const l of mainCarry) {
      sourceLines.push(place(l, full, y, mainSize, best.mainPitch));
      y += best.mainPitch;
    }
    mainCarry = [];
    // the head names the perek of the page's first mishnah; a page that
    // carries commentary only, the perek of the mishnah it goes on with
    runningPerek = to > cursor ? mishnahPerek[cursor] : mishnahPerek[Math.max(0, cursor - 1)];
    // v0.10.85 (the user's document) — in the L the perek title stands over
    // the Mishnah column and the commentary's title over its column, on one
    // row, so the Mishnah and the commentary start on the same line
    const pageTop = y;
    if (best.topHeadH > 0) y = heads(cursor, full, y, best.L ? mainX : full);
    let lTitleTop = y;
    if (best.L && wideBand) {
      const T = bandHead(wideBand) - MISHNAH_FIT.bandGapPt;
      y = pageTop + Math.max(best.topHeadH, T);
      lTitleTop = y - T;
    }
    const blockTop = y;
    for (const [k0, k1] of runsOf(cursor, to)) {
      if (mainCarry.length) {
        // past the page foot: whatever is left goes on overleaf
        mainCarry.push(...runLines(k0, k1, best.mainWidth));
        continue;
      }
      if (k0 !== cursor || best.topHeadH === 0) y = heads(k0, mainX, y);
      const ls = runLines(k0, k1, best.mainWidth);
      for (let i = 0; i < ls.length; i++) {
        if (y + best.mainPitch > contentH + 0.5 && sourceLines.length > 0) {
          mainCarry = ls.slice(i);
          break;
        }
        sourceLines.push(place(ls[i], mainX, y, mainSize, best.mainPitch));
        y += best.mainPitch;
      }
    }

    // the first commentary: beside the Mishnah and under it (the L), or a
    // full-width band under it
    carry.clear();
    wideCarry = [];
    if (wideBand && best.wideWords.length) {
      const b = wideBand;
      const pitch = best.widePitch;
      const titleAndByline = (x: [number, number], yy: number) => {
        centered(extra, textLine(b.title, titleSize(b), mainFont, x[1] - x[0], `band-title-${b.key}`), x, yy, titleSize(b), 700, 'heading');
        yy += lh(titleSize(b));
        if (b.byline && !bylineShown.has(b.key)) {
          centered(extra, textLine(b.byline, b.sizePt, b.fontFamily, x[1] - x[0], `band-byline-${b.key}`), x, yy, b.sizePt, 400, 'subtitle');
          yy += lh(b.sizePt);
          bylineShown.add(b.key);
        }
        return yy;
      };
      let used = 0;
      let under = best.underLines;
      if (best.L) {
        const sideX: [number, number] = [0, lSideW];
        titleAndByline(sideX, lTitleTop);
        // the first commentary line on the Mishnah's first baseline
        const baseOf = (size: number, pt: number) => Math.max(0, (pt - size * 1.25) / 2) + size * 0.8;
        let ys = blockTop + Math.max(0, baseOf(mainSize, best.mainPitch) - baseOf(b.sizePt, pitch));
        for (const l of best.sideLines) {
          rashiLines.push(place(l, sideX, ys, b.sizePt, pitch));
          ys += pitch;
        }
        used = wordsIn(best.sideLines);
        // the side column's next row; only if the Mishnah still runs lower
        // does the full measure wait for it, by whole rows
        while (ys < y + lGapBelow - 0.25 * pitch) ys += pitch;
        y = ys;
      } else if (y + bandHead(b) + pitch <= contentH + 0.5) {
        y = titleAndByline(full, y + MISHNAH_FIT.bandGapPt);
      } else {
        under = [];
      }
      const rowsFit = Math.max(0, Math.floor((contentH - y + 0.5) / pitch));
      const take = Math.min(rowsFit, under.length);
      under.slice(0, take).forEach((l, i) => rashiLines.push(place(l, full, y + i * pitch, b.sizePt, pitch)));
      y += take * pitch;
      used += wordsIn(under.slice(0, take));
      wideCarry = best.wideWords.slice(used);
    }

    // the further commentaries, band under band, in two columns
    for (const b of bands) {
      if (b === wideBand) continue;
      const lines = best.bandLines.get(b.key);
      if (!lines?.length) continue;
      const pitch = best.bandPitch.get(b.key) ?? b.leadingPt;
      const head = bandHead(b);
      const into = b.role === 'footnote' ? footnoteLines : b.role === 'primary_comment' ? rashiLines : tosafotLines;
      if (y + head + pitch > contentH + 0.5) {
        carry.set(b.key, lines);
        continue;
      }
      y += MISHNAH_FIT.bandGapPt;
      centered(extra, textLine(b.title, titleSize(b), mainFont, contentW, `band-title-${b.key}`), full, y, titleSize(b), 700, 'heading');
      y += lh(titleSize(b));
      if (b.byline && !bylineShown.has(b.key)) {
        centered(extra, textLine(b.byline, b.sizePt, b.fontFamily, contentW, `band-byline-${b.key}`), full, y, b.sizePt, 400, 'subtitle');
        y += lh(b.sizePt);
        bylineShown.add(b.key);
      }
      const rowsFit = Math.max(0, Math.floor((contentH - y + 0.5) / pitch));
      const rows = Math.min(rowsFit, Math.ceil(lines.length / 2));
      const take = Math.min(lines.length, rows * 2);
      const right = lines.slice(0, Math.min(rows, take));
      const left = lines.slice(right.length, take);
      right.forEach((l, i) => into.push(place(l, [contentW - halfW, contentW], y + i * pitch, b.sizePt, pitch)));
      left.forEach((l, i) => into.push(place(l, [0, halfW], y + i * pitch, b.sizePt, pitch)));
      y += rows * pitch;
      if (take < lines.length) carry.set(b.key, lines.slice(take));
    }

    const all = [...sourceLines, ...rashiLines, ...tosafotLines, ...footnoteLines, ...extra];
    all.forEach((l, i) => (l.lineIndex = i));
    // the structure lines this page stands for (a commentary file's title,
    // author line and perek / mishnah headings; a repeated masechet title)
    const absorbedUnitIds: string[] = [];
    for (let k = cursor; k < to; k++) absorbedUnitIds.push(...(absorbedBefore.get(k) ?? []));
    for (const l of [...rashiLines, ...tosafotLines, ...footnoteLines]) {
      for (const w of l.words) {
        const a = w.unitId ? absorbedOfComment.get(w.unitId) : undefined;
        if (a) {
          absorbedUnitIds.push(...a);
          absorbedOfComment.delete(w.unitId!);
        }
      }
    }
    if (all.length === 0) break; // nothing could be placed: never loop
    pages.push({
      pageIndex: p,
      pageNumber: p + 1,
      pageNumberHebrew: '',
      headerTitle: input.title,
      layoutType: 'custom_layout',
      geometry: { ...geometry },
      sourceLines,
      rashiLines,
      tosafotLines,
      footnoteLines,
      marginLines: extra,
      knee: emptyKnee(contentW, contentH),
      designSettings,
      runningChapter: perekName.get(runningPerek) ?? (runningPerek > 0 ? `פרק ${hebrewNumeralBare(runningPerek)}` : undefined),
      mishnahPage: true,
      ...(absorbedUnitIds.length ? { absorbedUnitIds } : {}),
    } as PageTypesetResult);
    cursor = to;
  }
  if (pages.length) {
    const last = pages[pages.length - 1];
    const rest = [...trailingAbsorbed, ...[...absorbedOfComment.values()].flat()];
    if (rest.length) last.absorbedUnitIds = [...(last.absorbedUnitIds ?? []), ...rest];
  }
  return {
    title: input.title,
    layoutType: 'custom_layout',
    pages,
    totalPages: pages.length,
    geometry,
    designSettings,
    links: input.links,
  } as BookTypesetDocument;
}

/**
 * Whether a custom-layout book is laid out as a Mishnah page: the
 * 'mishnah-classic' template (or a Mishnah book with no template), no
 * per-page box overrides, and Mishnah text with its commentaries.
 */
export function usesMishnahPage(designSettings: ProfessionalDesignSettings | undefined, units: ContentUnit[]): boolean {
  const pl = designSettings?.pageLayout;
  const cl = pl?.customLayout;
  if (!cl) return false;
  if (cl.pageOverrides && Object.values(cl.pageOverrides).some(v => Array.isArray(v) && v.length > 0)) return false;
  const template = cl.activeTemplateId;
  const mishnahTemplate = template === 'mishnah-classic' || (!template && pl?.seferType === 'mishnah');
  return mishnahTemplate && looksLikeMishnahBook(units);
}

/**
 * v0.10.76 — the book's layout type, reconciled with its design: a design
 * whose custom layout is on (a template such as the Mishnah page) is a
 * custom-layout book, whatever layout type the project was saved with.
 * A Mishnayos import saved its project as 'single_column' (the archetype's
 * base layout) while its design was the Mishnah template, so the book was
 * laid out as running text: all the Mishnah, then each commentary file.
 */
export function reconcileBookLayoutType<T extends string>(saved: T, design: ProfessionalDesignSettings | undefined): T | 'custom_layout' {
  const cl = design?.pageLayout?.customLayout;
  if (saved !== 'custom_layout' && design?.layout?.layoutType === 'custom_layout' && cl?.enabled && (cl.boxes?.length ?? 0) > 0) return 'custom_layout';
  return saved;
}
