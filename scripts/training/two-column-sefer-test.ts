/**
 * Two-column Chassidic sefer — trained on the user's Kedushat Levi prints
 * (HebrewBooks 42516 / 50006) and Word file. The user: "the two-column
 * sefer doesn't work at all". It was:
 *  - imported as a Vilna Shas tractate (a few Gemara quotes in 1,469
 *    paragraphs), body paragraphs pulled out as "Rashi" (any `ד"ה`
 *    quoted mid-paragraph), "running heads" (a paragraph opening with
 *    "מסכת ברכות דף ד׳ …") and "margin notes" (opening with "עיין");
 *  - and with the two-column card, laid out by the Shulchan Aruch recipe.
 *
 *   npx tsx scripts/training/two-column-sefer-test.ts
 *
 * The test text is written here (no user file is committed).
 */
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'],
  ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'],
  ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };

import type { ContentUnit, PageTypesetResult, TypesetLine } from '../../src/types/typesetter';
import { classifyForImport, applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { classifyShasParagraph } from '../../src/engine/vilna-shas';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

// ── the book: title, parshiyot (Heading 2), the same heading again as Heading 3, drush paragraphs
const PARSHIYOT = ['בראשית', 'נח', 'לך לך', 'וירא', 'חיי שרה'];
const FILLER = [
  'הכלל שהבורא ברוך הוא ברא הכל והוא הכל והוא היה הוה ויהיה',
  'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך',
  'וזהו שאמרו רבותינו זכרונם לברכה במדרש על פסוק זה והבן',
  'כי באמת כל מעשה האדם צריך להיות לשם שמים ובזה מעורר רחמים רבים',
  'ובזה יבואר הפסוק כי השם יתברך משפיע חסד לכל העולמות בכל רגע',
];
let n = 0;
const units: ContentUnit[] = [];
const add = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
  units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: 2, language: 'he', ...extra } as ContentUnit);
add('chapter', 'קדושת לוי', { hierarchyLevel: 1 });
add('heading', 'הסכמות', { hierarchyLevel: 2 });
for (let h = 0; h < 3; h++) {
  add('main_source', `הסכמת הרב הגאון החסיד המפורסם מספר ${h + 1}`);
  for (let k = 0; k < (h === 1 ? 40 : 3); k++) add('main_source', FILLER.join(', ') + ':'); // the second is longer than a page
}
add('heading', 'הקדמה', { hierarchyLevel: 2 });
for (let k = 0; k < 6; k++) add('main_source', FILLER.join(', ') + ':');
add('heading', 'בראשית', { hierarchyLevel: 2 }); // Word: Heading 2 = the sefer
PARSHIYOT.forEach((p, pi) => {
  add('heading', p, { hierarchyLevel: 3 }); // Heading 3 = the parsha
  if (pi === 0) add('heading', p, { hierarchyLevel: 3 }); // a repeated heading
  for (let k = 0; k < 40; k++) {
    const opening = ['או יאמר', 'עוד יבואר', 'ונראה לפרש', 'בפסוק', 'במדרש'][k % 5];
    let body = Array.from({ length: 5 + (k % 4) }, (_, j) => FILLER[(k + j + pi) % FILLER.length]).join(', ') + ':';
    if (k % 9 === 0) body = 'והוא דרוש נפלא. ' + body; // Chassidic markers
    if (k === 7) body = 'תנו רבנן ' + body; // a Gemara quote now and then
    add('main_source', `${opening} ${body}`, {
      textRuns: [
        { text: opening, isBold: true, isDibbur: false, isItalic: false, isUnderline: false },
        { text: ' ' + body, isBold: false, isDibbur: false, isItalic: false, isUnderline: false },
      ] as ContentUnit['textRuns'],
    });
  }
});

// ── 1. the importer leaves drush paragraphs in the text
const long = ' '.repeat(1) + FILLER.join(' ');
check('a long paragraph opening "מסכת ברכות דף ד׳ ע״א …" is body text, not a running head',
  classifyShasParagraph(`מסכת ברכות דף ד' ע"א בגמרא ${long}`, 'bodyrtl') === null);
check('a long paragraph opening "עיין …" is body text, not a margin note',
  classifyShasParagraph(`עיין בארוך ${long} ${long}`, 'bodyrtl') === null);
check('a short "דף ב." line is still a running head', classifyShasParagraph('דף ב.', '')?.role === 'page_element');

// ── 2. the book type
const d = classifyForImport(units, [], { fileName: 'קדושת לוי.docx' }).decision;
check('a Chassidic drush book with a few Gemara quotes is NOT a Vilna Shas', !/vilna|talmud|shas/.test(d.recipeId), `${d.recipeId}: ${d.lineEn}`);
check('… nor a Mikraot Gedolot (parsha headings alone are not a Chumash)', !/mikraot|chumash/.test(d.recipeId), d.recipeId);
check('it is laid out as a Chassidic sefer in two columns', d.recipeId === 'chassidic-drush' && d.layoutType === 'two_column', `${d.recipeId} / ${d.layoutType}`);

// ── 3. the page (the prints' rules)
const settings = applyRecipeToSettingsById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }));
check('the recipe lays out with the two-column engine', settings.layout.layoutType === 'two_column', settings.layout.layoutType);
const log = console.log;
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };
const doc = PaginationEngine.paginateDocument({ title: 'קדושת לוי', layoutType: 'two_column', units, geometry: settings.pageLayout.geometry, designSettings: settings });
console.log = log;
const body = doc.pages.filter(p => !p.isTitlePage);
const lines = (p: PageTypesetResult): TypesetLine[] => [...p.sourceLines, ...(p.column2Lines ?? [])];
const g = settings.pageLayout.geometry;
const contentW = g.pageWidth - g.marginInside - g.marginOutside;

// v0.10.77 — "anywhere there are two columns on a page they finish at the
// same height": each stretch of column text between spanning lines ends level
{
  const mid = contentW / 2;
  let runs = 0;
  let uneven = 0;
  for (const p of body) {
    const ls = [...lines(p)].sort((a, b) => a.yBaseline - b.yBaseline);
    let r = -1, l = -1;
    const flush = () => { if (r >= 0 && l >= 0) { runs++; if (Math.abs(r - l) > 2) { uneven++; } } r = l = -1; };
    for (const x of ls) {
      if ((x.xLeft ?? 0) < mid - 1 && (x.xRight ?? contentW) > mid + 1) { flush(); continue; }
      const bot = x.yBaseline + x.descent;
      if ((x.xLeft ?? 0) >= mid - 1) r = Math.max(r, bot); else l = Math.max(l, bot);
    }
    flush();
  }
  check('the two columns end at the same height', runs > 0 && uneven <= Math.max(1, Math.floor(runs * 0.05)), `${uneven}/${runs} uneven`);
}

// (the front matter is one full-width column — checked below)
const frontIds = new Set<string>();
{
  let inFront = false;
  for (const u of units) {
    if (u.role === 'heading' || u.role === 'chapter') inFront = /^(הסכמות|הקדמה)$/.test(u.rawText);
    if (inFront) frontIds.add(u.id);
  }
}
const bodyLines = body.flatMap(lines).filter(l => l.role === 'main_source' && !frontIds.has(l.unitId));
const frontLines = body.flatMap(lines).filter(l => l.role === 'main_source' && frontIds.has(l.unitId));
check('הסכמות and הקדמה are set in ONE full-width column (the old prints)', frontLines.length > 0 && frontLines.every(l => (l.xRight ?? 0) - (l.xLeft ?? 0) > contentW * 0.95), `${frontLines.length} lines`);
const cols = new Set(bodyLines.map(l => Math.round(l.xLeft ?? -1)));
check('two columns of text', cols.size === 2, `column starts ${[...cols].join(', ')}`);
check('every body line inside half the width (a column)', bodyLines.every(l => (l.xRight ?? 0) - (l.xLeft ?? 0) < contentW * 0.55));
const words = bodyLines.flatMap(l => l.words.filter(w => !w.isSpace));
const rashi = words.filter(w => w.fontFamily === 'Noto Rashi Hebrew').length;
check('the body is in Rashi script', rashi / Math.max(1, words.length) > 0.8, `${rashi}/${words.length}`);
const openers = bodyLines.filter(l => l.words.some(w => w.text === 'עוד')).flatMap(l => l.words.filter(w => w.text === 'עוד'));
check('the opening words are bold square letters', openers.length > 0 && openers.every(w => w.isBold && w.fontFamily === 'Frank Ruhl Libre'), `${openers.length} openers`);
{
  // a blank line between paragraphs: the next paragraph starts two line pitches below the last line of the one before (same column)
  let gaps = 0, ok = 0;
  for (const p of body) for (const x of new Set(lines(p).map(l => Math.round(l.xLeft ?? 0)))) {
    const col = lines(p).filter(l => Math.round(l.xLeft ?? 0) === x && l.role === 'main_source' && !frontIds.has(l.unitId)).sort((a, b) => a.yBaseline - b.yBaseline);
    for (let i = 1; i < col.length; i++) if (col[i].unitId !== col[i - 1].unitId) { gaps++; if (col[i].yBaseline - col[i - 1].yBaseline >= 16.5 * 1.9) ok++; }
  }
  check('a blank line between paragraphs', gaps > 0 && ok === gaps, `${ok}/${gaps}`);
}
{
  // chalon: the second line of every paragraph indented; a short last
  // line centred; only the first word in the larger bold square letters
  const all = body.flatMap(lines).filter(l => l.role === 'main_source');
  const byUnit = new Map<string, TypesetLine[]>();
  for (const l of all) byUnit.set(l.unitId, [...(byUnit.get(l.unitId) ?? []), l]);
  let second = 0, secondOk = 0, last = 0, lastOk = 0, firstOk = 0, firsts = 0;
  for (const ls of byUnit.values()) {
    if (ls.length >= 2) { second++; if ((ls[1].hangingIndentPt ?? 0) > 10) secondOk++; }
    if (ls.length >= 2) { last++; if (ls[ls.length - 1].alignment === 'center') lastOk++; }
    const ws = ls[0].words.filter(w => !w.isSpace);
    if (ws.length > 2 && !frontIds.has(ls[0].unitId)) { firsts++; if (ws[0].isBold && ws[0].fontFamily === 'Frank Ruhl Libre' && (ws[0].fontSizePt ?? 0) > (ws[2].fontSizePt ?? 0) && ws[1].fontFamily !== 'Frank Ruhl Libre') firstOk++; }
  }
  check('chalon: the second line of every paragraph is indented', second > 0 && secondOk === second, `${secondOk}/${second}`);
  check('a short last line is centred under its paragraph', last > 0 && lastOk === last, `${lastOk}/${last}`);
  check('the first word (only) is bold and a little larger, square letters', firsts > 0 && firstOk === firsts, `${firstOk}/${firsts}`);
  check('the columns are 8 mm apart', Math.abs(settings.columns.columnGapPt - 22.68) < 0.1, String(settings.columns.columnGapPt));
}
check('no first-line indent', bodyLines.every(l => !(l.firstLineIndentPt ?? 0)));

const headLines = body.flatMap(lines).filter(l => l.role === 'heading' && !frontIds.has(l.unitId));
check('parsha headings sit inside the column (not across the page)', headLines.length > 0 && headLines.every(l => (l.xRight ?? 0) - (l.xLeft ?? 0) < contentW * 0.55));
const headTexts = headLines.map(l => l.words.filter(w => !w.isSpace).map(w => w.text).join(' '));
check('a heading repeated in the Word file is printed once', PARSHIYOT.every(p => headTexts.filter(t => t === p).length === 1), headTexts.join(' | '));
let headAtFoot = 0;
for (const p of body) {
  for (const x of new Set(lines(p).map(l => Math.round(l.xLeft ?? 0)))) {
    const col = lines(p).filter(l => Math.round(l.xLeft ?? 0) === x).sort((a, b) => a.yBaseline - b.yBaseline);
    if (col.length && col[col.length - 1].role === 'heading' && p !== body[body.length - 1]) headAtFoot++;
  }
}
check('a heading never ends a column', headAtFoot === 0, `${headAtFoot}`);

{
  const headOf = (p: PageTypesetResult) => (p.vilnaHeader?.items ?? []).filter(i => i.yBaseline < p.geometry.marginTop).map(i => i.words.map(w => w.text).join(' '));
  const pageWith = (t: string) => body.findIndex(p => lines(p).some(l => l.role === 'heading' && l.words.filter(w => !w.isSpace).map(w => w.text).join(' ') === t));
  const firstLineIs = (i: number, t: string) => {
    const right = Math.max(...lines(body[i]).map(l => l.xRight ?? 0));
    const top = lines(body[i]).filter(l => Math.abs((l.xRight ?? 0) - right) < 2).sort((a, b) => a.yBaseline - b.yBaseline)[0];
    return top?.role === 'heading' && top.words.filter(w => !w.isSpace).map(w => w.text).join(' ') === t;
  };
  const h = pageWith('הסכמות'), q = pageWith('הקדמה'), b = pageWith('בראשית');
  check('הסכמות, הקדמה and the book proper each start on their own page', h >= 0 && q > h && b > q && firstLineIs(h, 'הסכמות') && firstLineIs(q, 'הקדמה') && firstLineIs(b, 'בראשית'), `${h} ${q} ${b}`);
  check('the head reads "הסכמות" / "הקדמה" on those pages, never a parsha', headOf(body[h]).includes('הסכמות') && headOf(body[q]).includes('הקדמה') && !PARSHIYOT.some(p => headOf(body[h]).includes(p) || headOf(body[q]).includes(p)), `${headOf(body[h])} / ${headOf(body[q])}`);
}
// (a page that ends a section before a forced new page — the title, the
// הסכמות, the הקדמה — is not expected to be full)
const sectionEnds = new Set(body.map((p, i) => (i + 1 < body.length && lines(body[i + 1]).some(l => l.role === 'heading' && ['הסכמות', 'הקדמה', 'בראשית'].includes(l.words.filter(w => !w.isSpace).map(w => w.text).join(' '))) ? i : -1)));
{
  const pageOf = (t: string) => body.filter(p => lines(p).some(l => l.words.filter(w => !w.isSpace).map(w => w.text).join(' ').includes(t)));
  const ok = [1, 2, 3].every(n => pageOf(`מספר ${n}`).length === 1) && new Set([1, 2, 3].map(n => body.indexOf(pageOf(`מספר ${n}`)[0]))).size === 3;
  check('each הסכמה on ONE page of its own (a long one is set smaller)', ok, [1, 2, 3].map(n => pageOf(`מספר ${n}`).map(p => body.indexOf(p)).join('/')).join(' '));
  const front = body.filter(p => p.isFrontMatter);
  const firstBook = body.find(p => !p.isFrontMatter);
  check('front matter carries no page number; the book starts at א', front.length >= 3 && front.every(p => !p.folioDisplay) && firstBook?.folioDisplay === 'א', `${front.length} front pages, book starts ${firstBook?.folioDisplay}`);
}
const fills = body.slice(0, -1).filter((p, i) => !sectionEnds.has(i) && !p.isFrontMatter).map(p => {
  const ls = lines(p);
  const ch = p.geometry.pageHeight - p.geometry.marginTop - p.geometry.marginBottom;
  return ls.length ? Math.max(...ls.map(l => l.yBaseline)) / ch : 0;
});
check('every page but the last is filled (≥ 85%)', fills.every(f => f >= 0.85), `min ${(Math.min(...fills) * 100).toFixed(0)}%`);

const heads = body.map(p => (p.vilnaHeader?.items ?? []).filter(i => i.yBaseline < p.geometry.marginTop).map(i => i.words.map(w => w.text).join(' ')).join(' | '));
check('the columns start under the head as in print b (text at ≥ 7% of the page height)', body.every(p => Math.min(...lines(p).map(l => (l.yTop ?? l.yBaseline - 10))) + p.geometry.marginTop >= p.geometry.pageHeight * 0.07), String(body[1].geometry.marginTop));
check('body 13 pt Rashi script on a 16.5 pt line (print b: 50 lines a column)', bodyLines.every(l => Math.abs((l.leadingPt ?? 0) - 16.5) < 0.6 && Math.abs((l.fontSizePt ?? 0) - 13) < 0.6), `${bodyLines[0]?.fontSizePt} / ${bodyLines[0]?.leadingPt}`);
check('running head: "קדושת" over the first column and "לוי" over the second, on every page', body.every(p => {
  const items = (p.vilnaHeader?.items ?? []).filter(i => i.yBaseline < p.geometry.marginTop);
  const at = (t: string) => items.find(i => i.words.map(w => w.text).join(' ') === t);
  const k = at('קדושת'), l = at('לוי');
  const mid = (p.geometry.textLeftPt ?? p.geometry.marginOutside) + (p.geometry.pageWidth - p.geometry.marginInside - p.geometry.marginOutside) / 2;
  return !!k && !!l && k.xLeft > mid && l.xRight < mid;
}), heads[3]);
check('the book title is never printed twice in the head', heads.every(h => !h.includes('קדושת לוי')), heads[0]);
check('running head: the parsha of the page', body.some((p, i) => heads[i].includes('נח')), heads.find(h => h.includes('נח')) ?? '');
let catchOk = 0;
for (let i = 0; i + 1 < body.length; i++) {
  const next = lines(body[i + 1]);
  const right = Math.max(...next.map(l => l.xRight ?? 0));
  const first = next.filter(l => Math.abs((l.xRight ?? 0) - right) < 2).sort((a, b) => a.yBaseline - b.yBaseline)[0];
  const word = first?.words.find(w => !w.isSpace)?.text ?? '';
  const items = body[i].vilnaHeader?.items ?? [];
  if (items.some(it => it.yBaseline > body[i].geometry.pageHeight - body[i].geometry.marginBottom && it.words[0]?.text === word)) catchOk++;
}
check('catchword: the next page’s first word at the foot of every page', catchOk === body.length - 1, `${catchOk}/${body.length - 1}`);

// collisions
let coll = 0;
for (const p of body) {
  const ls = lines(p);
  for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
    const a = ls[i], b = ls[j];
    const v = Math.min(a.yBaseline, b.yBaseline) - Math.max(a.yBaseline - (a.fontSizePt ?? 12) * 0.7, b.yBaseline - (b.fontSizePt ?? 12) * 0.7);
    const h = Math.min(a.xRight ?? 0, b.xRight ?? 0) - Math.max(a.xLeft ?? 0, b.xLeft ?? 0);
    if (v > 0.5 && h > 0.5) coll++;
  }
}
check('nothing overlaps', coll === 0, `${coll}`);

// the app's post-pass (widow / orphan / column balance) must never move a
// line onto another (the user's PDF export failed: "חפיפה פיזית" page 195)
{
  const { wholeBookBalancingPass } = await import('../../src/engine/book-balancing');
  const { SpatialExclusionEngine } = await import('../../src/engine/spatial-exclusion');
  let bad = 0;
  for (const size of [12.4, 12.8, 13.1, 13.6]) {
    const s2 = DesignSettingsEngine.updateRoleCharacterStyle(settings, 'main_source', { fontSizePt: size }, 'ai');
    console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };
    const d2 = PaginationEngine.paginateDocument({ title: 'קדושת לוי', layoutType: 'two_column', units, geometry: s2.pageLayout.geometry, designSettings: s2 });
    console.log = log;
    for (const p of wholeBookBalancingPass(d2.pages).pages) {
      const cw = p.geometry.pageWidth - p.geometry.marginInside - p.geometry.marginOutside;
      bad += SpatialExclusionEngine.auditPageCollisions(p.sourceLines, p.rashiLines, p.tosafotLines, p.footnoteLines, p.column2Lines ?? [], cw).length;
    }
  }
  check('after the balancing post-pass nothing overlaps (PDF export is never blocked)', bad === 0, `${bad}`);
}
// a project saved with the old generic settings is upgraded on open
{
  const { upgradeLegacyTwoColumnSefer } = await import('../../src/engine/auto-layout');
  const old = DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' });
  const up = upgradeLegacyTwoColumnSefer(units, 'two_column', old);
  check('an old two-column Chassidic project is upgraded to the trained design on open', !!up && up.pageElements.splitTitleHeader === true && up.roleStyles.main_source.character.fontFamily === 'Noto Rashi Hebrew');
  check('… and an upgraded one is left alone', up ? upgradeLegacyTwoColumnSefer(units, 'two_column', up) === null : false);
}

// v0.10.34 — the one book-type list, the head never overlapping, the column rule
{
  const { START_BOOK_OPTIONS, startOptionForSetup } = await import('../../src/engine/layout-presets');
  const ids = START_BOOK_OPTIONS.map(o => o.id);
  // v0.10.74 — nine: the two one-column cards are one
  check('the start screen offers exactly the nine book types, no doubles',
    ids.length === 9 && new Set(ids).size === 9 && new Set(START_BOOK_OPTIONS.map(o => o.labelHe)).size === 9 && START_BOOK_OPTIONS.filter(o => o.baseLayout === 'single_column' && !o.recipeId).length === 1, ids.join(','));
  check('a plain one-column book maps to the one one-column card', startOptionForSetup({ baseLayout: 'single_column' }).id === 'classic');
  check('a chosen setup maps back to its card',
    startOptionForSetup({ baseLayout: 'single_column', recipeId: 'mishnah-classic', archetypeId: 'mishnayos' }).id === 'mishnayos'
    && startOptionForSetup({ baseLayout: 'single_column', recipeId: 'siddur' }).id === 'siddur'
    && startOptionForSetup({ baseLayout: 'two_column', recipeId: 'chassidic-drush' }).id === 'two_column'
    && startOptionForSetup({ baseLayout: 'two_column', recipeId: 'shulchan-aruch' }).id === 'halacha'
    && startOptionForSetup({ baseLayout: 'rav_text' }).id === 'shas');
  const { layoutSplitTitleHeader } = await import('../../src/engine/vilna-header');
  const pg = body.find(p => !(p as { isFrontMatter?: boolean }).isFrontMatter && p.sourceLines.length > 20) ?? body[body.length - 1];
  const head = layoutSplitTitleHeader(pg, 'שולחן ערוך', 'שולחן ערוך — אורח חיים: סימן א׳ הלכות השכמת הבוקר ונטילת ידיים וברכות השחר', 'א', 'right', 'Frank Ruhl Libre', 17, 22.68);
  const boxes = head.items.filter(i => i.kind === 'title').map(i => [i.xLeft, i.xRight]);
  const overlap = boxes.some((a, i) => boxes.some((b, j) => i < j && a[0] < b[1] && b[0] < a[1]));
  const centre = head.items.find(i => i.kind === 'title' && i.fontWeight === 400);
  check('a long topic in the split head never overlaps the title halves, nor repeats the title',
    !overlap && !!centre && !centre.words.some(w => w.text.includes('שולחן')), boxes.map(b => b.map(Math.round).join('-')).join(' | '));
  const { columnRuleSegments } = await import('../../src/engine/prose-columns');
  const g = pg.geometry;
  const cw = g.pageWidth - g.marginInside - g.marginOutside;
  const segs = columnRuleSegments(pg.sourceLines, cw);
  check('the rule between the columns has a run on a page of two columns', segs.length >= 1 && segs.every(s => s.bottom > s.top), `${segs.length}`);
  const front = body.find(p => (p as { isFrontMatter?: boolean }).isFrontMatter);
  check('… and none on a full-width front-matter page', !front || columnRuleSegments(front.sourceLines, cw).length === 0);
}

// v0.10.36 — the two-column design never leaks into another sefer type
{
  const { applyRecipeToSettingsById: applyById, healLeakedTwoColumnDesign, upgradeLegacyTwoColumnSefer: upgrade } = await import('../../src/engine/auto-layout');
  const font = (st: ReturnType<typeof DesignSettingsEngine.createDefaultSettings>, role = 'main_source') => DesignSettingsEngine.resolveStyle(st, { role: role as never }).character.fontFamily;
  const kl = applyById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }));
  const gm = applyById('talmud-bavli', kl);
  const ch = applyById('mikraot-gedolot', kl);
  check('a Gemara or Chumash made from a two-column Chassidic book is not in Rashi script',
    font(gm) !== 'Noto Rashi Hebrew' && font(ch) !== 'Noto Rashi Hebrew' && gm.ravText.sourceFontFamily !== 'Noto Rashi Hebrew' && !gm.pageElements.splitTitleHeader && !gm.pageElements.catchword,
    `${font(gm)} / ${font(ch)}`);
  check('… and Rashi stays Rashi script on the Gemara page', font(gm, 'primary_comment') === font(applyById('talmud-bavli', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' })), 'primary_comment'));
  // a book saved with the leak (switched with the old code): repaired on open
  const leaked = DesignSettingsEngine.applySeferType(DesignSettingsEngine.updateLayoutSettings(kl, { layoutType: 'rav_text' }, 'user'), 'talmud');
  const healed = healLeakedTwoColumnDesign('rav_text', leaked);
  check('a Gemara saved in Rashi script by the leak is repaired when it is opened',
    font(leaked) === 'Noto Rashi Hebrew' && !!healed && font(healed) !== 'Noto Rashi Hebrew' && healed.layout.layoutType === 'rav_text' && upgrade([], 'rav_text', leaked) !== null,
    healed ? font(healed) : 'not healed');
  check('… while a real Gemara is left alone', healLeakedTwoColumnDesign('rav_text', applyById('talmud-bavli', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }))) === null);
  const tpIn = { ...kl.titlePage, enabled: true, title: { ...kl.titlePage.title, text: 'ספר בדיקה' } } as typeof kl.titlePage;
  check('… and the title page survives the change of design', applyById('talmud-bavli', { ...kl, titlePage: tpIn }).titlePage?.title?.text === 'ספר בדיקה');
}

console.log(fails === 0 ? `\nALL PASS (${body.length} pages)` : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
