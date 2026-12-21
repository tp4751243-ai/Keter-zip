/**
 * The capability catalog (src/engine/capability-catalog.ts) names every
 * setting Keter has, in English and Hebrew. This walks the settings of every
 * layout, every trained design and every feature string, and fails when the
 * code has a setting the catalog does not name — so a newly trained feature
 * cannot ship without its two names.
 *
 *   npx tsx scripts/training/capability-catalog-test.ts
 */
import { capabilityCatalog } from '../../src/engine/capability-catalog';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { applyFeatureStrings, FEATURES } from '../../src/engine/feature-strings';
import { getHistoricalLayoutLibrary } from '../../src/engine/historical-layouts';
import type { ProfessionalDesignSettings } from '../../src/types/design-settings';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) fails++; };

const BOOKKEEPING = /^(projectId|version|revision|updatedAt|lastModifiedBy|lastModificationSummary|localOverrides|localUnitOverrides|localWordOverrides|bookSpec)(\.|$)|^layout\./;
const norm = (p: string) => p
  .replace(/^(roleStyles|projectRoleStyles|globalRoleStyles)\.[a-z_]+\./, 'roleStyles.<role>.')
  .replace(/^titlePage\.(title|subtitle|author|translator|publisher|volume|year)\./, 'titlePage.<field>.');
// containers the catalog names as a whole (their inner shape is listed in its own section)
const WHOLE = /^(pageLayout\.customLayout\.(boxes|pageOverrides)|pageLayout\.tiers|ravText\.peripheralStreams|titlePage\.extraLines|titlePage\.customBorderImage|titlePage\.templateMetadata|pageElements\.runningHeaderOverrides|ravText\.marginalColumns|roleStyles\.<role>\.paragraph\.tabStopsPt)/;

const paths = new Set<string>();
const walk = (o: unknown, p: string) => {
  if (p && (BOOKKEEPING.test(p))) return;
  const n = norm(p);
  if (p && WHOLE.test(n)) { paths.add(n.match(WHOLE)![1]); return; }
  if (o === null || o === undefined || Array.isArray(o) || typeof o !== 'object') { paths.add(n); return; }
  for (const k of Object.keys(o as object)) walk((o as Record<string, unknown>)[k], p ? `${p}.${k}` : k);
};
const books: ProfessionalDesignSettings[] = [];
for (const L of ['rav_text', 'mikraot_gedolot', 'two_column', 'single_column', 'source_top_commentary_bottom', 'yiddish_sefer', 'custom_layout'] as const) {
  const d = DesignSettingsEngine.createDefaultSettings({ layoutType: L });
  books.push(d);
  for (const r of getHistoricalLayoutLibrary()) books.push(applyRecipeToSettingsById(r.id, d));
  // every feature string with its default values (and the optional ones filled in)
  books.push(applyFeatureStrings(d, FEATURES.map(f => f.id === 'chalon' ? 'chalon(mode=window, lines=3)' : f.id === 'opening-words' ? 'opening-words(count=2, scale=1.1, font=Frank Ruhl Libre)' : f.id === 'body-font' || f.id === 'page-size' || f.id === 'margins' || f.id === 'paragraph-space' || f.id === 'heading-style' ? '' : f.id).filter(Boolean)).settings);
}
for (const b of books) walk(b, '');

const sections = capabilityCatalog();
const named = new Set(sections.filter(s => s.kind === 'setting').flatMap(s => s.entries.map(x => x.key)));
const missing = [...paths].filter(p => !named.has(p)).sort();
check(`every setting in the code has an English and a Hebrew name (${paths.size} settings)`, missing.length === 0, missing.slice(0, 40).join(', '));
const stale = [...named].filter(k => !paths.has(k) && !/^(titlePage\.(templateId|templateMetadata|coverMode)|pageLayout\.customLayout\.(activeTemplateId|pageOverrides|leftPageBoxes|mirrorMode|streams|ravText)|ravText\.(pagePlanner)|pageElements\.(chapterInHead|headTopicScale|mishnahLShape|runningHeaderOverrides|runningHeaderPosition|runningHeader\.(rightPageText|leftPageText|vilnaHeaderFontSizePt))|pageElements\.folioNumbering\.gershayim|ravText\.transitionMarker\.sizePt|titlePage\.wraparoundCover\.(caliperMm|coverBoardMm|signatureMultiple|interiorPageCount)|roleStyles\.<role>\.paragraph\.(plaqueFrameStyle|openingWordsFontFamily|openingWordsScale|indentMode|chalonIndentPt|chalonLineCount))$/.test(k));
check('every named setting exists (or is an optional one the catalog lists on purpose)', stale.length === 0, stale.join(', '));

const all = sections.flatMap(s => s.entries.map(x => ({ s: s.id, ...x })));
const empty = all.filter(x => !x.en.trim() || !x.he.trim());
check(`every entry has both names (${all.length} entries in ${sections.length} sections)`, empty.length === 0, empty.map(x => `${x.s}:${x.key}`).join(', '));
const noHebrew = all.filter(x => !/[֐-׿]/.test(x.he) && !/^(A4|A5|B5|\d)/.test(x.he) && !/^(page-sizes)$/.test(x.s));
check('every Hebrew name is in Hebrew', noHebrew.length === 0, noHebrew.slice(0, 10).map(x => `${x.s}:${x.key}=${x.he}`).join(', '));
const dup = sections.flatMap(s => { const seen = new Set<string>(); return s.entries.filter(x => { const d = seen.has(x.key); seen.add(x.key); return d; }).map(x => `${s.id}:${x.key}`); });
check('no entry twice in a section', dup.length === 0, dup.join(', '));
check('every feature string is listed', FEATURES.filter(f => !f.internal).every(f => all.some(x => x.key === `feature:${f.id}`)));
check('every trained design is listed', getHistoricalLayoutLibrary().every(r => all.some(x => x.key === `recipe:${r.id}`)));

console.log(fails === 0 ? '\ncapability catalog: complete' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
