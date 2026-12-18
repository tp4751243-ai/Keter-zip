/**
 * v0.10.67 — silver cover art (cover-art.ts) and its title-page templates,
 * drawn in the style of the user's sample covers (2026-12-18).
 *
 *   npx tsx scripts/training/cover-art-test.ts
 */
import { buildCoverArt, COVER_ART_STYLES, isCoverArtStyleId } from '../../src/engine/cover-art';
import {
  applyTitlePageTemplate,
  coverArtStyleOf,
  effectiveTitlePageBackground,
  isTitlePageBackgroundKind,
  layoutTemplateMetadataRows,
  TITLE_PAGE_TEMPLATES,
  writeTitlePageTemplateState,
} from '../../src/engine/title-page-templates';
import { layoutTitlePageFields } from '../../src/engine/title-page-borders';
import { DEFAULT_TITLE_PAGE_SETTINGS } from '../../src/types/design-settings';
import { OrnamentLibraryEngine } from '../../src/engine/ornament-library';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

check('five silver styles', COVER_ART_STYLES.length === 5);
for (const s of COVER_ART_STYLES) {
  const W = 432;
  const H = 648;
  const title = { baselinePt: H * 0.3, fontSizePt: 34 };
  const { svg, layout } = buildCoverArt(s.id, { widthPt: W, heightPt: H, title, publisher: { baselinePt: H * 0.84, fontSizePt: 13 } });
  check(`${s.id}: a complete SVG`, svg.startsWith('<svg') && svg.endsWith('</svg>') && !/NaN|undefined|Infinity/.test(svg), `${(svg.length / 1024).toFixed(0)} KB`);
  check(`${s.id}: keeps the page aspect (round circles)`, Math.abs(layout.viewH / layout.viewW - H / W) < 0.001);
  check(`${s.id}: small enough to keep with a page (< 900 KB)`, svg.length < 900_000);
  const u = layout.viewW / W;
  const ty = title.baselinePt * u;
  const tb = layout.titleBox;
  check(`${s.id}: the title sits inside its plaque / window`, ty > tb.y && ty - title.fontSizePt * 0.75 * u > tb.y - 1 && ty < tb.y + tb.h, `title ${ty.toFixed(0)} box ${tb.y.toFixed(0)}–${(tb.y + tb.h).toFixed(0)}`);
  check(`${s.id}: the panel holds the title box`, tb.x >= layout.panel.x - 1 && tb.x + tb.w <= layout.panel.x + layout.panel.w + 1);
  // the plaque follows the title row
  const moved = buildCoverArt(s.id, { widthPt: W, heightPt: H, title: { baselinePt: H * 0.36, fontSizePt: 34 } }).layout.titleBox;
  if (s.id !== 'silver_marble_arch') check(`${s.id}: the plaque moves with the title`, moved.y > tb.y);
}

// templates
const silver = TITLE_PAGE_TEMPLATES.filter(t => coverArtStyleOf(t.background));
check('five silver templates', silver.length === 5, silver.map(t => t.id).join(','));
check('every template background is a known kind', TITLE_PAGE_TEMPLATES.every(t => isTitlePageBackgroundKind(t.background)));
check('every silver background is a cover-art style', silver.every(t => isCoverArtStyleId(t.background)));
for (const t of silver) {
  let s = JSON.parse(JSON.stringify(DEFAULT_TITLE_PAGE_SETTINGS));
  s.enabled = true;
  s.title.text = 'הלכות שבת';
  s.publisher.text = 'ירושלים';
  s = applyTitlePageTemplate(s, t.id);
  check(`${t.id}: applies its art background`, effectiveTitlePageBackground(s) === t.background);
  check(`${t.id}: no stock frame over the art`, s.border.enabled === false);
  s = writeTitlePageTemplateState(s, t.id, { seriesLabel: 'ספר' });
  const rows = layoutTitlePageFields(s, 'x', 648);
  const titleRow = rows.find(r => r.fieldId === 'title')!;
  const meta = layoutTemplateMetadataRows(s, t, rows, 648);
  const sefer = meta.find(m => m.key === 'seriesLabel');
  check(`${t.id}: "ספר" sits just above the title`, !!sefer && sefer.yBaselinePt < titleRow.yBaselinePt - titleRow.fontSizePt && sefer.yBaselinePt > titleRow.yBaselinePt - titleRow.fontSizePt * 2.4, sefer ? `${sefer.yBaselinePt.toFixed(0)} vs ${titleRow.yBaselinePt.toFixed(0)}` : 'none');
  for (const o of t.ornaments) check(`${t.id}: ornament ${o.ornamentId} draws`, OrnamentLibraryEngine.titlePageOrnamentSvgMarkup(o.ornamentId).length > 50);
}

// the new dividers in the PDF writer (vector paths)
const ops: string[] = [];
const fakeDoc = {
  setDrawColor: () => {}, setFillColor: () => {}, setLineWidth: () => {},
  lines: (seg: number[][], x: number, y: number, _s: number[], style: string) => { if (seg.length && Number.isFinite(x) && Number.isFinite(y)) ops.push(style); },
};
OrnamentLibraryEngine.drawTitlePageOrnamentOnPdf(fakeDoc, 'orn-tp-pearl-curl', 10, 10, 92, 21);
check('pearl-and-curl divider draws as PDF vector paths', ops.length > 10 && ops.includes('F') && ops.includes('S'), `${ops.length} paths`);

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAIL`);
process.exit(fails === 0 ? 0 : 1);
