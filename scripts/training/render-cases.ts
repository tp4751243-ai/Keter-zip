/**
 * Render chosen book types to PNG pages for visual review.
 *   npx tsx scripts/training/render-cases.ts <case...>   (out: training/out/render/<case>/page-N.png)
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
const FONT_DIR = path.resolve('public/fonts');
for (const f of fs.readdirSync(FONT_DIR).filter(f => /\.(ttf|otf)$/i.test(f))) {
  try { GlobalFonts.registerFromPath(path.join(FONT_DIR, f)); } catch { /* skip */ }
}
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
import type { ContentUnit } from '../../src/types/typesetter';
import { DesignSettingsEngine as E } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { DocxImporter } from '../../src/engine/docx-importer';
import { PdfExporter } from '../../src/engine/pdf-exporter';

const D = DocxImporter as any;
const CASES: Record<string, () => { s: any; units: ContentUnit[] }> = {
  'sa-recipe': () => ({ s: applyRecipeToSettingsById('shulchan-aruch', E.createDefaultSettings({ layoutType: 'two_column' })), units: D.getSampleShulchanAruchTwoColumn() }),
  'mb-recipe': () => ({ s: applyRecipeToSettingsById('mishnah-berurah', E.createDefaultSettings({ layoutType: 'source_top_commentary_bottom' })), units: D.getSampleMishnahBerurahTopBottom() }),
  'two-column': () => ({ s: E.createDefaultSettings({ layoutType: 'two_column' }), units: D.getSampleShulchanAruchTwoColumn() }),
  'top-bottom': () => ({ s: E.createDefaultSettings({ layoutType: 'source_top_commentary_bottom' }), units: D.getSampleMishnahBerurahTopBottom() }),
  'single': () => ({ s: E.createDefaultSettings({ layoutType: 'single_column' }), units: D.getSampleMussarSingleColumn() }),
  'mussar-recipe': () => ({ s: applyRecipeToSettingsById('mussar', E.createDefaultSettings({ layoutType: 'single_column' })), units: D.getSampleMussarSingleColumn() }),
  'custom': () => ({ s: E.createDefaultSettings({ layoutType: 'custom_layout' }), units: D.getSampleBerakhot() }),
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES);
for (const name of names) {
  const { s, units } = CASES[name]();
  const log = console.log; console.log = () => {};
  let doc;
  try {
    doc = PaginationEngine.paginateDocument({ title: 'בדיקה', layoutType: s.layout.layoutType, units, geometry: s.pageLayout.geometry, designSettings: s,
      sourceFontSize: s.roleStyles?.main_source?.character?.fontSizePt, commentaryFontSize: s.roleStyles?.primary_comment?.character?.fontSizePt, kneeSettings: s.ravText?.kneeSettings });
  } finally { console.log = log; }
  const out = path.resolve('training/out/render', name);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const pages = doc.pages;
  const words = (p: any) => [...p.sourceLines, ...p.rashiLines, ...p.tosafotLines, ...p.footnoteLines, ...(p.column2Lines ?? []), ...(p.tertiaryLines ?? []), ...(p.marginLines ?? [])].flatMap((l: any) => l.words.filter((w: any) => !w.isSpace)).length;
  const srcWords = units.reduce((n, u) => n + u.rawText.split(/\s+/).filter(Boolean).length, 0);
  console.log(`${name}: layout ${s.layout.layoutType} type ${s.pageLayout.seferType} — ${pages.length} pages, ${pages.reduce((n: number, p: any) => n + words(p), 0)}/${srcWords} words, units ${units.length} roles ${[...new Set(units.map(u => u.role))].join(',')}`);
  pages.slice(0, 4).forEach((p: any, i: number) => fs.writeFileSync(path.join(out, `page-${i + 1}.png`), (PdfExporter.renderPageToCanvas(p, 1.5) as any).toBuffer('image/png')));
}
