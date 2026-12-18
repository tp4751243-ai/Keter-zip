import * as path from 'node:path';

import { createCanvas, GlobalFonts, Path2D as NP } from '@napi-rs/canvas';
const FD = path.resolve('public/fonts');
for (const [f, fam] of [['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'], ['FrankRuhlLibre-Bold.ttf', 'Frank Ruhl Libre'], ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'], ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'], ['NotoSerifHebrew-Bold.ttf', 'Noto Serif Hebrew'], ['DavidLibre-Regular.ttf', 'David Libre'], ['DavidLibre-Bold.ttf', 'David Libre']] as const) GlobalFonts.registerFromPath(path.join(FD, f), fam);
(globalThis as any).Path2D ??= NP;
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
import type { ContentUnit, PageTypesetResult } from '../../src/types/typesetter';
import { HISTORICAL_LAYOUTS } from '../../src/engine/historical-layouts';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { PdfExporter } from '../../src/engine/pdf-exporter';
const FILL = ['הנה יסוד החסידות ושורש העבודה התמימה הוא שיתברר ויתאמת אצל האדם מה חובתו בעולמו', 'ולמה צריך שישים מבטו ומגמתו בכל אשר הוא עמל כל ימי חייו', 'והנה מה שהורונו חכמינו זכרונם לברכה הוא שהאדם לא נברא אלא להתענג על השם', 'ולהנות מזיו שכינתו שזהו התענוג האמיתי והעידון הגדול מכל העידונים שיכולים להמצא', 'ומקום העידון הזה באמת הוא העולם הבא כי הוא הנברא בהכנה המצטרכת לדבר הזה'];
const text = (k: number, n: number) => Array.from({ length: n }, (_, j) => FILL[(k + j) % 5]).join(', ') + '.';
const units: ContentUnit[] = []; let n = 0;
const add = (role: ContentUnit['role'], rawText: string, lvl = 2, extra: Partial<ContentUnit> = {}) => units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: lvl, language: 'he', ...extra } as ContentUnit);
add('main_title', 'ספר הדוגמה', 0);
for (let c = 0; c < 3; c++) {
  add('chapter', ['פרק א', 'פרק ב', 'פרק ג'][c], 1);
  for (let k = 0; k < 5; k++) {
    const src = `u${n}`;
    add('main_source', text(c + k, 2 + (k % 3)));
    const dh = FILL[(c + k) % 5].split(' ').slice(0, 3).join(' ');
    add('primary_comment', `${dh}. ${text(c + k + 1, 1 + (k % 2))}`, 3, { linkedSourceId: src } as any);
    add('secondary_comment', `${dh}. ${text(c + k + 2, 1)}`, 3, { linkedSourceId: src } as any);
    if (k % 2 === 0) add('footnote', text(k, 1), 3);
  }
}
const srcWords = units.reduce((a, u) => a + u.rawText.split(/\s+/).filter(Boolean).length, 0);

/**
 * v0.10.69 — every built-in template, one sample book (title, perakim,
 * main text, two commentaries, footnotes without anchor marks):
 *  - no word is lost (labels and pasuk numbers may add words; the Vilna
 *    opening word is drawn in its frame, not as a line word);
 *  - no two lines overlap, nothing is drawn off the paper;
 *  - no near-empty page before the last, and every page but the last is
 *    at least 80% full.
 * Found on the first run: unanchored notes dropped in two columns, long
 * commentaries / main text running on in a small box for pages, one-line
 * notes stretched across the page.
 */
let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
for (const r of HISTORICAL_LAYOUTS) {
  const id = r.metadata.id;
  const ds = applyRecipeToSettingsById(id, DesignSettingsEngine.createDefaultSettings({}));
  const doc = PaginationEngine.paginateDocument({ title: 'ספר הדוגמה', layoutType: ds.layout.layoutType, units, geometry: ds.pageLayout.geometry, designSettings: ds });
  const pages = (doc.pages as PageTypesetResult[]).filter(p => !p.isTitlePage);
  let placed = 0, overlaps = 0, offPage = 0, empty = 0;
  const fills: number[] = [];
  for (const [pi, p] of pages.entries()) {
    const ls = PdfExporter.buildPageRenderPlan(p).lines.filter(l => l.words?.some((w: any) => !w.isSpace && w.text?.trim()));
    placed += ls.reduce((a, l) => a + l.words.filter((w: any) => !w.isSpace && w.text?.trim()).length, 0);
    if (ls.length < 3 && pi < pages.length - 1) empty++;
    const g = p.geometry;
    for (const l of ls) {
      const top = l.yBaseline - l.fontSizePt * 0.78, bot = l.yBaseline + l.fontSizePt * 0.22;
      if (l.xLeft < -1 || l.xRight > g.pageWidth + 1 || top < -1 || bot > g.pageHeight + 1) offPage++;
    }
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j];
      if (Math.min(a.xRight, b.xRight) - Math.max(a.xLeft, b.xLeft) < 4) continue;
      const at = a.yBaseline - a.fontSizePt * 0.7, ab = a.yBaseline + a.fontSizePt * 0.15;
      const bt = b.yBaseline - b.fontSizePt * 0.7, bb = b.yBaseline + b.fontSizePt * 0.15;
      if (Math.min(ab, bb) - Math.max(at, bt) > 1) overlaps++;
    }
    const ys = ls.map(l => l.yBaseline);
    fills.push(ys.length ? (Math.max(...ys) - g.marginTop) / (g.pageHeight - g.marginTop - g.marginBottom) : 0);
  }
  const low = fills.slice(0, -1).map((f, i) => [i + 1, f] as const).filter(([, f]) => f < 0.8);
  check(`${id}: every word placed`, placed >= srcWords - 1, `${placed}/${srcWords}`);
  check(`${id}: no overlap, nothing off the paper, no empty page`, overlaps === 0 && offPage === 0 && empty === 0, `${overlaps}/${offPage}/${empty}`);
  check(`${id}: full pages (all but the last ≥ 80%)`, low.length === 0, low.map(([i, f]) => `p${i} ${(f * 100).toFixed(0)}%`).join(' '));
}
console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAIL`);
process.exit(fails === 0 ? 0 : 1);
