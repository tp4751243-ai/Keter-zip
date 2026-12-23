/**
 * v0.10.85 (the user's document: "add a page break on a new chapter, or by
 * style") — a style set to start on a new page always opens a page, in a
 * one-column and a two-column book. Also: the style library round trip.
 *   npx tsx scripts/training/style-page-break-test.ts
 * The test book is written here (no user file is used).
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
import type { ContentUnit, PageTypesetResult } from '../../src/types/typesetter';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { flowLines } from '../../src/engine/page-locks';
import { exportStyles, importStyles, stylesFromAny } from '../../src/engine/style-library';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const log = console.log;
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };
const FILLER = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך וזהו שאמרו רבותינו';
function book(): ContentUnit[] {
  const units: ContentUnit[] = [];
  let o = 0;
  const add = (role: ContentUnit['role'], rawText: string) => units.push({ id: `u${o}`, styleName: role, order: o++, hierarchyLevel: 2, language: 'he', role, rawText } as ContentUnit);
  for (let c = 1; c <= 4; c++) {
    add('chapter', `פרק ${c}`);
    for (let k = 0; k < 3 + c; k++) add('main_source', `${FILLER} ${FILLER}: ${k}`);
  }
  return units;
}
const chapterIds = (units: ContentUnit[]) => units.filter(u => u.role === 'chapter').map(u => u.id);
const firstLineOf = (p: PageTypesetResult) => flowLines(p).filter(l => l.words.some(w => !w.isSpace)).sort((a, b) => a.yBaseline - b.yBaseline || (b.xRight ?? 0) - (a.xRight ?? 0))[0];

for (const layoutType of ['single_column', 'two_column'] as const) {
  const base = layoutType === 'two_column'
    ? applyRecipeToSettingsById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }))
    : DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
  const units = book();
  const run = (s: typeof base) => PaginationEngine.paginateDocument({ title: 't', layoutType, units, geometry: s.pageLayout.geometry, designSettings: s }).pages;
  const plain = run(base);
  const s = DesignSettingsEngine.updateRoleParagraphStyle(base, 'chapter', { startOnNewPage: true });
  const pages = run(s);
  const opens = new Set(pages.map(p => firstLineOf(p)?.unitId));
  const ids = chapterIds(units);
  const missing = ids.filter(id => !opens.has(id));
  check(`${layoutType}: without the setting, chapters run on`, plain.length < pages.length, `${plain.length} → ${pages.length} pages`);
  check(`${layoutType}: every chapter opens a page`, missing.length === 0, missing.length ? `not at a page top: ${missing.join(', ')}` : `${ids.length} chapters`);
}

// style library: save → import into another book (only the styles it uses)
const a = DesignSettingsEngine.updateRoleCharacterStyle(DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }), 'primary_comment', { fontSizePt: 17.5 });
const file = exportStyles(a, ['main_source', 'primary_comment'], 'א');
const parsed = stylesFromAny(JSON.parse(JSON.stringify(file)));
check('styles file round-trips', !!parsed && parsed.roles.includes('primary_comment'));
const b = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
const { settings, applied } = importStyles(b, parsed!, ['main_source', 'primary_comment']);
check('import applies the style', DesignSettingsEngine.resolveStyle(settings, { role: 'primary_comment' }).character.fontSizePt === 17.5, `${applied.join(',')}`);
const none = importStyles(b, parsed!, ['footnote']);
check('a style the book does not use is skipped', none.applied.length === 0);
const fromProject = stylesFromAny({ snapshot: { designSettings: a, documentTitle: 'x' } });
check('styles read from a project snapshot', !!fromProject && fromProject.roles.includes('primary_comment'));

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
