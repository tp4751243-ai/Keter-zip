/**
 * v0.10.66 — grammar marks: finds shva na, dagesh chazak and kamatz katan
 * in pointed Hebrew text, from the rules of Hebrew grammar.
 *
 * Shva na (a sounded shva):
 *  1. the first letter of a word;
 *  2. the second of two shvas in a row (not at the end of the word);
 *  3. under a letter with dagesh chazak;
 *  4. after a long vowel (tsere, holam, shuruk, hiriq male, kamatz gadol),
 *     not on the word's last letter, and not when that vowel is stressed
 *     (a cantillation mark on it: לָ֑יְלָה);
 *  4a. under a letter that lost its doubling dagesh after וַ / הַ (וַיְהִי);
 *  5. under the first of two equal letters (הַלְלוּ).
 *  Never on the last letter of a word, nor in final kaf (ךְ).
 *
 * Dagesh chazak (a doubling dagesh) — a dagesh after a vowel inside a word.
 *  A dagesh in ב ג ד כ פ ת at the start of a word or after a shva nach is a
 *  dagesh kal; a dagesh in a final ה is a mappiq; a vav with only a dot
 *  (וּ) is a shuruk.
 *
 * Kamatz katan (an "o" kamatz):
 *  - a kamatz before a letter with shva nach (חָכְמָה), when the kamatz has
 *    no meteg (with a meteg it is long: חָֽכְמָה);
 *  - a kamatz before a chataf kamatz (צָהֳרַיִם);
 *  - כָּל and כָּל־ (with a maqaf);
 *  - not when the kamatz carries a cantillation mark (stressed: long), nor
 *    in forms of היה (הָיְתָה);
 *  - a kamatz before a dagesh chazak in a closed unstressed syllable is
 *    left alone (too often stressed to guess).
 *
 * Grammar has exceptions; the user's exception list (words written without
 * nikud or with it) is never marked, and every result can be reviewed
 * before it is applied. Already marked text (U+05C7 kamatz katan) is kept.
 */

export type GrammarMarkKind = 'shvaNa' | 'dageshChazak' | 'kamatzKatan';

export interface GrammarMark {
  kind: GrammarMarkKind;
  /** index of the word in the text's words (split on white space) */
  wordIndex: number;
  /** code-unit offset of the mark in the text (the shva / dagesh / kamatz) */
  offset: number;
  /** the word, as written */
  word: string;
}

export interface GrammarMarkOptions {
  shvaNa?: boolean;
  dageshChazak?: boolean;
  kamatzKatan?: boolean;
  /** words never marked (compared without nikud and taamim) */
  exceptions?: string[];
}

export interface GrammarApplyOptions extends GrammarMarkOptions {
  /** how a kamatz katan is written: Unicode KAMATZ KATAN (U+05C7), or left as it is */
  kamatzKatanAs?: 'u05c7' | 'none';
  /** a character put right after a shva na (e.g. a font's sign); '' = none */
  shvaNaSign?: string;
  /** a character put right after a dagesh chazak; '' = none */
  dageshChazakSign?: string;
}

const SHVA = '\u05B0';
const HATAF_KAMATZ = '\u05B3';
const TSERE = '\u05B5';
const HIRIQ = '\u05B4';
const KAMATZ = '\u05B8';
const HOLAM = '\u05B9';
const HOLAM_VAV = '\u05BA';
const DAGESH = '\u05BC';
const METEG = '\u05BD';
const MAQAF = '\u05BE';
const KAMATZ_KATAN = '\u05C7';
/** words whose kamatz before a shva is long, though no meteg marks it (forms of היה) */
const LONG_KAMATZ_WORDS = new Set(['היתה', 'והיתה', 'שהיתה', 'כשהיתה', 'היתהו']);
const BGDKPT = new Set(['ב', 'ג', 'ד', 'כ', 'פ', 'ת']);
const isLetter = (c: string) => c >= '\u05D0' && c <= '\u05EA';
const isMark = (c: string) => c >= '\u0591' && c <= '\u05C7' && c !== MAQAF && c !== '\u05C0' && c !== '\u05C3' && c !== '\u05C6';

interface Letter {
  ch: string;
  /** offset of the letter in the text */
  at: number;
  /** its marks, with their offsets */
  marks: Array<{ ch: string; at: number }>;
}

const has = (l: Letter | undefined, m: string) => !!l && l.marks.some(x => x.ch === m);
const markAt = (l: Letter, m: string) => l.marks.find(x => x.ch === m)?.at ?? -1;
/** a vowel sign on the letter (not shva, dagesh, meteg, dots, taamim) */
const VOWELS = new Set(['\u05B1', '\u05B2', '\u05B3', HIRIQ, TSERE, '\u05B6', '\u05B7', KAMATZ, HOLAM, HOLAM_VAV, '\u05BB', KAMATZ_KATAN]);
const vowelOf = (l: Letter | undefined) => l?.marks.find(x => VOWELS.has(x.ch))?.ch;
/** vav with a dot and no vowel = shuruk (a vowel letter) */
const isShuruk = (l: Letter | undefined) => !!l && l.ch === 'ו' && has(l, DAGESH) && !vowelOf(l) && !has(l, SHVA);
const isHolamMale = (l: Letter | undefined) => !!l && l.ch === 'ו' && (has(l, HOLAM) || has(l, HOLAM_VAV)) && !has(l, SHVA);

/** the letters of one word, with their marks */
function lettersOf(text: string, start: number, end: number): Letter[] {
  const out: Letter[] = [];
  for (let i = start; i < end; i++) {
    const c = text[i];
    if (isLetter(c)) out.push({ ch: c, at: i, marks: [] });
    else if (isMark(c) && out.length) out[out.length - 1].marks.push({ ch: c, at: i });
  }
  return out;
}

export function stripPointing(word: string): string {
  return word.replace(/[\u0591-\u05C7]/g, '').replace(/[^\u05D0-\u05EA]/g, '');
}

/**
 * The letters that carry a sound of their own: a vav that is a shuruk or
 * holam male, and a yod after hiriq / tsere with no mark, are vowel letters.
 */
function vowelLetter(ls: Letter[], i: number): boolean {
  const l = ls[i];
  const prev = ls[i - 1];
  if (isShuruk(l) && i > 0) return true;
  if (isHolamMale(l) && i > 0 && !vowelOf(prev) ) return true;
  if ((l.ch === 'י' || l.ch === 'א' || l.ch === 'ה') && l.marks.length === 0 && i > 0) return true;
  return false;
}

/** Long vowel just before letter i (the vowel that opens the syllable before it). */
function longVowelBefore(ls: Letter[], i: number, kamatzKatanAt: Set<number>): boolean {
  let j = i - 1;
  while (j >= 0 && vowelLetter(ls, j) && !(isShuruk(ls[j]) || isHolamMale(ls[j]))) j--;
  if (j < 0) return false;
  const l = ls[j];
  if (isShuruk(l) || isHolamMale(l)) return true;
  const v = vowelOf(l);
  if (v === TSERE || v === HOLAM || v === HOLAM_VAV) return true;
  if (v === KAMATZ && !kamatzKatanAt.has(j)) return true;
  if (v === HIRIQ && ls[j + 1]?.ch === 'י' && ls[j + 1].marks.length === 0) return true;
  return false;
}

/** a cantillation mark on the letter before i: the long vowel is stressed, the shva after it is nach (לָ֑יְלָה) */
function stressedBefore(ls: Letter[], i: number): boolean {
  const p = ls[i - 1];
  return !!p && p.marks.some(x => x.ch >= '\u0591' && x.ch <= '\u05AF' && x.ch !== '\u05A5' && x.ch !== '\u05BD');
}

interface WordAnalysis {
  shvaNa: number[];
  dageshChazak: number[];
  kamatzKatan: number[];
}

/** Analyse one word (its letters). Offsets are text offsets of the marks. */
function analyseWord(ls: Letter[], wordText: string, nextIsMaqaf: boolean): WordAnalysis {
  const res: WordAnalysis = { shvaNa: [], dageshChazak: [], kamatzKatan: [] };
  const n = ls.length;
  if (!n) return res;
  // dagesh chazak / kal
  const chazak = new Set<number>();
  for (let i = 0; i < n; i++) {
    const l = ls[i];
    if (!has(l, DAGESH) || isShuruk(l)) continue;
    if (i === n - 1 && l.ch === 'ה') continue; // mappiq
    if (i === 0) continue; // dagesh at a word's start: kal (or a joining dagesh)
    const prev = ls[i - 1];
    const prevHasVowel = !!vowelOf(prev) || isShuruk(prev) || isHolamMale(prev);
    const prevVowelLetter = vowelLetter(ls, i - 1);
    if (BGDKPT.has(l.ch) && !prevHasVowel && !prevVowelLetter) continue; // after shva nach: kal
    if (prevHasVowel || prevVowelLetter || !BGDKPT.has(l.ch)) chazak.add(i);
  }
  // kamatz katan (first pass: before shva / chataf kamatz / dagesh-less closed syllable)
  const katan = new Set<number>();
  for (let i = 0; i < n; i++) {
    const l = ls[i];
    if (has(l, KAMATZ_KATAN)) {
      katan.add(i);
      continue;
    }
    if (!has(l, KAMATZ) || has(l, METEG)) continue;
    // a cantillation mark on it: the stressed syllable, so a long kamatz
    if (l.marks.some(x => x.ch >= '\u0591' && x.ch <= '\u05AF')) continue;
    const next = ls[i + 1];
    if (!next) {
      // כָּל־ / כָּל at the end of a word joined by maqaf
      continue;
    }
    const afterNext = ls[i + 2];
    if (has(next, HATAF_KAMATZ)) katan.add(i);
    else if (has(next, SHVA) && !chazak.has(i + 1)) {
      // closed syllable: the shva after it is nach — unless the shva is the
      // first of two equal letters, or on the word's last letter
      const sameLetters = afterNext && afterNext.ch === next.ch;
      if (!sameLetters && i + 1 < n - 1) katan.add(i);
    }
  }
  const bare = stripPointing(wordText);
  if (LONG_KAMATZ_WORDS.has(bare)) katan.clear();
  // a verb's past "they …" (שָׁמְרוּ, שָׁרְצוּ): the kamatz of its first
  // root letter is long
  if (n >= 4 && isShuruk(ls[n - 1])) {
    for (const i of [...katan]) if (i <= 1 && has(ls[i + 1], SHVA)) katan.delete(i);
  }
  if (bare === 'כל' && ls[0] && has(ls[0], KAMATZ) && nextIsMaqaf) katan.add(0);
  // shva na
  for (let i = 0; i < n; i++) {
    const l = ls[i];
    if (!has(l, SHVA)) continue;
    if (i === n - 1) continue; // last letter: nach
    if (l.ch === 'ך') continue;
    const prev = ls[i - 1];
    let na = false;
    if (i === 0) na = true;
    else if (chazak.has(i)) na = true;
    else if (has(prev, SHVA) && i - 1 > 0 && !res.shvaNa.includes(markAt(prev, SHVA))) na = true;
    else if (ls[i + 1] && ls[i + 1].ch === l.ch) na = true;
    // a letter that lost its doubling dagesh after וַ / הַ (וַיְהִי, הַיְאֹר)
    else if (i === 1 && (ls[0].ch === 'ו' || ls[0].ch === 'ה') && vowelOf(ls[0]) === '\u05B7' && !has(l, DAGESH)) na = true;
    else if (longVowelBefore(ls, i, katan) && !(prev && has(prev, SHVA)) && !stressedBefore(ls, i)) na = true;
    // a shva after a kamatz katan closes its syllable
    if (na && i > 0 && katan.has(i - 1) && !chazak.has(i) && !(ls[i + 1] && ls[i + 1].ch === l.ch)) na = false;
    if (na) res.shvaNa.push(markAt(l, SHVA));
  }
  for (const i of chazak) res.dageshChazak.push(markAt(ls[i], DAGESH));
  for (const i of katan) {
    const at = markAt(ls[i], KAMATZ) >= 0 ? markAt(ls[i], KAMATZ) : markAt(ls[i], KAMATZ_KATAN);
    res.kamatzKatan.push(at);
  }
  return res;
}

/** Find the grammar marks in a text. */
export function findGrammarMarks(text: string, opts: GrammarMarkOptions = {}): GrammarMark[] {
  const want = { shvaNa: opts.shvaNa !== false, dageshChazak: opts.dageshChazak !== false, kamatzKatan: opts.kamatzKatan !== false };
  const except = new Set((opts.exceptions ?? []).map(stripPointing).filter(Boolean));
  const out: GrammarMark[] = [];
  const re = /[\u05D0-\u05EA\u0591-\u05C7]+/g;
  let m: RegExpExecArray | null;
  let wordIndex = -1;
  while ((m = re.exec(text))) {
    // a maqaf joins two words; each is analysed on its own
    const start = m.index;
    const end = start + m[0].length;
    for (const part of splitMaqaf(text, start, end)) {
      wordIndex++;
      const word = text.slice(part.start, part.end);
      if (!/[\u05B0-\u05BC\u05C7]/.test(word)) continue; // not pointed
      if (except.has(stripPointing(word))) continue;
      const ls = lettersOf(text, part.start, part.end);
      const a = analyseWord(ls, word, part.maqafAfter);
      const push = (kind: GrammarMarkKind, offs: number[]) => offs.filter(o => o >= 0).forEach(offset => out.push({ kind, wordIndex, offset, word }));
      if (want.shvaNa) push('shvaNa', a.shvaNa);
      if (want.dageshChazak) push('dageshChazak', a.dageshChazak);
      if (want.kamatzKatan) push('kamatzKatan', a.kamatzKatan);
    }
  }
  return out.sort((x, y) => x.offset - y.offset);
}

function splitMaqaf(text: string, start: number, end: number): Array<{ start: number; end: number; maqafAfter: boolean }> {
  const parts: Array<{ start: number; end: number; maqafAfter: boolean }> = [];
  let s = start;
  for (let i = start; i < end; i++) {
    if (text[i] === MAQAF) {
      if (i > s) parts.push({ start: s, end: i, maqafAfter: true });
      s = i + 1;
    }
  }
  if (end > s) parts.push({ start: s, end, maqafAfter: false });
  return parts;
}

/** Apply the marks to a text: kamatz katan as U+05C7, signs after shva na / dagesh chazak. */
export function applyGrammarMarks(text: string, opts: GrammarApplyOptions = {}): { text: string; marks: GrammarMark[] } {
  const marks = findGrammarMarks(text, opts);
  const kk = opts.kamatzKatanAs ?? 'u05c7';
  const shvaSign = opts.shvaNaSign ?? '';
  const dageshSign = opts.dageshChazakSign ?? '';
  let out = '';
  let last = 0;
  for (const mk of marks) {
    out += text.slice(last, mk.offset);
    const ch = text[mk.offset];
    if (mk.kind === 'kamatzKatan') out += kk === 'u05c7' ? KAMATZ_KATAN : ch;
    else if (mk.kind === 'shvaNa') out += ch + (shvaSign && text[mk.offset + 1] !== shvaSign ? shvaSign : '');
    else out += ch + (dageshSign && text[mk.offset + 1] !== dageshSign ? dageshSign : '');
    last = mk.offset + 1;
  }
  out += text.slice(last);
  return { text: out, marks };
}

/** Totals for the review line. */
export function countGrammarMarks(marks: GrammarMark[]): Record<GrammarMarkKind, number> {
  const c: Record<GrammarMarkKind, number> = { shvaNa: 0, dageshChazak: 0, kamatzKatan: 0 };
  for (const m of marks) c[m.kind]++;
  return c;
}
