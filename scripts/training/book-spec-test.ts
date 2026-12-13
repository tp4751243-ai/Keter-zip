/**
 * The book specification (src/engine/book-spec.ts): the user's 250-row
 * settings sheet plus Keter's own book settings, in the user's sixteen
 * categories, every one a string.
 *
 *   npx tsx scripts/training/book-spec-test.ts
 */
import { SPEC_ITEMS, SPEC_CATEGORIES, readSpec, writeSpec, applySpecValues, specStrings, getSpecItem } from '../../src/engine/book-spec';
import { SPEC_SHEET } from '../../src/engine/book-spec-sheet';
import { DesignSettingsEngine as E } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { applyFeatureStrings, parseFeatureString, detectFeatures } from '../../src/engine/feature-strings';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) fails++; };
const verbose = process.argv.includes('--list');

check(`every row of the user's sheet is a setting (${SPEC_SHEET.length} rows)`, SPEC_SHEET.every(r => getSpecItem(r[4])));
check('ids are unique', new Set(SPEC_ITEMS.map(i => i.id)).size === SPEC_ITEMS.length);
const cats = SPEC_CATEGORIES.filter(c => c.inWizard).map(c => c.id);
check('the sixteen categories, in the user\'s order', cats.join(',') === 'page_layout,paragraph_layout,spacing,margins,header,footer,footnotes,hakdama,haskama,index,title_page,inner_title_page,back_credits,spine,page_numbering,designs');
const emptyCats = cats.filter(c => !SPEC_ITEMS.some(i => i.category === c));
check('every category has settings', emptyCats.length === 0, emptyCats.join(', '));
const noName = SPEC_ITEMS.filter(i => !i.he || !i.en || i.en === i.id || !/[֐-׿]/.test(i.he));
check('every setting has a Hebrew and an English name', noName.length === 0, noName.map(i => i.id).join(', '));
// an English label may quote the Hebrew form ("ב. ב: (dots)"), but it must say something in English
const untranslated = SPEC_ITEMS.flatMap(i => (i.choices ?? []).filter(c => /[\u0590-\u05FF]/.test(c.en) && !/[a-zA-Z]/.test(c.en) && !/[\u05F3\u05F4]/.test(c.en)).map(c => `${i.id}:${c.he}`));
check('every choice has an English name', untranslated.length === 0, untranslated.join(', '));

// every setting says what it does (the user: "by every setting it should be explained")
{
  const { SPEC_EXPLAIN } = await import('../../src/engine/book-spec-explain');
  const missing = SPEC_ITEMS.filter(i => !SPEC_EXPLAIN[i.id]?.[0] || !SPEC_EXPLAIN[i.id]?.[1]).map(i => i.id);
  const extra = Object.keys(SPEC_EXPLAIN).filter(k => !getSpecItem(k));
  check(`every setting is explained in Hebrew and English (${SPEC_ITEMS.length})`, missing.length === 0, missing.join(', '));
  check('… and no explanation for a setting that does not exist', extra.length === 0, extra.join(', '));
}

// the live ones read back what they write, on every engine
const bad: string[] = [];
for (const layout of ['rav_text', 'two_column', 'single_column', 'mikraot_gedolot'] as const) {
  const d = E.createDefaultSettings({ layoutType: layout });
  for (const it of SPEC_ITEMS.filter(i => i.status === 'live' && i.write)) {
    const v0 = readSpec(d, it.id);
    let v: string | number | boolean | undefined =
      it.type === 'number' ? (typeof v0 === 'number' ? v0 + 2 : 3)
      : it.type === 'boolean' ? !v0
      : it.type === 'choice' ? (it.choices!.find(c => c.value !== String(v0)) ?? it.choices![0]).value
      : it.type === 'font' ? 'Noto Rashi Hebrew' : it.type === 'color' ? '#223344' : it.id === 'para.tabs' ? '36, 72' : 'test';
    if (it.id === 'page.columns') v = 2;
    if (it.id === 'para.chalonLines') v = 3;
    if (it.id === 'page.engine') continue; // switching engines is its own test (sefer-type isolation)
    try {
      const after = readSpec(writeSpec(d, it.id, v), it.id);
      if (String(after) !== String(v)) bad.push(`${layout}:${it.id} ${JSON.stringify(v)} → ${JSON.stringify(after)}`);
    } catch (e) { bad.push(`${layout}:${it.id} threw ${(e as Error).message}`); }
  }
}
check(`every live setting reads back what it writes (${SPEC_ITEMS.filter(i => i.status === 'live').length} live)`, bad.length === 0, bad.slice(0, 12).join(' | '));

// planned ones are saved with the book, and survive the settings clean-up
const d = E.createDefaultSettings({ layoutType: 'two_column' });
const s1 = writeSpec(d, 'notes.restart', 'פרק');
const kept = E.sanitizeAndEnforceHardRules(E.cloneSettings(s1)).settings;
check('a value the engines do not read yet is saved with the book', readSpec(kept, 'notes.restart') === 'פרק');
check('… and a bad value is refused', (() => { try { writeSpec(d, 'notes.restart', 'every week'); return false; } catch { return true; } })());

// every setting is a string
const viaString = applyFeatureStrings(d, ['page.width(170)', 'para.hangingIndent(20)', 'notes.restart(פרק)', 'special.indexSources(true)']);
check('every setting works as a string (page.width(170), para.hangingIndent(20) …)', viaString.errors.length === 0 && readSpec(viaString.settings, 'page.width') === 170 && E.resolveStyle(viaString.settings, { role: 'main_source' }).paragraph.indentMode === 'chalon_opening_word' && readSpec(viaString.settings, 'special.indexSources') === true, viaString.errors.join('; '));
check('… parsed like any feature string', parseFeatureString('notes.numberFormat(גימטריה)').id === 'notes.numberFormat');
check('… and read back from the book as strings', ['page.width(170)', 'notes.restart(פרק)'].every(x => detectFeatures(viaString.settings).includes(x)), specStrings(viaString.settings).join(' '));

// a trained preset shows its real values
const vilna = applyRecipeToSettingsById('talmud-bavli', E.createDefaultSettings({ layoutType: 'rav_text' }));
check('a trained preset shows its own values (Vilna: Vilna head, daf format, dibbur bold)', readSpec(vilna, 'header.type') === 'vilna' && readSpec(vilna, 'dh.weight') === 'bold' && readSpec(vilna, 'page.engine') === 'rav_text');
const kl = applyRecipeToSettingsById('chassidic-drush', E.createDefaultSettings({ layoutType: 'two_column' }));
check('… (two-column sefer: chalon 18 pt, split head, catchword)', readSpec(kl, 'para.hangingIndent') === 18 && readSpec(kl, 'header.type') === 'split' && readSpec(kl, 'footer.catchword') === true);
const all = applySpecValues(d, { 'margin.top': 30, 'page.width': 200, 'notes.restart': 'עמוד' });
check('many values at once, in category order', all.errors.length === 0 && readSpec(all.settings, 'margin.top') === 30 && readSpec(all.settings, 'page.width') === 200);

// the user's "very important" fallback font: Latin words and digits are set in it
{
  const path = await import('node:path');
  const { createCanvas, GlobalFonts } = await import('@napi-rs/canvas');
  for (const [f, fam] of [['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'], ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew']] as const) GlobalFonts.registerFromPath(path.resolve('public/fonts', f), fam);
  (globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
  const { PaginationEngine } = await import('../../src/engine/pagination-engine');
  const s = writeSpec(E.createDefaultSettings({ layoutType: 'single_column' }), 'typo.fallbackFont', 'Noto Serif Hebrew');
  const units = [{ id: 'u1', role: 'main_source', rawText: 'כתב רש״י על פסוק 12 ב-Genesis 1:1 ועוד', styleName: 'Normal', order: 1, hierarchyLevel: 2 }] as never;
  const doc = PaginationEngine.paginateDocument({ title: 't', layoutType: 'single_column', units, geometry: s.pageLayout.geometry, designSettings: s });
  const words = doc.pages.flatMap(p => p.sourceLines).flatMap(l => l.words).filter(w => !w.isSpace);
  const latin = words.filter(w => /[A-Za-z0-9]/.test(w.text) && !/[\u0590-\u05FF]/.test(w.text));
  const hebrew = words.filter(w => /[\u0590-\u05FF]/.test(w.text));
  check('Latin words and digits are set in the fallback font, Hebrew stays in the body font',
    latin.length >= 2 && latin.every(w => w.fontFamily === 'Noto Serif Hebrew') && hebrew.every(w => w.fontFamily !== 'Noto Serif Hebrew'),
    latin.map(w => `${w.text}:${w.fontFamily}`).join(' '));
}

const by = (st: string) => SPEC_ITEMS.filter(i => i.status === st).length;
console.log(`\n${SPEC_ITEMS.length} settings: ${by('live')} live, ${by('builtin')} built in, ${by('planned')} saved (not yet read by an engine)`);
if (verbose) for (const c of SPEC_CATEGORIES) console.log(`  ${c.en}: ${SPEC_ITEMS.filter(i => i.category === c.id).length}`);
console.log(fails === 0 ? 'book spec: all pass' : `${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
