/**
 * Keter Core Typesetter Engine
 * Performs exact glyph advance line-breaking, paragraph composition,
 * and RTL right-aligned holy-book justification.
 */

import {
  ContentRole,
  ContentUnit,
  ParagraphIndentMode,
  ShapedWord,
  TextRun,
  TypesetLine,
} from '../types/typesetter';
import { HarfBuzzShaperEngine } from './harfbuzz-emulator';
import { DocxImporter } from './docx-importer';
import {
  TypesettingRulesConfig,
  TypesettingRulesEngine,
} from './typesetting-rules-engine';
import { ParagraphStyleSettings, ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';
import { isTalmudFolio } from './sefer-type';

/**
 * v0.10.50 — where the (k+1)-th word of a laid-out first line starts,
 * measured from the line's start: the opening word(s) plus the (justified)
 * space after each. Line 2 of a 'chalon_opening_word' paragraph starts there.
 */
/** v0.10.51 — גמ׳ / מתני׳ (with or without nikud) opening a Gemara/Mishnah section. */
export function isSectionMarkerWord(token: string): boolean {
  const bare = token.replace(/[\u0591-\u05C7]/g, '').replace(/[:.,;]+$/, '');
  return /^(גמ|מתני)['׳]$/.test(bare);
}

export function openingWordsIndentPt(line: Pick<TypesetLine, 'words' | 'extraSpacePerWord' | 'isJustified'>, count: number): number {
  const k = Math.max(1, Math.floor(count));
  const extra = line.isJustified ? line.extraSpacePerWord || 0 : 0;
  let x = 0;
  let seen = 0;
  for (const w of line.words) {
    if (w.isSpace) {
      if (seen >= 1) x += w.width + extra;
      continue;
    }
    if (seen === k) return x;
    seen++;
    x += w.width;
  }
  return x;
}

/**
 * Shared RTL indentation resolver for paragraph lines.
 * Keeps `hangingIndentPt` cleanly separate from `rightIndentPt` while supporting
 * standard, hanging, and Chalon ("window") second-line / multi-line indentation.
 * Chalon modes (v0.9.9 I2): 'chalon_second_line' indents line 2 only,
 * 'chalon_window' indents lines 2..1+chalonLineCount, 'chalon_all'
 * indents line 2 onward. All three read the chalon amount
 * (`chalonIndentPt`, default 18pt) — never the hanging amount.
 */
export function computeParagraphLineIndents(
  p: Partial<
    Pick<
      ParagraphStyleSettings,
      | 'firstLineIndentPt'
      | 'hangingIndentPt'
      | 'rightIndentPt'
      | 'leftIndentPt'
      | 'indentMode'
      | 'chalonIndentPt'
      | 'chalonLineCount'
    >
  >,
  lineIndexInUnit: number,
  /** v0.10.50 — 'chalon_opening_word': where line 1's second word starts (from the line's right edge). */
  openingIndentPt?: number
): {
  firstLineIndentPt: number;
  hangingIndentPt: number;
  rightIndentPt: number;
  leftIndentPt: number;
} {
  const baseRight = Math.max(0, p.rightIndentPt || 0);
  const baseLeft = Math.max(0, p.leftIndentPt || 0);
  const rawFirst = Math.max(0, p.firstLineIndentPt || 0);
  const rawHang = Math.max(0, p.hangingIndentPt || 0);
  const mode: ParagraphIndentMode | undefined = p.indentMode;

  if (!mode) {
    return {
      firstLineIndentPt: lineIndexInUnit === 0 ? rawFirst : 0,
      hangingIndentPt: lineIndexInUnit >= 1 ? rawHang : 0,
      rightIndentPt: baseRight,
      leftIndentPt: baseLeft,
    };
  }

  const chalonPts = Math.max(0, p.chalonIndentPt ?? (rawHang > 0 ? rawHang : 18));
  const chalonLines = Math.max(1, Math.min(6, Math.round(p.chalonLineCount ?? 2)));

  let firstLineIndentPt = 0;
  let hangingIndentPt = 0;
  if (mode === 'first_line') {
    firstLineIndentPt = lineIndexInUnit === 0 ? rawFirst : 0;
  } else if (mode === 'hanging') {
    hangingIndentPt = lineIndexInUnit >= 1 ? rawHang : 0;
  } else if (mode === 'chalon_second_line') {
    hangingIndentPt = lineIndexInUnit === 1 ? chalonPts : 0;
  } else if (mode === 'chalon_window') {
    hangingIndentPt = lineIndexInUnit >= 1 && lineIndexInUnit <= chalonLines ? chalonPts : 0;
  } else if (mode === 'chalon_opening_word') {
    // the window is exactly the opening word: line 2 starts under line 1's
    // second word (as in the printed sefarim); the fixed amount until known
    hangingIndentPt = lineIndexInUnit === 1 ? Math.max(0, openingIndentPt ?? chalonPts) : 0;
  } else if (mode === 'chalon_all') {
    // v0.9.9 (I2): chalon "line 2 onward" — every line after the first
    // takes the chalon indent. Distinct from 'hanging' (which uses the
    // hangingIndentPt amount) and from 'chalon_second_line' (line 2
    // only) / 'chalon_window' (lines 2..1+count). The catalog leaves
    // "second line only vs all following lines" ambiguous (§B4), so all
    // three chalon readings are offered and the default mode is 'none'.
    hangingIndentPt = lineIndexInUnit >= 1 ? chalonPts : 0;
  }

  return {
    firstLineIndentPt,
    hangingIndentPt,
    rightIndentPt: baseRight,
    leftIndentPt: baseLeft,
  };
}

import { TEAMIM_FALLBACK_FONT, fontLacksTeamim, wordHasTeamim } from './font-analyzer';
import { optimalBreaks, applyGlyphStretch, breaksWithLineAdjust, type BreakOptions } from './line-breaker';
import { stripModernPunctuation, stripDashesOnly, applyDivineDisplay, divineNoBreakAfter, gemaraKeyPhraseIndices, hagahBrackets, hagahRanges, rebracketHagah, unitLooksLikeHagah, applyTypography, hebrewOrLatin, parseReplacements, applyReplacements, breakRuleNoBreakAfter, specYes } from './sefer-text-rules';

/**
 * v0.10.66 — laid-out paragraphs kept between layouts (see
 * typesetContentUnit). Keys hold hashes, not the settings or the text.
 */
const PARAGRAPH_CACHE_MAX = 40000;
const paragraphLineCache = new Map<string, TypesetLine[]>();
const paragraphCacheStats = { hits: 0, misses: 0 };
let paragraphCacheEnabled = true;
const objectHashes = new WeakMap<object, string>();
/** cyrb53 — a fast 53-bit string hash (base 36) plus the length. */
export function hashString(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + str.length.toString(36);
}
/** A settings object's hash, worked out once per object (settings are read-only during a layout). */
function objectHash(o: object | undefined): string {
  if (!o) return '-';
  let h = objectHashes.get(o);
  if (h === undefined) {
    // time stamps say when a setting changed, not what it is
    h = hashString(JSON.stringify(o, (k, v) => (k === 'updatedAt' || k === 'createdAt' ? undefined : v)));
    objectHashes.set(o, h);
  }
  return h;
}
/**
 * A copy the page layout may change freely: lines and words are new
 * objects; glyph records are shared (they never change after shaping).
 */
function copyLines(lines: TypesetLine[]): TypesetLine[] {
  return lines.map(l => ({ ...l, words: l.words.map(w => ({ ...w })) }));
}
/** Forget laid-out paragraphs (fonts changed: every measurement changes). */
export function clearParagraphLineCache(): void {
  paragraphLineCache.clear();
  paragraphCacheStats.hits = 0;
  paragraphCacheStats.misses = 0;
}
/** For tests and the timing readout: paragraphs reused / laid out since the last reset. */
export function paragraphLineCacheStats(reset = false): { hits: number; misses: number; size: number } {
  const out = { ...paragraphCacheStats, size: paragraphLineCache.size };
  if (reset) {
    paragraphCacheStats.hits = 0;
    paragraphCacheStats.misses = 0;
  }
  return out;
}
/** Tests compare cached and uncached layouts. */
export function setParagraphLineCacheEnabled(on: boolean): void {
  paragraphCacheEnabled = on;
}

export class TypesetterEngine {
  private shaper: HarfBuzzShaperEngine;
  private rulesConfig?: TypesettingRulesConfig;
  private designSettings?: ProfessionalDesignSettings;
  private defaultFontSize: number;

  constructor(
    fontSize: number = 14,
    rulesConfig?: TypesettingRulesConfig,
    designSettings?: ProfessionalDesignSettings
  ) {
    this.defaultFontSize = fontSize;
    this.shaper = new HarfBuzzShaperEngine(fontSize);
    this.rulesConfig = rulesConfig;
    this.designSettings = designSettings;
  }

  public setDesignSettings(designSettings?: ProfessionalDesignSettings) {
    this.designSettings = designSettings;
    this.countStyleMemo.clear();
  }

  /** v0.10.79 — one style lookup per (role, unit) for the engine's life
   *  (the Shulchan Aruch planner sets a page's commentaries many times). */
  private styleMemoized(role: ContentRole, unitId: string): ReturnType<typeof DesignSettingsEngine.resolveStyle> {
    const k = `${role}|${unitId}`;
    let r = this.countStyleMemo.get(k);
    if (!r) {
      r = DesignSettingsEngine.resolveStyle(this.designSettings!, { role, unitId });
      this.countStyleMemo.set(k, r);
    }
    return r;
  }

  public getDesignSettings(): ProfessionalDesignSettings | undefined {
    return this.designSettings;
  }

  public setRulesConfig(rulesConfig?: TypesettingRulesConfig) {
    this.rulesConfig = rulesConfig;
  }

  public getRulesConfig(): TypesettingRulesConfig | undefined {
    return this.rulesConfig;
  }

  public setFontSize(fontSize: number) {
    this.defaultFontSize = fontSize;
    this.shaper.setFontSize(fontSize);
  }

  public getShaper(): HarfBuzzShaperEngine {
    return this.shaper;
  }

  /**
   * Shapes a single ContentUnit into non-space ShapedWords while preserving:
   * - unitId, role, linkedSourceId
   * - TextRun formatting (isBold, isItalic, isUnderline)
   * - Dibbur HaMatchil words (isDibbur = true, isBold = true for all words in the Dibbur)
   * - Paragraph end boundary (isParagraphEnd = true on the last word of the unit)
   */
  public shapeContentUnit(unit: ContentUnit): ShapedWord[] {
    const runs: TextRun[] =
      unit.textRuns && unit.textRuns.length > 0
        ? unit.textRuns
        : DocxImporter.buildRunsFromRawText(unit.rawText, unit.role, unit.dibburHamatchil);

    const words: ShapedWord[] = [];
    let globalWordIndex = 0;
    // The shaper's own family when no design settings resolve a style
    // (engines that size and set fonts themselves, e.g. Mikraot Gedolot).
    const baseFamily = this.shaper.getFontFamily();
    // Layout training T8 — the paragraph's opening word(s) bold (prose פתיח).
    const paraStyle = this.designSettings
      ? DesignSettingsEngine.resolveRoleAndUnitStyle(this.designSettings, unit.role, unit.id).paragraph
      : undefined;
    const openingBold = Math.max(0, Math.floor(paraStyle?.openingWordsBold ?? 0));
    // the paragraph's opening words: its leading bold run(s) (at most 8
    // words), or the first `openingWordsBold`
    const openingFace = paraStyle?.openingWordsFontFamily;
    const openingScale = paraStyle?.openingWordsScale ?? 1;
    let inOpening = true;
    // v0.10.51 — a "dibbur" run inside the Gemara/Mishnah (Word marks גמ׳ /
    // מתני׳ that way) is a section marker, not a commentary lemma: it keeps
    // the text's own font and size and is set bold, unless the book turns
    // that off (ravText.sectionMarkersBold = false). The same holds for a
    // bare גמ׳ / מתני׳ word that Word did not mark at all.
    const isCommentaryUnit = /comment/.test(String(unit.role)) || unit.role === 'dibbur_hamatchil';
    const markersBold = this.designSettings?.ravText?.sectionMarkersBold !== false;

    // Punctuation typed after a space ("כב א) :") stays on its word —
    // it may never start a line on its own.
    // v0.10.52 — the Gemara text of a Talmud book is set without modern
    // punctuation (quotes, ?, !, dashes) unless the book allows it.
    // v0.10.53 — Rashi and Tosafot lose their dashes (the one after the
    // dibbur too): the square-letter dibbur already marks where it ends.
    const talmudPlain =
      !!this.designSettings &&
      isTalmudFolio(this.designSettings, this.designSettings.layoutType) &&
      this.designSettings.ravText?.allowModernPunctuation !== true;
    const stripPunct = talmudPlain && unit.role === 'main_source';
    const stripDashes = talmudPlain && /comment/.test(String(unit.role));
    const runTokens = runs.map(run =>
      run.text
        .trim()
        .split(/\s+/)
        .map(t => (stripPunct ? stripModernPunctuation(t) : stripDashes ? stripDashesOnly(t) : t))
        .filter(Boolean)
        .reduce<string[]>((acc, t) => {
          if (acc.length > 0 && /^[:;,.!?׃\u05C3\u05C0)\]״"']+$/.test(t)) acc[acc.length - 1] += t;
          else acc.push(t);
          return acc;
        }, [])
    );
    // v0.10.83 — a word Word split across two runs (a change of formatting,
    // language or revision inside the word, very common with nikud) is ONE
    // word: with no space at the run boundary, the next run's first piece
    // joins the previous run's last word instead of becoming a word of its
    // own (which set a space in the middle of the word).
    // v0.10.91 (the user's Kedushat Levi: "כׇּל" came as three runs, "כ",
    // "ׇ", "ּל") — a run used up by such a join (a lone vowel mark) is
    // passed over, so the run after it still joins the word; and a piece
    // that starts with a vowel mark or cantillation always belongs to the
    // word before it (a mark has no letter of its own: it was set as a
    // "word" with no letter and the print-PDF check refused the export).
    const startsWithMark = (t: string) => /^[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/.test(t);
    for (let rIdx = 1; rIdx < runs.length; rIdx++) {
      const cur = runTokens[rIdx];
      if (!cur.length) continue;
      const mark = startsWithMark(cur[0]);
      if (!mark && /^\s/.test(runs[rIdx].text)) continue;
      if (!mark && cur.length === 1 && runs[rIdx].footnoteMarker !== undefined) continue;
      let p = rIdx - 1;
      while (p >= 0 && runTokens[p].length === 0 && (mark || !/\s/.test(runs[p].text))) p--;
      if (p < 0 || !runTokens[p].length) continue;
      if (!mark && (/\s$/.test(runs[p].text) || runs[p].footnoteMarker !== undefined)) continue;
      runTokens[p][runTokens[p].length - 1] += cur.shift()!;
    }
    // a mark that opens a word inside one run (a space typed before it)
    for (const toks of runTokens) {
      for (let i = toks.length - 1; i > 0; i--) {
        if (startsWithMark(toks[i])) {
          toks[i - 1] += toks[i];
          toks.splice(i, 1);
        }
      }
    }
    // v0.10.85 (the user's document: a lone ":" under the column) — a run
    // that opens with punctuation only (the closing colon in a run of its
    // own, after a space) joins the word before it: punctuation never
    // stands on a line by itself.
    for (let rIdx = 1; rIdx < runs.length; rIdx++) {
      const cur = runTokens[rIdx];
      if (!cur.length || !/^[:;,.!?׃\u05C3\u05C0)\]״"'⁝]+$/.test(cur[0])) continue;
      if (runs[rIdx].footnoteMarker !== undefined) continue;
      let p = rIdx - 1;
      while (p >= 0 && runTokens[p].length === 0) p--;
      if (p < 0 || runs[p].footnoteMarker !== undefined) continue;
      runTokens[p][runTokens[p].length - 1] += cur.shift()!;
    }
    // v0.10.49 — book-level text rules (all off unless the book sets them).
    const rules = this.textRulesFor(unit, runTokens.flat());

    for (let rIdx = 0; rIdx < runs.length; rIdx++) {
      const run = runs[rIdx];
      const tokens = runTokens[rIdx];
      for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
        const token = rules.text.get(globalWordIndex) ?? tokens[tIdx];

        let resolvedChar = undefined;
        if (this.designSettings) {
          const effRole = run.isDibbur && isCommentaryUnit ? 'dibbur_hamatchil' : unit.role;
          resolvedChar = DesignSettingsEngine.resolveRoleAndUnitStyle(
            this.designSettings,
            effRole,
            unit.id,
            globalWordIndex
          ).character;
          this.shaper.setFontFamily(resolvedChar.fontFamily);
          this.shaper.setFontSize(resolvedChar.fontSizePt);
          this.shaper.setFontWeight(resolvedChar.fontWeight);
          this.shaper.setTrackingEm(resolvedChar.trackingEm);
          this.shaper.setHorizontalScalePercent(resolvedChar.horizontalScalePercent);
          this.shaper.setWordSpacingRatio(resolvedChar.wordSpacingRatio);
          this.shaper.setOpenTypeFeatures(resolvedChar.openTypeFeatures);
        }

        // v0.9.8 Phase 2 — run-level semantic rendering, overriding the
        // resolved role style for this run only: citation spans render
        // slightly smaller (×0.85), Rema glosses in Rashi script.
        // The dibbur role style above is untouched (isDibbur wins the
        // role; a dibbur is never also a citation/rema run).
        let runFontFamily = resolvedChar?.fontFamily;
        let runFontSizePt = resolvedChar?.fontSizePt;
        if (run.isCitation && runFontSizePt) {
          runFontSizePt = Number((runFontSizePt * 0.85).toFixed(2));
        }
        if (run.isRemaGloss) runFontFamily = 'Noto Rashi Hebrew';
        // Layout training T3.6 — a word with teamim is set whole in a font
        // that has them when the run's font has none (never mark-by-mark).
        if (wordHasTeamim(token) && fontLacksTeamim(runFontFamily ?? resolvedChar?.fontFamily ?? baseFamily)) {
          runFontFamily = TEAMIM_FALLBACK_FONT;
        } else if (!resolvedChar && !run.isRemaGloss) {
          // No style resolver: go back to the base family after a teamim word.
          this.shaper.setFontFamily(baseFamily);
        }
        // v0.10.39 — the user's "fallback font for Latin and digits"
        // (typo.fallbackFont): a word with no Hebrew letter but with Latin
        // letters or digits is set in it.
        const latinFallback = this.designSettings?.bookSpec?.['typo.fallbackFont'];
        if (typeof latinFallback === 'string' && latinFallback && !/[\u0590-\u05FF]/.test(token) && /[A-Za-z0-9]/.test(token)) {
          runFontFamily = latinFallback;
        }
        // v0.10.49 — the dibbur's own font (dh.font), a hagah's smaller size (hagah.scale)
        if (run.isDibbur && rules.dibburFont) runFontFamily = rules.dibburFont;
        if (rules.hagah.has(globalWordIndex)) {
          const base = runFontSizePt ?? resolvedChar?.fontSizePt ?? this.defaultFontSize;
          runFontSizePt = Number((base * rules.hagahScale).toFixed(2));
        }
        if (runFontFamily) this.shaper.setFontFamily(runFontFamily);
        if (runFontSizePt) this.shaper.setFontSize(runFontSizePt);

        const isSectionMarker = !isCommentaryUnit && (Boolean(run.isDibbur) || (globalWordIndex === 0 && isSectionMarkerWord(token)));
        const effectiveIsBold = isSectionMarker
          ? markersBold || Boolean(resolvedChar?.isBold) || rules.bold.has(globalWordIndex)
          : (resolvedChar
              ? Boolean(resolvedChar.isBold || (!run.isDibbur && run.isBold) || globalWordIndex < openingBold)
              : Boolean(run.isBold || run.isDibbur)) || rules.bold.has(globalWordIndex);
        if (isSectionMarker && markersBold) {
          // slightly larger than the text, as in the printed Shas
          const scale = Number(this.designSettings?.ravText?.sectionMarkerScale ?? 1.2);
          const base = runFontSizePt ?? resolvedChar?.fontSizePt;
          if (base && Number.isFinite(scale) && scale > 0 && Math.abs(scale - 1) > 0.001) {
            runFontSizePt = Number((base * scale).toFixed(2));
            this.shaper.setFontSize(runFontSizePt);
          }
        }
        if (inOpening && (!effectiveIsBold || globalWordIndex >= 8)) inOpening = false;
        // the opening face and size: the paragraph's first word(s) only
        // (Word's bold run after it stays bold, at the body size)
        // v0.10.67 — the larger opening word without a face of its own too
        // (the user's one-column sefer: "the first word is bigger")
        if (inOpening && (openingFace || Math.abs(openingScale - 1) > 0.001) && globalWordIndex < Math.max(1, openingBold)) {
          if (openingFace) runFontFamily = openingFace;
          const base = runFontSizePt ?? resolvedChar?.fontSizePt;
          if (base && openingScale !== 1) runFontSizePt = Number((base * openingScale).toFixed(2));
          if (runFontFamily) this.shaper.setFontFamily(runFontFamily);
          if (runFontSizePt) this.shaper.setFontSize(runFontSizePt);
        }

        const shaped = this.shaper.shapeWord(token, {
          isBold: effectiveIsBold,
          isItalic: Boolean(run.isItalic || resolvedChar?.isItalic),
          isDibbur: Boolean(run.isDibbur) && isCommentaryUnit,
          unitId: unit.id,
          baselineShiftPt: resolvedChar?.baselineShiftPt,
        });
        shaped.unitId = unit.id;
        shaped.role = unit.role;
        shaped.linkedSourceId = unit.linkedSourceId;
        if (unit.linkedSourceId) {
          shaped.linkId = `link-${unit.id}-${unit.linkedSourceId}`;
        }
        shaped.isBold = effectiveIsBold;
        if (run.isDibbur && isCommentaryUnit) shaped.isDibbur = true;
        else if (isSectionMarker) shaped.isDibbur = false;
        if (isSectionMarker && effectiveIsBold) shaped.isSectionMarker = true;
        if (run.isCitation) shaped.isCitation = true;
        if (run.isRemaGloss) shaped.isRemaGloss = true;
        if (run.isItalic || resolvedChar?.isItalic) shaped.isItalic = true;
        if (run.isUnderline || resolvedChar?.isUnderline) shaped.isUnderline = true;
        if (run.isDibbur && rules.dibburUnderline) shaped.isUnderline = true;
        if (rules.noBreakAfter.has(globalWordIndex)) shaped.noBreakAfter = true;
        if (!resolvedChar && runFontFamily) shaped.fontFamily = runFontFamily;
        if (!resolvedChar && runFontSizePt && rules.hagah.has(globalWordIndex)) shaped.fontSizePt = runFontSizePt;
        if (resolvedChar) {
          shaped.fontFamily = runFontFamily ?? resolvedChar.fontFamily;
          shaped.fontSizePt = runFontSizePt ?? resolvedChar.fontSizePt;
          shaped.fontWeight = effectiveIsBold ? Math.max(700, resolvedChar.fontWeight) : resolvedChar.fontWeight;
          shaped.trackingEm = resolvedChar.trackingEm;
          shaped.wordSpacingRatio = resolvedChar.wordSpacingRatio;
          shaped.horizontalScalePercent = resolvedChar.horizontalScalePercent;
          shaped.baselineShiftPt = resolvedChar.baselineShiftPt;
          shaped.textColor = resolvedChar.textColor;
        }
        // If this TextRun carries a DOCX <w:footnoteReference>, attach it to the anchored word of the run
        if (run.footnoteMarker !== undefined && tIdx === tokens.length - 1) {
          shaped.footnoteMarker = run.footnoteMarker;
          shaped.footnoteUnitId = run.footnoteUnitId;
        }
        words.push(shaped);
        globalWordIndex++;
      }
    }

    // Restore base shaper font size if designSettings temporarily modified it
    if (this.designSettings) {
      this.shaper.setFontSize(this.defaultFontSize);
      this.shaper.setTrackingEm(0);
      this.shaper.setHorizontalScalePercent(100);
      this.shaper.setWordSpacingRatio(1.0);
    }

    // Punctuation that arrived as its own run (after a citation run:
    // "(עירובין כב א)" + " : היום") joins the word before it.
    for (let i = words.length - 1; i > 0; i--) {
      const w = words[i];
      if (w.footnoteMarker === undefined && /^[:;,.!?׃\u05C3\u05C0)\]״"']+$/.test(w.text)) {
        const prev = words[i - 1];
        prev.text += w.text;
        prev.width += w.width;
        words.splice(i, 1);
      }
    }

    if (words.length > 0) {
      words[words.length - 1].isParagraphEnd = true;
    }

    return words;
  }

  /**
   * v0.10.49 — the book's text rules for one unit's tokens (all off unless
   * the book sets them in bookSpec): Divine Name display and no-break,
   * Gemara key phrases in bold, hagah brackets and size, dibbur font and
   * underline. Returns per-token replacements and flags by word index.
   */
  private textRulesFor(unit: ContentUnit, tokens: string[]) {
    const spec = (this.designSettings?.bookSpec ?? {}) as Record<string, unknown>;
    const text = new Map<number, string>();
    const bold = new Set<number>();
    const hagah = new Set<number>();
    let noBreakAfter = new Set<number>();
    const isNote = unit.role === 'footnote';
    const isHeading = ['chapter', 'main_title', 'heading', 'subheading', 'siman', 'subtitle'].includes(unit.role);
    // v0.10.66 — typography (״ ׳ ־ the Hebrew or the Latin way) and automatic replacements
    const typo = { quotes: hebrewOrLatin(spec['typo.quotes']), geresh: hebrewOrLatin(spec['typo.geresh']), maqaf: hebrewOrLatin(spec['typo.maqaf']) };
    const replacements = parseReplacements(spec['typo.autoReplace']);
    if (typo.quotes || typo.geresh || typo.maqaf || replacements.length) {
      tokens.forEach((t, i) => {
        let out = replacements.length ? applyReplacements(t, replacements) : t;
        out = applyTypography(out, typo);
        if (out !== t) text.set(i, out);
      });
    }
    const display = spec['divine.display'];
    if (typeof display === 'string' && display && display !== 'מלא') {
      tokens.forEach((t, i) => {
        const src = text.get(i) ?? t;
        const out = applyDivineDisplay(src, display);
        if (out !== src) text.set(i, out);
      });
    }
    const current = tokens.map((t, i) => text.get(i) ?? t);
    if (spec['divine.noBreak'] === true || spec['divine.noBreak'] === 'כן' || spec['divine.noBreak'] === 'true') {
      noBreakAfter = divineNoBreakAfter(current);
    }
    // v0.10.66 — line-break rules of the book spec
    const phrases = typeof spec['break.noBreakList'] === 'string' ? (spec['break.noBreakList'] as string).split(/[\n,;]+/).map(x => x.trim()).filter(Boolean) : [];
    const breakOpts = {
      noBreakNumber: specYes(spec['break.noBreakNumber']),
      noBreakAbbrev: specYes(spec['break.noBreakAbbrev']),
      noSingleWordLastLine: specYes(spec['break.noSingleWordLastLine']) && !isHeading,
      phrases,
    };
    if (breakOpts.noBreakNumber || breakOpts.noBreakAbbrev || breakOpts.noSingleWordLastLine || phrases.length) {
      for (const i of breakRuleNoBreakAfter(current, breakOpts)) noBreakAfter.add(i);
    }
    if ((spec['gemara.keyPhrasesBold'] === true || spec['gemara.keyPhrasesBold'] === 'true') && !isNote && !isHeading) {
      for (const i of gemaraKeyPhraseIndices(current)) bold.add(i);
    }
    const br = hagahBrackets(typeof spec['hagah.mark'] === 'string' ? (spec['hagah.mark'] as string) : undefined);
    if (br && !isHeading) {
      for (const [a, b] of hagahRanges(current, unitLooksLikeHagah(unit.styleName, current[0]))) {
        for (let i = a; i <= b; i++) hagah.add(i);
        const [first, last] = rebracketHagah(current[a], current[b], a === b, br);
        text.set(a, first);
        if (b !== a) text.set(b, last);
      }
    }
    const scaleRaw = Number(spec['hagah.scale']);
    const hagahScale = Number.isFinite(scaleRaw) && scaleRaw >= 40 && scaleRaw <= 150 ? scaleRaw / 100 : 0.85;
    const dibburFont = typeof spec['dh.font'] === 'string' && spec['dh.font'] ? (spec['dh.font'] as string) : undefined;
    const dibburUnderline = spec['dh.underline'] === true || spec['dh.underline'] === 'true';
    return { text, bold, hagah, hagahScale: br ? hagahScale : 1, noBreakAfter, dibburFont, dibburUnderline };
  }

  /**
   * Shapes an ordered array of ContentUnits into a structured sequence of ShapedWords
   * without flattening or losing unit identity, Dibbur HaMatchil, or link associations.
   */
  public shapeUnitSequence(units: ContentUnit[]): ShapedWord[] {
    const allWords: ShapedWord[] = [];
    for (const unit of units) {
      allWords.push(...this.shapeContentUnit(unit));
    }
    return allWords;
  }

  /**
   * Typesets a single ContentUnit into lines while preserving its TextRuns and Dibbur HaMatchil
   */
  public typesetContentUnit(
    unit: ContentUnit,
    targetWidth: number,
    lineHeight?: number,
    justify: boolean = true
  ): TypesetLine[] {
    // v0.10.66 — re-layout only what changed: a paragraph whose text,
    // style and width are the same as in the last layout keeps its lines
    // (shaping and line breaking are most of a layout's time).
    if (unit.layoutSkipLines !== undefined || unit.layoutKeepLines !== undefined) {
      // v0.10.66 — page locks: the whole paragraph's lines, then only the
      // part placed in this stretch of the book
      const { layoutSkipLines, layoutKeepLines, ...whole } = unit;
      return this.typesetContentUnit(whole as ContentUnit, targetWidth, lineHeight, justify).slice(layoutSkipLines ?? 0, layoutKeepLines);
    }
    const key = paragraphCacheEnabled ? this.paragraphKey(unit, targetWidth, lineHeight, justify) : '';
    if (key) {
      const hit = paragraphLineCache.get(key);
      if (hit) {
        paragraphLineCache.delete(key);
        paragraphLineCache.set(key, hit);
        paragraphCacheStats.hits++;
        return copyLines(hit);
      }
    }
    // the shaper's font is set per word while shaping: put it back, so the
    // next paragraph's key (and its lines) never depend on which paragraph
    // before it was re-used and which was laid out
    const sh = this.shaper;
    const saved = [sh.getFontSize(), sh.getFontFamily(), sh.getFontWeight(), sh.getTrackingEm(), sh.getHorizontalScalePercent(), sh.getWordSpacingRatio()] as const;
    const lines = this.typesetContentUnitUncached(unit, targetWidth, lineHeight, justify);
    if (sh.getFontSize() !== saved[0]) sh.setFontSize(saved[0]);
    if (sh.getFontFamily() !== saved[1]) sh.setFontFamily(saved[1]);
    if (sh.getFontWeight() !== saved[2]) sh.setFontWeight(saved[2]);
    if (sh.getTrackingEm() !== saved[3]) sh.setTrackingEm(saved[3]);
    if (sh.getHorizontalScalePercent() !== saved[4]) sh.setHorizontalScalePercent(saved[4]);
    if (sh.getWordSpacingRatio() !== saved[5]) sh.setWordSpacingRatio(saved[5]);
    if (key) {
      paragraphCacheStats.misses++;
      if (paragraphLineCache.size >= PARAGRAPH_CACHE_MAX) {
        const oldest = paragraphLineCache.keys().next().value;
        if (oldest !== undefined) paragraphLineCache.delete(oldest);
      }
      paragraphLineCache.set(key, copyLines(lines));
    }
    return lines;
  }

  /** Everything a paragraph's lines depend on, as one key. */
  private paragraphKey(unit: ContentUnit, targetWidth: number, lineHeight: number | undefined, justify: boolean): string {
    const s = this.shaper;
    return [
      objectHash(this.designSettings),
      objectHash(this.rulesConfig),
      this.defaultFontSize,
      s.getFontSize(),
      s.getFontFamily(),
      s.getFontWeight(),
      s.getTrackingEm(),
      s.getHorizontalScalePercent(),
      s.getWordSpacingRatio(),
      targetWidth,
      lineHeight ?? '',
      justify ? 1 : 0,
      hashString(JSON.stringify(unit)),
    ].join('|');
  }

  private typesetContentUnitUncached(
    unit: ContentUnit,
    targetWidth: number,
    lineHeight?: number,
    justify: boolean = true
  ): TypesetLine[] {
    const unitWords = this.shapeContentUnit(unit);
    if (unitWords.length === 0 || targetWidth <= 10) return [];
    return this.typesetShapedWords(
      unitWords,
      targetWidth,
      unit.role,
      unit.id,
      lineHeight,
      justify
    );
  }

  /**
   * Composes pre-shaped words (preserving isDibbur, isBold, unitId, linkedSourceId, isParagraphEnd)
   * into justified TypesetLines.
   */
  /**
   * Layout training T13 — the NUMBER of first-fit lines words[from..to)
   * make at `targetWidth`: exactly the break rule of typesetShapedWords
   * (greedy path: heading isolation, per-line indents, per-word space),
   * without building lines, justifying or styling them. The Gemara knee
   * planner asks this tens of thousands of times per page; going through
   * the full typesetter for a count made each page take seconds.
   */
  public countGreedyLines(
    words: ShapedWord[],
    from: number,
    to: number,
    targetWidth: number,
    defaultRole: ContentRole = 'main_source',
    defaultUnitId: string = 'unit-1'
  ): number {
    if (to <= from || targetWidth <= 10) return 0;
    // Memos live on the engine (one engine serves one layout pass, its
    // settings do not change during it): the planner calls this ~20,000
    // times per page.
    const ck = `${defaultRole}|${defaultUnitId}`;
    let isolate = this.countIsolateMemo.get(ck);
    if (isolate === undefined) {
      isolate = Boolean(
        TypesettingRulesEngine.resolveRule<boolean>('headings.isolateFromBodyLine', { role: defaultRole, unitId: defaultUnitId }, this.rulesConfig).value
      );
      this.countIsolateMemo.set(ck, isolate);
    }
    if (this.countBaseSpace === undefined) this.countBaseSpace = this.shaper.shapeWord(' ').width;
    const baseSpace = this.countBaseSpace;
    const styleMemo = this.countStyleMemo;
    const indentMemo = this.countIndentMemo;
    const styleOf = (role: ContentRole, unitId: string) => {
      const k = `${role}|${unitId}`;
      let r = styleMemo.get(k);
      if (!r) {
        r = DesignSettingsEngine.resolveStyle(this.designSettings!, { role, unitId });
        styleMemo.set(k, r);
      }
      return r;
    };
    const availFor = (role: ContentRole, unitId: string, lineIndexInUnit: number): number => {
      if (!this.designSettings) return targetWidth;
      const k = `${role}|${unitId}|${Math.min(lineIndexInUnit, 12)}|${targetWidth}`;
      let w = indentMemo.get(k);
      if (w === undefined) {
        const ind = computeParagraphLineIndents(styleOf(role, unitId).paragraph, lineIndexInUnit);
        w = Math.max(40, targetWidth - ind.firstLineIndentPt - ind.hangingIndentPt - ind.rightIndentPt - ind.leftIndentPt);
        indentMemo.set(k, w);
      }
      return w;
    };
    const isHead = (r?: ContentRole) => r === 'chapter' || r === 'heading' || r === 'main_title' || r === 'siman';
    let count = 0;
    let tailUnit: string | undefined;
    let tailCount = 0;
    let curRole: ContentRole | undefined;
    let curUnit: string | undefined;
    let curLineIdx = -1;
    let curAvail = targetWidth;
    let curWs = 1.0;
    let curFs = this.defaultFontSize;
    let lineFirst: ShapedWord | null = null; // first word of the line being built
    let prev: ShapedWord | null = null;
    let width = 0;
    // v0.10.50 — where each unit starts in this run ('chalon_opening_word')
    const unitStartIdx = new Map<string, number>();
    for (let i = from; i < to; i++) {
      const word = words[i];
      if (word.isSpace) continue;
      if (word.unitId && !unitStartIdx.has(word.unitId)) unitStartIdx.set(word.unitId, i);
      const force =
        isolate && prev !== null && prev.unitId !== word.unitId && (isHead(prev.role) || word.role === 'chapter' || word.role === 'heading');
      const candRole = (lineFirst ? lineFirst.role : word.role) ?? defaultRole;
      const candUnit = (lineFirst ? lineFirst.unitId : word.unitId) ?? defaultUnitId;
      const lineIndexInUnit = count > 0 && tailUnit === candUnit ? tailCount : 0;
      // the style of the current line changes rarely: look it up only then
      if (candRole !== curRole || candUnit !== curUnit || lineIndexInUnit !== curLineIdx) {
        curRole = candRole;
        curUnit = candUnit;
        curLineIdx = lineIndexInUnit;
        curAvail = availFor(candRole, candUnit, lineIndexInUnit);
        if (this.designSettings) {
          const st = styleOf(candRole, candUnit);
          curWs = st.character.wordSpacingRatio ?? 1.0;
          curFs = st.character.fontSizePt ?? this.defaultFontSize;
          const start = unitStartIdx.get(candUnit);
          if (lineIndexInUnit === 1 && st.paragraph.indentMode === 'chalon_opening_word' && start !== undefined && (start > from || from === 0 || words[from - 1]?.unitId !== candUnit)) {
            // line 2 starts under line 1's second word (natural spacing here)
            const k = Math.max(1, Math.floor(st.paragraph.chalonWordCount ?? st.paragraph.openingWordsBold ?? 1));
            let nat = 0;
            let n = 0;
            for (let j = start; j < to && n < k; j++) {
              const w = words[j];
              if (w.isSpace) continue;
              nat += w.width + Math.max(1.5, (w.fontSizePt ?? curFs) * 0.32 * (w.wordSpacingRatio ?? curWs));
              n++;
            }
            const ind = computeParagraphLineIndents(st.paragraph, 1, nat);
            curAvail = Math.max(40, targetWidth - ind.firstLineIndentPt - ind.hangingIndentPt - ind.rightIndentPt - ind.leftIndentPt);
          }
        }
      }
      const avail = curAvail;
      const space = this.designSettings
        ? Math.max(1.5, (word.fontSizePt ?? curFs) * 0.32 * (word.wordSpacingRatio ?? curWs))
        : baseSpace;
      const need = lineFirst ? space : 0;
      if (lineFirst && (force || width + need + word.width > avail)) {
        const u = lineFirst.unitId ?? defaultUnitId;
        count++;
        if (u === tailUnit) tailCount++;
        else {
          tailUnit = u;
          tailCount = 1;
        }
        lineFirst = word;
        width = word.width;
      } else {
        if (!lineFirst) lineFirst = word;
        width += need + word.width;
      }
      prev = word;
    }
    if (lineFirst) count++;
    // v0.10.64 — a paragraph the line tool loosened takes its extra lines in the plan too
    const adj = this.lineAdjustments();
    if (adj) {
      unitStartIdx.forEach((_, u) => {
        if ((adj[u] ?? 0) > 0) count += adj[u];
      });
    }
    return count;
  }

  private countIsolateMemo = new Map<string, boolean>();
  private countBaseSpace: number | undefined;
  private countStyleMemo = new Map<string, ReturnType<typeof DesignSettingsEngine.resolveStyle>>();
  private countIndentMemo = new Map<string, number>();

  /** 'optimal' (Knuth–Plass, default) or 'greedy' (first fit, legacy). */
  public lineBreaking(): 'optimal' | 'greedy' {
    const m = (this.designSettings as { lineBreaking?: string } | undefined)?.lineBreaking ?? TypesetterEngine.defaultLineBreaking;
    return m === 'greedy' ? 'greedy' : 'optimal';
  }

  /** v0.10.64 — per-paragraph line adjustments of the line tool (unitId → ±lines). */
  public lineAdjustments(): Record<string, number> | null {
    const m = this.designSettings?.lineAdjust;
    return m && Object.keys(m).length ? m : null;
  }

  /** v0.10.64 — the most letters may be widened in a justified line (%). */
  public glyphMaxPct(): number {
    const spec = this.designSettings?.bookSpec;
    const raw = spec?.['linetool.glyphMax'] ?? spec?.['just.maxStretch'];
    const v = raw === undefined || raw === '' ? NaN : Number(raw);
    return Number.isFinite(v) && v >= 0 ? Math.min(6, v) : 2.5;
  }

  /** v0.10.64 — side headings (one-column books only; other engines set their own heights). */
  public isSideHeadingRole(role: string | undefined): boolean {
    const sh = this.designSettings?.sideHeadings;
    if (!sh || !role || !sh.roles?.includes(role)) return false;
    if (this.designSettings?.layout?.layoutType !== 'single_column') return false;
    // the outer margin must hold a narrow column (14 mm + the gap + air at
    // the edge); a narrower margin keeps the headings in the text
    const outside = Number(this.designSettings?.pageLayout?.marginOutsidePt);
    const need = (14 + Math.max(0, sh.gapMm ?? 3)) * (72 / 25.4) + 6;
    return !Number.isFinite(outside) || outside >= need;
  }

  /** How far word spaces may shrink when the line tool tightens a paragraph. */
  public lineToolShrink(): number {
    const v = Number(this.designSettings?.bookSpec?.['just.wordSpaceMin']);
    const min = Number.isFinite(v) && v > 0 ? v : 70;
    return Math.min(0.5, Math.max(0.2, 1 - min / 100));
  }

  /** Book default when a book sets no `lineBreaking` (tests compare both). */
  public static defaultLineBreaking: 'optimal' | 'greedy' = 'optimal';

  private computeOptimalBreaks(
    words: ShapedWord[],
    targetWidth: number,
    defaultRole: ContentRole,
    defaultUnitId: string,
    isolateHeadings: boolean,
    baseSpace: number
  ): Set<number> | null {
    const n = words.length;
    if (n < 3) return null;
    const isHeading = (r?: ContentRole) => r === 'chapter' || r === 'heading' || r === 'main_title' || r === 'siman';
    const forced = new Set<number>();
    for (let i = 0; i + 1 < n; i++) {
      const a = words[i], b = words[i + 1];
      if (isolateHeadings && a.unitId !== b.unitId && (isHeading(a.role) || isHeading(b.role))) forced.add(i);
    }
    // Per-word style lookups (cached per unit / role).
    const styleCache = new Map<string, { firstW: number; restW: number; space: number; chalon: boolean }>();
    const styleFor = (w: ShapedWord) => {
      const role = w.role ?? defaultRole;
      const unitId = w.unitId ?? defaultUnitId;
      const key = `${role}|${unitId}`;
      let st = styleCache.get(key);
      if (!st) {
        if (this.designSettings) {
          const res = this.styleMemoized(role, unitId);
          const i0 = computeParagraphLineIndents(res.paragraph, 0);
          const i1 = computeParagraphLineIndents(res.paragraph, 1);
          const sub = (ind: typeof i0) => Math.max(40, targetWidth - ind.firstLineIndentPt - ind.hangingIndentPt - ind.rightIndentPt - ind.leftIndentPt);
          const fSize = w.fontSizePt ?? res.character.fontSizePt ?? this.defaultFontSize;
          const ws = w.wordSpacingRatio ?? res.character.wordSpacingRatio ?? 1.0;
          st = { firstW: sub(i0), restW: sub(i1), space: Math.max(1.5, fSize * 0.32 * ws), chalon: res.paragraph.indentMode === 'chalon_window' || res.paragraph.indentMode === 'chalon_opening_word' };
        } else {
          st = { firstW: targetWidth, restW: targetWidth, space: baseSpace, chalon: false };
        }
        styleCache.set(key, st);
      }
      return st;
    };
    // A window (chalon) indent depends on the line count: keep first fit there.
    // one lookup per word (the breaker asks for these in its inner loop)
    const stOf = words.map(styleFor);
    if (stOf.some(st => st.chalon)) return null;
    const widths = words.map(w => w.width);
    const spaceOf = (i: number) => stOf[i].space;
    const availOf = (a: number) => {
      const st = stOf[a];
      const firstOfUnit = a === 0 || words[a - 1].unitId !== words[a].unitId || forced.has(a - 1);
      return firstOfUnit ? st.firstW : st.restW;
    };
    const baseOpts: BreakOptions = words.some(w => w.noBreakAfter)
      ? { noBreakAfter: new Set(words.flatMap((w, i) => (w.noBreakAfter ? [i] : []))) }
      : {};
    // v0.10.64 — the line tool: paragraphs the user told to win or lose lines
    const adjust = this.lineAdjustments();
    const adjusted: Array<{ first: number; last: number; delta: number; shrink: number }> = [];
    if (adjust) {
      const span = new Map<string, { first: number; last: number }>();
      words.forEach((w, i) => {
        if (!w.unitId || !adjust[w.unitId]) return;
        const sp = span.get(w.unitId);
        if (sp) sp.last = i;
        else span.set(w.unitId, { first: i, last: i });
      });
      const shrink = this.lineToolShrink();
      span.forEach((sp, u) => adjusted.push({ ...sp, delta: adjust[u], shrink }));
    }
    const ends = adjusted.length
      ? breaksWithLineAdjust(o => optimalBreaks(widths, spaceOf, availOf, forced, o), baseOpts, adjusted)
      : optimalBreaks(widths, spaceOf, availOf, forced, baseOpts);
    return new Set(ends.filter(e => e < n - 1));
  }

  public typesetShapedWords(
    nonSpaceWords: ShapedWord[],
    targetWidth: number,
    defaultRole: ContentRole = 'main_source',
    defaultUnitId: string = 'unit-1',
    lineHeight?: number,
    justify: boolean = true,
    /** Override the book's line breaking for this call (planner counts use 'greedy'). */
    breaking?: 'optimal' | 'greedy',
    /** Only the number of lines matters (planner probes): skip the finishing pass. */
    countOnly: boolean = false
  ): TypesetLine[] {
    if (nonSpaceWords.length === 0 || targetWidth <= 10) return [];

    // One style lookup per (role, unit) for this call — it was resolved
    // again for every word (T13: the Gemara engine calls this thousands of
    // times while it searches for the knee). Read-only here.
    const styleMemo = new Map<string, ReturnType<typeof DesignSettingsEngine.resolveStyle>>();
    const styleOf = (role: ContentRole | string, unitId: string) => {
      const k = `${role}|${unitId}`;
      let r = styleMemo.get(k);
      if (!r) {
        r = this.styleMemoized(role as ContentRole, unitId);
        styleMemo.set(k, r);
      }
      return r;
    };

    // How many lines of `unitId` end the list so far (its line index in the
    // unit) — kept as a running count; walking back over the lines for
    // every word was quadratic in paragraph length.
    let tailUnit: string | undefined;
    let tailCount = 0;
    const runOf = (unitId: string): number => (lines.length > 0 && tailUnit === unitId ? tailCount : 0);
    // v0.10.50 — 'chalon_opening_word': line 2 of a unit starts under its
    // first line's second word, measured once that line is set.
    const openingIndent = new Map<string, number>();
    const noteLinePushed = () => {
      const last = lines[lines.length - 1];
      const u = last.unitId;
      if (u === tailUnit) tailCount++;
      else {
        tailUnit = u;
        tailCount = 1;
        if (this.designSettings && u) {
          const para = styleOf(last.role ?? defaultRole, u).paragraph;
          if (para.indentMode === 'chalon_opening_word') {
            openingIndent.set(u, openingWordsIndentPt(last, para.chalonWordCount ?? para.openingWordsBold ?? 1));
          }
        }
      }
    };

    const effectiveLineHeight = lineHeight ?? this.shaper.getLineHeight();
    const spaceWord = this.shaper.shapeWord(' ');
    const lines: TypesetLine[] = [];
    let currentWords: ShapedWord[] = [];
    let currentWidth = 0;
    let lineIdx = 0;

    const isolateHeadingRule = TypesettingRulesEngine.resolveRule<boolean>(
      'headings.isolateFromBodyLine',
      { role: defaultRole, unitId: defaultUnitId },
      this.rulesConfig
    );
    const neverJustifyHeadingRule = TypesettingRulesEngine.resolveRule<boolean>(
      'headings.neverJustifyHeading',
      { role: defaultRole, unitId: defaultUnitId },
      this.rulesConfig
    );
    const maxDeficitRule = TypesettingRulesEngine.resolveRule<number>(
      'lineQuality.maxJustifyDeficitRatioStandard',
      { role: defaultRole, unitId: defaultUnitId },
      this.rulesConfig
    );
    const minFinalWordsRule = TypesettingRulesEngine.resolveRule<number>(
      'paragraph.minFinalLineWords',
      { role: defaultRole, unitId: defaultUnitId },
      this.rulesConfig
    );

    // Layout training T10 — total-fit (Knuth–Plass) breaks, chosen for the
    // whole paragraph at once. 'greedy' keeps the old first-fit breaker.
    const breakAfter = justify && (breaking ?? this.lineBreaking()) === 'optimal'
      ? this.computeOptimalBreaks(nonSpaceWords, targetWidth, defaultRole, defaultUnitId, Boolean(isolateHeadingRule.value), spaceWord.width)
      : null;

    for (let i = 0; i < nonSpaceWords.length; i++) {
      const word = nonSpaceWords[i];
      const prevNonSpace =
        currentWords.length > 0 ? currentWords[currentWords.length - 1] : null;

      // If unitId changed and previous unit was a heading/chapter, force a line break!
      const forceParagraphBreak =
        Boolean(isolateHeadingRule.value) &&
        prevNonSpace &&
        prevNonSpace.unitId !== word.unitId &&
        (prevNonSpace.role === 'chapter' ||
          prevNonSpace.role === 'heading' ||
          prevNonSpace.role === 'main_title' ||
          prevNonSpace.role === 'siman' ||
          word.role === 'chapter' ||
          word.role === 'heading');

      const candidateRole = currentWords.length > 0 ? (currentWords[0].role ?? defaultRole) : (word.role ?? defaultRole);
      const candidateUnitId = currentWords.length > 0 ? (currentWords[0].unitId ?? defaultUnitId) : (word.unitId ?? defaultUnitId);
      const lineIndexInUnit = runOf(candidateUnitId);
      let lineAvailableWidth = targetWidth;
      let unitSpaceWidth = spaceWord.width;
      if (this.designSettings) {
        const resStyle = styleOf(candidateRole, candidateUnitId);
        const ind = computeParagraphLineIndents(resStyle.paragraph, lineIndexInUnit, openingIndent.get(candidateUnitId));
        lineAvailableWidth = Math.max(
          40,
          targetWidth - ind.firstLineIndentPt - ind.hangingIndentPt - ind.rightIndentPt - ind.leftIndentPt
        );
        const wsRatio = word.wordSpacingRatio ?? resStyle.character.wordSpacingRatio ?? 1.0;
        const fSize = word.fontSizePt ?? resStyle.character.fontSizePt ?? this.defaultFontSize;
        unitSpaceWidth = Math.max(1.5, fSize * 0.32 * wsRatio);
      }

      const spaceNeeded = currentWords.length > 0 ? unitSpaceWidth : 0;

      const wantsBreak = breakAfter
        ? breakAfter.has(i - 1)
        : currentWidth + spaceNeeded + word.width > lineAvailableWidth;
      if ((forceParagraphBreak || wantsBreak) && currentWords.length > 0) {
        const lineRole = currentWords[0].role ?? defaultRole;
        const lineUnitId = currentWords[0].unitId ?? defaultUnitId;
        const isHeadingLine =
          Boolean(neverJustifyHeadingRule.value) &&
          (lineRole === 'chapter' || lineRole === 'heading' || lineRole === 'main_title');
        const spaceCount = currentWords.filter(w => w.isSpace).length;
        const deficit = lineAvailableWidth - currentWidth;
        let extraSpace = 0;
        let isJustified = false;

        if (
          justify &&
          !isHeadingLine &&
          !forceParagraphBreak &&
          spaceCount > 0 &&
          // T10: a line the optimal breaker set slightly tight (spaces
          // shrunk ≤ 20%) is justified too — its deficit is negative.
          ((deficit > 0 && (breakAfter || deficit < lineAvailableWidth * maxDeficitRule.value)) ||
            (breakAfter !== null && deficit < 0))
        ) {
          extraSpace = deficit / spaceCount;
          isJustified = true;
          currentWidth = lineAvailableWidth;
        }

        lines.push({
          lineIndex: lineIdx++,
          words: [...currentWords],
          width: currentWidth,
          targetWidth: lineAvailableWidth,
          xStart: 0,
          yBaseline: 0,
          height: effectiveLineHeight,
          ascent: this.shaper.getAscent(),
          descent: this.shaper.getDescent(),
          isLastLine: Boolean(forceParagraphBreak),
          isJustified,
          extraSpacePerWord: extraSpace,
          role: lineRole,
          unitId: lineUnitId,
        });
        noteLinePushed();

        currentWords = [word];
        currentWidth = word.width;
      } else {
        if (currentWords.length > 0) {
          currentWords.push({ ...spaceWord, width: unitSpaceWidth });
          currentWidth += unitSpaceWidth;
        }
        currentWords.push(word);
        currentWidth += word.width;
      }
    }

    if (currentWords.length > 0) {
      const lineRole = currentWords[0].role ?? defaultRole;
      const lineUnitId = currentWords[0].unitId ?? defaultUnitId;
      const lineIndexInUnit = runOf(lineUnitId);
      let lastLineAvailableWidth = targetWidth;
      if (this.designSettings) {
        const resPara = styleOf(lineRole, lineUnitId).paragraph;
        const ind = computeParagraphLineIndents(resPara, lineIndexInUnit, openingIndent.get(lineUnitId));
        lastLineAvailableWidth = Math.max(
          40,
          targetWidth - ind.firstLineIndentPt - ind.hangingIndentPt - ind.rightIndentPt - ind.leftIndentPt
        );
      }
      lines.push({
        lineIndex: lineIdx++,
        words: [...currentWords],
        width: currentWidth,
        targetWidth: lastLineAvailableWidth,
        xStart: 0,
        yBaseline: 0,
        height: effectiveLineHeight,
        ascent: this.shaper.getAscent(),
        descent: this.shaper.getDescent(),
        isLastLine: true,
        isJustified: false,
        extraSpacePerWord: 0,
        role: lineRole,
        unitId: lineUnitId,
      });
      noteLinePushed();
    }

    // Line counting (planner probes) needs no justification / styling pass.
    if (countOnly) return lines;

    // Local 2-Line Tail Reflow:
    // If the final line of a paragraph/unit is an isolated 1-word tail (or tiny heading fragment like "א׳")
    // and the immediately preceding line belongs to the same unit and has >= 3 real words,
    // pull the last real word from the preceding line onto the final line so the final line has 2 words,
    // provided both lines fit within targetWidth and the preceding line's word spacing remains comfortable.
    if (minFinalWordsRule.value >= 2) {
      for (let k = 1; k < lines.length; k++) {
        const currLine = lines[k];
        const prevLine = lines[k - 1];
        if (!currLine.isLastLine || currLine.unitId !== prevLine.unitId) continue;

        const currReal = currLine.words.filter(w => !w.isSpace && w.text.trim().length > 0);
        const prevReal = prevLine.words.filter(w => !w.isSpace && w.text.trim().length > 0);

        if (currReal.length === 1 && prevReal.length >= 3) {
          const movedWord = prevReal[prevReal.length - 1];
          const newCurrNaturalW = movedWord.width + spaceWord.width + currReal[0].width;
          if (newCurrNaturalW <= currLine.targetWidth) {
            const remainingPrevReal = prevReal.slice(0, -1);
            const newPrevNaturalW =
              remainingPrevReal.reduce((s, w) => s + w.width, 0) +
              Math.max(0, remainingPrevReal.length - 1) * spaceWord.width;
            const isHeading =
              prevLine.role === 'chapter' ||
              prevLine.role === 'heading' ||
              prevLine.role === 'main_title' ||
              prevLine.role === 'siman';
            const prevGaps = Math.max(1, remainingPrevReal.length - 1);
            const prevExtra = (prevLine.targetWidth - newPrevNaturalW) / prevGaps;

            if (isHeading || !justify || prevExtra <= this.shaper.getFontSize() * 1.45) {
              // Rebuild prevLine words
              const rebuiltPrevWords: ShapedWord[] = [];
              for (let wIdx = 0; wIdx < remainingPrevReal.length; wIdx++) {
                if (wIdx > 0) rebuiltPrevWords.push({ ...spaceWord });
                rebuiltPrevWords.push(remainingPrevReal[wIdx]);
              }
              prevLine.words = rebuiltPrevWords;
              if (justify && !isHeading && remainingPrevReal.length > 1) {
                prevLine.width = prevLine.targetWidth;
                prevLine.isJustified = true;
                prevLine.extraSpacePerWord = Math.max(0, prevExtra);
              } else {
                prevLine.width = newPrevNaturalW;
                prevLine.isJustified = false;
                prevLine.extraSpacePerWord = 0;
              }

              // Rebuild currLine words with [movedWord, space, currReal[0]]
              currLine.words = [movedWord, { ...spaceWord }, currReal[0]];
              currLine.width = newCurrNaturalW;
            }
          }
        }
      }
    }

    const runIndex: number[] = [];
    for (let i = 0; i < lines.length; i++) runIndex.push(i > 0 && lines[i - 1].unitId === lines[i].unitId ? runIndex[i - 1] + 1 : 0);
    const finished = lines.map((line, idx) => {
      const isBoundaryAfter = idx === lines.length - 1 || lines[idx + 1].unitId !== line.unitId;
      line.unitBoundaryAfter = isBoundaryAfter;
      if (this.designSettings) {
        const resolved = styleOf(line.role ?? defaultRole, line.unitId ?? defaultUnitId);
        const p = resolved.paragraph;
        const c = resolved.character;
        const isLastOfUnit = Boolean(line.isLastLine) || isBoundaryAfter;
        line.isLastLine = isLastOfUnit;
        // v0.10.69 — a one-line paragraph is its own last line: set it by
        // the last-line rule (flush) unless it is nearly full anyway. Before,
        // a short one-line note was stretched across the whole page.
        const naturalNow = line.words.reduce((acc, w) => acc + w.width, 0);
        const oneLineShort = lines.length === 1 && isLastOfUnit && p.alignment === 'justify' && naturalNow < line.targetWidth * 0.9;
        const effAlign = (isLastOfUnit && lines.length > 1) || oneLineShort ? p.lastLineAlignment : p.alignment;
        const realWordsCount = line.words.filter(w => !w.isSpace && w.text.trim().length > 0).length;
        if (effAlign !== 'justify' && line.isJustified) {
          const naturalW = line.words.reduce((acc, w) => acc + w.width, 0);
          line.width = naturalW;
          line.isJustified = false;
          line.extraSpacePerWord = 0;
        } else if (effAlign === 'justify' && !line.isJustified && realWordsCount > 1) {
          const naturalW = line.words.reduce((acc, w) => acc + w.width, 0);
          const spaceCount = Math.max(1, line.words.filter(w => w.isSpace).length);
          const deficit = Math.max(0, line.targetWidth - naturalW);
          line.isJustified = true;
          line.extraSpacePerWord = deficit / spaceCount;
          line.width = line.targetWidth;
        }
        line.fontFamily = c.fontFamily;
        line.fontSizePt = c.fontSizePt;
        line.fontWeight = c.isBold ? 700 : c.fontWeight;
        line.isItalic = c.isItalic;
        line.isUnderline = c.isUnderline;
        line.textColor = c.textColor;
        line.trackingEm = c.trackingEm;
        line.wordSpacingRatio = c.wordSpacingRatio;
        line.horizontalScalePercent = c.horizontalScalePercent;
        line.baselineShiftPt = c.baselineShiftPt;
        line.alignment = effAlign;
        line.paragraphAlignment = effAlign;
        line.lastLineAlignment = p.lastLineAlignment;
        line.direction = p.direction;
        const lineIndexInUnit = runIndex[idx];
        const isFirstOfUnit = lineIndexInUnit === 0;
        const ind = computeParagraphLineIndents(p, lineIndexInUnit, line.unitId ? openingIndent.get(line.unitId) : undefined);
        line.firstLineIndent = ind.firstLineIndentPt;
        line.firstLineIndentPt = ind.firstLineIndentPt;
        line.hangingIndentPt = ind.hangingIndentPt;
        line.rightIndentPt = ind.rightIndentPt;
        line.leftIndentPt = ind.leftIndentPt;
        line.spaceBeforePt = isFirstOfUnit ? p.spaceBeforePt : 0;
        const unitRole = line.role ?? defaultRole;
        const isCommentaryLine =
          unitRole === 'primary_comment' ||
          unitRole === 'secondary_comment' ||
          unitRole === 'tertiary_comment' ||
          unitRole === 'dibbur_hamatchil';
        const activeSepStyle = isCommentaryLine
          ? this.designSettings.ravText?.commentarySeparator?.styleId
          : this.designSettings.ravText?.paragraphSeparator?.styleId;
        const sepClearancePt = isLastOfUnit && activeSepStyle && activeSepStyle !== 'none' ? 6 : 0;
        line.spaceAfterPt = isLastOfUnit ? Math.max(p.spaceAfterPt, sepClearancePt) : 0;
        const ratio = Number.isFinite(p.lineSpacingRatio) && p.lineSpacingRatio > 0 ? p.lineSpacingRatio : 1.32;
        line.leadingPt =
          p.leadingMode === 'fixed' && Number.isFinite(p.leadingPt) && p.leadingPt > 0
            ? p.leadingPt
            : Number((c.fontSizePt * ratio).toFixed(2));
        // v0.8.0 Part C (§9): never let a leading below the glyph extent
        // (ascent 0.82 + descent 0.24 = 1.06 × font size) through — it
        // overlaps adjacent lines. The resolver clamps first; this is the
        // last line of defence for lines built without resolved settings.
        if (line.leadingPt > 0 && line.leadingPt < c.fontSizePt * 1.06) {
          line.leadingPt = Number((c.fontSizePt * 1.06).toFixed(2));
        }
        if (line.leadingPt > 0 && Number.isFinite(line.leadingPt)) {
          line.height = line.leadingPt;
        }
        line.ascent = c.fontSizePt * 0.82;
        line.descent = c.fontSizePt * 0.24;
        // v0.10.64 — a side heading takes no room in the text column: the
        // page post-pass (side-headings.ts) sets it in the outer margin.
        if (this.isSideHeadingRole(unitRole)) {
          line.sideHeading = true;
          line.height = 0;
          line.spaceBeforePt = 0;
          line.spaceAfterPt = 0;
        }
        // T10 — glyph stretch (≤ 2.5%) before the spaces open wide.
        if (this.lineBreaking() === 'optimal') {
          applyGlyphStretch(line, Math.max(1.5, c.fontSizePt * 0.32 * (c.wordSpacingRatio ?? 1)), this.glyphMaxPct());
        }
      } else if (this.lineBreaking() === 'optimal') {
        applyGlyphStretch(line, spaceWord.width, this.glyphMaxPct());
      }
      return line;
    });
    // v0.10.50 — opening-word chalon: line 1 may have been re-justified
    // above, so re-measure where its second word now starts and make line
    // 2 begin exactly there ("the window ends where the word on top ends").
    if (this.designSettings) {
      for (let i = 1; i < finished.length; i++) {
        if (runIndex[i] !== 1) continue;
        const l1 = finished[i - 1];
        const l2 = finished[i];
        const para = styleOf(l2.role ?? defaultRole, l2.unitId ?? defaultUnitId).paragraph;
        if (para.indentMode !== 'chalon_opening_word') continue;
        const newInd = openingWordsIndentPt(l1, para.chalonWordCount ?? para.openingWordsBold ?? 1);
        const delta = newInd - (l2.hangingIndentPt ?? 0);
        if (Math.abs(delta) <= 0.01) continue;
        l2.hangingIndentPt = newInd;
        l2.targetWidth = Math.max(0, l2.targetWidth - delta);
        if (l2.isJustified) {
          const naturalW = l2.words.reduce((acc, w) => acc + w.width, 0);
          const spaceCount = Math.max(1, l2.words.filter(w => w.isSpace).length);
          l2.extraSpacePerWord = Math.max(0, (l2.targetWidth - naturalW) / spaceCount);
          l2.width = l2.targetWidth;
        }
      }
    }
    return finished;
  }

  /**
   * Break a text paragraph into typeset lines with exact HarfBuzz advances
   */
  public typesetParagraph(
    text: string,
    targetWidth: number,
    role: ContentRole = 'main_source',
    unitId: string = 'unit-1',
    lineHeight?: number,
    justify: boolean = true
  ): TypesetLine[] {
    if (!text || targetWidth <= 10) return [];

    const effectiveLineHeight = lineHeight ?? this.shaper.getLineHeight();
    const tokens = text.split(/(\s+)/);
    const shapedWords: ShapedWord[] = [];

    for (const token of tokens) {
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        shapedWords.push(this.shaper.shapeWord(' '));
      } else {
        shapedWords.push(this.shaper.shapeWord(token));
      }
    }

    const lines: TypesetLine[] = [];
    let currentWords: ShapedWord[] = [];
    let currentWidth = 0;
    let lineIdx = 0;

    for (let i = 0; i < shapedWords.length; i++) {
      const word = shapedWords[i];

      if (word.isSpace) {
        if (currentWords.length > 0) {
          currentWords.push(word);
          currentWidth += word.width;
        }
        continue;
      }

      const testWidth = currentWidth + word.width;

      if (testWidth > targetWidth && currentWords.length > 0) {
        // Trim trailing space
        while (currentWords.length > 0 && currentWords[currentWords.length - 1].isSpace) {
          currentWidth -= currentWords[currentWords.length - 1].width;
          currentWords.pop();
        }

        // Justification
        let extraSpace = 0;
        let isJustified = false;
        const spaceCount = currentWords.filter(w => w.isSpace).length;
        const deficit = targetWidth - currentWidth;

        if (justify && spaceCount > 0 && deficit > 0 && deficit < targetWidth * 0.35) {
          extraSpace = deficit / spaceCount;
          isJustified = true;
          currentWidth = targetWidth;
        }

        lines.push({
          lineIndex: lineIdx++,
          words: [...currentWords],
          width: currentWidth,
          targetWidth,
          xStart: 0,
          yBaseline: 0, // Assigned in pagination stage
          height: effectiveLineHeight,
          ascent: this.shaper.getAscent(),
          descent: this.shaper.getDescent(),
          isLastLine: false,
          isJustified,
          extraSpacePerWord: extraSpace,
          role,
          unitId,
        });

        currentWords = [word];
        currentWidth = word.width;
      } else {
        currentWords.push(word);
        currentWidth += word.width;
      }
    }

    // Flush last line
    if (currentWords.length > 0) {
      while (currentWords.length > 0 && currentWords[currentWords.length - 1].isSpace) {
        currentWidth -= currentWords[currentWords.length - 1].width;
        currentWords.pop();
      }

      lines.push({
        lineIndex: lineIdx++,
        words: [...currentWords],
        width: currentWidth,
        targetWidth,
        xStart: 0,
        yBaseline: 0,
        height: effectiveLineHeight,
        ascent: this.shaper.getAscent(),
        descent: this.shaper.getDescent(),
        isLastLine: true,
        isJustified: false,
        extraSpacePerWord: 0,
        role,
        unitId,
      });
    }

    return lines;
  }
}
