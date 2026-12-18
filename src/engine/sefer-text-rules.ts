/**
 * v0.10.49 — book-level text rules taken from the user's sample HTML
 * ("keter_typesetter.html"). Every rule here is off unless the book sets
 * it (bookSpec), so a book that never touches these settings lays out
 * exactly as before.
 *
 *  - divine.display / divine.noBreak — how a Divine Name is written, and
 *    never a line break inside a two-word Name (ה׳ צבאות, ה׳ אלקים).
 *  - gemara.keyPhrasesBold — תנו רבנן, אמר רבא, מתני׳, גמ׳ … in bold.
 *  - hagah.mark / hagah.scale — a hagah (הגה״ה) set in brackets, smaller.
 *  - notes.numberFormat / anchor.brackets / notes.restart — how footnote
 *    reference marks are written and when their numbering starts again.
 */
import { hebrewNumeral, hebrewNumeralBare } from './hebrew-numerals';

/** Nikud, teamim and other combining marks (not letters). */
const MARKS = /[֑-ׇֽֿׁׂׅׄ]/;
const MARKS_G = /[֑-ׇֽֿׁׂׅׄ]/g;
/** Letters only (no marks, no punctuation), with ' and " read as geresh / gershayim. */
export function baseLetters(token: string): string {
  return token.replace(MARKS_G, '').replace(/'/g, '׳').replace(/"/g, '״').replace(/[־]/g, '');
}

const PREFIX = '[ובכלמשה]{0,3}';
const TETRAGRAMMATON = new RegExp(`^(${PREFIX})(יהוה|יקוק|יהוִה)([^א-ת]*)$`);
const ELOKIM = new RegExp(`^(${PREFIX})אלה(י[א-ת]*)([^א-ת]*)$`);

export type DivineDisplay = 'ה׳' | 'ד׳' | 'ה״' | 'יקוק' | 'אלקים' | 'מלא';
export const DIVINE_DISPLAYS: DivineDisplay[] = ['ה׳', 'ד׳', 'ה״', 'יקוק', 'אלקים', 'מלא'];

/** Split an original token at its n-th base letter (marks stay with their letter). */
function splitAtLetter(token: string, n: number): [string, string] {
  let seen = 0;
  for (let i = 0; i < token.length; i++) {
    if (MARKS.test(token[i])) continue;
    if (seen === n) return [token.slice(0, i), token.slice(i)];
    seen++;
  }
  return [token, ''];
}

/** Is the token a Divine Name (the Tetragrammaton or Elokim, with prefixes)? */
export function isDivineName(token: string): boolean {
  const b = baseLetters(token);
  return TETRAGRAMMATON.test(b) || ELOKIM.test(b) || /^[ובכלמשה]{0,3}(ה׳|ד׳|יי)[^א-ת]*$/.test(b);
}

/**
 * The token written in the chosen form. Prefix letters and trailing
 * punctuation are kept. ה׳ / ד׳ alone are never touched (they can be
 * numbers). 'מלא' and an unknown value change nothing.
 *  - ה׳ / ד׳ / ה״ / יקוק — the Tetragrammaton written that way
 *    (יקוק also writes Elokim with ק);
 *  - אלקים — Elokim written with ק (אלהים → אלקים, אלהינו → אלקינו).
 */
export function applyDivineDisplay(token: string, display: string | undefined): string {
  if (!display || display === 'מלא' || !DIVINE_DISPLAYS.includes(display as DivineDisplay)) return token;
  const b = baseLetters(token);
  const t = TETRAGRAMMATON.exec(b);
  if (t && display !== 'אלקים') {
    const [prefix] = splitAtLetter(token, t[1].length);
    const trail = t[3] ?? '';
    return `${prefix}${display}${trail}`;
  }
  if ((display === 'אלקים' || display === 'יקוק') && ELOKIM.test(b)) {
    // swap the ה of אלה for ק, keeping its nikud
    const m = ELOKIM.exec(b)!;
    const heIndex = m[1].length + 2;
    const [before, after] = splitAtLetter(token, heIndex);
    return `${before}ק${after.slice(1)}`;
  }
  return token;
}

/** Second words that make a two-word Name with the word before them. */
const NAME_SECOND = /^(צבאות|אלקים|אלהים|אלקי|אלהי|אלקינו|אלהינו|אלקיכם|אלהיכם|אלקיך|אלהיך|שדי|עליון|יהוה|יקוק|ה׳|ד׳)[^א-ת]*$/;
const NAME_FIRST = /^[ובכלמשה]{0,3}(יהוה|יקוק|ה׳|ד׳|ה״|יי|אל|אדני|אדנ-י)[^א-ת]*$/;

/**
 * Indices i where a line may not end after token i, because tokens i and
 * i+1 are one Divine Name (ה׳ צבאות, ה׳ אלקים, אל שדי, אדני יהוה).
 */
export function divineNoBreakAfter(tokens: string[]): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i + 1 < tokens.length; i++) {
    const a = baseLetters(tokens[i]);
    const b = baseLetters(tokens[i + 1]);
    if (NAME_FIRST.test(a) && NAME_SECOND.test(b) && (a.replace(/^[ובכלמשה]{0,3}/, '') !== 'אל' || /^שדי/.test(b))) out.add(i);
  }
  return out;
}

// ── Gemara key phrases ─────────────────────────────────────────────────

/** The fixed phrases that open a Gemara sugya or a statement. */
export const GEMARA_KEY_PHRASES: string[][] = [
  ['מתני׳'], ['מתניתין'], ['גמ׳'], ['גמרא'],
  ['תנו', 'רבנן'], ['ת״ר'], ['תניא'], ['תנן'], ['איתמר'], ['מיתיבי'],
  ['תא', 'שמע'], ['ת״ש'], ['איבעיא', 'להו'], ['אמר', 'רבא'], ['אמר', 'רב'],
  ['אמר', 'אביי'], ['אמר', 'מר'], ['אמר', 'ליה'], ['א״ל'], ['מאי', 'טעמא'], ['מ״ט'],
];

/** Indices of the tokens that make up a Gemara key phrase. */
export function gemaraKeyPhraseIndices(tokens: string[]): Set<number> {
  const out = new Set<number>();
  const clean = tokens.map(t => baseLetters(t).replace(/[:;,.!?׃׃()[\]]/g, '').replace(/^ו(?=אמר|תנו|תניא|תנן|מיתיבי|איתמר)/, ''));
  for (let i = 0; i < clean.length; i++) {
    for (const phrase of GEMARA_KEY_PHRASES) {
      if (i + phrase.length > clean.length) continue;
      if (phrase.every((w, k) => clean[i + k] === w)) {
        for (let k = 0; k < phrase.length; k++) out.add(i + k);
        break;
      }
    }
  }
  return out;
}

// ── Hagah ──────────────────────────────────────────────────────────────

export type HagahMark = 'סוגריים מרובעים' | 'עיגול' | 'מסולסלים' | 'כוכבית';
const HAGAH_OPEN = /^[[({]?(הגה״ה|הג״ה|הגהה|הגה)/;

/** The brackets for a hagah mark: [ ], ( ), { } — or an asterisk before it. */
export function hagahBrackets(mark: string | undefined): [string, string] | null {
  switch (mark) {
    case 'סוגריים מרובעים': return ['[', ']'];
    case 'עיגול': return ['(', ')'];
    case 'מסולסלים': return ['{', '}'];
    case 'כוכבית': return ['*', ''];
    default: return null;
  }
}

/**
 * Token ranges [start, end] that are a hagah: a bracketed span that opens
 * with הגה״ה (…[הגה״ה … ]…), or the whole unit when the unit itself is a
 * hagah (its first word is הגה״ה, or its Word style is named hagah).
 */
export function hagahRanges(tokens: string[], unitIsHagah: boolean): Array<[number, number]> {
  if (tokens.length === 0) return [];
  if (unitIsHagah) return [[0, tokens.length - 1]];
  const out: Array<[number, number]> = [];
  for (let i = 0; i < tokens.length; i++) {
    const b = baseLetters(tokens[i]);
    const open = b[0];
    if (!'[({'.includes(open) || !HAGAH_OPEN.test(b)) continue;
    const close = open === '[' ? ']' : open === '(' ? ')' : '}';
    let j = i;
    while (j < tokens.length && !tokens[j].includes(close)) j++;
    if (j < tokens.length) { out.push([i, j]); i = j; }
  }
  return out;
}

export function unitLooksLikeHagah(styleName: string | undefined, firstToken: string | undefined): boolean {
  if (styleName && /hagah|haga[hc]|הגה/i.test(styleName)) return true;
  return Boolean(firstToken && /^(הגה״ה|הג״ה|הגהה)[:.]?$/.test(baseLetters(firstToken)));
}

/** Replace a hagah span's own brackets (or add new ones) with the chosen ones. */
export function rebracketHagah(first: string, last: string, sameToken: boolean, br: [string, string]): [string, string] {
  const strip = (s: string, open: boolean) => (open ? s.replace(/^[[({]/, '') : s.replace(/[\])}](?=[^א-ת]*$)/, ''));
  if (sameToken) {
    const t = strip(strip(first, true), false);
    return [`${br[0]}${t}${br[1]}`, `${br[0]}${t}${br[1]}`];
  }
  return [`${br[0]}${strip(first, true)}`, `${strip(last, false)}${br[1]}`];
}

// ── Footnote reference marks ───────────────────────────────────────────

export type NoteNumberFormat = 'ספרות' | 'אותיות' | 'כוכביות' | 'גימטריה';

/** The n-th mark (1-based) in a format. */
export function formatNoteMark(n: number, format: string | undefined): string {
  if (!(n >= 1)) return String(n);
  switch (format) {
    case 'אותיות': return hebrewNumeralBare(n);
    case 'גימטריה': return hebrewNumeral(n);
    case 'כוכביות': return n <= 4 ? '*'.repeat(n) : `*${n}`;
    default: return String(n);
  }
}

/** The mark inside the chosen brackets: '( )' → (א), '[ ]' → [א], 'ללא' → א. */
export function bracketNoteMark(mark: string, brackets: string | undefined): string {
  const m = /^(\S)\s*(\S)$/.exec((brackets ?? '').trim());
  if (!m) return mark;
  return `${m[1]}${mark}${m[2]}`;
}

/** A note-numbering setting is in force. */
export function noteNumberingActive(spec: Record<string, unknown> | undefined): boolean {
  if (!spec) return false;
  const f = spec['notes.numberFormat'];
  const r = spec['notes.restart'];
  const b = spec['anchor.brackets'];
  return (typeof f === 'string' && f !== '' && f !== 'ספרות') || (typeof r === 'string' && r !== '' && r !== 'ללא') || (typeof b === 'string' && b !== '' && b !== 'ללא');
}

/**
 * v0.10.52 — the printed Gemara has no modern punctuation: no quotation
 * marks, no question or exclamation marks and no dashes. Strip them from
 * one word for the page (the Word file is never changed):
 *   - quotation marks (״ " “ ” „) at the word's edges or opening a
 *     quotation after a prefix (בִּ״נְגִיפָה); the gershayim of an
 *     abbreviation (ר״ה, אע״ג) stay;
 *   - ? and ! wherever they are;
 *   - dashes (– — and a free-standing -); the maqaf ־ stays, and so do
 *     the geresh ׳ / ' of גמ׳, כו׳, and the period, comma, colon and
 *     semicolon.
 * Returns '' when nothing of the word is left (a lone "–").
 */
export function stripModernPunctuation(token: string): string {
  const QUOTE = '״"“”„';
  let t = token.replace(/[?!؟‽]/g, '').replace(/[–—]/g, '');
  const isLetter = (c: string) => /[א-ת֑-ׇA-Za-z0-9]/.test(c);
  // leading: quotes and hyphens before the first letter
  let a = 0;
  while (a < t.length && !isLetter(t[a])) a++;
  const lead = t.slice(0, a).replace(new RegExp(`[${QUOTE}\\-]`, 'g'), '');
  t = lead + t.slice(a);
  // trailing: quotes and hyphens after the last letter (geresh kept)
  let b = t.length;
  while (b > 0 && !isLetter(t[b - 1])) b--;
  const tail = t.slice(b).replace(new RegExp(`[${QUOTE}\\-]`, 'g'), '');
  t = t.slice(0, b) + tail;
  // inside the word: an abbreviation's gershayim stand before its LAST
  // letter (ר״ה, אע״ג); a quote with two or more letters after it opens a
  // quotation after a prefix (בִּ״נְגִיפָה → בִּנְגִיפָה)
  t = t.replace(new RegExp(`[${QUOTE}](?=(?:[\u0591-\u05C7]*[\u05D0-\u05EA]){2})`, 'g'), '');
  return /[א-תA-Za-z0-9]/.test(t) ? t : t.replace(/[^.,:;׃]/g, '');
}

/** v0.10.53 — dashes only (– — and a free-standing or edge -), for Rashi and Tosafot. */
export function stripDashesOnly(token: string): string {
  const t = token.replace(/[–—]/g, '').replace(/^-+|-+$/g, '');
  return /[^\s.,:;׃]/.test(t) ? t : t.replace(/[^.,:;׃]/g, '');
}

// ── v0.10.66 — typography and line-break rules from the book spec ────────

const HEB = /[\u05D0-\u05EA]/;

/** Read a yes/no spec value. */
export const specYes = (v: unknown) => v === true || v === 'true' || v === 'כן';

/**
 * Quotation marks, geresh and maqaf written the Hebrew way (״ ׳ ־) or the
 * Latin way (" ' -). Only marks touching a Hebrew letter are changed, so
 * Latin text and numbers stay as they are.
 */
export function applyTypography(
  token: string,
  opts: { quotes?: 'hebrew' | 'latin'; geresh?: 'hebrew' | 'latin'; maqaf?: 'hebrew' | 'latin' }
): string {
  if (!HEB.test(token)) return token;
  let t = token;
  if (opts.quotes === 'hebrew') t = t.replace(/(?<=[\u05D0-\u05EA][\u0591-\u05C7]*)["\u201C\u201D](?=[\u05D0-\u05EA])/g, '\u05F4');
  else if (opts.quotes === 'latin') t = t.replace(/\u05F4/g, '"');
  if (opts.geresh === 'hebrew') t = t.replace(/(?<=[\u05D0-\u05EA][\u0591-\u05C7]*)['\u2019](?![\u05D0-\u05EA]{2})/g, '\u05F3');
  else if (opts.geresh === 'latin') t = t.replace(/\u05F3/g, "'");
  if (opts.maqaf === 'hebrew') t = t.replace(/(?<=[\u05D0-\u05EA][\u0591-\u05C7]*)-(?=[\u05D0-\u05EA])/g, '\u05BE');
  else if (opts.maqaf === 'latin') t = t.replace(/\u05BE/g, '-');
  return t;
}

/** Spec choice → 'hebrew' / 'latin' (accepts the sheet's own wording). */
export function hebrewOrLatin(v: unknown): 'hebrew' | 'latin' | undefined {
  if (typeof v !== 'string' || !v) return undefined;
  if (v === 'hebrew' || v.includes('עברי')) return 'hebrew';
  if (v === 'latin' || v.includes('לועזי')) return 'latin';
  return undefined;
}

/**
 * Automatic replacements: one rule per line (or separated by ;), written
 * `from=to` or `from → to`. Whole tokens are compared; a rule may also
 * replace inside a token when `from` has no letters (a sign).
 */
export function parseReplacements(v: unknown): Array<[string, string]> {
  if (typeof v !== 'string' || !v.trim()) return [];
  return v
    .split(/[\n;]+/)
    .map(r => r.split(/\s*(?:=|→|->)\s*/))
    .filter(p => p.length === 2 && p[0].trim() !== '')
    .map(p => [p[0].trim(), p[1].trim()] as [string, string]);
}

export function applyReplacements(token: string, rules: Array<[string, string]>): string {
  let t = token;
  for (const [from, to] of rules) {
    if (t === from) return to;
    if (!/[\p{L}\p{N}]/u.test(from) && t.includes(from)) t = t.split(from).join(to);
  }
  return t;
}

const NUMBER_LABELS = new Set(['סימן', 'סעיף', 'פרק', 'דף', 'עמוד', 'פסוק', 'משנה', 'הלכה', 'סי׳', 'ס״ק', 'סק״', 'סע׳', 'עמ׳', 'פ׳']);
const isNumberToken = (t: string) => /^[(\[]?\d+[.,:)\]]?$/.test(t) || /^[(\[]?[\u05D0-\u05EA]{1,3}[׳״'"][\u05D0-\u05EA]?[.,:)\]]?$/.test(t);

/**
 * Line-break rules: where the line may NOT break (after token i).
 *  - noBreakNumber: between a number and the word after it (3 ימים), and
 *    between a label and its number (סימן ט״ו);
 *  - noBreakAbbrev: after a one- or two-letter abbreviation (ר׳ יוחנן);
 *  - phrases: multi-word phrases kept on one line;
 *  - noSingleWordLastLine: the last two words of the paragraph stay together.
 */
export function breakRuleNoBreakAfter(
  tokens: string[],
  opts: { noBreakNumber?: boolean; noBreakAbbrev?: boolean; phrases?: string[]; noSingleWordLastLine?: boolean }
): Set<number> {
  const out = new Set<number>();
  const base = tokens.map(t => baseLetters(t).replace(/[.,:;׃()[\]]/g, ''));
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (opts.noBreakNumber) {
      if (/^\d+[.,]?$/.test(tokens[i])) out.add(i);
      if ((NUMBER_LABELS.has(base[i]) || NUMBER_LABELS.has(base[i].replace(/^[ובכלמשה]{1,2}/, ''))) && isNumberToken(tokens[i + 1])) out.add(i);
    }
    if (opts.noBreakAbbrev && /^[\u05D0-\u05EA]{1,2}[׳']$/.test(base[i])) out.add(i);
  }
  for (const ph of opts.phrases ?? []) {
    const words = ph.split(/\s+/).map(w => baseLetters(w)).filter(Boolean);
    if (words.length < 2) continue;
    for (let i = 0; i + words.length <= tokens.length; i++) {
      if (words.every((w, k) => base[i + k] === w)) for (let k = 0; k < words.length - 1; k++) out.add(i + k);
    }
  }
  if (opts.noSingleWordLastLine && tokens.length > 3) out.add(tokens.length - 2);
  return out;
}
