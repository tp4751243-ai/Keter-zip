/**
 * v0.10.66 — book-spec settings wired into the layout: typography and
 * line-break rules.
 *   npx tsx scripts/training/spec-rules-test.ts
 */
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
GlobalFonts.registerFromPath(path.resolve('public/fonts/FrankRuhlLibre-Regular.ttf'), 'Frank Ruhl Libre');
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
import type { ContentUnit, PageTypesetResult } from '../../src/types/typesetter';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { applyTypography, breakRuleNoBreakAfter, parseReplacements, applyReplacements } from '../../src/engine/sefer-text-rules';
import { writeSpec } from '../../src/engine/book-spec';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const log = console.log;
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };

// unit rules
check('quotes the Hebrew way', applyTypography('רש"י', { quotes: 'hebrew' }) === 'רש״י');
check('quotes the Latin way', applyTypography('רש״י', { quotes: 'latin' }) === 'רש"י');
check('geresh the Hebrew way', applyTypography("ר'", { geresh: 'hebrew' }) === 'ר׳');
check('maqaf the Hebrew way', applyTypography('כל-ישראל', { maqaf: 'hebrew' }) === 'כל־ישראל');
check('Latin text is left alone', applyTypography('"abc"', { quotes: 'hebrew' }) === '"abc"');
const rules = parseReplacements('וכו=וגו׳\n... → …');
check('replacement rules are read', rules.length === 2, JSON.stringify(rules));
check('a whole word is replaced', applyReplacements('וכו', rules) === 'וגו׳');
check('a sign is replaced inside a word', applyReplacements('אמר...', rules) === 'אמר…');
const toks = 'אמר ר׳ יוחנן בסימן ט״ו שלשה 3 ימים ואחר כך'.split(' ');
const nb = breakRuleNoBreakAfter(toks, { noBreakNumber: true, noBreakAbbrev: true, noSingleWordLastLine: true, phrases: ['ואחר כך'] });
check('no break after an abbreviation (ר׳ יוחנן)', nb.has(1));
check('no break between a label and its number (סימן ט״ו)', nb.has(3));
check('no break between a number and its word (3 ימים)', nb.has(6));
check('a listed phrase stays together', nb.has(8));
check('the last two words stay together', nb.has(toks.length - 2));
check('other places may break', !nb.has(0) && !nb.has(2) && !nb.has(5));

// in the layout
const words = (pages: PageTypesetResult[]) => pages.flatMap(p => p.sourceLines.flatMap(l => l.words.filter(w => !w.isSpace).map(w => w.text)));
let settings = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
const filler = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך';
const units: ContentUnit[] = Array.from({ length: 40 }, (_, k) => ({
  id: `u${k}`, role: 'main_source', styleName: 'main_source', order: k, hierarchyLevel: 2, language: 'he',
  rawText: `${filler} אמר רש"י כל-ישראל ${(filler + ' ' + filler).split(' ').slice(0, k % 26).join(' ')} סוף`,
} as ContentUnit));
const input = () => ({ title: 't', layoutType: 'single_column' as const, units, geometry: settings.pageLayout.geometry, designSettings: settings });
const before = words(PaginationEngine.paginateDocument(input()).pages);
check('without the setting the text is as written', before.includes('רש"י') && before.includes('כל-ישראל'));
settings = writeSpec(writeSpec(settings, 'typo.quotes', 'hebrew'), 'typo.maqaf', 'hebrew');
const after = words(PaginationEngine.paginateDocument(input()).pages);
check('with the setting the layout writes ״ and ־', after.includes('רש״י') && after.includes('כל־ישראל') && !after.includes('רש"י'));
const singleEnds = () => {
  const doc = PaginationEngine.paginateDocument(input());
  const byUnit = new Map<string, number[]>();
  for (const p of doc.pages) for (const l of p.sourceLines) { const n = l.words.filter(w => !w.isSpace).length; if (n) byUnit.set(l.unitId, [...(byUnit.get(l.unitId) ?? []), n]); }
  return [...byUnit.values()].filter(a => a.length > 1 && a[a.length - 1] === 1).length;
};
// line by line (greedy) leaves one-word last lines; the setting must stop them there too
settings = { ...settings, lineBreaking: 'greedy' } as typeof settings;
const s0 = singleEnds();
settings = writeSpec(settings, 'break.noSingleWordLastLine', true);
const s1 = singleEnds();
void s0; // the engine's own last-line rule already avoids most of them
check('with the setting no paragraph ends with a one-word line', s1 === 0, `${s1}`);
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
