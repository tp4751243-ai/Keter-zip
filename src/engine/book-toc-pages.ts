/**
 * v0.10.70 — the book's own table of contents (תוכן העניינים), laid out as
 * pages of the book (the editor, the PDF and print all show them).
 *
 * The user's reference TOC page: the title "תוכן העניינים" centred, the
 * entries in two columns, each with a dotted leader to its page number;
 * the perakim (level 1) and their numbers bold, the entries under them
 * regular and a little indented. The running head is the book's own (the
 * split title, the rule under it).
 *
 * Every line is placed in its own box (xLeft / xRight), the way the side
 * glosses are, so all three renderers draw the page with no TOC code of
 * their own: the title words in the column, a line of dots between the
 * title and the number, the number flush with the column's far edge.
 */
import type { BookLayoutType, BookTypesetDocument, ContentUnit, PageTypesetResult, TypesetLine } from '../types/typesetter';
import type { BookTocSettings, ProfessionalDesignSettings } from '../types/design-settings';
import type { TypesettingRulesConfig } from './typesetting-rules-engine';
import { TypesetterEngine } from './typesetter-core';
import { DesignSettingsEngine } from './design-settings-engine';
import { buildTocFromBook, type TocEntry } from './toc-engine';
import { spreadSideForPageIndex } from './vilna-shas';
import { headBaselineAboveRule, headRuleGapPt, layoutHeaderParts, layoutSplitTitleHeader } from './vilna-header';

export const BOOK_TOC_TITLE = 'תוכן העניינים';

/** The book's TOC settings when it has one, else null. */
export function getBookToc(ds: ProfessionalDesignSettings | undefined): BookTocSettings | null {
  const t = (ds as { bookToc?: BookTocSettings } | undefined)?.bookToc;
  return t && t.enabled ? t : null;
}

export interface BookTocInput {
  title: string;
  designSettings: ProfessionalDesignSettings;
  rulesConfig?: TypesettingRulesConfig;
  layoutType: BookLayoutType;
  /** an empty page of the book (geometry, design) to start each TOC page from */
  blankPage: () => PageTypesetResult;
  /** the body-page index (recto / verso) of the first TOC page */
  firstSideIndex: number;
  /** the folio printed on TOC page i ('' = none) */
  folioFor?: (i: number) => string;
}

/** The TOC entries of the laid-out body (the first page each heading is on). */
export function bookTocEntries(body: PageTypesetResult[], ds: ProfessionalDesignSettings, title: string, units?: ContentUnit[]): TocEntry[] {
  const toc = getBookToc(ds);
  const maxLevel = toc?.maxLevel ?? 2;
  const doc = { pages: body, designSettings: ds, title } as unknown as BookTypesetDocument;
  let entries = buildTocFromBook(doc, body.filter(p => !p.isFrontMatter && !p.bookTocPage), 0, { maxLevel: 4 });
  // the book's own name set as a heading is not an entry
  const plain = (t: string) => t.replace(/[\u0591-\u05C7]/g, '').replace(/\s+/g, ' ').trim();
  entries = entries.filter(e => plain(e.title) !== plain(title));
  // headings of several depths (Word's Heading 1 / 2 / 3): one level each
  if (units?.length) {
    const byId = new Map(units.map(u => [u.id, u]));
    const depths = units.filter(u => u.role === 'heading' && typeof u.hierarchyLevel === 'number').map(u => u.hierarchyLevel!);
    const minDepth = depths.length ? Math.min(...depths) : 0;
    entries = entries.map(e => {
      const u = e.unitId ? byId.get(e.unitId) : undefined;
      return u?.role === 'heading' && typeof u.hierarchyLevel === 'number' ? { ...e, level: e.level + (u.hierarchyLevel - minDepth) } : e;
    });
  }
  // the top level present is level 1 (bold): a sefer by parshiyot has no perakim
  const top = entries.length ? Math.min(...entries.map(e => e.level)) : 1;
  return entries.map(e => ({ ...e, level: e.level - (top - 1) })).filter(e => e.level <= maxLevel);
}

const strip = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Lay out the TOC pages for these entries. Returns [] when there are none. */
export function buildBookTocPages(entries: TocEntry[], input: BookTocInput): PageTypesetResult[] {
  const ds0 = input.designSettings;
  const toc = getBookToc(ds0);
  if (!toc || entries.length === 0) return [];
  const body = ds0.roleStyles?.main_source;
  const bodySize = body?.character?.fontSizePt ?? 14.5;
  const sizeScale = toc.sizeScale && toc.sizeScale > 0.4 && toc.sizeScale < 1.6 ? toc.sizeScale : 0.82;
  const size = Math.round(bodySize * sizeScale * 10) / 10;
  const tocOpts = ds0.tocOptions ?? {};
  const leaderKind = tocOpts.leader ?? 'dots';
  const lead = Math.round(size * 1.42 * 10) / 10;
  // the entries: plain right-aligned paragraphs (no chalon, no opening
  // words, no space between them)
  let ds = DesignSettingsEngine.updateRoleParagraphStyle(ds0, 'main_source', {
    indentMode: 'none',
    openingWordsBold: 0,
    openingWordsScale: 1,
    alignment: 'right',
    lastLineAlignment: 'right',
    spaceBeforePt: 0,
    spaceAfterPt: 0,
    firstLineIndentPt: 0,
  } as never, 'ai');
  ds = DesignSettingsEngine.updateRoleCharacterStyle(ds, 'main_source', { fontSizePt: size }, 'ai');
  const dsBold = DesignSettingsEngine.updateRoleCharacterStyle(ds, 'main_source', { isBold: true, fontWeight: 700 }, 'ai');
  const reg = new TypesetterEngine(size, input.rulesConfig, ds);
  const bold = new TypesetterEngine(size, input.rulesConfig, dsBold);
  const headEngine = new TypesetterEngine(bodySize, input.rulesConfig, ds0);

  const proto = input.blankPage();
  const g = proto.geometry;
  const contentW = g.pageWidth - g.marginInside - g.marginOutside;
  const contentH = g.pageHeight - g.marginTop - g.marginBottom;
  const cols = toc.columns === 1 ? 1 : 2;
  const colGap = Math.max(14, Math.round(size * 1.4));
  const colW = (contentW - colGap * (cols - 1)) / cols;
  let order = 0;
  // the engine caches a paragraph's lines: every TOC line is a copy (two
  // entries with the same number or the same row of dots must not share one)
  const lay = (eng: TypesetterEngine, u: ContentUnit, width: number): TypesetLine[] =>
    eng.typesetContentUnit(u, width, lead, false).map(l => ({ ...l, words: l.words.map(w => ({ ...w })) }));
  const unit = (id: string, text: string): ContentUnit => ({ id, role: 'main_source', rawText: text, styleName: 'keter-toc', order: order++, hierarchyLevel: 3 } as ContentUnit);
  const set = (l: TypesetLine, y: number, xLeft: number, xRight: number, align: TypesetLine['alignment'], isBold: boolean): TypesetLine => {
    const ascent = Math.min(l.ascent ?? size * 0.8, size * 0.95);
    l.yTop = y;
    l.yBaseline = y + ascent;
    l.yBottom = y + lead;
    l.xLeft = xLeft;
    l.xRight = xRight;
    l.targetWidth = xRight - xLeft;
    l.alignment = align;
    l.paragraphAlignment = align;
    l.lastLineAlignment = align === 'justify' ? 'right' : (align as TypesetLine['lastLineAlignment']);
    l.isJustified = false;
    l.extraSpacePerWord = 0;
    l.firstLineIndentPt = 0;
    l.firstLineIndent = 0;
    l.spaceBeforePt = 0;
    l.spaceAfterPt = 0;
    l.leadingPt = lead;
    l.fontSizePt = size;
    if (isBold) {
      l.fontWeight = 700;
      l.words = l.words.map(w => ({ ...w, isBold: true, fontWeight: 700 }));
    }
    return l;
  };
  // the width of one leader dot with its space
  const probe = reg.typesetContentUnit(unit('toc-probe', '. . . . . . . . . . . . . . . . . . . .'), 10000, lead, false)[0];
  const dotPitch = Math.max(2, (probe?.width ?? size * 5) / 20);

  // the title of the TOC (the book's perek heading style), on the first page
  const titleLines = headEngine.typesetContentUnit({ id: 'book-toc-title', role: 'chapter', rawText: toc.title || BOOK_TOC_TITLE, order: order++, hierarchyLevel: 1 } as ContentUnit, contentW, undefined, false).map(l => ({ ...l, words: l.words.map(w => ({ ...w })) }));
  const chapterStyle = ds0.roleStyles?.chapter;
  const titleSize = chapterStyle?.character?.fontSizePt ?? bodySize * 1.2;
  const titleLead = chapterStyle?.paragraph?.leadingPt && chapterStyle.paragraph.leadingPt > 0 ? chapterStyle.paragraph.leadingPt : titleSize * 1.3;

  const pages: TypesetLine[][] = [[]];
  let y = 0;
  for (const tl of titleLines) {
    tl.yTop = y;
    tl.yBaseline = y + Math.min(tl.ascent ?? titleSize * 0.8, titleSize * 0.95);
    tl.yBottom = y + titleLead;
    tl.xLeft = 0;
    tl.xRight = contentW;
    tl.targetWidth = contentW;
    tl.alignment = 'center';
    tl.lastLineAlignment = 'center';
    tl.isJustified = false;
    pages[0].push(tl);
    y += titleLead;
  }
  const top0 = y + lead * 0.8;
  // v0.10.94 — two passes: every entry is set first, then placed; so the
  // columns of the last page can be balanced (the user's note) and the
  // style options (leader, numbers, size, spacing, bold) apply
  const spacingPt = toc.entrySpacing === 'large' ? lead * 0.6 : toc.entrySpacing === 'small' ? lead * 0.25 : 0;
  const boldTop = toc.boldTopLevel !== false;
  interface Item { e: TocEntry; level: number; isBold: boolean; indent: number; avail: number; numBox: number; lines: TypesetLine[]; numLine?: TypesetLine; before: number }
  const items: Item[] = [];
  for (const e of entries) {
    const level = Math.max(1, e.level);
    const isBold = boldTop && level === 1;
    const eng = isBold ? bold : reg;
    const indent = (level - 1) * size * 1.2;
    const num = tocOpts.numbers === 'arabic' && e.pageNumber !== undefined ? String(e.pageNumber) : e.folioLabel || (e.pageNumber !== undefined ? String(e.pageNumber) : '');
    const numLine = num ? lay(eng, unit(`toc-n-${e.id}`, num), 1000)[0] : undefined;
    const numW = numLine ? numLine.width : 0;
    const numBox = Math.max(numW, size * 1.4);
    // the title may run up to the number (the dots shrink to fit, or drop)
    const avail = Math.max(size * 4, colW - indent - numBox - size * 0.8);
    const lines = lay(eng, unit(`toc-t-${e.id}`, strip(e.title)), avail);
    if (!lines.length) continue;
    const before = (isBold ? lead * 0.35 : 0) + spacingPt;
    items.push({ e, level, isBold, indent, avail, numBox, lines, numLine, before });
  }
  const needOf = (it: Item, first: boolean) => (first ? 0 : it.before) + it.lines.length * lead;
  // the height a run of entries takes in one column
  const runHeight = (from: number, to: number) => {
    let h = 0;
    for (let i = from; i < to; i++) h += needOf(items[i], i === from);
    return h;
  };
  const balanceOn = cols === 2 && toc.balance !== false;

  let col = 0;
  let colTop = top0;
  y = colTop;
  let firstInCol = true;
  // the foot of the current column (the page's foot, or the balance line)
  let colLimit = contentH;
  const planPage = (fromIdx: number) => {
    colLimit = contentH;
    if (!balanceOn) return;
    const room = contentH - colTop;
    const rest = runHeight(fromIdx, items.length);
    // everything left fits in this page's two columns: end them together
    if (rest <= room * 2 + 0.5) {
      // the smallest first-column height that leaves the rest no taller
      let best = room;
      for (let k = fromIdx + 1; k <= items.length; k++) {
        const a = runHeight(fromIdx, k);
        const b = runHeight(k, items.length);
        if (a > room + 0.5) break;
        if (b <= a + 0.5) {
          best = a;
          break;
        }
      }
      colLimit = colTop + best;
    }
  };
  planPage(0);
  for (let ii = 0; ii < items.length; ii++) {
    const it = items[ii];
    const { lines, numLine, isBold, indent, avail, numBox, e, level } = it;
    // a perek is never left at the foot of a column without its first entry
    const keepNext = items[ii + 1] && items[ii + 1].level > level ? lead : 0;
    const need = (firstInCol ? 0 : it.before) + lines.length * lead;
    const limit = col === 0 ? colLimit : contentH;
    if (y + need + keepNext > limit + 0.5 && !firstInCol) {
      col++;
      if (col >= cols) {
        col = 0;
        pages.push([]);
        colTop = 0;
        y = colTop;
        firstInCol = true;
        planPage(ii);
      } else {
        y = colTop;
        firstInCol = true;
      }
    }
    y += firstInCol ? 0 : it.before;
    const colRight = contentW - col * (colW + colGap);
    const colLeft = colRight - colW;
    const xRight = colRight - indent;
    const out = pages[pages.length - 1];
    lines.forEach((l, k) => {
      // the line that carries the leader ends at its own words: its box
      // ran over the dots, and the export check refused the page
      const last = k === lines.length - 1 && !!numLine;
      set(l, y, last ? Math.max(xRight - avail, xRight - l.width - 0.5) : xRight - avail, xRight, 'right', isBold);
      out.push(l);
      if (last && numLine) {
        const lineY = y;
        const titleEnd = xRight - l.width - size * 0.45;
        const leaderRight = titleEnd;
        const leaderLeft = colLeft + numBox + size * 0.35;
        if (leaderKind === 'dots') {
          const n = Math.floor((leaderRight - leaderLeft) / dotPitch);
          if (n >= 2) {
            const dots = lay(reg, unit(`toc-l-${e.id}`, Array(n).fill('.').join(' ')), leaderRight - leaderLeft + dotPitch)[0];
            if (dots) out.push(set(dots, lineY, leaderLeft, leaderRight, 'left', false));
          }
        } else if (leaderKind === 'line') {
          // a run of rule characters, set like the dots
          const dash = reg.typesetContentUnit(unit('toc-probe-dash', '__________'), 10000, lead, false)[0];
          const pitch = Math.max(1, (dash?.width ?? size * 5) / 10);
          const n = Math.floor((leaderRight - leaderLeft) / pitch);
          if (n >= 2) {
            const rule = lay(reg, unit(`toc-l-${e.id}`, '_'.repeat(n)), leaderRight - leaderLeft + pitch)[0];
            if (rule) out.push(set(rule, lineY, leaderLeft, leaderRight, 'left', false));
          }
        }
        out.push(set(numLine, lineY, colLeft, colLeft + numBox, 'left', isBold));
      }
      y += lead;
    });
    firstInCol = false;
  }

  const mirrorOn = ds0.pageLayout?.mirrorMargins !== false;
  const pe = ds0.pageElements;
  const headFont = pe?.runningHeader?.fontFamily || body?.character?.fontFamily || 'Frank Ruhl Libre';
  const headRuleOn = !!pe?.headRule && pe.headRule !== 'none';
  return pages.map((lines, i) => {
    const sideIdx = input.firstSideIndex + i;
    const spreadSide = spreadSideForPageIndex(sideIdx);
    const pg: PageTypesetResult = {
      ...proto,
      layoutType: input.layoutType,
      isTitlePage: false,
      isBackOfTitle: false,
      isFrontMatter: true,
      bookTocPage: true,
      designSettings: ds0,
      sourceLines: lines,
      column2Lines: [],
      footnoteLines: [],
      marginLines: [],
      geometry: { ...g, isVerso: sideIdx % 2 === 1, textLeftPt: mirrorOn && sideIdx % 2 === 0 ? g.marginOutside : g.marginInside },
    } as PageTypesetResult;
    const folio = input.folioFor?.(i) ?? '';
    pg.folioDisplay = folio;
    pg.pageNumberHebrew = folio;
    if (pe?.showRunningHeader !== false) {
      if (pe?.splitTitleHeader) {
        const hs = Math.round(bodySize * (pe.headerScale ?? 1.3) * 10) / 10;
        pg.vilnaHeader = layoutSplitTitleHeader(pg, input.title, toc.title || BOOK_TOC_TITLE, folio, spreadSide, headFont, hs, 0, pe.headTopicScale ?? 1, headRuleOn ? headBaselineAboveRule(headRuleGapPt(bodySize), hs) : undefined);
      } else {
        const hs = Math.round(bodySize * 0.85 * 10) / 10;
        pg.vilnaHeader = layoutHeaderParts(pg, [input.title, toc.title || BOOK_TOC_TITLE], folio, spreadSide, headFont, hs, 0, headRuleOn ? Math.max(0, headBaselineAboveRule(headRuleGapPt(bodySize), hs) - Math.max(5, hs * 0.45)) : Math.round(bodySize * 0.3 + 1));
      }
    }
    return pg;
  });
}
