/**
 * Feature strings work on EVERY page engine: the paragraph strings (chalon,
 * opening words, centred last line) on one column, two columns, custom boxes
 * (Siddur, Mishnayot, any drawn layout), source-over-commentary and Yiddish.
 * Before, the custom-box engine ignored the paragraph style entirely.
 *
 *   npx tsx scripts/training/feature-engine-test.ts
 */
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'], ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'], ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'], ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew']] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { applyFeatureStrings } from '../../src/engine/feature-strings';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { DocxImporter } from '../../src/engine/docx-importer';
import type { BookLayoutType, TypesetLine } from '../../src/types/typesetter';

const units = DocxImporter.getSampleMussarSingleColumn().map(u => u.role === 'main_source' ? { ...u, rawText: u.rawText + ' ' + u.rawText } : u);
const cases: Array<[string, () => ReturnType<typeof DesignSettingsEngine.createDefaultSettings>]> = [
  ['single_column', () => DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' })],
  ['two_column', () => DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' })],
  ['siddur (custom boxes)', () => applyRecipeToSettingsById('siddur', DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }))],
  ['mishnah-classic', () => applyRecipeToSettingsById('mishnah-classic', DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }))],
  ['source_top', () => DesignSettingsEngine.createDefaultSettings({ layoutType: 'source_top_commentary_bottom' })],
  ['yiddish_sefer', () => DesignSettingsEngine.createDefaultSettings({ layoutType: 'yiddish_sefer' })],
];
const L = (l: TypesetLine) => (l.xLeft !== undefined ? l.xLeft : undefined);
let fails = 0;
for (const [name, mk] of cases) {
  const base = mk();
  const s = applyFeatureStrings(base, ['chalon(pt=30)', 'opening-words(count=2, scale=1.3)', 'last-line(align=center)', 'justify']).settings;
  const layoutType = s.layout.layoutType as BookLayoutType;
  const doc = PaginationEngine.paginateDocument({ title: 't', layoutType, units, geometry: s.pageLayout.geometry, designSettings: s });
  const lines = doc.pages.flatMap(p => p.sourceLines).filter(l => l.unitId === 'unit-mussar-p1');
  if (lines.length < 3) { console.log(`FAIL  ${name} [${layoutType}]: too few lines (${lines.length})`); fails++; continue; }
  const chalon = (lines[1].hangingIndentPt ?? 0) >= 29 || lines[0].targetWidth - lines[1].targetWidth >= 29;
  const third = (lines[2].hangingIndentPt ?? 0) === 0;
  const last = lines[lines.length - 1];
  const lastCentered = last.lastLineAlignment === 'center';
  const opening = lines[0].words.filter(w => !w.isSpace).slice(0, 2).every(w => w.isBold);
  const notThird = !lines[0].words.filter(w => !w.isSpace)[2]?.isBold;
  const ok = chalon && third && lastCentered && opening && notThird;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(22)} [${layoutType}] chalon ${chalon && third} | last line centred ${lastCentered} | opening 2 bold ${opening && notThird}`);
}

// v0.10.40 — a box drawn inside another (the default custom page nests the
// footnotes in the Gemara box): the bigger box's text flows around it
{
  const { defaultBoxesForBaseLayout } = await import('../../src/engine/custom-layout-engine');
  let s = DesignSettingsEngine.createDefaultSettings({ layoutType: 'custom_layout' });
  s = DesignSettingsEngine.setCustomLayout(s, { enabled: true, baseLayout: 'rav_text', boxes: defaultBoxesForBaseLayout('rav_text'), gridSizePt: 6, pageOverrides: {} }, 'user').settings;
  const doc = PaginationEngine.paginateDocument({ title: 't', layoutType: 'custom_layout', units: DocxImporter.getSampleBerakhot(), geometry: s.pageLayout.geometry, designSettings: s });
  let bad = 0;
  for (const pg of doc.pages) {
    const ls = [...pg.sourceLines, ...pg.rashiLines, ...pg.tosafotLines, ...(pg.footnoteLines ?? [])].filter(l => l.customLayoutBoxId && l.words.some(w => !w.isSpace));
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j];
      if (a.customLayoutBoxId === b.customLayoutBoxId) continue;
      const ya = [a.yBaseline - a.ascent, a.yBaseline + a.descent], yb = [b.yBaseline - b.ascent, b.yBaseline + b.descent];
      if (ya[0] < yb[1] - 1 && yb[0] < ya[1] - 1 && (a.xLeft ?? 0) < (b.xRight ?? 0) - 1 && (b.xLeft ?? 0) < (a.xRight ?? 0) - 1) bad++;
    }
  }
  if (bad) fails++;
  console.log(`${bad ? 'FAIL' : 'PASS'}  a box drawn inside another: no two boxes' lines overlap on a custom page${bad ? ` — ${bad} overlaps` : ''}`);
}

console.log(fails === 0 ? '\nfeature strings work on every page engine' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
