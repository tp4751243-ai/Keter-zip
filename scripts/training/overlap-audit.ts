/**
 * v0.10.41 — overlap audit across every start template.
 *
 *   npx tsx scripts/training/overlap-audit.ts [--verbose]
 *
 * The user: headings (קדושת לוי, בראשית, הסכמות) stacked on and overlapping
 * each other, the body paragraphs and the inline editing box. This lays
 * out every book type on the Home screen the way the app creates it
 * (the same sample text, the same recipe), plus a hard document built
 * here — front matter (title, הסכמות, long haskamot), the same heading
 * twice in a row (Heading 2 then Heading 3, as Word files have it), a
 * very long heading, and footnotes — and checks on every page that:
 *  - no two typeset lines overlap (all streams: main, commentaries,
 *    footnotes, second column, side notes);
 *  - no running-head / folio / catchword item overlaps a body line or
 *    another head item;
 *  - every line stays inside the page.
 * Exit 1 on any overlap. No user file is used.
 */
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'],
  ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'],
  ['NotoRashiHebrew-Bold.ttf', 'Noto Rashi Hebrew'],
  ['DavidLibre-Regular.ttf', 'David Libre'],
  ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
(globalThis as any).document = {
  createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; },
};

import type { ContentUnit, PageTypesetResult, TypesetLine } from '../../src/types/typesetter';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { applyRecipeToSettingsById, twoColumnRecipeFor } from '../../src/engine/auto-layout';
import { START_BOOK_OPTIONS } from '../../src/engine/layout-presets';
import { getArchetypeById } from '../../src/engine/sefer-wizard';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { DocxImporter } from '../../src/engine/docx-importer';
import { samplePreviewUnits } from '../../src/engine/custom-layout-engine';

const verbose = process.argv.includes('--verbose');
let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

// the same sample per card as App.handleCreateNewProject
function sampleFor(id: string, baseLayout: string): ContentUnit[] {
  switch (id) {
    case 'chumash': return DocxImporter.getSampleBereishit();
    case 'mishnayos': return DocxImporter.getSampleMishnayot();
    case 'halacha': return DocxImporter.getSampleShulchanAruchTwoColumn();
    case 'source_top_commentary_bottom': return DocxImporter.getSampleMishnahBerurahTopBottom();
    case 'two_column': return DocxImporter.getSampleChassidicTwoColumn();
    case 'siddur': return DocxImporter.getSampleSiddur();
    case 'classic': case 'single_column': return DocxImporter.getSampleMussarSingleColumn();
    case 'custom_layout': return samplePreviewUnits();
    default: return baseLayout === 'mikraot_gedolot' ? DocxImporter.getSampleBereishit() : DocxImporter.getSampleBerakhot();
  }
}

// the hard case from the user's screenshot
function hardDocument(): ContentUnit[] {
  const out: ContentUnit[] = [];
  let n = 0;
  const add = (role: ContentUnit['role'], rawText: string, level = 2, extra: Partial<ContentUnit> = {}) => {
    const id = `hard-${n}`;
    out.push({ id, role, rawText, styleName: role === 'main_source' ? 'Normal' : 'Heading', order: ++n, hierarchyLevel: level, language: 'he', ...extra } as ContentUnit);
    return id;
  };
  const long = (seed: string, k: number) => Array.from({ length: k }, (_, i) => `${seed} ${['ונראה', 'לפרש', 'על', 'פי', 'מה', 'שאמרו', 'חז"ל', 'בזה', 'הענין'][i % 9]}`).join(' ') + '.';
  add('main_title', 'קדושת לוי', 1);
  add('subtitle', 'רבי לוי יצחק מברדיטשוב', 2);
  add('heading', 'הסכמות', 1);
  add('main_source', 'הסכמת הרב הגאון ' + long('הנה בא לפני', 70));
  add('main_source', 'הסכמת הרב הצדיק ' + long('וראיתי את הספר', 55));
  add('heading', 'בראשית', 1);
  add('heading', 'בראשית', 2); // the same heading again (Heading 3 in Word)
  const p = add('main_source', 'בראשית ברא ' + long('אלהים את השמים', 60));
  add('footnote', '1. עיין בספר מאור עינים פרשת בראשית ובספר נועם אלימלך שם, ובדברי המגיד ממעזריטש בזה.', 2, { footnoteAnchorUnitId: p, footnoteNumber: 1 } as Partial<ContentUnit>);
  add('heading', 'עוד לפרש בענין הפסוק בראשית ברא אלהים את השמים ואת הארץ על פי דברי המדרש והזוהר הקדוש ודברי רבותינו הקדושים', 2);
  add('main_source', long('והארץ היתה תהו ובהו', 90));
  add('heading', 'נח', 1);
  add('main_source', long('אלה תולדות נח', 120));
  return out;
}

const lineBox = (l: TypesetLine, cw: number) => {
  const fs = l.fontSizePt ?? 12;
  // the ink of the line (as the two-column test): cap height above, a
  // little below the baseline — leading is not overlap
  return {
    x0: l.xLeft ?? 0,
    x1: l.xRight ?? cw,
    y0: l.yBaseline - fs * 0.7,
    y1: l.yBaseline + fs * 0.15,
  };
};
const hits = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;

function auditPage(p: PageTypesetResult): string[] {
  const g = p.geometry;
  const cw = g.pageWidth - g.marginInside - g.marginOutside;
  const all: Array<{ l: TypesetLine; s: string }> = [];
  for (const [s, ls] of [['main', p.sourceLines], ['rashi', p.rashiLines], ['tosafot', p.tosafotLines], ['fn', p.footnoteLines], ['col2', p.column2Lines ?? []], ['side', p.sideNoteLines ?? []]] as const) {
    for (const l of ls ?? []) if (l.words.some(w => !w.isSpace && w.text.trim())) all.push({ l, s });
  }
  const bad: string[] = [];
  const txt = (l: TypesetLine) => l.words.filter(w => !w.isSpace).map(w => w.text).join(' ').slice(0, 24);
  for (let i = 0; i < all.length; i++) {
    const a = lineBox(all[i].l, cw);
    for (let j = i + 1; j < all.length; j++) {
      if (hits(a, lineBox(all[j].l, cw))) bad.push(`${all[i].s}「${txt(all[i].l)}」 × ${all[j].s}「${txt(all[j].l)}」`);
    }
  }
  // head items are page-relative; the body is content-relative
  const offX = g.marginOutside, offY = g.marginTop;
  const items = (p.vilnaHeader?.items ?? []).filter(it => it.words.some(w => w.text.trim()));
  const itemBox = (it: (typeof items)[number]) => ({ x0: it.xLeft, x1: it.xRight, y0: it.yBaseline - it.fontSizePt * 0.7, y1: it.yBaseline + it.fontSizePt * 0.15 });
  for (let i = 0; i < items.length; i++) {
    const a = itemBox(items[i]);
    for (let j = i + 1; j < items.length; j++) if (hits(a, itemBox(items[j]))) bad.push(`head「${items[i].words.map(w => w.text).join(' ')}」 × head「${items[j].words.map(w => w.text).join(' ')}」`);
    for (const { l, s } of all) {
      const b = lineBox(l, cw);
      // with mirrored margins the content may start at the inside margin
      const shifted = [offX, g.marginInside].map(ox => ({ x0: b.x0 + ox, x1: b.x1 + ox, y0: b.y0 + offY, y1: b.y1 + offY }));
      if (shifted.every(sb => hits(a, sb))) bad.push(`head「${items[i].words.map(w => w.text).join(' ')}」 × ${s}「${txt(l)}」`);
    }
  }
  const ch = g.pageHeight - g.marginTop - g.marginBottom;
  for (const { l, s } of all) {
    if (l.yBaseline < -1 || l.yBaseline > ch + (l.fontSizePt ?? 12)) bad.push(`${s}「${txt(l)}」 outside the page (y ${Math.round(l.yBaseline)} of ${Math.round(ch)})`);
  }
  return bad;
}

const quiet = console.log;
for (const opt of START_BOOK_OPTIONS) {
  let settings = DesignSettingsEngine.createDefaultSettings({ layoutType: opt.baseLayout });
  const recipeId = opt.archetypeId ? getArchetypeById(opt.archetypeId)?.recipeId ?? opt.recipeId : opt.recipeId ?? (opt.baseLayout === 'two_column' ? twoColumnRecipeFor(undefined) : undefined);
  if (recipeId) settings = applyRecipeToSettingsById(recipeId, DesignSettingsEngine.updateLayoutSettings(settings, { layoutType: 'custom_layout' }, 'user'));
  const layoutType = settings.layout.layoutType;
  for (const [docName, units] of [['sample', sampleFor(opt.id, opt.baseLayout)], ['front matter + stacked/long headings', hardDocument()]] as const) {
    console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && /^(Diagnostic|\[)/.test(a[0])) return; quiet(...a); };
    let doc;
    try {
      doc = PaginationEngine.paginateDocument({ title: 'קדושת לוי', layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings });
    } finally { console.log = quiet; }
    const problems: string[] = [];
    // DUMP=<card id> prints the main-stream lines of that card
    if (process.env.DUMP === opt.id) doc.pages.forEach((pg, i) => pg.sourceLines.forEach(l => quiet(i + 1, l.role, Math.round(l.yBaseline), l.fontSizePt, Math.round(l.xLeft ?? -1), Math.round(l.xRight ?? -1), l.words.filter(w => !w.isSpace).map(w => w.text).join(' ').slice(0, 30))));
    doc.pages.forEach((p, i) => auditPage(p).forEach(b => problems.push(`p${i + 1}: ${b}`)));
    check(`${opt.id} (${layoutType}) · ${docName}: nothing overlaps on ${doc.pages.length} pages`, problems.length === 0,
      problems.length ? `${problems.length} — ${problems.slice(0, verbose ? 40 : 3).join(' | ')}` : '');
  }
}

console.log(fails ? `\nOverlap audit: ${fails} failing` : '\nOverlap audit: all pass');
process.exit(fails ? 1 : 0);
