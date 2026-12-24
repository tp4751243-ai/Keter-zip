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
import { centerShortLastLine, evenLineCount, wordsOfLines } from './column-balance';
import { fillByRebalancing } from './line-fill';
import { reportLayoutProgress } from './layout-progress';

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
  // v0.10.94 — wider: the commentaries must stand apart wherever they meet
  columnGapPt: 14,
  bandGapPt: 9,
};

export type HalachaBandKind = 'margin' | 'pair' | 'major' | 'footer';

/**
 * v0.10.89 (the user's notes on 0.10.85) — each commentary its own kind of
 * mark: ( ), [ ], { }, a closing bracket alone, or the letter alone (in the
 * commentary's own letters). 'auto' gives the commentaries different marks
 * in order.
 */
export type CommentaryMarkStyle = 'auto' | 'paren' | 'square' | 'curly' | 'half' | 'plain';
export const COMMENTARY_MARK_ORDER: ReadonlyArray<Exclude<CommentaryMarkStyle, 'auto'>> = ['paren', 'square', 'curly', 'half', 'plain'];
export function formatCommentaryMark(label: string, style: Exclude<CommentaryMarkStyle, 'auto'>): string {
  switch (style) {
    case 'square': return `[${label}]`;
    case 'curly': return `{${label}}`;
    case 'half': return `${label})`;
    case 'plain': return label;
    default: return `(${label})`;
  }
}
const LEAD_MARK = /^(\s*)\(([א-ת"״׳']{1,4})\)/;

const COMMENT_ROLES = new Set([
  'primary_comment', 'secondary_comment', 'tertiary_comment', 'dibbur_hamatchil',
  'side_note', 'footnote', 'cross_reference', 'regular_paragraph',
]);
const HEADING_ROLES = new Set(['chapter', 'heading', 'main_title', 'subtitle', 'siman']);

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

const SA_COMMENTARY_TITLE = /טורי זהב|מגן אברהם|שפתי כהן|באר הגולה|משנה ברורה|באר היטב|ביאור הגר|באור הגר|שערי תשובה|פתחי תשובה|חלקת מחוקק|בית שמואל|מאירת עינים/;

/**
 * v0.10.79 — a book to lay out as a Shulchan Aruch page. A halacha book
 * with commentaries, or — whatever book type it was saved with (the user's
 * Orach Chaim came in as a Gemara and froze in the Gemara engine) — a main
 * text divided into simanim, with no daf headings, beside at least one of
 * the Shulchan Aruch's own commentaries.
 */
export function isShulchanAruchBook(units: ContentUnit[], seferType?: string): boolean {
  if (!looksLikeShulchanAruch(units)) return false;
  if (seferType === 'halacha') return true;
  const mainFile = units.find(u => u.role === 'main_source')?.importFileIndex;
  let simanim = 0;
  let commentaryTitle = false;
  const seenFile = new Set<number | undefined>();
  for (const u of units) {
    const t = u.rawText?.replace(NIKUD, '').trim() ?? '';
    if (!t) continue;
    const inMain = u.importFileIndex === mainFile;
    if (inMain && (u.role === 'siman' || HEADING_ROLES.has(u.role))) {
      if (/^\s*דף\s/.test(t)) return false;
      if (simanOfHeading(t) !== null) simanim++;
    }
    if (!inMain && !seenFile.has(u.importFileIndex)) {
      seenFile.add(u.importFileIndex);
      if (SA_COMMENTARY_TITLE.test(t.replace(/"/g, ''))) commentaryTitle = true;
    }
  }
  return simanim >= 3 && commentaryTitle;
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
  // v0.10.89 (the user's notes on 0.10.85) — the space between commentary
  // and commentary: beside each other, and one above the other
  const pe = designSettings?.pageElements as { saColumnGapPt?: number; saBandGapPt?: number; commentaryMarkStyles?: Record<string, CommentaryMarkStyle> } | undefined;
  const clampPt = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  const gap = clampPt(pe?.saColumnGapPt, 2, 40, SA_FIT.columnGapPt);
  const bandGap = clampPt(pe?.saBandGapPt, 0, 40, SA_FIT.bandGapPt);

  // ── partition ─────────────────────────────────────────────────────
  const mainFile = units.find(x => x.role === 'main_source')?.importFileIndex;
  const seifim: ContentUnit[] = [];
  const seifLabel: string[] = [];
  const seifSiman: number[] = [];
  /** siman title + topic printed before se'if k. */
  const simanBefore = new Map<number, { title: string; subtitle?: string; subtitleId?: string; siman: number }>();
  const commentaries: Array<{ unit: ContentUnit; order: number; siman: number; seif?: number; seifHead?: number }> = [];
  /** v0.10.79 — the book's title and author line (before the first siman) */
  const front: { title?: string; titleId?: string; byline: ContentUnit[] } = { byline: [] };
  /** structure lines that print as part of something else (titles, "סעיף X" heads) */
  const absorbed: string[] = [];
  /** per commentary file: the se'if its "סעיף X" heading names */
  const seifHeadByFile = new Map<number | string, number>();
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
  let pendingTitle: { title: string; subtitle?: string; subtitleId?: string; siman: number } | null = null;
  const simanByFile = new Map<number | string, number>();
  // with the commentaries in their own files, everything in the main file
  // is the Shulchan Aruch (a se'if mis-tagged as a comment stays a se'if)
  // the author line before the first siman (only in a book with simanim)
  const mainHasSimanim = units.some(x => x.importFileIndex === mainFile && HEADING_ROLES.has(x.role) && simanOfHeading(x.rawText?.trim() ?? '') !== null);
  const commentaryFiles = mainFile !== undefined && units.some(x => x.importFileIndex !== undefined && x.importFileIndex !== mainFile);
  units.forEach((u, i) => {
    const text = u.rawText?.trim();
    if (!text) return;
    const fileKey = u.importFileIndex ?? 'doc';
    const isMainFile = u.importFileIndex === undefined || u.importFileIndex === mainFile;
    if (HEADING_ROLES.has(u.role)) {
      const s = simanOfHeading(text);
      if (s !== null) {
        simanByFile.set(fileKey, s);
        seifHeadByFile.delete(fileKey);
      }
      if (!isMainFile) {
        // a commentary's "סעיף ג" heading anchors what follows to that se'if
        const sh = /^\s*סעיף\s+([א-ת"״׳']{1,4})\s*$/.exec(text.replace(NIKUD, ''));
        if (sh) {
          const n = parseHebrewNumeral(sh[1]);
          if (n) seifHeadByFile.set(fileKey, n);
        }
        absorbed.push(u.id);
        return;
      }
      if (s === null && curSiman === 0 && seifim.length === 0) {
        // the book's own title, before the first siman
        if (!front.title) {
          front.title = text.replace(NIKUD, '').trim();
          front.titleId = u.id;
        } else absorbed.push(u.id);
        return;
      }
      absorbed.push(u.id);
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
    if (u.role === 'main_source' || (commentaryFiles && u.importFileIndex === mainFile && COMMENT_ROLES.has(u.role))) {
      const lead = leadingSeifNumber(text);
      // v0.10.79 — the author line before the first siman is not a se'if
      if (mainHasSimanim && curSiman === 0 && seifim.length === 0 && !lead && !pendingTitle && simanByFile.size === 0 && front.byline.length < 3) {
        front.byline.push(u);
        absorbed.push(u.id);
        return;
      }
      // the siman's topic ("דין השכמת הבוקר. ובו ט סעיפים") is its subtitle
      if (pendingTitle && !pendingTitle.subtitle && !lead && text.split(/\s+/).length <= 20 &&
          (/סעי[פף]/.test(text) || /^(דין|דיני|הלכות|מנהג|סדר)\s/.test(text.replace(NIKUD, '')))) {
        pendingTitle.subtitle = text;
        pendingTitle.subtitleId = u.id;
        absorbed.push(u.id);
        return;
      }
      seifInSiman = lead ? lead.n : seifInSiman + 1;
      if (pendingTitle) {
        simanBefore.set(seifim.length, pendingTitle);
        pendingTitle = null;
      }
      const asMain: ContentUnit = u.role === 'main_source' ? u : { ...u, role: 'main_source' };
      seifim.push(lead ? { ...asMain, rawText: lead.rest, textRuns: undefined } : asMain);
      seifLabel.push(hebrewNumeralBare(seifInSiman));
      seifSiman.push(curSiman);
      return;
    }
    if (COMMENT_ROLES.has(u.role)) {
      const lead = leadingSeifNumber(text);
      commentaries.push({ unit: u, order: i, siman: simanByFile.get(fileKey) ?? 0, seif: lead?.n, seifHead: seifHeadByFile.get(fileKey) });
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
  // v0.10.79 — a comment opens with the words of the Shulchan Aruch it
  // explains (its dibbur hamatchil): it goes with the first se'if of its
  // siman, from the previous comment's on, that has those words
  const normWords = (t: string) => t.replace(NIKUD, '').replace(/["״׳'`]/g, '').replace(/[^\u05D0-\u05EA\s]/g, ' ').split(/\s+/).filter(Boolean);
  const seifWords = new Map<number, string>();
  const seifText = (i: number) => {
    let t = seifWords.get(i);
    if (t === undefined) {
      t = ` ${normWords(seifim[i].rawText).join(' ')} `;
      seifWords.set(i, t);
    }
    return t;
  };
  const DROP = new Set(['כו', 'וכו', 'וגו', 'גו', 'וכו׳', 'כו׳']);
  const dibburOf = (text: string): string[] => {
    const body = text.replace(/^\s*\([א-ת"״׳']{1,4}\)\s*/, '').replace(/^\s*סעי(?:ף|')\s+[א-ת"״׳']{1,4}\s+/, '');
    const head = /^([^.:–—]{2,80}?)(?:[.:–—]|\s-\s)/.exec(body)?.[1] ?? '';
    return normWords(head).filter(w => !DROP.has(w));
  };
  const lastAnchor = new Map<string, number>();
  const matchDibbur = (c: { unit: ContentUnit; siman: number }): number | null => {
    const list = seifimOfSiman.get(c.siman);
    if (!list?.length) return null;
    const words = dibburOf(c.unit.rawText);
    if (!words.length) return null;
    const gk = groupKey(c);
    const startPos = Math.max(0, list.indexOf(lastAnchor.get(gk) ?? list[0]));
    for (const m of [Math.min(3, words.length), 2, 1]) {
      if (m > words.length || (m === 1 && words[0].length < 4)) continue;
      const needle = ` ${words.slice(0, m).join(' ')} `;
      for (let j = startPos; j < list.length; j++) {
        if (seifText(list[j]).includes(needle)) {
          lastAnchor.set(gk, list[j]);
          return list[j];
        }
      }
    }
    return null;
  };
  const anchorOf = (c: { unit: ContentUnit; siman: number; seif?: number; seifHead?: number }, byWords = true): number => {
    const separateFile = c.unit.importFileIndex !== undefined && c.unit.importFileIndex !== mainFile;
    if (separateFile && c.seifHead && seifimOfSiman.has(c.siman)) {
      const list = seifimOfSiman.get(c.siman)!;
      const k = list[Math.min(list.length - 1, c.seifHead - 1)];
      lastAnchor.set(groupKey(c), k);
      return k;
    }
    if (separateFile && hasSimanim && byWords) {
      const m = matchDibbur(c);
      if (m !== null) return m;
      // no words to go by: stay with the comment before it
      const prev = lastAnchor.get(groupKey(c));
      if (prev !== undefined && dibburOf(c.unit.rawText).length) return prev;
    }
    // a link into another siman is an import slip (the user's Be'er
    // HaGolah had hundreds of notes linked to the book's last se'if)
    const src = linkSource.get(c.unit.id) ?? c.unit.linkedSourceId;
    if (src && seifIdx.has(src) && !(separateFile && hasSimanim && seifimOfSiman.has(c.siman) && seifSiman[seifIdx.get(src)!] !== c.siman)) return seifIdx.get(src)!;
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
  const bandOfUnit = new Map<string, Band>();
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
      // v0.10.85 — the user's own name for this commentary (renamed on the page)
      const own = designSettings?.pageElements?.commentaryTitles;
      band = {
        key,
        title: own?.[key]?.trim() || own?.[title]?.trim() || title,
        kind,
        firstSeen: order,
        fontFamily: kind === 'major' ? rashiFont : otherFont,
        sizePt: kind === 'margin' ? margSize : kind === 'pair' ? pairSize : kind === 'footer' ? footSize : comSize,
        bySeif: new Map(),
      };
      bandByKey.set(key, band);
      bands.push(band);
    }
    // Be'er HaGolah's source notes have no words of the text to go by
    const k = anchorOf(c, band.kind !== 'margin');
    band.bySeif.set(k, [...(band.bySeif.get(k) ?? []), unit]);
    bandOfUnit.set(unit.id, band);
  }
  bands.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.firstSeen - b.firstSeen);
  const marginBand = bands.find(b => b.kind === 'margin');
  // Extra margin bands (rare) print as pairs.
  for (const b of bands) if (b.kind === 'margin' && b !== marginBand) b.kind = 'pair';
  const pairBands = bands.filter(b => b.kind === 'pair');
  const majorBands = bands.filter(b => b.kind === 'major');
  const footerBands = bands.filter(b => b.kind === 'footer');
  // each commentary's mark (the label opening its paragraphs)
  const markStyleOf = new Map<Band, Exclude<CommentaryMarkStyle, 'auto'>>();
  bands.forEach((b, i) => {
    const own = pe?.commentaryMarkStyles?.[b.key];
    markStyleOf.set(b, own && own !== 'auto' && COMMENTARY_MARK_ORDER.includes(own) ? own : COMMENTARY_MARK_ORDER[i % COMMENTARY_MARK_ORDER.length]);
  });
  const restyleMark = (u: ContentUnit): ContentUnit => {
    const b = bandOfUnit.get(u.id);
    const style = b && markStyleOf.get(b);
    if (!style || style === 'paren' || !LEAD_MARK.test(u.rawText)) return u;
    const fix = (t: string) => t.replace(LEAD_MARK, (_m, sp: string, lab: string) => `${sp}${formatCommentaryMark(lab, style)}`);
    const runs = u.textRuns?.length ? u.textRuns.map((r, i) => (i === 0 || (i === 1 && !u.textRuns![0].text.trim()) ? { ...r, text: fix(r.text) } : r)) : u.textRuns;
    return { ...u, rawText: fix(u.rawText), textRuns: runs };
  };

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
      if (u.role !== 'main_source') src = restyleMark(src);
      w = engine(size, family).shapeContentUnit(src);
      shapedCache.set(k, w);
    }
    return w;
  };
  const setLines = (words: ShapedWord[], width: number, size: number, family: string, role: ContentUnit['role'], unitId: string, runOn = true, countOnly = false) =>
    engine(size, family)
      .typesetShapedWords(words, width, role, unitId, lh(size), runOn, undefined, countOnly)
      .map(l => ({ ...l, unitBoundaryAfter: false, fontSizePt: size, fontFamily: family, role }));
  const textLine = (text: string, size: number, family: string, width: number, id: string): TypesetLine | undefined =>
    setLines(engine(size, family).shapeContentUnit({ id, role: 'heading', rawText: text, styleName: '', order: 0, hierarchyLevel: 0 } as ContentUnit), width, size, family, 'heading', id)[0];

  const margW = marginBand ? Math.round(contentW * SA_FIT.marginShare) : 0;
  const mainW = marginBand ? contentW - margW - gap : contentW;
  const halfW = (contentW - gap) / 2;
  const titleSize = (b: Band) => r1(b.sizePt + 1.5);

  // ── v0.10.79 — the CLASSIC page ────────────────────────────────────
  // From the user's reference print (Shulchan Aruch, Jerusalem 5710): the
  // Mechaber + Rema in the middle of the page; the two great commentaries
  // (Taz and Magen Avraham — or Shach and Taz) on either side of it, each
  // narrow beside the text and then half the page wide under it; Be'er
  // HaGolah in a narrow column on the outer edge; the GRA and any other
  // commentary in titled two-column bands at the foot.
  const SIDE_ORDER = [/שפתי כהן|^ש״?ך$/, /טורי זהב|^ט״?ז$/, /מגן אברהם/, /חלקת מחוקק/, /בית שמואל/, /סמ״?ע|מאירת עינים/];
  const sideRank = (t: string) => {
    const i = SIDE_ORDER.findIndex(r => r.test(t.replace(/"/g, '״')));
    return i < 0 ? 99 : i;
  };
  const sideBands = pairBands.filter(b => sideRank(b.title) < 99).sort((a, b) => sideRank(a.title) - sideRank(b.title)).slice(0, 2);
  const classic = (designSettings?.pageElements as { shulchanAruchLayout?: string } | undefined)?.shulchanAruchLayout !== 'modern' &&
    majorBands.length === 0 && sideBands.length > 0;
  if (classic) return paginateClassic();

  function paginateClassic(): BookTypesetDocument {
    const footBands = [...pairBands.filter(b => !sideBands.includes(b)), ...majorBands, ...footerBands];
    const cMargW = marginBand ? Math.round(contentW * 0.13) : 0;
    const cMainW = marginBand ? contentW - cMargW - gap : contentW;
    const hW = (cMainW - gap) / 2;
    // v0.10.81 — the foot bands (Biur HaGra …) span the main block only,
    // as wide as the text above them; Be'er HaGolah keeps its column
    const footHalf = (cMainW - gap) / 2;
    const SHARES = [0.44, 0.5, 0.56, 0.62];
    const remaSize = mainSize;
    const titleOf = (b: Band) => r1(b.sizePt + 1.5);

    // the Mechaber in the main font, the Rema ("הגה" … ":") in the Rashi script
    const mainWordsCache = new Map<number, ShapedWord[]>();
    const mainWords = (k: number): ShapedWord[] => {
      let ws = mainWordsCache.get(k);
      if (ws) return ws;
      const u = seifim[k];
      const lab = engine(mainSize, mainFont)
        .shapeContentUnit({ id: `seif-label-${k}`, role: 'main_source', rawText: seifLabel[k], styleName: '', order: 0, hierarchyLevel: 0 } as ContentUnit)
        .map(w => ({ ...w, isBold: true, fontWeight: 800, unitId: u.id }));
      const parts: Array<{ t: string[]; rema: boolean }> = [];
      let rema = false;
      for (const tok of u.rawText.split(/\s+/).filter(Boolean)) {
        const bare = tok.replace(NIKUD, '').replace(/[^\u05D0-\u05EA]/g, '');
        if (!rema && bare === 'הגה') rema = true;
        if (!parts.length || parts[parts.length - 1].rema !== rema) parts.push({ t: [], rema });
        parts[parts.length - 1].t.push(tok);
        if (rema && /:\s*$/.test(tok)) rema = false;
      }
      ws = [...lab];
      for (const part of parts) {
        const fam = part.rema ? rashiFont : mainFont;
        const size = part.rema ? remaSize : mainSize;
        const shaped = engine(size, fam).shapeContentUnit({ ...u, rawText: part.t.join(' '), textRuns: undefined, dibburHamatchil: undefined } as ContentUnit);
        for (const w of shaped) {
          const isHaga = part.rema && w.text.replace(NIKUD, '').replace(/[^\u05D0-\u05EA]/g, '') === 'הגה';
          ws.push({ ...w, unitId: u.id, isParagraphEnd: false, ...(part.rema ? { fontFamily: rashiFont } : {}), ...(isHaga ? { isBold: true, fontWeight: 800 } : {}) } as ShapedWord);
        }
      }
      if (ws.length) ws[ws.length - 1] = { ...ws[ws.length - 1], isParagraphEnd: true };
      mainWordsCache.set(k, ws);
      return ws;
    };
    const mainAtCache = new Map<string, TypesetLine[]>();
    const mainAt = (k: number, width: number): TypesetLine[] => {
      const ck = `${k}|${width}`;
      let ls = mainAtCache.get(ck);
      if (!ls) {
        ls = setLines(mainWords(k), width, mainSize, mainFont, 'main_source', seifim[k].id);
        // the last line of a se'if runs to the end of the line too
        if (ls.length > 1) fillByRebalancing(ls, ls.length - 1);
        mainAtCache.set(ck, ls);
      }
      return ls;
    };

    // commentary words: the comments on se'ifim from..to, run on
    const commentWordsCache = new Map<string, ShapedWord[]>();
    const freshWords = (b: Band, from: number, to: number): ShapedWord[] => {
      const out: ShapedWord[] = [];
      for (let k = from; k < to; k++) {
        const ck = `${b.key}|${k}`;
        let ws = commentWordsCache.get(ck);
        if (!ws) {
          ws = [];
          for (const u of b.bySeif.get(k) ?? []) ws.push(...shape(u, b.sizePt, b.fontFamily).map(w => ({ ...w, isParagraphEnd: false })));
          commentWordsCache.set(ck, ws);
        }
        out.push(...ws);
      }
      return out;
    };
    const wordsInLines = (ls: TypesetLine[]) => ls.reduce((a, l) => a + l.words.filter(w => !w.isSpace).length, 0);
    const endPara = (ws: ShapedWord[]) => (ws.length ? [...ws.slice(0, -1), { ...ws[ws.length - 1], isParagraphEnd: true }] : ws);
    let pageNo = 0;
    // while a page is planned the commentaries are only broken into lines
    // (no justification pass); the chosen plan is then set in full
    let probe = true;
    const linesCache = new Map<string, TypesetLine[]>();
    const linesOfWords = (b: Band, ws: ShapedWord[], width: number, key: string): TypesetLine[] => {
      if (!ws.length) return [];
      const ck = `${pageNo}|${probe ? 'p' : 'f'}|${key}|${width}`;
      let ls = linesCache.get(ck);
      if (!ls) {
        ls = setLines(endPara(ws), width, b.sizePt, b.fontFamily, ws[0].role ?? 'primary_comment', ws.find(w => w.unitId)?.unitId ?? b.key, true, probe);
        linesCache.set(ck, ls);
      }
      return ls;
    };

    // only as many lines as the page could hold: a long commentary is set
    // a page's worth at a time (the rest is set again on the next page)
    const linesUpTo = (b: Band, ws: ShapedWord[], width: number, key: string, maxLines: number): TypesetLine[] => {
      const budget = width * (maxLines + 4) * 1.2;
      let acc = 0;
      let n = 0;
      while (n < ws.length && acc < budget) acc += ws[n++].width + b.sizePt * 0.25;
      if (n < ws.length) {
        const ls = linesOfWords(b, ws.slice(0, n), width, `${key}|cap${n}`);
        if (ls.length > maxLines) return ls.slice(0, maxLines);
      }
      return linesOfWords(b, ws, width, key);
    };
    const pageRows = (pitch: number) => Math.ceil(contentH / pitch) + 1;

    const sideCarry = new Map<string, ShapedWord[]>();
    const footCarry = new Map<string, TypesetLine[]>();
    let marginCarry: TypesetLine[] = [];
    let mainCarry: TypesetLine[] = [];

    const simanH = (k: number) => {
      const t = simanBefore.get(k);
      return t ? lh(simanSize) + (t.subtitle ? lh(subSize) : 0) + 4 : 0;
    };
    const frontH = () => (front.title ? lh(simanSize * 1.25) + 2 : 0) + front.byline.length * lh(subSize) + (front.title || front.byline.length ? 8 : 0);

    interface SidePlan { band: Band; words: ShapedWord[]; pitch: number; th: number; narrow: TypesetLine[]; below: TypesetLine[]; belowW: number; split: number; wideAt: number }
    interface Plan {
      from: number; to: number; share: number;
      topH: number; cW: number; sW: number; present: [boolean, boolean];
      mainH: number; mainPitch: number;
      sides: Array<SidePlan | null>;
      belowTop: number; bodyBottom: number;
      foot: Array<{ band: Band; lines: TypesetLine[]; pitch: number }>;
      footH: number; height: number; minHeight: number; blank: number;
    }
    const measure = (from: number, to: number, share: number): Plan => {
      const topH = from === 0 && pages.length === 0 ? frontH() : 0;
      const words = sideBands.map(b => [...(sideCarry.get(b.key) ?? []), ...freshWords(b, from, to)]);
      const present: [boolean, boolean] = [words[0]?.length > 0, (words[1]?.length ?? 0) > 0];
      const hasMain = to > from || mainCarry.length > 0;
      let cW = cMainW;
      let sW = (cMainW - Math.round(cMainW * share) - 2 * gap) / 2;
      if (present[0] && present[1]) cW = Math.round(cMainW * share);
      else if (present[0] || present[1]) cW = cMainW - sW - gap;
      // a se'if that went on over the page keeps its column width
      const carryW = mainCarry.length ? mainCarry[0].targetWidth : 0;
      if (carryW > 0 && (present[0] || present[1])) {
        cW = carryW;
        sW = present[0] && present[1] ? (cMainW - carryW - 2 * gap) / 2 : cMainW - carryW - gap;
      }
      if (!hasMain) sW = 0;
      // the Mechaber's column
      let mainH = 0;
      const ml: TypesetLine[] = [...mainCarry];
      for (let k = from; k < to; k++) {
        mainH += simanH(k);
        ml.push(...mainAt(k, cW));
      }
      const mainPitch = Math.max(lh(mainSize), ml.length ? requiredPitch(ml) : 0);
      mainH += ml.length * mainPitch;
      // the two commentaries: beside the text, then under it
      const sides: Array<SidePlan | null> = sideBands.map((b, i) => {
        if (!words[i]?.length) return null;
        const pitch = lh(b.sizePt);
        const th = lh(titleOf(b));
        let narrow: TypesetLine[] = [];
        if (hasMain && sW > 40) {
          const rows = Math.max(0, Math.ceil((mainH - th) / pitch - 0.25));
          narrow = linesUpTo(b, words[i], sW, `${b.key}|${from}|${to}|${sW}`, rows).slice(0, rows);
        }
        return { band: b, words: words[i], pitch, th, narrow, below: [], belowW: 0, split: Infinity, wideAt: 0 };
      });
      const rest = sides.map(sp => (sp ? sp.words.slice(wordsInLines(sp.narrow)) : []));
      const going = rest.filter(r => r.length).length;
      sides.forEach((sp, i) => {
        if (!sp || !rest[i].length) return;
        sp.belowW = going === 2 ? hW : cMainW;
        sp.below = linesUpTo(sp.band, rest[i], sp.belowW, `${sp.band.key}|${from}|${to}|${sW}|below|${sp.belowW}`, pageRows(sp.pitch));
      });
      if (going === 2) {
        // once the shorter commentary ends under the text, the other one
        // takes the whole width (no empty half under a finished one)
        const [a, b] = sides as [SidePlan, SidePlan];
        const [short, long, li] = a.below.length <= b.below.length ? [a, b, 1] : [b, a, 0];
        const n = short.below.length;
        if (long.below.length > n + 1) {
          const head = long.below.slice(0, n);
          const left = rest[li].slice(wordsInLines(head));
          const wide = linesUpTo(long.band, left, cMainW, `${long.band.key}|${from}|${to}|${sW}|wide|${n}`, pageRows(long.pitch));
          long.below = [...head, ...wide];
          long.split = n;
          // v0.10.94 (the user's note: "you can't see where the Magen
          // Avraham ends and the Taz goes on") — a clear space before the
          // other commentary takes the whole width
          long.wideAt = n * short.pitch + Math.max(6, long.pitch * 0.9);
        }
      }
      // (a band's space between the text and the commentaries that go on under it)
      let belowTop = topH + (hasMain ? mainH + bandGap : 0);
      for (const sp of sides) if (sp && hasMain) belowTop = Math.max(belowTop, topH + sp.th + sp.narrow.length * sp.pitch);
      if (!hasMain) belowTop = topH + Math.max(0, ...sides.map(sp => (sp ? sp.th : 0)));
      let bodyBottom = topH + mainH;
      let blank = 0;
      for (const sp of sides) {
        if (!sp) continue;
        const belowH = sp.split < sp.below.length ? Math.max(sp.split * sp.pitch, sp.wideAt) + (sp.below.length - sp.split) * sp.pitch : sp.below.length * sp.pitch;
        bodyBottom = Math.max(bodyBottom, sp.below.length ? belowTop + belowH : topH + sp.th + sp.narrow.length * sp.pitch);
        if (hasMain && !sp.below.length) blank += Math.max(0, mainH - sp.th - sp.narrow.length * sp.pitch);
      }
      // the foot bands
      const foot: Plan['foot'] = [];
      let footH = 0;
      let footMin = 0;
      for (const b of footBands) {
        const carried = footCarry.get(b.key) ?? [];
        const cap = 2 * pageRows(lh(b.sizePt));
        const raw = [...carried, ...linesOfWords(b, freshWords(b, from, to), footHalf, `${b.key}|${from}|${to}|foot`)];
        if (!raw.length) continue;
        // more than a page of it: it goes on over the page anyway
        const lines = raw.length > cap || probe ? raw : evenLineCount(raw, footHalf, (ws, w) => setLines(ws, w, b.sizePt, b.fontFamily, raw[0].role ?? 'secondary_comment', raw[0].unitId ?? b.key));
        const pitch = Math.max(lh(b.sizePt), requiredPitch(lines));
        foot.push({ band: b, lines, pitch });
        const head = bandGap + lh(titleOf(b));
        footH += head + Math.ceil(lines.length / 2) * pitch;
        footMin += head + Math.min(3, Math.ceil(lines.length / 2)) * pitch;
      }
      const height = bodyBottom + footH;
      let minBody = Math.max(topH + mainH, belowTop);
      for (const sp of sides) if (sp?.below.length) minBody = Math.max(minBody, belowTop + Math.min(3, sp.below.length) * sp.pitch);
      return { from, to, share, topH, cW, sW, present, mainH, mainPitch, sides, belowTop, bodyBottom, foot, footH, height, minHeight: minBody + footMin, blank };
    };

    const cpages: PageTypesetResult[] = [];
    const pages = cpages;
    let cursor = 0;
    let guard = 0;
    const carryLeft = () => [...sideCarry.values()].some(w => w.length) || [...footCarry.values()].some(l => l.length) || marginCarry.length > 0 || mainCarry.length > 0;
    while ((cursor < seifim.length || carryLeft()) && guard++ < 20000) {
      pageNo = cpages.length;
      linesCache.clear();
      reportLayoutProgress(cursor / Math.max(1, seifim.length));
      const base = SHARES[0];
      let best: Plan;
      const carryOnly = measure(cursor, cursor, base);
      if (cursor >= seifim.length || (carryOnly.height > contentH * 0.85 && mainCarry.length === 0)) {
        best = carryOnly;
      } else {
        best = measure(cursor, cursor + 1, base);
        let to = cursor + 1;
        while (to < seifim.length) {
          const next = measure(cursor, to + 1, base);
          // v0.10.81 — a page under three quarters full takes the next
          // se'if even when it is too long for the page: its text goes on
          // over the page (a page was left half empty before a long se'if)
          if (next.height <= contentH || best.height < contentH * 0.75) {
            best = next;
            to++;
            if (next.height > contentH) break;
          } else break;
        }
        // the widest middle column that still fits, with the least blank
        // space beside it
        if ((best.present[0] || best.present[1]) && !mainCarry.length) {
          for (const sh of SHARES.slice(1)) {
            const m = measure(cursor, best.to, sh);
            const fits = m.height <= Math.max(contentH, best.height) + 0.5;
            if (fits && m.blank < best.blank - 4) best = m;
          }
        }
        // a wider middle column can leave the page short again: take more
        while (best.height < contentH * 0.75 && best.to < seifim.length) {
          const next = measure(cursor, best.to + 1, best.share);
          best = next;
          if (next.height > contentH) break;
        }
      }
      probe = false;
      best = measure(best.from, best.to, best.share);
      probe = true;

      // ── place ──
      const recto = cpages.length % 2 === 0;
      const margX: [number, number] = recto ? [0, cMargW] : [contentW - cMargW, contentW];
      const mx: [number, number] = !marginBand ? [0, contentW] : recto ? [contentW - cMainW, contentW] : [0, cMainW];
      const sourceLines: TypesetLine[] = [];
      const extra: TypesetLine[] = [];
      const place = (l: TypesetLine, x: [number, number], y: number, size: number, pitch?: number) => {
        const asc = size * 0.8;
        y += pitch !== undefined ? Math.max(0, (pitch - lh(size)) / 2) : 0;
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
      const centered = (l: TypesetLine | undefined, x: [number, number], y: number, size: number, weight = 700, into = extra) => {
        if (!l) return;
        into.push({ ...place(l, x, y, size), alignment: 'center', paragraphAlignment: 'center', isJustified: false, fontWeight: weight });
      };
      // the foot bands keep at least their first rows
      let footReserve = 0;
      for (const f of best.foot) footReserve += bandGap + lh(titleOf(f.band)) + Math.min(3, Math.ceil(f.lines.length / 2)) * f.pitch;
      const bodyLimit = best.height <= contentH ? contentH : Math.max(contentH * 0.5, contentH - footReserve);

      let y = 0;
      if (best.topH > 0) {
        centered(textLine(front.title ?? input.title, r1(simanSize * 1.25), mainFont, cMainW, 'sa-book-title'), mx, y, r1(simanSize * 1.25), 800);
        y += front.title ? lh(simanSize * 1.25) + 2 : 0;
        for (const u of front.byline) {
          centered(textLine(u.rawText, subSize, mainFont, cMainW, `sa-byline-${u.id}`), mx, y, subSize, 400);
          y += lh(subSize);
        }
        y += 8;
      }
      const top = y;
      const leftOn = best.present[1] && best.sW > 0;
      const rightOn = best.present[0] && best.sW > 0;
      const cx: [number, number] = [leftOn ? mx[0] + best.sW + gap : mx[0], rightOn ? mx[1] - best.sW - gap : mx[1]];
      // Be'er HaGolah's lines for this page, set first: the main text makes
      // its knee under them (v0.10.94)
      const margLinesNow: TypesetLine[] = [];
      let margBottom = 0;
      // v0.10.94 (the user's note: Be'er HaGolah's title sits wrong) — the
      // title stands on the baseline of the Mechaber's first line
      const firstMainBase = !mainCarry.length && simanBefore.get(best.from)
        ? top + simanSize * 0.8
        : top + Math.max(0, (best.mainPitch - lh(mainSize)) / 2) + mainSize * 0.8;
      const margTitleY = marginBand ? Math.max(0, firstMainBase - titleOf(marginBand) * 0.8) : top;
      if (marginBand) {
        const fresh = best.to > best.from ? linesOfWords(marginBand, freshWords(marginBand, best.from, best.to), cMargW, `marg|${best.from}|${best.to}`) : [];
        margLinesNow.push(...marginCarry, ...fresh);
        const mp0 = lh(marginBand.sizePt);
        margBottom = margLinesNow.length ? margTitleY + lh(titleOf(marginBand)) + margLinesNow.length * mp0 : 0;
      }
      // v0.10.94 (the user's note: "it must make a knee — the text can't
      // stay like that") — once Be'er HaGolah ends, the Mechaber takes its
      // width too, when no commentary column stands on that side
      const kneeFree = !!marginBand && (recto ? !leftOn : !rightOn);
      const kneeY = margBottom + gap;
      const wideX: [number, number] = recto ? [0, cx[1]] : [cx[0], contentW];
      const wideW = wideX[1] - wideX[0];
      let wide = false;
      const goWide = () => kneeFree && !wide && ym >= kneeY - 0.5;
      const reflow = (ls: TypesetLine[]): TypesetLine[] => {
        if (!ls.length) return ls;
        const ws = ls.flatMap(l => l.words.filter(w => !w.isSpace).map(w => ({ ...w }) as unknown as ShapedWord));
        const out = setLines(ws, wideW, mainSize, mainFont, 'main_source', ls[0].unitId ?? 'main');
        if (out.length > 1) fillByRebalancing(out, out.length - 1);
        return out;
      };
      // the Mechaber + Rema
      let ym = top;
      let runningSiman = seifSiman[Math.min(cursor, seifim.length - 1)] ?? 0;
      const newMainCarry: TypesetLine[] = [];
      const putMain = (l: TypesetLine) => {
        if (ym + best.mainPitch > bodyLimit + 0.5 && sourceLines.length > 0) {
          newMainCarry.push(l);
          return;
        }
        sourceLines.push(place(l, wide ? wideX : cx, ym, mainSize, best.mainPitch));
        ym += best.mainPitch;
      };
      /** a run of lines: when the knee is reached inside it, the rest is set again, wide */
      const putRun = (ls: TypesetLine[]) => {
        for (let i = 0; i < ls.length; i++) {
          if (newMainCarry.length) {
            newMainCarry.push(...ls.slice(i));
            return;
          }
          if (goWide()) {
            wide = true;
            for (const l of reflow(ls.slice(i))) {
              if (newMainCarry.length) newMainCarry.push(l);
              else putMain(l);
            }
            return;
          }
          putMain(ls[i]);
        }
      };
      putRun(mainCarry);
      for (let k = best.from; k < best.to; k++) {
        const t = simanBefore.get(k);
        if (goWide()) wide = true;
        const tx = wide ? wideX : cx;
        if (t && !newMainCarry.length) {
          centered(textLine(t.title, simanSize, mainFont, tx[1] - tx[0], `siman-${k}`), tx, ym, simanSize, 800, sourceLines);
          ym += lh(simanSize);
          if (t.subtitle) {
            centered(textLine(t.subtitle, subSize, mainFont, tx[1] - tx[0], `siman-sub-${k}`), tx, ym, subSize, 400, sourceLines);
            ym += lh(subSize);
          }
          ym += 4;
          if (k === best.from) runningSiman = t.siman;
        }
        putRun(wide ? mainAt(k, wideW) : mainAt(k, best.cW));
      }
      mainCarry = newMainCarry;

      // the two commentaries
      sideCarry.clear();
      const sideX = (i: number): [number, number] => (i === 0 ? [mx[1] - best.sW, mx[1]] : [mx[0], mx[0] + best.sW]);
      const belowX = (sp: SidePlan, i: number, j = 0): [number, number] => (sp.belowW >= cMainW - 1 || j >= sp.split ? mx : i === 0 ? [mx[1] - hW, mx[1]] : [mx[0], mx[0] + hW]);
      let bodyBottom = ym;
      best.sides.forEach((sp, i) => {
        if (!sp) return;
        const tx = sp.narrow.length ? sideX(i) : belowX(sp, i);
        let ys = top;
        centered(textLine(sp.band.title, titleOf(sp.band), mainFont, tx[1] - tx[0], `band-title-${sp.band.key}`), tx, ys, titleOf(sp.band));
        ys += sp.th;
        let used = 0;
        for (const l of sp.narrow) {
          extra.push(place(l, sideX(i), ys, sp.band.sizePt, sp.pitch));
          ys += sp.pitch;
        }
        used = wordsInLines(sp.narrow);
        let yb = Math.max(best.belowTop, ys);
        if (!sp.narrow.length) yb = Math.max(top + sp.th, best.belowTop);
        let taken = 0;
        const yb0 = yb;
        for (const [j, l] of sp.below.entries()) {
          if (j === sp.split) yb = Math.max(yb, yb0 + sp.wideAt);
          if (yb + sp.pitch > bodyLimit + 0.5) break;
          extra.push(place(l, belowX(sp, i, j), yb, sp.band.sizePt, sp.pitch));
          yb += sp.pitch;
          taken++;
        }
        used += wordsInLines(sp.below.slice(0, taken));
        bodyBottom = Math.max(bodyBottom, sp.below.length ? yb : ys);
        if (used < sp.words.length) sideCarry.set(sp.band.key, sp.words.slice(used));
      });

      // the foot bands, as wide as the main block, two level columns
      footCarry.clear();
      let yf = bodyBottom;
      for (const f of best.foot) {
        const tl = lh(titleOf(f.band));
        if (yf + bandGap + tl + f.pitch > contentH + 0.5) {
          footCarry.set(f.band.key, f.lines);
          continue;
        }
        yf += bandGap;
        centered(textLine(f.band.title, titleOf(f.band), mainFont, cMainW, `band-title-${f.band.key}`), mx, yf, titleOf(f.band));
        yf += tl;
        const rowsFit = Math.max(0, Math.floor((contentH - yf + 0.5) / f.pitch));
        const rows = Math.min(rowsFit, Math.ceil(f.lines.length / 2));
        const take = Math.min(f.lines.length, rows * 2);
        const right = f.lines.slice(0, Math.min(rows, take));
        const left = f.lines.slice(right.length, take);
        right.forEach((l, j) => extra.push(place(l, [mx[1] - footHalf, mx[1]], yf + j * f.pitch, f.band.sizePt, f.pitch)));
        left.forEach((l, j) => extra.push(place(l, [mx[0], mx[0] + footHalf], yf + j * f.pitch, f.band.sizePt, f.pitch)));
        yf += rows * f.pitch;
        if (take < f.lines.length) footCarry.set(f.band.key, f.lines.slice(take));
      }

      // Be'er HaGolah on the outer edge, beside the text block
      if (marginBand) {
        const ms = marginBand.sizePt;
        const mp = lh(ms);
        const lines = margLinesNow;
        marginCarry = [];
        if (lines.length) {
          let ym2 = margTitleY;
          centered(textLine(marginBand.title, titleOf(marginBand), mainFont, cMargW, 'marg-title'), margX, ym2, titleOf(marginBand));
          ym2 += lh(titleOf(marginBand));
          const limit = contentH;
          let i = 0;
          for (; i < lines.length && ym2 + mp <= limit + 0.5; i++) {
            extra.push(place(lines[i], margX, ym2, ms, mp));
            ym2 += mp;
          }
          if (i < lines.length) marginCarry = lines.slice(i);
        }
      }

      sourceLines.forEach((l, i) => (l.lineIndex = i));
      extra.forEach((l, i) => (l.lineIndex = sourceLines.length + i));
      const absorbedUnitIds: string[] = cpages.length === 0 ? [...absorbed, ...(front.titleId ? [front.titleId] : [])] : [];
      for (let k = best.from; k < best.to; k++) {
        const t = simanBefore.get(k);
        if (t?.subtitleId) absorbedUnitIds.push(t.subtitleId);
      }
      cpages.push({
        pageIndex: cpages.length,
        pageNumber: cpages.length + 1,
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
        absorbedUnitIds,
      } as PageTypesetResult);
      cursor = best.to;
    }
    return {
      title: input.title,
      layoutType: 'two_column',
      pages: cpages,
      totalPages: cpages.length,
      geometry,
      designSettings,
      links: input.links,
      commentaryBands: bands.map(b => ({ key: b.key, title: b.title, mark: markStyleOf.get(b) })),
    } as BookTypesetDocument;
  }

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

  /** v0.10.85 — a pair whose longer commentary runs on under the shorter one, across the full width. */
  interface PairKnee {
    longKey: string;
    shortKey: string;
    /** rows side by side (the shorter one's line count) */
    sideRows: number;
    /** the longer one's lines after the side rows, set at the full width */
    full: TypesetLine[];
  }
  const pairKneeOf = (a: Band, b: Band, bandLines: Map<string, TypesetLine[]>, bandPitch: Map<string, number>): PairKnee | null => {
    const la = bandLines.get(a.key)!;
    const lb = bandLines.get(b.key)!;
    if (Math.abs(la.length - lb.length) < 2) return null;
    const [L, S] = la.length > lb.length ? [a, b] : [b, a];
    const longLines = bandLines.get(L.key)!;
    const sideRows = bandLines.get(S.key)!.length;
    if (sideRows < 1) return null;
    const rest = longLines.slice(sideRows);
    const full = setLines(wordsOfLines(rest), contentW, L.sizePt, L.fontFamily, rest[0].role, rest[0].unitId ?? L.key);
    void bandPitch;
    return { longKey: L.key, shortKey: S.key, sideRows, full };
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
    pairKnees: Map<string, PairKnee>;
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
    const pairKnees = new Map<string, PairKnee>();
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
        height += bandGap + lh(titleSize(a)) + Math.ceil(ls.length / 2) * bandPitch.get(a.key)!;
      } else {
        const ha = bandLines.get(a.key)!.length * bandPitch.get(a.key)!;
        const hb = bandLines.get(b.key)!.length * bandPitch.get(b.key)!;
        // v0.10.85 (the user's document: "Taz and Magen Avraham must end
        // together; when one is longer, make a knee") — the longer one runs
        // on under the shorter one across the full width.
        const knee = pairKneeOf(a, b, bandLines, bandPitch);
        if (knee) pairKnees.set(a.key, knee);
        const kneeH = knee ? knee.sideRows * Math.max(bandPitch.get(a.key)!, bandPitch.get(b.key)!) + knee.full.length * bandPitch.get(knee.longKey)! : Math.max(ha, hb);
        height += bandGap + Math.max(lh(titleSize(a)), lh(titleSize(b))) + kneeH;
      }
    }
    for (const b of [...majorBands, ...footerBands]) {
      const ls = linesOf(b, halfW, true);
      if (!ls.length) continue;
      height += bandGap + lh(titleSize(b)) + Math.ceil(ls.length / 2) * bandPitch.get(b.key)!;
    }
    return { mainLines: all, mainPitch, titles, marginLines, marginPitch, bandLines, bandPitch, height, pairKnees };
  };

  // ── paginate ──────────────────────────────────────────────────────
  const pages: PageTypesetResult[] = [];
  let cursor = 0;
  let p = 0;
  while ((cursor < seifim.length || [...carry.values()].some(l => l.length)) && p < 5000) {
    reportLayoutProgress(cursor / Math.max(1, seifim.length));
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
      // (v0.10.94 edge test: with no main text left on the page, the column
      // runs to the foot — two lines a page made hundreds of pages)
      const noMainHere = best.mainLines.length === 0;
      const limit = noMainHere ? contentH : Math.max(mainBottom, ym + best.marginPitch * 2);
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
      if (y + bandGap + tl + ll > contentH) {
        carry.set(b.key, lines);
        return;
      }
      y += bandGap;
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
      if (y + bandGap + tl + Math.max(pa, pb) > contentH) {
        carry.set(a.key, best.bandLines.get(a.key)!);
        carry.set(b.key, best.bandLines.get(b.key)!);
        continue;
      }
      y += bandGap;
      centered(textLine(a.title, titleSize(a), a.fontFamily, halfW, `band-title-${a.key}`), [contentW - halfW, contentW], y, titleSize(a));
      centered(textLine(b.title, titleSize(b), b.fontFamily, halfW, `band-title-${b.key}`), [0, halfW], y, titleSize(b));
      y += tl;
      let yEnd = y;
      const knee = best.pairKnees.get(a.key);
      if (knee) {
        // side by side for the shorter one's rows, then the longer one
        // across the full width under both (a knee): they end together
        const rowPitch = Math.max(pa, pb);
        const fitRows = Math.max(0, Math.floor((contentH - y) / rowPitch));
        const sideRows = Math.min(fitRows, knee.sideRows);
        for (const [band, x] of [[a, [contentW - halfW, contentW]], [b, [0, halfW]]] as Array<[Band, [number, number]]>) {
          const lines = best.bandLines.get(band.key)!;
          lines.slice(0, sideRows).forEach((l, j) => extra.push(place(l, x, y + j * rowPitch, band.sizePt, rowPitch)));
          if (band.key === knee.shortKey && sideRows < lines.length) carry.set(band.key, lines.slice(sideRows));
        }
        let yy = y + sideRows * rowPitch;
        const longBand = knee.longKey === a.key ? a : b;
        const longLines = best.bandLines.get(knee.longKey)!;
        if (sideRows < knee.sideRows) {
          // the page ended beside the shorter one: the rest of the longer one carries on at its column width
          if (sideRows < longLines.length) carry.set(knee.longKey, longLines.slice(sideRows));
        } else {
          const pitchL = best.bandPitch.get(knee.longKey)!;
          const fitFull = Math.max(0, Math.floor((contentH - yy) / pitchL));
          const takeFull = Math.min(fitFull, knee.full.length);
          knee.full.slice(0, takeFull).forEach((l, j) => extra.push(place(l, [0, contentW], yy + j * pitchL, longBand.sizePt, pitchL)));
          yy += takeFull * pitchL;
          if (takeFull < knee.full.length) {
            const rest = knee.full.slice(takeFull);
            carry.set(knee.longKey, setLines(wordsOfLines(rest), halfW, longBand.sizePt, longBand.fontFamily, rest[0].role, rest[0].unitId ?? knee.longKey));
          }
        }
        y = yy;
        continue;
      }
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
    commentaryBands: bands.map(b => ({ key: b.key, title: b.title, mark: markStyleOf.get(b) })),
  } as BookTypesetDocument;
}
