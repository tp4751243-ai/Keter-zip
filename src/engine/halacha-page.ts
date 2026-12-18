/**
 * Layout training T15 — the SHULCHAN ARUCH / MISHNAH BERURAH page.
 *
 * Reported: "the Shulchan Aruch is not so good". The old engines laid a
 * halacha book out as fixed boxes (custom layout) or as a source block over
 * two line-count-balanced columns: pages half empty, the commentaries far
 * from the se'if they explain, and every commentary after the second one
 * folded into the same two columns.
 *
 * From the user's reference prints (train.zip: the Mishnah Berurah volume,
 * siman א, and the Shulchan Aruch page screenshots) the page is a STACK of
 * titled bands under the text, each commentary printed on the page of the
 * word it glosses:
 *
 *  ┌──────── head: book · סימן א ──────────────────────── folio ┐
 *  │                 סימן א  (centred, large)                     │
 *  │          דין השכמת הבוקר ובו ט סעיפים (centred)              │
 *  │ SHULCHAN ARUCH + REMA, full width, large type  │ באר הגולה   │
 *  │ (se'if letter bold, Rema in Rashi script)      │ (outer      │
 *  │                                                │  margin)    │
 *  ├────── ט״ז ──────────────┬────── מגן אברהם ─────────────────┤  (SA edition)
 *  ├────── באר היטב ─────────┬────── שערי תשובה ────────────────┤
 *  ├────── משנה ברורה ───────┬────── ביאור הלכה ────────────────┤
 *  │ Mishnah Berurah beside Biur Halacha; when Biur Halacha ends  │
 *  │ the Mishnah Berurah widens to the full width                 │
 *  ├──────────────────────── שער הציון ─────────────────────────┤
 *  └──────────────────────────────────────────────────────────────┘
 *
 * Rules (each one checked by scripts/training/shulchan-aruch-harness.ts):
 *  H1 every word of every stream is printed exactly once (no text lost);
 *  H2 a commentary note starts on the page of its anchor word, never before;
 *  H3 a page takes the LARGEST run of text lines whose commentaries fit;
 *     when they do not, the commentaries fill the page to the bottom and
 *     continue at the top of their own band on the next page;
 *  H4 a siman title never ends a page (title + two lines of text);
 *  H5 Be'er HaGolah sits in the OUTER margin beside its line;
 *  H6 bands only appear when they have text on the page; no rules drawn
 *     (the user: no lines on the page).
 */
import type {
  BookTypesetDocument,
  ContentUnit,
  DynamicKneeContour,
  PageGeometry,
  PageTypesetResult,
  ShapedWord,
  TextRun,
  TypesetLine,
} from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { TypesettingRulesConfig } from './typesetting-rules-engine';
import { TypesetterEngine } from './typesetter-core';
import { hebrewNumeralBare, parseHebrewNumeral } from './hebrew-numerals';

/** Fitted proportions (from the reference Mishnah Berurah page, siman א). */
export const HALACHA_FIT = {
  commentaryToMain: 0.66,
  smallBandToMain: 0.6,
  marginToMain: 0.5,
  footToMain: 0.56,
  titleScale: 1.45,
  subtitleScale: 1.0,
  lineSpacing: 1.2,
  columnGapPt: 10,
  bandGapPt: 6,
  marginShare: 0.12,
  marginGapPt: 7,
};

/** The commentaries a halacha page knows, in print order of their bands. */
export type HalachaCommentator =
  | 'Turei Zahav'
  | 'Magen Avraham'
  | "Ba'er Hetev"
  | "Sha'arei Teshuvah"
  | 'Mishnah Berurah'
  | 'Biur Halacha'
  | "Be'er HaGolah"
  | "Sha'ar HaTziyun";

export const COMMENTATOR_TITLES: Record<string, string> = {
  'Turei Zahav': 'טורי זהב',
  'Magen Avraham': 'מגן אברהם',
  "Ba'er Hetev": 'באר היטב',
  "Sha'arei Teshuvah": 'שערי תשובה',
  'Mishnah Berurah': 'משנה ברורה',
  'Biur Halacha': 'ביאור הלכה',
  "Be'er HaGolah": 'באר הגולה',
  "Sha'ar HaTziyun": 'שער הציון',
};

const NAME_PATTERNS: Array<[HalachaCommentator, RegExp]> = [
  ['Turei Zahav', /^(ט["״]ז|טורי זהב)|turei zahav|\btaz\b/i],
  ['Magen Avraham', /^(מג["״]א|מגן אברהם)|magen avraham/i],
  ["Ba'er Hetev", /^(באר היטב|באה["״]ט)|ba'?e'?r hetev|be'?er heitev/i],
  ["Sha'arei Teshuvah", /^(שערי תשובה|שע["״]ת)|sha'?arei teshuva/i],
  ['Mishnah Berurah', /^(משנה ברורה|מ["״]ב\b)|mishnah? berura/i],
  ['Biur Halacha', /^(ביאור הלכה|באור הלכה|בה["״]ל)|biur halach?a/i],
  ["Be'er HaGolah", /^(באר הגולה)|be'?er hagolah/i],
  ["Sha'ar HaTziyun", /^(שער הציון)|sha'?ar hatziyun/i],
];

const stripMarks = (s: string) => s.replace(/[\u0591-\u05C7]/g, '');

/** Which commentary a unit belongs to (explicit field, style, opening words, then role). */
export function halachaCommentatorOf(u: ContentUnit): string | null {
  if (u.commentator) {
    const hit = NAME_PATTERNS.find(([n, re]) => n === u.commentator || re.test(u.commentator!));
    return hit ? hit[0] : u.commentator;
  }
  const style = u.styleName ?? '';
  const text = stripMarks(u.rawText ?? '').trim();
  for (const [name, re] of NAME_PATTERNS) if (re.test(style) || re.test(text)) return name;
  return null;
}

const MAIN_ROLES = new Set([
  'main_source', 'seif', 'regular_paragraph', 'verse', 'introduction', 'bold_special', 'list_item', 'table', 'caption',
]);
const TITLE_ROLES = new Set(['siman', 'chapter', 'main_title']);
const SUBTITLE_ROLES = new Set(['heading', 'subheading', 'subtitle']);
const COMMENT_ROLES = new Set([
  'primary_comment', 'secondary_comment', 'tertiary_comment', 'dibbur_hamatchil', 'footnote', 'side_note', 'cross_reference',
]);

/** Is this book a halacha (Shulchan Aruch family) book the halacha page should lay out? */
export function isHalachaBook(units: ContentUnit[], settings?: ProfessionalDesignSettings): boolean {
  let named = 0;
  for (const u of units) if (COMMENT_ROLES.has(u.role) && halachaCommentatorOf(u)) named++;
  if (named > 0) return true;
  return settings?.pageLayout?.seferType === 'halacha' && units.some(u => COMMENT_ROLES.has(u.role));
}

type BandKind = 'pair' | 'widen' | 'full';
interface BandDef {
  kind: BandKind;
  streams: string[];
}

/** The page plan: bands in print order. Only bands with text on a page appear. */
export const HALACHA_PLAN: { margin: string; foot: string; bands: BandDef[] } = {
  margin: "Be'er HaGolah",
  foot: "Sha'ar HaTziyun",
  bands: [
    { kind: 'pair', streams: ['Turei Zahav', 'Magen Avraham'] },
    { kind: 'pair', streams: ["Ba'er Hetev", "Sha'arei Teshuvah"] },
    { kind: 'widen', streams: ['Mishnah Berurah', 'Biur Halacha'] },
  ],
};

export interface HalachaInput {
  title: string;
  units: ContentUnit[];
  geometry: PageGeometry;
  designSettings?: ProfessionalDesignSettings;
  rulesConfig?: TypesettingRulesConfig;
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

/** One commentary stream: its notes' words run in, with each note's anchor line. */
interface Stream {
  name: string;
  title: string;
  words: ShapedWord[];
  /** word index where note i starts (and ends: noteStart[i + 1]) */
  noteStart: number[];
  /** main line index of note i's anchor */
  anchorLine: number[];
  /** printed through this word */
  done: number;
  size: number;
  family: string;
  role: ContentUnit['role'];
}

/** A main-text line, with its role in the page (title / subtitle / text). */
interface MainLine {
  line: TypesetLine;
  kind: 'title' | 'subtitle' | 'text';
  size: number;
  pitch: number;
  siman?: string;
}

export function paginateHalachaPage(input: HalachaInput): BookTypesetDocument {
  const { units, geometry, designSettings, rulesConfig } = input;
  const W = geometry.pageWidth - geometry.marginInside - geometry.marginOutside;
  const H = geometry.pageHeight - geometry.marginTop - geometry.marginBottom;
  const rs = designSettings?.roleStyles;
  const mainSize = rs?.main_source?.character?.fontSizePt ?? 13;
  const mainFont = rs?.main_source?.character?.fontFamily || 'Frank Ruhl Libre';
  const squareFont = rs?.secondary_comment?.character?.fontFamily || mainFont;
  const rashiFont = rs?.primary_comment?.character?.fontFamily || 'Noto Rashi Hebrew';
  const round1 = (x: number) => Math.round(x * 10) / 10;
  const comSize = round1(mainSize * HALACHA_FIT.commentaryToMain);
  const smallSize = round1(mainSize * HALACHA_FIT.smallBandToMain);
  const marginSize = round1(mainSize * HALACHA_FIT.marginToMain);
  const footSize = round1(mainSize * HALACHA_FIT.footToMain);
  const lh = (size: number) => Math.round(size * HALACHA_FIT.lineSpacing * 100) / 100;
  const gap = HALACHA_FIT.columnGapPt;
  const colW = (W - gap) / 2;

  // ── engines (one per face and size; no style resolver: sizes are ours) ──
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
  const shape = (u: ContentUnit, size: number, family: string): ShapedWord[] => {
    const eng = engine(size, family);
    eng.getShaper().setFontFamily(family);
    eng.getShaper().setFontSize(size);
    return eng.shapeContentUnit(u).map(w => ({ ...w, fontSizePt: w.fontSizePt ?? size, fontFamily: w.fontFamily || family }));
  };
  const setLines = (words: ShapedWord[], width: number, size: number, family: string, role: ContentUnit['role'], unitId: string): TypesetLine[] => {
    if (!words.length) return [];
    return engine(size, family)
      .typesetShapedWords(words, width, role, unitId, lh(size), true)
      .map(l => ({ ...l, unitBoundaryAfter: false, fontSizePt: size, fontFamily: family, role }));
  };
  const wordsIn = (l: TypesetLine) => l.words.filter(w => !w.isSpace).length;
  // The text itself follows the book's paragraph design (indent, chalon,
  // opening words, last-line alignment): its engine resolves the styles.
  const mainEngine = new TypesetterEngine(mainSize, rulesConfig, designSettings);
  mainEngine.getShaper().setFontFamily(mainFont);

  // ── partition the units ───────────────────────────────────────────
  const mainUnits: ContentUnit[] = [];
  const commentUnits: Array<{ u: ContentUnit; name: string; after: number }> = [];
  const known = new Set<string>([HALACHA_PLAN.margin, HALACHA_PLAN.foot, ...HALACHA_PLAN.bands.flatMap(b => b.streams)]);
  const roleFallback = (u: ContentUnit): string => {
    switch (u.role) {
      case 'footnote':
        return HALACHA_PLAN.foot;
      case 'side_note':
      case 'cross_reference':
        return HALACHA_PLAN.margin;
      case 'secondary_comment':
        return 'Biur Halacha';
      case 'tertiary_comment':
        return "Ba'er Hetev";
      default:
        return 'Mishnah Berurah';
    }
  };
  for (const u of units) {
    if (!u.rawText?.trim()) continue;
    if (COMMENT_ROLES.has(u.role)) {
      const name = halachaCommentatorOf(u) ?? roleFallback(u);
      commentUnits.push({ u, name, after: mainUnits.length - 1 });
    } else if (MAIN_ROLES.has(u.role) || TITLE_ROLES.has(u.role) || SUBTITLE_ROLES.has(u.role)) {
      mainUnits.push(u);
    } else if (u.role !== 'image' && u.role !== 'ornament' && u.role !== 'page_element' && u.role !== 'continuation') {
      mainUnits.push(u); // never drop text: anything else runs with the main text
    }
  }
  // Unknown commentators get bands of their own (two per band) after the plan's.
  const extraNames: string[] = [];
  for (const c of commentUnits) if (!known.has(c.name) && !extraNames.includes(c.name)) extraNames.push(c.name);
  const bands: BandDef[] = [...HALACHA_PLAN.bands];
  for (let i = 0; i < extraNames.length; i += 2) bands.push({ kind: 'pair', streams: extraNames.slice(i, i + 2) });

  const hasMargin = commentUnits.some(c => c.name === HALACHA_PLAN.margin);
  const marginW = hasMargin ? Math.round(W * HALACHA_FIT.marginShare) : 0;
  const mainW = hasMargin ? W - marginW - HALACHA_FIT.marginGapPt : W;

  // ── main text lines ──────────────────────────────────────────────
  const mainLines: MainLine[] = [];
  /** unit id → [first line index, word count per line] */
  const unitLines = new Map<string, { first: number; words: number[]; offset: number }>();
  let siman: string | undefined;
  for (const u of mainUnits) {
    if (TITLE_ROLES.has(u.role) || SUBTITLE_ROLES.has(u.role)) {
      const isTitle = TITLE_ROLES.has(u.role);
      const size = round1(mainSize * (isTitle ? HALACHA_FIT.titleScale : HALACHA_FIT.subtitleScale));
      if (isTitle) {
        const m = /סימן\s+([א-ת"״׳']{1,5})/.exec(stripMarks(u.rawText));
        if (m) siman = `סימן ${m[1].replace(/["״׳']/g, '')}`;
        else if (u.simanNumber) siman = `סימן ${u.simanNumber}`;
      }
      const ws = shape({ ...u, textRuns: undefined, dibburHamatchil: undefined }, size, mainFont).map(w => ({ ...w, isBold: true }));
      const ls = setLines(ws, W, size, mainFont, u.role, u.id);
      unitLines.set(u.id, { first: mainLines.length, words: ls.map(wordsIn), offset: 0 });
      for (const l of ls) {
        mainLines.push({
          line: { ...l, alignment: 'center', paragraphAlignment: 'center', isJustified: false, fontWeight: 700 },
          kind: isTitle ? 'title' : 'subtitle',
          size,
          pitch: lh(size) * (isTitle ? 1.15 : 1.05),
          siman,
        });
      }
      continue;
    }
    // A se'if opens with its letter, bold (when the text does not carry it).
    const letter = u.seifLetter?.replace(/["״׳']/g, '');
    // (a leading "(א)" is a commentary mark, not the se'if letter)
    const first = stripMarks(u.rawText).trim().split(/\s+/)[0] ?? '';
    const carries = letter ? !first.startsWith('(') && first.replace(/[.:,"״׳']/g, '') === letter : true;
    let src: ContentUnit = carries ? u : { ...u, rawText: `${letter} ${u.rawText}`, textRuns: undefined };
    if (!src.textRuns?.length) {
      const runs = remaRuns(src.rawText);
      if (runs) src = { ...src, textRuns: runs, hasRemaGloss: true };
    }
    const ws = mainEngine.shapeContentUnit(src).map(w => ({ ...w, fontSizePt: w.fontSizePt ?? mainSize, fontFamily: w.fontFamily || mainFont }));
    if (!carries && ws[0]) ws[0] = { ...ws[0], isBold: true };
    const ls = mainEngine
      .typesetShapedWords(ws, mainW, u.role, u.id, lh(mainSize), true)
      .map(l => ({ ...l, fontSizePt: l.fontSizePt ?? mainSize, fontFamily: l.fontFamily || mainFont, role: u.role }))
      // a one-line se'if ends like any last line (the core justifies a
      // paragraph's only line when it typesets that paragraph alone)
      .map((l, i, all) =>
        all.length === 1 && l.lastLineAlignment && l.lastLineAlignment !== 'justify'
          ? { ...l, alignment: l.lastLineAlignment, paragraphAlignment: l.lastLineAlignment, isJustified: false, extraSpacePerWord: 0 }
          : l
      );
    unitLines.set(u.id, { first: mainLines.length, words: ls.map(wordsIn), offset: carries ? 0 : 1 });
    for (const l of ls) mainLines.push({ line: l, kind: 'text', size: mainSize, pitch: lh(mainSize), siman });
  }
  /** main line index holding word `w` of unit `id` */
  const lineOfWord = (id: string | undefined, w: number | undefined): number | null => {
    if (!id) return null;
    const ul = unitLines.get(id);
    if (!ul) return null;
    let n = (w ?? 0) + ul.offset;
    for (let i = 0; i < ul.words.length; i++) {
      if (n < ul.words[i]) return ul.first + i;
      n -= ul.words[i];
    }
    return ul.first + Math.max(0, ul.words.length - 1);
  };

  // ── commentary streams ──────────────────────────────────────────
  const streamSize = (name: string) =>
    name === HALACHA_PLAN.margin ? marginSize : name === HALACHA_PLAN.foot ? footSize : name === 'Mishnah Berurah' || name === 'Biur Halacha' ? comSize : smallSize;
  const streamFont = (name: string) =>
    name === 'Mishnah Berurah' || name === 'Biur Halacha' ? squareFont : rashiFont;
  const streams = new Map<string, Stream>();
  const mainUnitIds = mainUnits.map(u => u.id);
  const totalMainLines = mainLines.length;
  const byName = new Map<string, Array<{ u: ContentUnit; after: number }>>();
  for (const c of commentUnits) byName.set(c.name, [...(byName.get(c.name) ?? []), c]);
  for (const [name, list] of byName) {
    const size = streamSize(name);
    const family = streamFont(name);
    const s: Stream = {
      name,
      title: COMMENTATOR_TITLES[name] ?? name,
      words: [],
      noteStart: [],
      anchorLine: [],
      done: 0,
      size,
      family,
      role: list[0].u.role,
    };
    // Anchors: the linker's word, the linked unit, the se'if the note
    // follows in the file, or (a file with all notes at the end) its share
    // of the text.
    const anyPlaced = list.some(c => c.after >= 0 && c.after < mainUnits.length - 1);
    list.forEach((c, i) => {
      const u = c.u;
      let line =
        lineOfWord(u.anchorLink?.targetMainNodeId, u.anchorLink?.targetWordIndex) ??
        lineOfWord(u.linkedSourceId, 0) ??
        lineOfWord(u.footnoteAnchorUnitId, u.footnoteAnchorWordIndex);
      if (line === null) {
        if (anyPlaced && c.after >= 0) {
          const ul = unitLines.get(mainUnitIds[c.after]);
          line = ul ? ul.first : 0;
        } else {
          line = Math.floor((i / Math.max(1, list.length)) * Math.max(1, totalMainLines - 1));
        }
      }
      // a note never anchors before an earlier note of its own stream
      const prev = s.anchorLine[s.anchorLine.length - 1] ?? 0;
      s.noteStart.push(s.words.length);
      s.anchorLine.push(Math.max(prev, line));
      s.words.push(...shape(u, size, family));
    });
    streams.set(name, s);
  }
  const marginStream = streams.get(HALACHA_PLAN.margin);
  const footStream = streams.get(HALACHA_PLAN.foot);

  /** word index (exclusive) of the last note anchored before main line `upTo` */
  const dueEnd = (s: Stream, upTo: number): number => {
    let i = 0;
    while (i < s.anchorLine.length && s.anchorLine[i] < upTo) i++;
    return i < s.noteStart.length ? s.noteStart[i] : s.words.length;
  };
  const notesStarting = (s: Stream, upTo: number): number => {
    let n = 0;
    for (let i = 0; i < s.noteStart.length; i++) if (s.noteStart[i] >= s.done && s.anchorLine[i] < upTo) n++;
    return n;
  };
  const lineCache = new Map<string, TypesetLine[]>();
  const linesOf = (s: Stream, from: number, to: number, width: number): TypesetLine[] => {
    if (to <= from) return [];
    const k = `${s.name}|${from}|${to}|${width.toFixed(1)}`;
    let ls = lineCache.get(k);
    if (!ls) {
      ls = setLines(s.words.slice(from, to), width, s.size, s.family, s.role, `${s.name}-${from}`);
      lineCache.set(k, ls);
    }
    return ls;
  };
  const advance = (from: number, ls: TypesetLine[]) => ls.reduce((n, l) => n + wordsIn(l), from);

  // ── one band laid out with R rows (R = Infinity: all due text) ───
  interface Placed {
    line: TypesetLine;
    x: [number, number];
    row: number; // row index inside the band body
    stream: string;
  }
  interface BandLayout {
    rows: number;
    pitch: number;
    titles: Array<{ text: string; x: [number, number] }>;
    placed: Placed[];
    next: Map<string, number>;
  }
  const layoutBand = (b: BandDef, due: Map<string, number>, R: number): BandLayout | null => {
    const ss = b.streams.map(n => streams.get(n)).filter((s): s is Stream => !!s && due.get(s.name)! > s.done);
    if (!ss.length || R <= 0) return null;
    const pitch = lh(ss[0].size);
    const out: BandLayout = { rows: 0, pitch, titles: [], placed: [], next: new Map() };
    const right: [number, number] = [W - colW, W];
    const left: [number, number] = [0, colW];
    const take = (s: Stream, width: number, x: [number, number], rows: number, rowFrom: number, from: number): number => {
      const ls = linesOf(s, from, due.get(s.name)!, width).slice(0, Math.max(0, rows));
      ls.forEach((l, i) => out.placed.push({ line: l, x, row: rowFrom + i, stream: s.name }));
      return advance(from, ls);
    };
    if (b.kind === 'widen' && ss.length === 2 && b.streams[0] === ss[0].name) {
      const [a, bb] = ss;
      const bLines = linesOf(bb, bb.done, due.get(bb.name)!, colW);
      const bRows = Math.min(bLines.length, R);
      const aSide = linesOf(a, a.done, due.get(a.name)!, colW).slice(0, bRows);
      let aNext = take(a, colW, right, bRows, 0, a.done);
      const bNext = take(bb, colW, left, bRows, 0, bb.done);
      let rows = Math.max(bRows, aSide.length);
      if (aSide.length >= bRows && rows < R) {
        const rest = linesOf(a, aNext, due.get(a.name)!, W).slice(0, R - rows);
        rest.forEach((l, i) => out.placed.push({ line: l, x: [0, W], row: rows + i, stream: a.name }));
        aNext = advance(aNext, rest);
        rows += rest.length;
      }
      out.rows = rows;
      out.titles.push({ text: a.title, x: right }, { text: bb.title, x: left });
      out.next.set(a.name, aNext).set(bb.name, bNext);
      return out;
    }
    if (ss.length === 1) {
      // One stream alone: two balanced columns (right first), or the full
      // width for the widening commentary.
      const s = ss[0];
      if (b.kind === 'widen') {
        const ls = linesOf(s, s.done, due.get(s.name)!, W);
        const rows = Math.min(ls.length, R);
        out.next.set(s.name, take(s, W, [0, W], rows, 0, s.done));
        out.rows = rows;
        out.titles.push({ text: s.title, x: [0, W] });
        return out;
      }
      const ls = linesOf(s, s.done, due.get(s.name)!, colW);
      const rows = Math.min(Math.ceil(ls.length / 2), R);
      let next = take(s, colW, right, rows, 0, s.done);
      next = take(s, colW, left, rows, 0, next);
      out.rows = rows;
      out.titles.push({ text: s.title, x: [0, W] });
      out.next.set(s.name, next);
      return out;
    }
    // pair: each stream its own column (first on the right)
    let rows = 0;
    ss.slice(0, 2).forEach((s, i) => {
      const x = i === 0 ? right : left;
      const ls = linesOf(s, s.done, due.get(s.name)!, colW);
      const n = Math.min(ls.length, R);
      out.next.set(s.name, take(s, colW, x, n, 0, s.done));
      out.titles.push({ text: s.title, x });
      rows = Math.max(rows, n);
    });
    out.rows = rows;
    return out;
  };
  const titlePitch = (pitch: number) => pitch * 1.1;
  const bandHeight = (bl: BandLayout) => HALACHA_FIT.bandGapPt + titlePitch(bl.pitch) + bl.rows * bl.pitch;

  // ── the main block for lines [from, to): heights and margin notes ─
  const mainBlock = (from: number, to: number, recto: boolean) => {
    const ys: number[] = [];
    let y = 0;
    for (let i = from; i < to; i++) {
      ys.push(y);
      y += mainLines[i].pitch;
    }
    const placedMargin: Array<{ line: TypesetLine; y: number }> = [];
    let marginNext = marginStream?.done ?? 0;
    let bottom = y;
    if (marginStream) {
      const end = dueEnd(marginStream, to);
      const x: [number, number] = recto ? [0, marginW] : [W - marginW, W];
      void x;
      let my = 0;
      for (let i = 0; i < marginStream.noteStart.length; i++) {
        const s0 = Math.max(marginStream.noteStart[i], marginStream.done);
        const s1 = Math.min(marginStream.noteStart[i + 1] ?? marginStream.words.length, end);
        if (s1 <= s0) continue;
        const at = marginStream.anchorLine[i];
        const top = at >= from && at < to ? ys[at - from] : 0;
        my = Math.max(my, top);
        const ls = linesOf(marginStream, s0, s1, marginW);
        for (const l of ls) {
          placedMargin.push({ line: l, y: my });
          my += lh(marginSize);
        }
        marginNext = s1;
      }
      bottom = Math.max(bottom, my);
    }
    return { ys, height: y, bottom, placedMargin, marginNext };
  };

  // ── paginate ──────────────────────────────────────────────────────
  const pages: PageTypesetResult[] = [];
  let cursor = 0;
  let p = 0;
  const pending = () => [...streams.values()].some(s => s.done < s.words.length);

  /** The whole page for main lines [cursor, to): fits when no due text is left over. */
  const tryPage = (to: number, recto: boolean, fill: boolean) => {
    const mb = mainBlock(cursor, to, recto);
    let y = mb.bottom + (to > cursor ? HALACHA_FIT.bandGapPt : 0);
    const due = new Map<string, number>();
    for (const s of streams.values()) due.set(s.name, Math.max(s.done, dueEnd(s, to)));
    // full layouts
    const full = bands.map(b => layoutBand(b, due, Infinity));
    const footLines = footStream ? linesOf(footStream, footStream.done, due.get(footStream.name)!, W) : [];
    const footH = footLines.length ? HALACHA_FIT.bandGapPt + footLines.length * lh(footSize) : 0;
    const need = full.reduce((h, bl) => h + (bl ? bandHeight(bl) : 0), 0) + footH;
    if (y + need <= H + 0.5) return { ok: true, mb, layouts: full, footLines, y, due };
    if (!fill) return { ok: false, mb, layouts: full, footLines, y, due };
    // Fill: the bands share the room left, each first given its carried
    // text and the opening rows of every note that starts here.
    let room = H - y;
    const fullRows = full.map(bl => bl?.rows ?? 0);
    const minRows = bands.map((b, i) => {
      if (!full[i]) return 0;
      let m = 0;
      for (const n of b.streams) {
        const s = streams.get(n);
        if (!s || due.get(n)! <= s.done) continue;
        const carried = linesOf(s, s.done, Math.min(due.get(n)!, s.noteStart.find(st => st > s.done) ?? s.words.length), colW).length;
        m = Math.max(m, Math.min(fullRows[i], (s.noteStart.includes(s.done) ? 0 : carried) + 2 * notesStarting(s, to)));
      }
      return Math.max(1, m);
    });
    const fixedH = full.reduce((h, bl) => h + (bl ? HALACHA_FIT.bandGapPt + titlePitch(bl.pitch) : 0), 0);
    // the foot takes at most a sixth of the page
    const footRows = Math.min(footLines.length, Math.floor((H / 6) / lh(footSize)));
    room -= fixedH + (footRows ? HALACHA_FIT.bandGapPt + footRows * lh(footSize) : 0);
    const alloc = minRows.slice();
    let used = alloc.reduce((h, r, i) => h + r * (full[i]?.pitch ?? 0), 0);
    if (used > room + 0.5) return { ok: false, mb, layouts: full, footLines, y, due, impossible: true };
    // hand out the remaining rows one at a time to the band furthest from done
    for (;;) {
      let best = -1;
      let bestShort = 0;
      full.forEach((bl, i) => {
        if (!bl) return;
        const short = (fullRows[i] - alloc[i]) / Math.max(1, fullRows[i]);
        if (alloc[i] < fullRows[i] && used + bl.pitch <= room + 0.5 && short > bestShort) {
          best = i;
          bestShort = short;
        }
      });
      if (best < 0) break;
      alloc[best]++;
      used += full[best]!.pitch;
    }
    const layouts = bands.map((b, i) => (full[i] ? layoutBand(b, due, alloc[i]) : null));
    return { ok: true, mb, layouts, footLines: footLines.slice(0, footRows), y, due, filled: true };
  };

  while ((cursor < mainLines.length || pending()) && p < 5000) {
    const recto = p % 2 === 0;
    // H4: a title opens with at least two text lines after it.
    const minTo = (() => {
      if (cursor >= mainLines.length) return cursor;
      let t = cursor + 1;
      while (t < mainLines.length && mainLines[t - 1].kind !== 'text') t++;
      return Math.min(mainLines.length, t + (mainLines[cursor].kind !== 'text' ? 1 : 0));
    })();
    // H3: the largest run of lines whose commentaries all fit …
    // H4: a page never ends on a title, or on a title and one line.
    const breakOk = (t: number): boolean => {
      if (t >= mainLines.length || t <= cursor) return true;
      let j = t - 1;
      let n = 0;
      while (j >= cursor && mainLines[j].kind === 'text') {
        n++;
        j--;
      }
      return n > 0 && (j < cursor || n >= 2);
    };
    let to = minTo;
    let res = tryPage(to, recto, false);
    if (res.ok) {
      // H3: the largest run of lines whose commentaries all fit …
      for (let t = to + 1; t <= mainLines.length; t++) {
        const r = tryPage(t, recto, false);
        if (!r.ok || r.mb.bottom > H) break;
        if (breakOk(t)) {
          to = t;
          res = r;
        }
      }
      // … then more lines while the commentaries can still start on the
      // page (filled to the bottom, the rest continued).
      for (let t = to + 1; t <= mainLines.length; t++) {
        const r = tryPage(t, recto, true);
        if (!r.ok || r.mb.bottom > H * 0.62) break;
        if (breakOk(t)) {
          to = t;
          res = r;
        }
      }
    } else {
      res = tryPage(to, recto, true);
      // carried text alone overfills: a continuation page (no new text)
      if (!res.ok) {
        to = cursor;
        res = tryPage(to, recto, true);
      }
    }

    // ── place ──
    const place = (l: TypesetLine, x: [number, number], y: number, size: number) => {
      const asc = size * 0.8;
      const out: TypesetLine = { ...l, words: l.words.map(w => ({ ...w })) };
      out.xLeft = x[0];
      out.xRight = x[1];
      out.targetWidth = Math.min(l.targetWidth || x[1] - x[0], x[1] - x[0]);
      out.yBaseline = y + asc;
      out.yTop = y;
      out.yBottom = y + size * 1.04;
      out.ascent = asc;
      out.descent = size * 0.24;
      out.fontWeight ??= 400;
      return out;
    };
    const sourceLines: TypesetLine[] = [];
    const rashiLines: TypesetLine[] = [];
    const tosafotLines: TypesetLine[] = [];
    const tertiaryLines: TypesetLine[] = [];
    const marginLines: TypesetLine[] = [];
    const footnoteLines: TypesetLine[] = [];
    const mainX: [number, number] = hasMargin ? (recto ? [marginW + HALACHA_FIT.marginGapPt, W] : [0, mainW]) : [0, W];
    const marginX: [number, number] = recto ? [0, marginW] : [W - marginW, W];
    for (let i = cursor; i < to; i++) {
      const ml = mainLines[i];
      const x: [number, number] = ml.kind === 'text' ? mainX : [0, W];
      sourceLines.push(place(ml.line, x, res.mb.ys[i - cursor] + (ml.pitch - lh(ml.size)) / 2, ml.size));
    }
    for (const m of res.mb.placedMargin) marginLines.push(place(m.line, marginX, m.y, marginSize));
    if (marginStream) marginStream.done = res.mb.marginNext;

    let y = res.y;
    bands.forEach((b, bi) => {
      const bl = res.layouts[bi];
      if (!bl || !bl.rows) return;
      y += HALACHA_FIT.bandGapPt;
      const tSize = round1(streams.get(b.streams.find(n => streams.has(n))!)!.size * 1.05);
      for (const t of bl.titles) {
        const tl = setLines(shape({ id: `title-${t.text}`, role: 'heading', rawText: t.text, styleName: '', order: 0, hierarchyLevel: 0 } as ContentUnit, tSize, squareFont), t.x[1] - t.x[0], tSize, squareFont, 'heading', `band-title-${t.text}`)[0];
        if (tl) tertiaryLines.push({ ...place(tl, t.x, y, tSize), alignment: 'center', paragraphAlignment: 'center', isJustified: false, fontWeight: 700 });
      }
      y += titlePitch(bl.pitch);
      for (const pl of bl.placed) {
        const s = streams.get(pl.stream)!;
        const out = place(pl.line, pl.x, y + pl.row * bl.pitch, s.size);
        if (pl.stream === 'Mishnah Berurah') rashiLines.push(out);
        else if (pl.stream === 'Biur Halacha') tosafotLines.push(out);
        else tertiaryLines.push(out);
      }
      y += bl.rows * bl.pitch;
      for (const [n, next] of bl.next) streams.get(n)!.done = next;
    });
    if (footStream && res.footLines.length) {
      let fy = H - res.footLines.length * lh(footSize);
      for (const l of res.footLines) {
        // the foot is a commentary (שער הציון), not the book's footnotes
        tertiaryLines.push(place(l, [0, W], fy, footSize));
        fy += lh(footSize);
      }
      footStream.done = advance(footStream.done, res.footLines);
    }
    // A carried stream that could not be placed at all must not loop forever.
    const progressed = to > cursor || sourceLines.length + rashiLines.length + tosafotLines.length + tertiaryLines.length + footnoteLines.length + marginLines.length > 0;
    if (!progressed) {
      // force one row of every pending stream (never happens with sane sizes)
      for (const s of streams.values()) s.done = s.words.length;
    }

    const all = [...sourceLines, ...rashiLines, ...tosafotLines, ...tertiaryLines, ...marginLines, ...footnoteLines];
    all.forEach((l, i) => (l.lineIndex = i));
    const firstText = mainLines[Math.min(cursor, mainLines.length - 1)];
    pages.push({
      pageIndex: p,
      pageNumber: p + 1,
      pageNumberHebrew: hebrewNumeralBare(p + 1),
      headerTitle: input.title,
      layoutType: 'source_top_commentary_bottom',
      geometry: { ...geometry },
      sourceLines,
      rashiLines,
      tosafotLines,
      footnoteLines,
      tertiaryLines,
      marginLines,
      halachaPage: true,
      runningChapter: (cursor < mainLines.length ? mainLines[Math.min(to, mainLines.length) - 1]?.siman : undefined) ?? firstText?.siman ?? '',
      knee: emptyKnee(W, H),
      designSettings,
    } as PageTypesetResult);
    cursor = to;
    p++;
  }
  return {
    title: input.title,
    layoutType: 'source_top_commentary_bottom',
    pages,
    totalPages: pages.length,
    geometry,
    designSettings,
    autoFixesApplied: [],
  } as BookTypesetDocument;
}

/**
 * The Rema's glosses inside a se'if, as text runs: from "הגה" to the
 * citation that closes the sentence ("(טור)." / "(ב"י):"), set in Rashi
 * script as in every printed Shulchan Aruch. Inner citations without a
 * full stop ("(מורה נבוכים ח"ג פ' נ"ב) ולא …") do not end the gloss.
 */
export function remaRuns(text: string): TextRun[] | undefined {
  const toks = text.split(/\s+/).filter(Boolean);
  const start = (t: string) => /^הגה[:.]?$/.test(stripMarks(t));
  if (!toks.some(start)) return undefined;
  const runs: TextRun[] = [];
  let buf: string[] = [];
  let inRema = false;
  const flush = () => {
    if (buf.length) runs.push(inRema ? { text: buf.join(' '), isRemaGloss: true } : { text: buf.join(' ') });
    buf = [];
  };
  for (const t of toks) {
    if (!inRema && start(t)) {
      flush();
      inRema = true;
      runs.push({ text: t, isRemaGloss: true, isBold: true });
      continue;
    }
    buf.push(t);
    if (inRema && /\)[:.]$/.test(t)) {
      flush();
      inRema = false;
    }
  }
  flush();
  return runs;
}

/** "סימן ג" → 3 (for the harness and the running head). */
export function simanNumberOf(text: string): number | null {
  const m = /סימן\s+([א-ת"״׳']{1,5})/.exec(stripMarks(text));
  return m ? parseHebrewNumeral(m[1]) : null;
}
