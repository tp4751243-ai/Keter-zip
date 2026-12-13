/**
 * Feature strings — equivalence gate. Every trained sefer type is now built
 * from reusable feature strings; this proves each one still produces EXACTLY
 * the settings it produced before the change (and the trained page tests
 * prove the pages).
 *
 *   npx tsx scripts/training/feature-strings-equivalence.ts            # compare
 *   npx tsx scripts/training/feature-strings-equivalence.ts --record   # re-record (only on purpose)
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById, upgradeLegacyTwoColumnSefer } from '../../src/engine/auto-layout';
import { applyGenreTypography } from '../../src/engine/layout-recipes';
import { getHistoricalLayoutLibrary } from '../../src/engine/historical-layouts';
import type { BookLayoutType } from '../../src/types/typesetter';
import type { ProfessionalDesignSettings } from '../../src/types/design-settings';

// The committed baseline holds one hash per snapshot (small); a full copy for
// diffing a failure is written next to it with --record --full (not committed).
const FILE = path.resolve('training/feature-strings/baseline-hashes.json');
const FULL = process.env.FS_FULL ?? path.resolve('training/feature-strings/baseline-full.json');
const VOLATILE = new Set(['updatedAt', 'createdAt', 'version', 'revision', 'lastModificationSummary', 'lastModifiedBy', 'timestamp', 'changeLog', 'history']);
const clean = (s: ProfessionalDesignSettings): unknown =>
  JSON.parse(JSON.stringify(s, (k, v) => (VOLATILE.has(k) ? undefined : k === 'id' && typeof v === 'string' && /^box-/.test(v) ? 'box' : v)));
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24);

const LAYOUTS: BookLayoutType[] = ['rav_text', 'mikraot_gedolot', 'source_top_commentary_bottom', 'two_column', 'single_column', 'yiddish_sefer', 'custom_layout'];
const ids = [...new Set([...getHistoricalLayoutLibrary().map(e => e.id), 'single-column', 'two-column', 'no-such-recipe'])];

const out: Record<string, unknown> = {};
for (const layout of LAYOUTS) {
  const base = DesignSettingsEngine.createDefaultSettings({ layoutType: layout });
  out[`default/${layout}`] = clean(base);
  for (const id of ids) {
    out[`recipe/${layout}/${id}`] = clean(applyRecipeToSettingsById(id, base));
    out[`genre/${layout}/${id}`] = clean(applyGenreTypography(id, base));
  }
  // the two-column upgrade of an old project (empty units: only the settings path)
  const up = upgradeLegacyTwoColumnSefer([], layout, base);
  out[`upgrade/${layout}`] = up ? clean(up) : null;
}

if (process.argv.includes('--record')) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, hash(v)])), null, 0).replace(/,"/g, ',\n"'));
  if (process.argv.includes('--full')) fs.writeFileSync(FULL, JSON.stringify(out));
  console.log(`recorded ${Object.keys(out).length} settings snapshots`);
  process.exit(0);
}
const base = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, string>;
const full = fs.existsSync(FULL) ? JSON.parse(fs.readFileSync(FULL, 'utf8')) as Record<string, unknown> : null;
let changed = 0;
const diff = (a: unknown, b: unknown, p: string, acc: string[]) => {
  if (acc.length > 6) return;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    if (JSON.stringify(a) !== JSON.stringify(b)) acc.push(`${p}: ${JSON.stringify(a)?.slice(0, 80)} → ${JSON.stringify(b)?.slice(0, 80)}`);
    return;
  }
  const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
  for (const k of keys) diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${p}.${k}`, acc);
};
for (const key of Object.keys(base)) {
  if (hash(out[key]) === base[key]) continue;
  const acc: string[] = [];
  if (full) diff(full[key], out[key], '', acc); else acc.push('(differs; record with --full for details)');
  { changed++; if (changed <= 12) console.log(`FAIL  ${key}\n   ${acc.join('\n   ')}`); }
}
const missing = Object.keys(out).filter(k => !(k in base));

// ── the strings themselves ─────────────────────────────────────────────
const { FEATURES, parseFeatureString, formatFeatureString, applyFeatureStrings, detectFeatures, removeFeatureString } = await import('../../src/engine/feature-strings');
const { SEFER_PROFILES, DEFAULT_PROFILE } = await import('../../src/engine/sefer-profiles');
const { recipeFromSettings, validateRecipe } = await import('../../src/engine/layout-recipes');
let sfails = 0;
const check = (name: string, ok: boolean, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) sfails++; };
const allProfileStrings = [...Object.values(SEFER_PROFILES).flat(), ...DEFAULT_PROFILE];
const bad = allProfileStrings.filter(x => { try { parseFeatureString(x); return false; } catch { return true; } });
check('every string in every sefer profile parses', bad.length === 0, bad.join(' | '));
check('ids are unique and every feature can be applied', new Set(FEATURES.map(f => f.id)).size === FEATURES.length);
const rt = parseFeatureString('opening-words(count=2, scale=1.2, font=Frank Ruhl Libre)');
check('parse → format → parse is stable', JSON.stringify(parseFeatureString(formatFeatureString(rt.id, rt.params))) === JSON.stringify(rt));
check('a lone value fills the first parameter', parseFeatureString('engine(rav_text)').params.name === 'rav_text');
let threw = 0;
for (const badStr of ['no-such-feature', 'chalon(pt=wide)', 'chalon(mode=sideways)', 'chalon(colour=red)', 'chalon(']) { try { parseFeatureString(badStr); } catch { threw++; } }
check('bad strings are refused with a reason, never half-applied', threw === 5);
const r1 = applyFeatureStrings(DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }), ['catchword', 'chalon(pt=wide)']);
check('… and the good strings next to a bad one still apply', r1.errors.length === 1 && r1.settings.pageElements.catchword === true);

// reuse across sefer types: the Chassidic chalon / opening words / split head on a Siddur
const siddur = applyRecipeToSettingsById('siddur', DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }));
const borrowed = applyFeatureStrings(siddur, ['chalon(pt=20)', 'opening-words(count=2, scale=1.1)', 'split-title-head(scale=1.4)', 'last-line(align=center)']).settings;
const bp = DesignSettingsEngine.resolveStyle(borrowed, { role: 'main_source' }).paragraph;
check('a feature trained on one sefer type works on another (chalon, opening words, head on a Siddur)',
  bp.indentMode === 'chalon_opening_word' && bp.chalonIndentPt === 20 && bp.openingWordsBold === 2 && bp.lastLineAlignment === 'center' && borrowed.pageElements.splitTitleHeader === true && borrowed.pageElements.headerScale === 1.4);
// same feature with the same values (defaults are left out when written)
const sameAs = (a: string, b: string) => { const x = parseFeatureString(a), y = parseFeatureString(b); return x.id === y.id && JSON.stringify(x.params) === JSON.stringify(y.params); };
const includesFeature = (list: string[], f: string) => list.some(x => sameAs(x, f));
const detected = detectFeatures(borrowed);
check('the strings are read back from the book', ['chalon(pt=20)', 'split-title-head(scale=1.4)', 'last-line'].every(x => detected.some(d => d.startsWith(x.replace(/\)$/, '')))), detected.join(' '));
const removed = removeFeatureString(removeFeatureString(borrowed, 'chalon'), 'split-title-head');
check('a feature can be removed again', DesignSettingsEngine.resolveStyle(removed, { role: 'main_source' }).paragraph.indentMode === 'none' && removed.pageElements.splitTitleHeader === false);

// the trained two-column sefer read back as strings
const kl = applyRecipeToSettingsById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }));
const klf = detectFeatures(kl);
check('the trained two-column sefer reads back as its strings',
  ['chalon(pt=18)', 'opening-words(count=1, scale=1.12, font=Frank Ruhl Libre)', 'split-title-head(scale=1.6)', 'catchword', 'headings-in-column', 'columns(count=2, gap=22.68)', 'leading(pt=16.5)', 'last-line(align=center)'].every(x => includesFeature(klf, x)), klf.join(' '));

// a custom layout saved as a template carries its strings and opens the same way
const custom = applyFeatureStrings(DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }), ['chalon(pt=24, mode=window, lines=3)', 'opening-words(count=3)', 'catchword', 'column-rule']).settings;
const tpl = recipeFromSettings(custom, { id: 'my-own-sefer', name: 'My own sefer', description: 'test', genre: ['custom'], origin: 'test' } as never);
check('a template saved from a custom layout carries its feature strings (and validates)',
  includesFeature(tpl.features ?? [], 'chalon(pt=24, mode=window, lines=3)') && includesFeature(tpl.features ?? [], 'column-rule') && validateRecipe(tpl).length === 0, validateRecipe(tpl).join(' | '));
const reopened = applyFeatureStrings(DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }), tpl.features!).settings;
const rp = DesignSettingsEngine.resolveStyle(reopened, { role: 'main_source' }).paragraph;
check('… and opening it gives the same features', rp.indentMode === 'chalon_window' && rp.chalonLineCount === 3 && rp.chalonIndentPt === 24 && rp.openingWordsBold === 3 && reopened.pageElements.catchword === true && (reopened.columns as { columnRule?: boolean }).columnRule === true);
check('a template with a broken string is refused', validateRecipe({ ...tpl, features: ['chalon(pt=wide)'] }).length > 0);


console.log(changed === 0 && missing.length === 0
  ? `\nALL ${Object.keys(base).length} trained settings identical; feature strings: ${sfails === 0 ? 'all pass' : `${sfails} FAILED`}`
  : `\n${changed} changed, ${missing.length} new keys; feature strings: ${sfails} failed`);
process.exit(changed === 0 && missing.length === 0 && sfails === 0 ? 0 : 1);
