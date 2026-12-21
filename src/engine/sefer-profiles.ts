/**
 * Every trained sefer type as a list of feature strings (feature-strings.ts).
 *
 * This table IS the training: what used to be a block of code per sefer
 * type ("Rashi script 13 pt, 16.5 pt lines, first word bold and larger, a
 * chalon of 18 pt …") is now a list of reusable strings, applied in order.
 * The same strings work on any other book — and a custom layout is just
 * its own list. scripts/training/feature-strings-equivalence.ts proves each
 * list gives exactly the settings the old code gave.
 *
 * Order matters (later strings refine earlier ones), as before.
 */
import type { BookLayoutType } from '../types/typesetter';
import { seferTypeForRecipe } from './sefer-type';

/** The Vilna Tzuras HaDaf: proportions, centred perek, solid Gemara block, Tosafot in Rashi script, bold dibbur, framed opening word, Vilna head. */
export const VILNA_DEFAULTS = [
  'vilna-proportions',
  'center-title(role=chapter)',
  'solid-block(role=main_source)',
  'commentary-script-like(role=secondary_comment, like=primary_comment)',
  'dibbur-bold',
  'opening-frame(scope=masechet_start)',
  'vilna-running-head',
] as const;

/** A Yiddish sefer: centred parsha heading, justified body and translation, no indent. */
export const YIDDISH_DEFAULTS = [
  'heading-style(role=chapter, size=17, align=center, before=12, after=8)',
  'justify(role=main_source)',
  'no-indent(role=main_source)',
  'justify(role=primary_comment)',
] as const;

/** A classical justified main text with no indent. */
const CLASSIC_BODY = ['no-indent', 'justify', 'kashya'] as const;
/** The commentaries indented from their second line. */
const COMMENTARY_HANGING = 'hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)';

export const SEFER_PROFILES: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
  // ── Talmud ──
  'talmud-bavli': [...VILNA_DEFAULTS, 'kashya'],
  'vilna-shas': [...VILNA_DEFAULTS, 'kashya'],
  'shas-oz-vehadar': [...VILNA_DEFAULTS, 'kashya', 'folio(style=daf-amud)'],
  'shas-artscroll': [...VILNA_DEFAULTS, 'kashya', 'folio(style=daf-amud)'],
  'shas-steinzaltz': [...VILNA_DEFAULTS, 'kashya', 'folio(style=daf-amud)'],
  yerushalmi: ['justify', 'center-title', 'second-line-indent', COMMENTARY_HANGING, 'dibbur-bold', 'kashya', 'folio(style=hebrew)'],

  // ── Tanach ──
  'mikraot-gedolot': ['justify', 'center-title', 'second-line-indent', 'kashya'],
  chumash: ['justify', 'center-title', 'second-line-indent', COMMENTARY_HANGING, 'kashya', 'folio(style=hebrew)'],
  'tanach-commentary': ['justify', 'center-title', 'second-line-indent', COMMENTARY_HANGING, 'kashya', 'folio(style=hebrew)'],

  // ── Mishnah and halacha ──
  'mishnah-classic': [...CLASSIC_BODY, COMMENTARY_HANGING, 'dibbur-bold(on=false)', 'center-title', 'folio(style=hebrew)'],
  'mishnah-kehati': [...CLASSIC_BODY, COMMENTARY_HANGING, 'dibbur-bold(on=false)', 'center-title', 'folio(style=hebrew)'],
  'mishneh-torah': [...CLASSIC_BODY, COMMENTARY_HANGING, 'dibbur-bold(on=false)', 'center-title', 'folio(style=hebrew)'],
  'mishnah-berurah': [...CLASSIC_BODY, COMMENTARY_HANGING, 'dibbur-bold', 'center-title', 'folio(style=hebrew)'],
  'shulchan-aruch': [...CLASSIC_BODY, COMMENTARY_HANGING, 'center-title'],
  tur: [...CLASSIC_BODY, COMMENTARY_HANGING, 'center-title', 'folio(style=hebrew)'],
  'aruch-hashulchan': ['first-line-indent(pt=12)', 'justify', 'kashya', 'center-title', 'folio(style=hebrew)'],
  'kitzur-shulchan-aruch': ['first-line-indent(pt=12)', 'justify', 'kashya', 'center-title', 'folio(style=hebrew)'],
  responsa: ['first-line-indent(pt=12)', 'justify', 'kashya', 'center-title'],

  // ── Midrash, mussar, chassidus ──
  midrash: [...CLASSIC_BODY, 'center-title', 'folio(style=hebrew)'],
  'ein-yaakov': [...CLASSIC_BODY, COMMENTARY_HANGING, 'center-title', 'folio(style=hebrew)'],
  mussar: ['first-line-indent(pt=12)', 'justify', 'kashya', 'center-title', 'folio(style=hebrew)'],
  tanya: ['first-line-indent(pt=12)', 'justify', 'kashya', 'center-title', 'folio(style=hebrew)'],
  // The two-column Chassidic sefer — the user's Kedushat Levi prints
  // (measured on the 240 × 340 mm folio: 50 lines a column at a 16.5 pt
  // pitch → 13 pt Rashi script), and the user's corrections: a blank line
  // between paragraphs, the first word bold and a little larger in square
  // letters, a chalon, the short last line centred, columns 8 mm apart.
  'chassidic-drush': [
    ...CLASSIC_BODY,
    'center-title',
    'folio(style=hebrew)',
    'body-font(family=Noto Rashi Hebrew, size=13)',
    'leading(pt=16.5)',
    'opening-words(count=1, scale=1.12, font=Frank Ruhl Libre)',
    'paragraph-space(before=0, after=16.5)',
    // v0.10.50 — line 2 starts under the first line's second word (the user's sefer)
    'chalon(pt=18, mode=opening-word)',
    'last-line(align=center)',
    'heading-style(role=heading, font=Frank Ruhl Libre, bold=true, size=17.6, color=#1E1B18)',
    'heading-style(role=heading, align=center, before=8, after=4)',
    'columns(count=2, gap=22.68)',
    'headings-in-column',
    'catchword',
    'split-title-head(scale=1.6)',
    'running-head(font=Frank Ruhl Libre)',
    'design-version(two-column-sefer=5)',
  ],

  // ── One-column sefer ──
  // v0.10.67 — the user's annotated one-column reference (Ateret Tzvi) and
  // their one-column prints: the first word of each paragraph bold and a
  // little larger, line 2 indented under the first line's second word, the
  // sefer name in a rounded shaded plaque, a small ornament before each new
  // perek, the perek beside the book name in the running head.
  'single-column': [
    ...CLASSIC_BODY,
    'center-title',
    'folio(style=hebrew)',
    'opening-words(count=1, scale=1.12)',
    'chalon(pt=18, mode=opening-word)',
    // v0.10.70 — the user's one-column defaults (the בחינת החכמה spread):
    // a clear line of white between paragraphs (≈ 0.65 of the leading on
    // top of the line itself), the last line of a paragraph centred
    'paragraph-space(before=0, after=12.5)',
    'last-line(align=center)',
    'heading-style(role=main_title, bold=true, size=22, align=center, before=16, after=20)',
    'heading-plaque(role=main_title)',
    'heading-style(role=chapter, bold=true, size=17, align=center, before=30, after=6)',
    'heading-style(role=subtitle, bold=true, size=14, align=center, before=0, after=8)',
    'section-divider(ornament=orn-tp-pearl-curl, width=86)',
    'running-head(chapter=true)',
    // the head: the sefer name split to the two sides, the perek / parsha
    // a little smaller in the middle, a rule with a small diamond under it
    'split-title-head(scale=1.15, topic=0.85)',
    'head-rule(style=diamond)',
    // the reference's proportions: margins as a share of the page
    'margin-ratios(top=11.8, bottom=8.4, inside=12.7, outside=13.6)',
    // a table of contents laid out in the book, two columns, dotted leaders
    'book-toc(position=start, columns=2, levels=2)',
  ],

  // ── Prayer ──
  siddur: [...CLASSIC_BODY, 'center-title'],
  machzor: [...CLASSIC_BODY, 'center-title', 'folio(style=numbers, position=top_outside)'],

  // ── Yiddish ──
  'yiddish-sefer': YIDDISH_DEFAULTS,

  // ── Modern edition: letter spacing, not word spacing ──
  'machon-edition': ['no-indent', 'justify', 'tracking(em=0.02)', 'center-title'],
});

/** Any other design: a justified body and a centred title. */
export const DEFAULT_PROFILE: ReadonlyArray<string> = Object.freeze(['justify', 'center-title']);

export function profileFor(recipeId: string): ReadonlyArray<string> {
  return SEFER_PROFILES[recipeId] ?? DEFAULT_PROFILE;
}

/** Recipes whose page is a Vilna Tzuras HaDaf (laid out by the rav_text knee engine). */
export const VILNA_KNEE_RECIPES: ReadonlySet<string> = new Set(['talmud-bavli', 'vilna-shas', 'shas-oz-vehadar']);
/** Recipes whose page is a Chumash / Mikraot Gedolot page. */
export const MIKRAOT_RECIPES: ReadonlySet<string> = new Set(['mikraot-gedolot', 'chumash-rishonim', 'chumash', 'tanach-commentary']);

/**
 * The engine strings of a design (applied after its profile): which page
 * engine lays it out, and its sefer type.
 *  - a Vilna folio → the knee engine (it steps around the Gemara and
 *    mirrors per amud; the recipe's fixed rectangles cannot);
 *  - a plain design (head + body + notes) → its base layout's own engine;
 *  - a Chumash design → the Mikraot Gedolot engine.
 */
/** Designs laid out by the Shulchan Aruch page engine. */
export const SHULCHAN_ARUCH_RECIPES: ReadonlySet<string> = new Set(['shulchan-aruch', 'mishnah-berurah']);

export function engineStringsFor(
  recipeId: string,
  recipe: { baseLayout?: BookLayoutType; regions: ReadonlyArray<{ id: string }> }
): string[] {
  const out: string[] = [];
  if (VILNA_KNEE_RECIPES.has(recipeId)) out.push('engine(rav_text)');
  if (
    (recipe.baseLayout === 'single_column' || recipe.baseLayout === 'two_column') &&
    recipe.regions.every(r => /^(header|main_text|footnote)(-|$)/.test(r.id))
  ) out.push(`engine(${recipe.baseLayout})`);
  if (MIKRAOT_RECIPES.has(recipeId)) out.push('engine(mikraot_gedolot)');
  // v0.10.69 — a Shulchan Aruch / Mishnah Berurah design goes to the trained
  // halacha page (shulchan-aruch.ts: Mechaber + Rema, Be'er HaGolah, the
  // commentaries side by side, the Mishnah Berurah band); a book without
  // commentaries falls back to the two-column flow.
  if (SHULCHAN_ARUCH_RECIPES.has(recipeId)) out.push('engine(two_column)');
  out.push(`sefer-type(${seferTypeForRecipe(recipeId, recipe.baseLayout ?? 'single_column')})`);
  return out;
}
