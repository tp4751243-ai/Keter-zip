/**
 * Layout training T8 — two-column prose pages (Mussar, Machshava,
 * Halacha prose, any plain sefer set in two columns).
 *
 * Replaces the old line-count pager, which split a page's lines in half
 * (headings ended up inside a column, columns were unbalanced, and
 * indented first lines spilled into the gutter because lines carried no
 * column box). The reference is the user's Mesilat Yesharim page:
 *
 *   ┌──────────── book · perek ─────────────── folio (outer) ┐
 *   │                 מסילת ישרים   (title, full width)       │
 *   │                    פרק א      (perek, full width)       │
 *   │       בבאור כלל חובת האדם בעולמו   (subtitle)          │
 *   │  column 2 (left)        │  column 1 (right, read first) │
 *   │  …                      │  יסוד החסידות …                │
 *   └─────────────────────────┴───────────────────────────────┘
 *
 * Rules:
 *  - Title / perek / subtitle / heading units SPAN both columns, centred.
 *  - Body text between two spanning blocks is one run: when the rest of
 *    the run fits on the page it is BALANCED (both columns equal height);
 *    otherwise the right column fills, then the left, and the run carries
 *    on at the top of the next page.
 *  - A heading never ends a column or a page: it moves with at least two
 *    lines of the text that follows it.
 *  - No orphan (a paragraph's first line alone at a column foot) and no
 *    widow (its last line alone at a column head) when it can be avoided.
 *  - Every line carries its exact column box (xLeft / xRight), so every
 *    renderer draws it inside its column, indents included.
 *  - Footnotes of a paragraph go to the foot of the page where the
 *    paragraph starts, full width.
 */
import type {
  BookTypesetDocument,
  ContentUnit,
  DynamicKneeContour,
  PageGeometry,
  PageTypesetResult,
  TypesetLine,
} from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { TypesettingRulesConfig } from './typesetting-rules-engine';
import { TypesetterEngine } from './typesetter-core';
import { DesignSettingsEngine } from './design-settings-engine';
import { paragraphInLines, wordsOfLines } from './column-balance';

const SPANNING_ROLES = new Set(['main_title', 'subtitle', 'chapter', 'heading']);
const isHeadLine = (l: TypesetLine) => l.role === 'heading' || l.role === 'chapter' || l.role === 'subtitle' || l.role === 'main_title';

export interface ProseColumnsInput {
  title: string;
  units: ContentUnit[];
  geometry: PageGeometry;
  fontSize: number;
  designSettings?: ProfessionalDesignSettings;
  rulesConfig?: TypesettingRulesConfig;
}

interface Item {
  /** 'full': one full-width column, flowing line by line (front matter) */
  kind: 'span' | 'col' | 'full';
  lines: TypesetLine[];
  /** starts on a new page (front matter: הקדמה / הסכמות, and what follows it) */
  newPage?: boolean;
  /** one הסכמה: fits on ONE page (set smaller when it is longer) */
  fitOnePage?: boolean;
  units?: ContentUnit[];
}

/**
 * Front matter (the user): the הקדמה and the הסכמות each start on their
 * own page, the head reads "הקדמה" / "הסכמות" (never a parsha), and the
 * book proper starts on a new page after them.
 */
export const FRONT_MATTER_RE = /^(?:(הקדמה|הקדמת|הקדמות|פתח דבר|הסכמה|הסכמת|הסכמות|מכתב ברכה|מכתבי ברכה)(\s|$)|שער$)/;

const lineH = (l: TypesetLine, i: number, lines: TypesetLine[]): number => {
  const base = l.leadingPt && l.leadingPt > 0 ? l.leadingPt : l.height;
  const first = i === 0 || lines[i - 1].unitId !== l.unitId;
  const last = i === lines.length - 1 || lines[i + 1].unitId !== l.unitId;
  return base + (first ? l.spaceBeforePt ?? 0 : 0) + (last ? l.spaceAfterPt ?? 0 : 0);
};

/** v0.10.59 — the space before a paragraph's first line: it sits ABOVE the
 *  line (it was added after it, so a heading's "space before" showed up
 *  below the heading and a paragraph's between its first two lines). */
const spaceAbove = (l: TypesetLine, i: number, lines: TypesetLine[]): number =>
  i === 0 || lines[i - 1].unitId !== l.unitId ? l.spaceBeforePt ?? 0 : 0;

export function paginateProseColumns(input: ProseColumnsInput): BookTypesetDocument {
  const { geometry, designSettings, rulesConfig } = input;
  const contentW = geometry.pageWidth - geometry.marginInside - geometry.marginOutside;
  const contentH = geometry.pageHeight - geometry.marginTop - geometry.marginBottom;
  const gap = designSettings?.columns?.columnGapPt ?? 16;
  const colW = (contentW - gap) / 2;
  const spanGap = 4;
  const baselineLock = (designSettings?.columns as { baselineLock?: boolean } | undefined)?.baselineLock !== false;
  /** the run's body leading: the most common line leading among its text lines */
  const bodyLeading = (ls: TypesetLine[]): number => {
    const count = new Map<number, number>();
    for (const l of ls) {
      if (isHeadLine(l)) continue;
      const b = Math.round((l.leadingPt && l.leadingPt > 0 ? l.leadingPt : l.height) * 100) / 100;
      if (b > 0) count.set(b, (count.get(b) ?? 0) + 1);
    }
    let best = 0, n = 0;
    for (const [b, c] of count) if (c > n) { best = b; n = c; }
    return best;
  };

  const engine = new TypesetterEngine(input.fontSize, rulesConfig, designSettings);
  const fnEngine = new TypesetterEngine(designSettings?.footnotes?.fontSizePt ?? 9.5, rulesConfig, designSettings);
  const fnLeading = designSettings?.footnotes?.leadingPt ?? 13;

  // Footnotes by their anchor unit.
  // v0.10.69 — a note with no anchor mark belongs to the paragraph just
  // before it (as the one-column pager places it). Before, such a note
  // was dropped: 126 words of a mussar sample never reached a page.
  // v0.10.91 (the user's print-PDF export was refused: a note set a page
  // before its mark) — each note goes on the page of the line that holds
  // its mark; a note with no mark in the text goes with its paragraph's
  // first line, as before
  const noteLinesById = new Map<string, TypesetLine[]>();
  const notesOfAnchor = new Map<string, string[]>();
  let lastTextId: string | undefined;
  const textIds = new Set(input.units.filter(u => u.role !== 'footnote').map(u => u.id));
  for (const u of [...input.units].sort((a, b) => a.order - b.order)) {
    if (u.role !== 'footnote') {
      if (u.rawText?.trim()) lastTextId = u.id;
      continue;
    }
    // v0.10.89 — an anchor paragraph that is no longer in the book (joined
    // into the one before it, or deleted): the note goes with the text just
    // before it, as a note with no anchor does (it used to be lost)
    const known = (id?: string) => (id && textIds.has(id) ? id : undefined);
    const anchor = known(u.footnoteAnchorUnitId) ?? known(u.parentId) ?? lastTextId;
    if (!anchor) continue;
    // a one-line note is set flush, never stretched across the page
    const probe = fnEngine.typesetContentUnit(u, contentW, fnLeading, false);
    const ls = probe.length > 1 ? fnEngine.typesetContentUnit(u, contentW, fnLeading, true) : probe;
    noteLinesById.set(u.id, ls);
    notesOfAnchor.set(anchor, [...(notesOfAnchor.get(anchor) ?? []), u.id]);
  }
  const fnHeight = (ls: TypesetLine[]) => ls.reduce((s, l) => s + (l.leadingPt || fnLeading), 0);
  // v0.10.94 (the user's note: "continuous footnotes — the option is there
  // but it does nothing") — the notes' layout from Book settings › Notes:
  // one column (as before), two columns, or one run-on paragraph per page
  const notesLayout = notesLayoutOf(designSettings);
  /** the height a note takes on the page in this layout */
  const halfLinesById = new Map<string, number>();
  const noteH = (id: string): number => {
    const ls = noteLinesById.get(id) ?? [];
    if (notesLayout === 'column') return fnHeight(ls);
    if (notesLayout === 'two') {
      // set once at half width: the pair of columns holds half its lines
      let n = halfLinesById.get(id);
      if (n === undefined) {
        const text = ls.map(l => l.words.filter(w => !w.isSpace).map(w => w.text).join(' ')).join(' ');
        n = fnEngine.typesetContentUnit({ id: `fn-half-${id}`, role: 'footnote', rawText: text, styleName: 'footnote', order: 0, hierarchyLevel: 4 } as ContentUnit, contentW / 2 - 6, fnLeading, false).length || ls.length;
        halfLinesById.set(id, n);
      }
      return (n * fnLeading) / 2;
    }
    // the note's natural length (justified lines are stretched to the full
    // width: their words and plain spaces are counted instead)
    const fnSize = designSettings?.footnotes?.fontSizePt ?? 9.5;
    const w = ls.reduce((s, l) => s + l.words.reduce((a, wd) => a + (wd.isSpace ? fnSize * 0.28 : wd.width ?? 0), 0), 0) + fnSize;
    // run-on: the note's share of the page-wide paragraph; two columns:
    // its share of a half-width column, the column pair stacked side by side
    // (in two columns each note is its own paragraph: its last line is half empty on average)
    return notesLayout === 'runon' ? (w / contentW) * fnLeading : (w / (contentW / 2 - 6) + 1) * fnLeading / 2;
  };

  // Two-column Chassidic sefer (the user's Kedushat Levi prints): section
  // and parsha headings sit INSIDE their column, centred, and the text
  // flows on in the same column; only the book title spans the page.
  const headingsInColumn = (designSettings?.columns as { headingsInColumn?: boolean } | undefined)?.headingsInColumn === true;
  // v0.10.89 (the user's notes on 0.10.85) — the strict setting: never a
  // paragraph's first line alone at a column foot nor its last line alone
  // at a column head, even when it costs the columns a level foot (the
  // shorter column's line gaps then open a fraction of a point each)
  const strictWidows = (designSettings?.pageElements as { strictWidowsOrphans?: boolean } | undefined)?.strictWidowsOrphans === true;
  const plain = (t: string) => t.replace(/[֑-ׇ]/g, '').replace(/\s+/g, ' ').trim();
  // Items: spanning blocks and column runs, in reading order.
  const items: Item[] = [];
  const chapterOfUnit = new Map<string, string>();
  let chapter = '';
  let prevHeadingText = '';
  let inFrontMatter = false;
  let frontKind: 'haskamot' | 'hakdama' | 'shaar' | '' = '';
  let prevUnit: ContentUnit | null = null;
  // units before the book proper (title, שער, הסכמות, הקדמה): their pages
  // carry no page number; numbering starts with the book (the user)
  const frontUnitIds = new Set<string>();
  let bookStarted = false;
  let sawFront = false;
  for (const u of input.units) {
    if (u.role === 'footnote' || !u.rawText?.trim()) continue;
    const isHead = u.role === 'heading' || u.role === 'chapter' || u.role === 'subtitle' || u.role === 'main_title';
    // the same heading twice in a row (Word: "Heading 2 בראשית" then
    // "Heading 3 בראשית") is printed once
    if (isHead && plain(u.rawText) === prevHeadingText) continue;
    prevHeadingText = isHead ? plain(u.rawText) : '';
    // front matter: a הקדמה / הסכמות heading opens it; the next other
    // heading closes it (the book proper)
    const isFront = isHead && FRONT_MATTER_RE.test(plain(u.rawText));
    const wasFront = inFrontMatter;
    if (isHead) inFrontMatter = isFront || (inFrontMatter && u.role !== 'heading' && u.role !== 'chapter');
    // (the reprinted שער goes on with the title block above it; the
    // הסכמות and the הקדמה, and the book after them, start new pages)
    // v0.10.85 (the user's document) — or the paragraph's style starts on a new page (e.g. every chapter)
    const styleBreak = !!input.designSettings && DesignSettingsEngine.resolveStyle(input.designSettings, { role: u.role, unitId: u.id }).paragraph.startOnNewPage === true;
    const breakHere = ((isHead && ((isFront && plain(u.rawText) !== 'שער') || (wasFront && !inFrontMatter))) || styleBreak) && items.length > 0;
    // The הקדמה and the הסכמות are set in ONE full-width column on pages of
    // their own, under a large centred title (the user's Kedushat Levi
    // prints), even in a two-column sefer.
    const full = headingsInColumn && inFrontMatter;
    if (isFront) {
      sawFront = true;
      const t0 = plain(u.rawText);
      frontKind = t0.startsWith('הסכמ') ? 'haskamot' : t0 === 'שער' ? 'shaar' : 'hakdama';
    }
    if (wasFront && !inFrontMatter && isHead) bookStarted = true;
    if (!bookStarted) frontUnitIds.add(u.id);
    // each הסכמה on a page of its own: a paragraph opening "הסכמת …" starts
    // the next one (the general title line stays with the first)
    const isHaskamaStart =
      full && frontKind === 'haskamot' && u.role === 'main_source' && /^הסכמת/.test(plain(u.rawText)) &&
      !!prevUnit && !(prevUnit.role === 'heading' || /^הסכמת/.test(plain(prevUnit.rawText)));
    prevUnit = u;
    const spanning = !full && SPANNING_ROLES.has(u.role) && !(headingsInColumn && (u.role === 'heading' || u.role === 'subtitle'));
    if (u.role === 'chapter') chapter = u.rawText.replace(/[֑-ׇ]/g, '').trim();
    // the running head follows the parsha / Yom Tov — the most recent
    // heading (Heading 2 = the sefer, Heading 3 = the parsha: the parsha
    // wins as soon as it comes)
    if (headingsInColumn && u.role === 'heading' && (u.hierarchyLevel ?? 2) <= 3) chapter = plain(u.rawText);
    if (isFront) chapter = plain(u.rawText).startsWith('הסכמ') ? 'הסכמות' : plain(u.rawText) === 'שער' ? '' : 'הקדמה';
    chapterOfUnit.set(u.id, chapter);
    const lines = engine.typesetContentUnit(u, spanning || full ? contentW : colW, undefined, !spanning);
    if (!lines.length) continue;
    if (spanning || (headingsInColumn && isHead)) {
      for (const l of lines) {
        l.alignment = 'center';
        l.paragraphAlignment = 'center';
        l.isJustified = false;
      }
    }
    if (full && isFront) {
      // the section title, large (the print: "הסכמות" across the page head)
      for (const l of lines) {
        l.fontSizePt = (l.fontSizePt ?? input.fontSize) * 1.5;
        l.words = l.words.map(w => ({ ...w, fontSizePt: (w.fontSizePt ?? input.fontSize) * 1.5, width: w.width * 1.5 }));
        l.width *= 1.5;
        l.height *= 1.5;
        l.ascent *= 1.5;
        l.descent *= 1.5;
        if (l.leadingPt) l.leadingPt *= 1.5;
      }
    }
    const kind: Item['kind'] = full ? 'full' : spanning ? 'span' : 'col';
    const last = items[items.length - 1];
    if (breakHere || isHaskamaStart) items.push({ kind, lines, newPage: true, fitOnePage: full && (frontKind === 'haskamot'), units: [u] });
    else if (last && last.kind === kind && kind !== 'span') {
      last.lines.push(...lines);
      last.units?.push(u);
    }
    else if (last && last.kind === 'span' && kind === 'span') last.lines.push(...lines);
    else items.push({ kind, lines });
  }
  // v0.10.89 (the user's Kedushat Levi) — a section heading imported from
  // Word as a plain paragraph ("זכירת המן": one short centred line) keeps
  // with the text after it, as a heading does; it was left alone at a
  // column's foot with its section beginning on the next page.
  const linesOfUnit = new Map<string, number>();
  for (const it of items) for (const l of it.lines) if (l.unitId) linesOfUnit.set(l.unitId, (linesOfUnit.get(l.unitId) ?? 0) + 1);
  const headish = (l: TypesetLine | undefined): boolean => {
    if (!l) return false;
    if (isHeadLine(l)) return true;
    if (!l.unitId || linesOfUnit.get(l.unitId) !== 1) return false;
    const centred = l.paragraphAlignment === 'center' || l.alignment === 'center';
    return centred && l.words.filter(w => !w.isSpace && w.text.trim()).length <= 8;
  };
  // the notes whose mark stands in the text (they go with that line)
  const markedNotes = new Set<string>();
  for (const it of items) for (const l of it.lines) for (const w of l.words) if (w.footnoteUnitId && noteLinesById.has(w.footnoteUnitId)) markedNotes.add(w.footnoteUnitId);
  /** the notes a body line brings: the marks in it, and (on its paragraph's
   *  first line) the paragraph's notes that have no mark */
  const notesOnLine = (l: TypesetLine, starts: boolean): string[] => {
    const ids: string[] = [];
    if (starts && l.unitId) for (const id of notesOfAnchor.get(l.unitId) ?? []) if (!markedNotes.has(id)) ids.push(id);
    for (const w of l.words) if (w.footnoteUnitId && noteLinesById.has(w.footnoteUnitId) && !ids.includes(w.footnoteUnitId)) ids.push(w.footnoteUnitId);
    return ids;
  };

  if (!sawFront || !bookStarted) frontUnitIds.clear();

  // One הסכמה = one page: one that is longer than the page is set smaller
  // (down to 60%) until it fits.
  const fullLines = (us: ContentUnit[], f: number): TypesetLine[] => {
    let ds = designSettings;
    if (ds && f !== 1) {
      for (const role of ['main_source', 'heading', 'chapter'] as const) {
        const st = DesignSettingsEngine.resolveStyle(ds, { role });
        ds = DesignSettingsEngine.updateRoleCharacterStyle(ds, role, { fontSizePt: Math.round(st.character.fontSizePt * f * 100) / 100 }, 'ai');
        ds = DesignSettingsEngine.updateRoleParagraphStyle(ds, role, {
          ...(st.paragraph.leadingPt ? { leadingPt: Math.round(st.paragraph.leadingPt * f * 100) / 100 } : {}),
          spaceAfterPt: Math.round((st.paragraph.spaceAfterPt || 0) * f * 100) / 100,
          spaceBeforePt: Math.round((st.paragraph.spaceBeforePt || 0) * f * 100) / 100,
        }, 'ai');
      }
    }
    const eng = new TypesetterEngine(input.fontSize * f, rulesConfig, ds);
    const out: TypesetLine[] = [];
    for (const u of us) {
      const ls = eng.typesetContentUnit(u, contentW, undefined, true);
      const head = u.role === 'heading' || u.role === 'chapter';
      for (const l of ls) {
        if (head) {
          l.alignment = 'center';
          l.paragraphAlignment = 'center';
          l.isJustified = false;
        }
        if (head && FRONT_MATTER_RE.test(plain(u.rawText))) {
          l.fontSizePt = (l.fontSizePt ?? input.fontSize) * 1.5;
          l.words = l.words.map(w => ({ ...w, fontSizePt: (w.fontSizePt ?? input.fontSize) * 1.5, width: w.width * 1.5 }));
          l.width *= 1.5;
          l.height *= 1.5;
          l.ascent *= 1.5;
          l.descent *= 1.5;
          if (l.leadingPt) l.leadingPt *= 1.5;
        }
      }
      out.push(...ls);
    }
    return out;
  };
  const totalH = (ls: TypesetLine[]) => ls.reduce((a, l, i) => a + lineH(l, i, ls), 0);
  for (const it of items) {
    if (!it.fitOnePage || !it.units?.length || totalH(it.lines) <= contentH - 2) continue;
    let lo = 0.6, hi = 1, best = fullLines(it.units, 0.6);
    for (let k = 0; k < 6; k++) {
      const mid = (lo + hi) / 2;
      const ls = fullLines(it.units, mid);
      if (totalH(ls) <= contentH - 2) { best = ls; lo = mid; } else hi = mid;
    }
    it.lines = best;
  }

  const pages: PageTypesetResult[] = [];
  const knee: DynamicKneeContour = {
    pageContentWidth: contentW,
    pageContentHeight: contentH,
    topY: 0,
    kneeJunctionY: contentH,
    bottomY: contentH,
    upperSourceWidth: colW,
    lowerSourceWidth: colW,
    innerXOffset: 0,
    isLeftStepped: false,
    rightCommentaryWidth: colW,
    leftCommentaryWidth: colW,
    gutterWidth: gap,
  };

  const place = (l: TypesetLine, x0: number, x1: number, y: number): TypesetLine => {
    const out: TypesetLine = { ...l, words: l.words.map(w => ({ ...w })) };
    out.xLeft = x0;
    out.xRight = x1;
    out.yBaseline = y + (l.ascent || (l.fontSizePt ?? input.fontSize) * 0.8);
    out.yTop = y;
    out.yBottom = out.yBaseline + (l.descent || (l.fontSizePt ?? input.fontSize) * 0.25);
    return out;
  };

  let itemIdx = 0;
  let lineIdx = 0; // inside items[itemIdx]
  let guard = 0;
  // v0.10.59 (client item 41) — continued footnotes: a note longer than
  // the room left for notes on its page goes on at the foot of the next
  // page(s). Notes take at most FN_CAP of the page while body text
  // remains, so the body always moves on.
  const FN_CAP = contentH * notesMaxShare(designSettings, 0.55);
  let carry: TypesetLine[] = [];
  /** globally: does item line `gi` start its paragraph? (a paragraph that
   *  goes on from the previous page does NOT start again — its footnote
   *  was placed there already) */
  const evenTried = new Set<string>();
  const unitById = new Map(input.units.map(u => [u.id, u] as const));
  const startsUnit = (it: Item, gi: number) => gi === 0 || it.lines[gi - 1].unitId !== it.lines[gi].unitId;
  const fnDone = new Set<string>();
  const newPageRun = (bodyLeft: boolean) => {
    const fnLines: TypesetLine[] = [];
    let fnH = 0;
    const cap = bodyLeft ? FN_CAP : contentH;
    let n = 0;
    while (n < carry.length && fnH + (carry[n].leadingPt || fnLeading) <= cap + 0.01) {
      fnH += carry[n].leadingPt || fnLeading;
      n++;
    }
    if (n === 0 && carry.length) { fnH += carry[0].leadingPt || fnLeading; n = 1; }
    fnLines.push(...carry.slice(0, n));
    carry = carry.slice(n);
    return { fnLines, fnH };
  };
  /**
   * The page's notes at its foot, in the chosen layout. Run-on: the notes
   * are set again as one paragraph (each note's words keep their note, so
   * the export check still finds every note on its page). Two columns: the
   * lines are set at half width and split evenly between the columns.
   */
  const placeNotes = (lines: TypesetLine[], minTop: number, pageNo: number): TypesetLine[] => {
    if (!lines.length) return [];
    let set: TypesetLine[] = lines;
    let x0 = 0;
    let w0 = contentW;
    if (notesLayout === 'runon') set = runOnNotes(lines, contentW, pageNo);
    else if (notesLayout === 'two') {
      const colW = contentW / 2 - 6;
      const half = runOnNotes(lines, colW, pageNo, false);
      const total = half.reduce((s, l) => s + (l.leadingPt || fnLeading), 0);
      let h = 0;
      let k = 0;
      while (k < half.length && h + (half[k].leadingPt || fnLeading) <= total / 2 + 0.5) { h += half[k].leadingPt || fnLeading; k++; }
      if (k === 0) k = Math.min(1, half.length);
      const right = half.slice(0, k);
      const left = half.slice(k);
      const colH = Math.max(right.reduce((s, l) => s + (l.leadingPt || fnLeading), 0), left.reduce((s, l) => s + (l.leadingPt || fnLeading), 0));
      const top = Math.max(minTop, contentH - colH);
      const out: TypesetLine[] = [];
      let fy = top;
      for (const l of right) { out.push(place(l, contentW - colW, contentW, fy)); fy += l.leadingPt || fnLeading; }
      fy = top;
      for (const l of left) { out.push(place(l, 0, colW, fy)); fy += l.leadingPt || fnLeading; }
      return out;
    }
    const h = set.reduce((s, l) => s + (l.leadingPt || fnLeading), 0);
    let fy = Math.max(minTop, contentH - h);
    return set.map(l => {
      const out = place(l, x0, x0 + w0, fy);
      fy += l.leadingPt || fnLeading;
      return out;
    });
  };
  /**
   * The notes' lines as running text: each note one after the other in one
   * paragraph (run-on), or each note its own paragraph at a new width (two
   * columns: `joined` false).
   */
  const runOnNotes = (lines: TypesetLine[], width: number, pageNo: number, joined = true): TypesetLine[] => {
    // the notes in order, each with its words (a note carried from the page
    // before is one more piece)
    const pieces: Array<{ id: string; text: string }> = [];
    for (const l of lines) {
      const id = l.unitId ?? '';
      const text = l.words.filter(w => !w.isSpace).map(w => w.text).join(' ');
      const last = pieces[pieces.length - 1];
      if (last && last.id === id) last.text += ' ' + text;
      else pieces.push({ id, text });
    }
    const groups = joined ? [pieces] : pieces.map(p => [p]);
    const out: TypesetLine[] = [];
    groups.forEach((g, gi) => {
      const text = g.map(p => p.text).join('\u2003');
      const u = { id: `fn-runon-${pageNo}-${gi}-${g[0].id}`, role: 'footnote', rawText: text, styleName: 'footnote', order: 0, hierarchyLevel: 4 } as ContentUnit;
      const probe = fnEngine.typesetContentUnit(u, width, fnLeading, false);
      const ls = (probe.length > 1 ? fnEngine.typesetContentUnit(u, width, fnLeading, true) : probe).map(l => ({ ...l, words: l.words.map(w => ({ ...w })) }));
      // each line belongs to the note its first word is from; the other
      // notes on the line are listed too
      const bounds: Array<{ id: string; end: number }> = [];
      let n = 0;
      for (const p of g) { n += p.text.split(/\s+/).filter(Boolean).length; bounds.push({ id: p.id, end: n }); }
      let wi = 0;
      for (const l of ls) {
        const ids: string[] = [];
        for (const w of l.words) {
          if (w.isSpace) continue;
          const b = bounds.find(x => wi < x.end) ?? bounds[bounds.length - 1];
          if (!ids.includes(b.id)) ids.push(b.id);
          w.unitId = b.id;
          wi++;
        }
        l.unitId = ids[0] ?? g[0].id;
        if (ids.length > 1) l.alsoNoteIds = ids.slice(1);
        out.push(l);
      }
    });
    return out;
  };
  while ((itemIdx < items.length || carry.length > 0) && guard++ < 5000) {
    const placed: TypesetLine[] = [];
    const start = newPageRun(itemIdx < items.length);
    const fnLines: TypesetLine[] = start.fnLines;
    let y = 0;
    let fnH = start.fnH;
    let pageChapter: string | undefined;
    // (run-on and two-column notes are measured by share: one line more is
    // kept for the last line's rounding)
    const avail = () => contentH - (fnH > 0 ? fnH + 10 + (notesLayout === 'column' ? 0 : fnLeading) : 0);
    /** the height a note will take on THIS page (the rest is carried) */
    const fnRoom = () => (carry.length ? 0 : Math.max(0, FN_CAP - fnH));
    /** the height the notes a line brings will take on this page */
    const takeNotes = (l: TypesetLine, starts: boolean, seen: Set<string>): number => {
      let h = 0;
      for (const id of notesOnLine(l, starts)) {
        if (fnDone.has(id) || seen.has(id)) continue;
        seen.add(id);
        h += noteH(id);
      }
      return h;
    };
    const commitNotes = (l: TypesetLine, starts: boolean) => {
      for (const id of notesOnLine(l, starts)) commitNote(id);
    };
    const commitNote = (noteId: string) => {
      if (fnDone.has(noteId)) return;
      fnDone.add(noteId);
      const ls = noteLinesById.get(noteId);
      if (!ls?.length) return;
      if (notesLayout !== 'column' && noteH(noteId) <= fnRoom() + 0.01) {
        // the whole note joins this page's paragraph / columns
        fnLines.push(...ls);
        fnH += noteH(noteId);
        return;
      }
      const room = fnRoom();
      let h = 0;
      let n = 0;
      while (n < ls.length && h + (ls[n].leadingPt || fnLeading) <= room + 0.01) {
        h += ls[n].leadingPt || fnLeading;
        n++;
      }
      fnLines.push(...ls.slice(0, n));
      fnH += h;
      if (n < ls.length) carry.push(...ls.slice(n));
    };
    if (itemIdx >= items.length) {
      // only continued notes are left: a page of them
      const fnPlaced = placeNotes(fnLines, 0, pages.length);
      fnPlaced.forEach((l, i) => (l.lineIndex = i));
      const p = pages.length;
      pages.push({
        pageIndex: p, pageNumber: p + 1, pageNumberHebrew: '', headerTitle: input.title, layoutType: 'two_column',
        geometry: { ...geometry }, sourceLines: [], rashiLines: [], tosafotLines: [], footnoteLines: fnPlaced, knee, designSettings,
        runningChapter: pages[p - 1]?.runningChapter ?? '', isFrontMatter: false,
        continuedUnitIdsToNextPage: [...new Set(carry.map(l => l.unitId).filter((x): x is string => !!x))],
      } as PageTypesetResult);
      continue;
    }

    let pageFull = false;
    while (!pageFull && itemIdx < items.length) {
      const item = items[itemIdx];
      if (item.newPage && lineIdx === 0 && placed.length > 0) {
        pageFull = true;
        break;
      }
      if (item.kind === 'full') {
        // one full-width column, line by line; a heading never ends a page
        const rest = item.lines.slice(lineIdx);
        let k = 0;
        while (k < rest.length) {
          const h = lineH(rest[k], k, rest);
          const nextH = k + 1 < rest.length ? lineH(rest[k + 1], k + 1, rest) : 0;
          if (y + h > avail() + 0.01) break;
          if (headish(rest[k]) && k + 1 < rest.length && y + h + nextH > avail() + 0.01 && placed.length > 0) break;
          if (pageChapter === undefined) pageChapter = chapterOfUnit.get(rest[k].unitId);
          commitNotes(rest[k], startsUnit(item, lineIdx + k));
          placed.push(place(rest[k], 0, contentW, y));
          y += h;
          k++;
        }
        if (k === 0 && placed.length === 0) {
          // a single line taller than the page: place it anyway
          placed.push(place(rest[0], 0, contentW, y));
          y += lineH(rest[0], 0, rest);
          k = 1;
        }
        lineIdx += k;
        if (lineIdx >= item.lines.length) {
          itemIdx++;
          lineIdx = 0;
        } else {
          pageFull = true;
        }
        continue;
      }
      // v0.10.66 — a page needs only the lines that can reach it: look
      // at a window a little over two full columns (it was the whole rest
      // of the book on every page — most of a large book's layout time).
      // Past the window the rest cannot fit in two balanced columns, so
      // every decision below comes out the same.
      let rest = item.lines.slice(lineIdx);
      if (item.kind !== 'span' && rest.length > 64) {
        let w = 64;
        for (;;) {
          const win = item.lines.slice(lineIdx, lineIdx + w);
          if (lineIdx + w >= item.lines.length) break;
          let sum = 0;
          let maxH = 0;
          for (let i = 0; i < win.length; i++) {
            const h = lineH(win[i], i, win);
            sum += h;
            if (h > maxH) maxH = h;
          }
          if (sum > 2 * contentH + 4 * maxH + 1) {
            rest = win;
            break;
          }
          w *= 2;
        }
      }
      if (item.kind === 'span') {
        const H = rest.reduce((s, l, i) => s + lineH(l, i, rest), 0) + spanGap;
        // keep with next: two lines of the following run must fit too
        const next = items[itemIdx + 1];
        const nextH = next ? next.lines.slice(0, 2).reduce((s, l, i, a) => s + lineH(l, i, a), 0) : 0;
        if (y > 0 && y + H + nextH > avail()) {
          pageFull = true;
          break;
        }
        rest.forEach((l, i) => {
          placed.push(place(l, 0, contentW, y + spaceAbove(l, i, rest)));
          y += lineH(l, i, rest);
          if (pageChapter === undefined && l.role === 'chapter') pageChapter = chapterOfUnit.get(l.unitId);
        });
        y += spanGap;
        itemIdx++;
        lineIdx = 0;
        continue;
      }

      // Column run.
      // v0.10.59 (client item 26) — baseline lock: every line's height in
      // the run is rounded to the body leading (never below its own line),
      // and the space above a paragraph to whole lines, so the right and
      // left columns share one baseline grid.
      const lead = baselineLock ? bodyLeading(rest) : 0;
      const hs = rest.map((l, i) => {
        const h = lineH(l, i, rest);
        if (!lead) return h;
        const base = l.leadingPt && l.leadingPt > 0 ? l.leadingPt : l.height;
        return Math.max(Math.ceil(base / lead - 0.02) * lead, Math.round(h / lead) * lead);
      });
      const above = (l: TypesetLine, i: number) => {
        const sa = spaceAbove(l, i, rest);
        if (!lead || sa <= 0) return sa;
        const base = l.leadingPt && l.leadingPt > 0 ? l.leadingPt : l.height;
        return Math.max(0, Math.min(Math.round(sa / lead) * lead, hs[i] - base));
      };
      const startUnit = (i: number) => startsUnit(item, lineIdx + i);
      // v0.10.89 — a chalon (the window under the opening word) is never
      // split by a column or page break: an indented window line never
      // heads a column. (A paragraph whose every line after the first
      // hangs is a hanging-indent style, not a window.)
      const chalonHead = (i: number) => {
        const l = rest[i];
        if (!l || i <= 0 || i >= rest.length || startUnit(i) || !((l.hangingIndentPt ?? 0) > 0)) return false;
        const abs = lineIdx + i;
        let j = abs;
        while (j > 0 && item.lines[j - 1].unitId === l.unitId) j--;
        let e = abs;
        while (e + 1 < item.lines.length && item.lines[e + 1].unitId === l.unitId) e++;
        const cont = item.lines.slice(j + 1, e + 1);
        return !(cont.length >= 4 && cont.every(x => (x.hangingIndentPt ?? 0) > 0));
      };
      const trailing = (i: number) => {
        const l = rest[i];
        const base = l.leadingPt && l.leadingPt > 0 ? l.leadingPt : l.height;
        return Math.max(0, hs[i] - above(l, i) - base);
      };
      // Footnotes of every paragraph that STARTS in the run so far.
      // (running sums: the column planner asks this for every line)
      const fnSums: number[] = [0];
      const fnSeen = new Set<string>();
      const fnFor = (k: number) => {
        while (fnSums.length <= k) {
          const i = fnSums.length - 1;
          let s = fnSums[i];
          if (i < rest.length) {
            // v0.10.89 (the user's Kedushat Levi, ספר הזכירות) — the notes of
            // ALL the paragraphs that start on the page share one cap: what
            // does not fit goes on at the next page's foot. (Each paragraph
            // was counted up to the cap by itself, so a second paragraph
            // with many notes "needed" more than the page and the left
            // column stayed empty.)
            // v0.10.91 — each note with the line that holds its mark
            s = Math.min(s + takeNotes(rest[i], startUnit(i), fnSeen), fnRoom());
          }
          fnSums.push(s);
        }
        return fnSums[k];
      };
      const roomFor = (k: number) => contentH - y - (fnH + fnFor(k) > 0 ? fnH + fnFor(k) + 10 : 0);
      const roomForPage = roomFor;
      const total = hs.reduce((a, b) => a + b, 0);

      // Does the whole rest fit in two balanced columns?
      let split = -1;
      let colHeight = 0;
      if (total / 2 <= roomFor(rest.length) + 0.01) {
        let acc = 0;
        let best = { k: rest.length, h: total };
        for (let k = 0; k <= rest.length; k++) {
          const h = Math.max(acc, total - acc);
          if (h < best.h - 0.01) best = { k, h };
          if (k < rest.length) acc += hs[k];
        }
        // widow / orphan: nudge the split by one line when it helps
        const bad = (k: number) =>
          (k > 0 && k < rest.length && headish(rest[k - 1])) || // heading at col foot
          (k > 0 && k < rest.length && startUnit(k - 1) && !startUnit(k)) || // orphan at col foot
          (k < rest.length && k > 0 && !startUnit(k) && (k + 1 === rest.length || startUnit(k + 1))) || // widow at col head
          chalonHead(k); // a chalon split by the column break
        let k = best.k;
        // a heading never ends a column; a lone first / last line moves
        // only when the columns still end level (v0.10.77) — unless the
        // strict setting is on, or the break would split a chalon
        const headAtFoot = (k0: number) => (k0 > 0 && k0 < rest.length && headish(rest[k0 - 1])) || strictWidows || chalonHead(k0);
        if (bad(k)) {
          for (const d of [1, -1, 2, -2]) {
            const kk = k + d;
            if (kk <= 0 || kk >= rest.length || bad(kk)) continue;
            const a = hs.slice(0, kk).reduce((x, y2) => x + y2, 0);
            const h = Math.max(a, total - a);
            if (!headAtFoot(k) && h > best.h + 0.5) continue;
            if (h <= roomFor(rest.length) + 0.01) { k = kk; break; }
          }
        }
        const right = hs.slice(0, k).reduce((a, b) => a + b, 0);
        if (Math.max(right, total - right) <= roomFor(rest.length) + 0.01) {
          split = k;
          colHeight = Math.max(right, total - right);
        }
      }

      // v0.10.77 — a run that ends on this page splits into two equal
      // columns: when its lines cannot be halved, one paragraph of it is
      // set a line longer (a little narrower) or shorter (a touch wider)
      if (split >= 0) {
        const rH = hs.slice(0, split).reduce((a, b) => a + b, 0);
        const runKey = `${itemIdx}|${lineIdx}|${item.lines.length}`;
        if (Math.abs(rH - (total - rH)) > 0.5 && !evenTried.has(runKey)) {
          evenTried.add(runKey);
          const evenSplit = (h: number[]) => {
            const t = h.reduce((a, b) => a + b, 0);
            let acc = 0;
            for (let k = 1; k < h.length; k++) {
              acc += h[k - 1];
              if (Math.abs(acc - (t - acc)) < 0.5) return t / 2 <= roomFor(rest.length) + 0.01;
            }
            return false;
          };
          // paragraphs wholly in the run, from its end back
          const groups: Array<[number, number]> = [];
          for (let i = rest.length - 1; i >= 0 && groups.length < 8; ) {
            let j = i;
            while (j > 0 && rest[j - 1].unitId === rest[i].unitId) j--;
            if (!headish(rest[j])) groups.push([j, i + 1]);
            i = j - 1;
          }
          let done = false;
          for (const want of [-1, 1]) {
            for (const [g0, g1] of groups) {
              const n = g1 - g0;
              if (want < 0 && n < 2) continue;
              const mid = g0 + Math.floor(n / 2);
              const h2 = want > 0 ? [...hs.slice(0, mid), hs[mid], ...hs.slice(mid)] : [...hs.slice(0, mid), ...hs.slice(mid + 1)];
              if (!evenSplit(h2)) continue;
              const u = unitById.get(rest[g0].unitId);
              if (!u) continue;
              // a whole paragraph is set again as itself; one carried over
              // from the page before, only its part on this page
              const whole = startUnit(g0);
              const tailWords = whole ? [] : wordsOfLines(rest.slice(g0, g1));
              const setAt = (w: number) => whole
                ? engine.typesetContentUnit(u, w, undefined, true)
                : engine.typesetShapedWords(tailWords, w, u.role, u.id, undefined, true);
              const re = paragraphInLines(n, n + want, colW, setAt);
              if (!re) continue;
              // the carried part must not take a first-line indent
              if (!whole && (re[0].firstLineIndentPt ?? 0) !== (rest[g0].firstLineIndentPt ?? 0)) continue;
              item.lines.splice(lineIdx + g0, n, ...re);
              done = true;
              break;
            }
            if (done) break;
          }
          if (done) continue;
        }
      }

      let takeRight: number;
      let takeTotal: number;
      if (split >= 0) {
        takeRight = split;
        takeTotal = rest.length;
      } else {
        // Fill right column then left column to the foot of the page.
        const fill = (from: number, maxLimitFor: (nextK: number) => number) => {
          let h = 0;
          let k = from;
          while (k < rest.length) {
            const nextBottom = h + hs[k];
            const ascDesc = (rest[k].ascent || (rest[k].fontSizePt ?? input.fontSize) * 0.8) + (rest[k].descent || (rest[k].fontSizePt ?? input.fontSize) * 0.25);
            const effBottom = Math.max(nextBottom, h + ascDesc);
            if (effBottom > maxLimitFor(k + 1) + 0.01) break;
            h = nextBottom;
            k++;
          }
          return k;
        };
        const sumUp = (a0: number, b0: number) => { let h = 0; for (let i = a0; i < b0; i++) h += hs[i]; return h; };
        const cols = (nudge: boolean, floor?: number) => {
        // (floor: one height for both columns — the room left when the
        // notes take all they may)
        const roomFor = (k: number) => (floor !== undefined ? floor : roomForPage(k));
        let kR = fill(0, nk => roomFor(nk));
        // a heading never ends a column: it moves with its text
        while (kR > 1 && kR < rest.length && headish(rest[kR - 1])) kR--;
        // orphan at the right column foot → move it over
        if (nudge && kR > 1 && kR < rest.length && startUnit(kR - 1) && !startUnit(kR)) kR--;
        // widow at the left column head → pull one more line back
        if (nudge && kR > 2 && kR < rest.length && !startUnit(kR) && (kR + 1 === rest.length || startUnit(kR + 1))) kR--;
        // never split a chalon (v0.10.89)
        while (kR > 1 && chalonHead(kR)) kR--;
        const rightSpanH = (upTo: number) => {
          let sum = 0;
          for (let ri = 0; ri < upTo; ri++) sum += hs[ri];
          return sum;
        };
        let rightH = rightSpanH(kR);
        while (kR > 1 && rightH > roomFor(kR) + 0.01) {
          kR--;
          rightH = rightSpanH(kR);
        }
        const leftFill = (kr: number, rh: number) => {
          let k2 = kr;
          let h = 0;
          while (k2 < rest.length) {
            const nextBottom = h + hs[k2];
            const ascDesc = (rest[k2].ascent || (rest[k2].fontSizePt ?? input.fontSize) * 0.8) + (rest[k2].descent || (rest[k2].fontSizePt ?? input.fontSize) * 0.25);
            const effBottom = Math.max(nextBottom, h + ascDesc);
            const rLim = roomFor(k2 + 1);
            if (effBottom > rLim + 0.01 || rh > rLim + 0.01) break;
            h = nextBottom;
            k2++;
          }
          return k2;
        };
        let kL = leftFill(kR, rightH);
        // v0.10.89 (the user's Kedushat Levi, ספר הזכירות) — the notes of
        // the paragraphs that start in the LEFT column raise the foot of
        // both columns; the right column, filled first, was then too tall
        // and the left one stopped after a few lines (half a column empty).
        // Lines move over from the right column until both fit above the
        // notes: the split that sets the most text, with level columns.
        const lineH = lead || 14;
        if (kL < rest.length && sumUp(kR, kL) < rightH - 2 * lineH) {
          let bestR = kR;
          let bestL = kL;
          let bestDiff = rightH - sumUp(kR, kL);
          for (let t = kR - 1; t >= 1 && kR - t <= 80; t--) {
            if (headish(rest[t - 1]) || chalonHead(t)) continue;
            if (nudge && startUnit(t - 1) && !startUnit(t)) continue;
            if (nudge && t > 1 && !startUnit(t) && (t + 1 === rest.length || startUnit(t + 1))) continue;
            const rh = rightSpanH(t);
            if (rh > roomFor(t) + 0.01) continue;
            let l = leftFill(t, rh);
            while (l > t + 1 && l < rest.length && headish(rest[l - 1])) l--;
            const diff = Math.abs(rh - sumUp(t, l));
            // the columns must end level (within a line and a half)
            if (diff <= lineH * 1.5 + 0.01 && (diff < bestDiff - 0.5 || (l > bestL && diff <= bestDiff + 0.5))) {
              bestR = t;
              bestL = l;
              bestDiff = diff;
            }
            // the right column is already shorter than the left one
            if (rh < sumUp(t, l) - lineH * 2) break;
          }
          if (bestR !== kR) {
            kR = bestR;
            rightH = rightSpanH(kR);
            kL = bestL;
          }
        }
        while (kL > kR + 1 && kL < rest.length && headish(rest[kL - 1])) kL--;
        if (nudge && kL > kR + 1 && kL < rest.length && startUnit(kL - 1) && !startUnit(kL)) kL--;
        if (nudge && kL > kR + 2 && kL < rest.length && !startUnit(kL) && (kL + 1 === rest.length || startUnit(kL + 1))) kL--;
        while (kL > kR + 1 && chalonHead(kL)) kL--;
        return { kR, kL };
        };
        // v0.10.77 — both columns of a full page end level ("the 2 columns
        // should finish same height"): when keeping a paragraph's first or
        // last line company leaves one column a line short, the page is
        // filled without that nudge
        const sumH = (a0: number, b0: number) => { let h = 0; for (let i = a0; i < b0; i++) h += hs[i]; return b0 > a0 ? h - trailing(b0 - 1) : h; };
        let { kR, kL } = cols(true);
        if (!strictWidows && kL < rest.length && Math.abs(sumH(0, kR) - sumH(kR, kL)) > 0.5) {
          const plain = cols(false);
          if (Math.abs(sumH(0, plain.kR) - sumH(plain.kR, plain.kL)) < Math.abs(sumH(0, kR) - sumH(kR, kL)) - 0.5) ({ kR, kL } = plain);
        }
        // v0.10.94 (the user's note on 0.10.92: "dead space — every page
        // must be filled, at least 85%") — when the notes of the left
        // column's paragraphs leave it far shorter than the right one, both
        // columns are filled to the room the page keeps when its notes take
        // all they may; what does not fit of the notes goes on overleaf
        if (kL < rest.length && kR > 0) {
          const hR0 = sumH(0, kR);
          const hL0 = sumH(kR, kL);
          if (hL0 < hR0 * 0.75) {
            const floor = roomFor(rest.length);
            const alt = cols(true, floor);
            const hR1 = sumH(0, alt.kR);
            const hL1 = sumH(alt.kR, alt.kL);
            if (alt.kR > 0 && alt.kL >= kL && hR1 + hL1 > hR0 + hL0 + 0.5 && Math.abs(hR1 - hL1) <= Math.max(Math.abs(hR0 - hL0) - 0.5, lead * 1.5)) ({ kR, kL } = alt);
          }
        }
        if (kR === 0 && y > 0) {
          pageFull = true;
          break;
        }
        // a heading (or a one-line centred section title) never ends a
        // column, whichever way the columns were planned (v0.10.89)
        while (kL > kR + 1 && kL < rest.length && headish(rest[kL - 1])) kL--;
        while (kR > 1 && headish(rest[kR - 1])) kR--;
        takeRight = kR;
        takeTotal = Math.max(kL, Math.min(rest.length, 1));
        pageFull = true;
      }

      // v0.10.77 — what is still between the two column feet (a paragraph
      // space the other column does not have) is spread over the shorter
      // column's line gaps, a fraction of a point each, so both end level
      let padR = 0;
      let padL = 0;
      {
        let hR = 0;
        let hL = 0;
        for (let i = 0; i < takeTotal; i++) (i < takeRight ? (hR += hs[i]) : (hL += hs[i]));
        // the foot of a column is where its last line ends, not the space
        // after a paragraph that closes it
        if (takeRight > 0) hR -= trailing(takeRight - 1);
        if (takeTotal > takeRight) hL -= trailing(takeTotal - 1);
        const nR = takeRight;
        const nL = takeTotal - takeRight;
        const diff = hR - hL;
        if (nR > 0 && nL > 0 && Math.abs(diff) > 0.5) {
          const [n, setPad] = diff > 0 ? [nL, (v: number) => (padL = v)] : [nR, (v: number) => (padR = v)];
          const per = Math.abs(diff) / Math.max(1, n - 1);
          if (n >= 4 && per <= 2) setPad(per);
        }
      }
      let yr = y;
      let yl = y;
      for (let i = 0; i < takeTotal; i++) {
        const l = rest[i];
        commitNotes(l, startUnit(i));
        if (pageChapter === undefined) pageChapter = chapterOfUnit.get(l.unitId);
        if (i < takeRight) {
          placed.push(place(l, contentW - colW, contentW, yr + above(l, i)));
          yr += hs[i] + (i < takeRight - 1 ? padR : 0);
        } else {
          placed.push(place(l, 0, colW, yl + above(l, i)));
          yl += hs[i] + (i < takeTotal - 1 ? padL : 0);
        }
      }
      y = split >= 0 ? y + colHeight + spanGap : Math.max(yr, yl);
      lineIdx += takeTotal;
      if (lineIdx >= item.lines.length) {
        itemIdx++;
        lineIdx = 0;
      }
    }

    // Footnotes at the page foot, full width (never overlapping placed body lines).
    const maxPlacedBot = placed.reduce((m, l) => Math.max(m, l.yBottom ?? l.yBaseline + l.descent), 0);
    const fnPlaced = placeNotes(fnLines, maxPlacedBot > 0 ? maxPlacedBot + 8 : 0, pages.length);

    if (!placed.length && !fnPlaced.length) {
      // Safety: never loop on an item that cannot be placed.
      itemIdx++;
      lineIdx = 0;
      continue;
    }
    // Unique line index per page (the preview keys line elements by it).
    placed.forEach((l, i) => (l.lineIndex = i));
    fnPlaced.forEach((l, i) => (l.lineIndex = placed.length + i));
    const p = pages.length;
    pages.push({
      pageIndex: p,
      pageNumber: p + 1,
      pageNumberHebrew: '',
      headerTitle: input.title,
      layoutType: 'two_column',
      geometry: { ...geometry },
      sourceLines: placed,
      rashiLines: [],
      tosafotLines: [],
      footnoteLines: fnPlaced,
      knee,
      designSettings,
      runningChapter: pageChapter ?? '',
      isFrontMatter: frontUnitIds.size > 0 && placed.length > 0 && placed.every(l => frontUnitIds.has(l.unitId)),
      // v0.10.91 — notes that go on (or wholly wait) at the next page's foot:
      // the export check knows they are not lost
      continuedUnitIdsToNextPage: [...new Set(carry.map(l => l.unitId).filter((x): x is string => !!x))],
    } as PageTypesetResult);
  }

  return {
    title: input.title,
    layoutType: 'two_column',
    pages,
    totalPages: pages.length,
    geometry,
    designSettings,
  } as BookTypesetDocument;
}

/**
 * v0.10.34 — where the optional rule between the two columns goes: one
 * vertical run per stretch of column text, broken by anything that spans
 * the centre (a book title, a full-width front-matter page). Content
 * coordinates (pt); the rule is at x = contentWidth / 2.
 */
export function columnRuleSegments(
  lines: ReadonlyArray<{ xLeft?: number; xRight?: number; yBaseline: number; ascent: number; descent: number; text?: string }>,
  contentWidth: number
): Array<{ top: number; bottom: number }> {
  const mid = contentWidth / 2;
  const placed = lines
    .filter(l => l.xLeft !== undefined && l.xRight !== undefined)
    .sort((a, b) => a.yBaseline - b.yBaseline);
  const out: Array<{ top: number; bottom: number }> = [];
  let cur: { top: number; bottom: number; left: boolean; right: boolean } | null = null;
  const close = () => {
    if (cur && cur.left && cur.right) out.push({ top: cur.top, bottom: cur.bottom });
    cur = null;
  };
  for (const l of placed) {
    const top = l.yBaseline - l.ascent;
    const bottom = l.yBaseline + l.descent;
    const crosses = l.xLeft! < mid - 1 && l.xRight! > mid + 1;
    if (crosses) { close(); continue; }
    if (!cur) cur = { top, bottom, left: false, right: false };
    cur.top = Math.min(cur.top, top);
    cur.bottom = Math.max(cur.bottom, bottom);
    if (l.xRight! <= mid + 1) cur.left = true;
    else cur.right = true;
  }
  close();
  return out;
}


/** v0.10.94 — Book settings › Notes › layout: one column, two columns or run-on. */
export function notesLayoutOf(ds: ProfessionalDesignSettings | undefined): 'column' | 'two' | 'runon' {
  const v = String((ds as { bookSpec?: Record<string, unknown> } | undefined)?.bookSpec?.['notes.layout'] ?? '');
  if (/רציפה|run/i.test(v)) return 'runon';
  if (v === '2' || /שני|two/i.test(v)) return 'two';
  return 'column';
}

/** v0.10.94 — Book settings › Notes › the most of the page the notes may take. */
export function notesMaxShare(ds: ProfessionalDesignSettings | undefined, fallback: number): number {
  const v = Number((ds as { bookSpec?: Record<string, unknown> } | undefined)?.bookSpec?.['notes.maxArea']);
  return Number.isFinite(v) && v >= 10 && v <= 90 ? v / 100 : fallback;
}
