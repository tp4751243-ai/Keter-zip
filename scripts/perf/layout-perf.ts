/**
 * Layout timing on a large synthetic book (no user file is used).
 *   npx tsx scripts/perf/layout-perf.ts [paragraphs] [single_column|two_column]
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
import type { ContentUnit } from '../../src/types/typesetter';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';

const N = Number(process.argv[2] ?? 1500);
const layoutType = (process.argv[3] ?? 'two_column') as 'two_column' | 'single_column';
const FILLER = [
  'הכלל שהבורא ברוך הוא ברא הכל והוא הכל והוא היה הוה ויהיה',
  'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך',
  'וזהו שאמרו רבותינו זכרונם לברכה במדרש על פסוק זה והבן',
  'כי באמת כל מעשה האדם צריך להיות לשם שמים ובזה מעורר רחמים רבים',
  'ובזה יבואר הפסוק כי השם יתברך משפיע חסד לכל העולמות בכל רגע',
];
export function makeBook(n: number): ContentUnit[] {
  const units: ContentUnit[] = [];
  let o = 0;
  const add = (role: ContentUnit['role'], rawText: string, lvl = 2) => units.push({ id: `u${o}`, role, rawText, styleName: role, order: o++, hierarchyLevel: lvl, language: 'he' } as ContentUnit);
  add('chapter', 'ספר לבדיקה', 1);
  for (let k = 0; k < n; k++) {
    if (k % 40 === 0) add('heading', `פרק ${k / 40 + 1}`, 3);
    add('main_source', Array.from({ length: 4 + (k % 5) }, (_, j) => FILLER[(k + j) % FILLER.length]).join(', ') + `: ${k}`);
    if (process.env.FOOTNOTES && k % 3 === 0) {
      const anchor = `u${o - 1}`;
      units.push({ id: `u${o}`, role: 'footnote', rawText: FILLER.slice(0, 1 + (k % 4)).join(' '), styleName: 'footnote', order: o++, hierarchyLevel: 3, language: 'he', footnoteAnchorUnitId: anchor } as ContentUnit);
    }
  }
  return units;
}
const settings = layoutType === 'two_column'
  ? applyRecipeToSettingsById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }))
  : DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
const units = makeBook(N);
const log = console.log;
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };
const input = { title: 't', layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings } as const;
(globalThis as any).__dbgKeys = [];
let t = performance.now();
const d1 = PaginationEngine.paginateDocument(input);
const full1 = performance.now() - t;
const k1 = (globalThis as any).__dbgKeys; (globalThis as any).__dbgKeys = [];
t = performance.now();
PaginationEngine.paginateDocument(input);
const full2 = performance.now() - t;
const k2 = (globalThis as any).__dbgKeys; (globalThis as any).__dbgKeys = undefined;
// edit one paragraph near the middle
const edited = units.map(u => u.id === `u${Math.floor(units.length / 2)}` ? { ...u, rawText: u.rawText + ' תוספת מילים' } : u);
t = performance.now();
const d3 = PaginationEngine.paginateDocument({ ...input, units: edited });
const edit = performance.now() - t;
console.log = log;
console.log(JSON.stringify({ layoutType, units: units.length, pages: d1.pages.length, pagesAfterEdit: d3.pages.length, fullMs: Math.round(full1), againMs: Math.round(full2), editMs: Math.round(edit) }));
import { pageSignature } from '../../src/engine/page-signature';
import { paragraphLineCacheStats } from '../../src/engine/typesetter-core';
console.log(JSON.stringify(paragraphLineCacheStats()));
if (process.env.DUMP) {
  const fs = await import('node:fs');
  const sig = (d: typeof d1) => d.pages.map(p => Object.entries(p).filter(([k]) => k.endsWith('Lines')).map(([k, ls]) => [k, (ls as any[]).map(l => [l.unitId, l.lineIndex, Math.round(l.yBaseline * 100), Math.round((l.xLeft ?? 0) * 100), Math.round((l.xRight ?? 0) * 100), l.words.map((w: any) => w.text + ':' + Math.round(w.width * 100)).join(' ')])]));
  fs.writeFileSync(process.env.DUMP, JSON.stringify([sig(d1), sig(d3)]));
}
{
  const t0 = performance.now();
  const sigs = d1.pages.map(pageSignature);
  const t1 = performance.now();
  const sigs3 = d3.pages.map(pageSignature);
  console.log('sig ms', Math.round(t1 - t0), 'same pages after edit', sigs.filter((s, i) => s === sigs3[i]).length, '/', sigs.length, 'first diff', sigs.findIndex((s, i) => s !== sigs3[i]));
}
{
  const t0 = performance.now();
  structuredClone(d3);
  console.log('clone ms', Math.round(performance.now() - t0));
}
