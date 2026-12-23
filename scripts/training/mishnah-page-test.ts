/**
 * v0.10.75 — the Mishnah page (Mishnah with Bartenura, Tosafot Yom Tov,
 * a further commentary), from the user's Berakhot (2026-12-21: "the
 * mishna layout template is not good at all").
 *
 *   npx tsx scripts/training/mishnah-page-test.ts [outDir]
 *
 * The test book is written here (no user file is committed): a Mishnah
 * file with a masechet title and perakim, and three commentary files made
 * the way the user's are (a title, an author line, "פרק X" / "משנה Y"
 * headings, then the comments), one of them with WRONG importer links.
 */
import * as path from 'node:path';
import * as fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['NotoRashiHebrew-Regular.ttf', 'Noto Rashi Hebrew'],
  ['DavidLibre-Regular.ttf', 'David Libre'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
import { Path2D as NapiPath2D } from '@napi-rs/canvas';
(globalThis as any).Path2D ??= NapiPath2D;
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };

import type { ContentUnit, TypesetLine } from '../../src/types/typesetter';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { PdfExporter } from '../../src/engine/pdf-exporter';
import { reconcileBookLayoutType, structureNumber, usesMishnahPage } from '../../src/engine/mishnah-page';
import { hebrewNumeralBare } from '../../src/engine/hebrew-numerals';
import { findOversetUnits } from '../../src/engine/overset';

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

// ── the test book ─────────────────────────────────────────────────────
const units: ContentUnit[] = [];
let order = 0;
const add = (role: ContentUnit['role'], rawText: string, file: number, extra: Partial<ContentUnit> = {}) => {
  const u = { id: `u-${file}-${order}`, role, rawText, styleName: '', order: order++, hierarchyLevel: 1, importFileIndex: file, ...extra } as ContentUnit;
  units.push(u);
  return u;
};
const SENT = 'תנו רבנן מאימתי קורין את שמע בערבית משעה שהכהנים נכנסים לאכול בתרומתן עד סוף האשמורה הראשונה';
const sentence = (n: number) => Array.from({ length: n }, () => SENT).join(', ') + ':';
const PERAKIM = 3;
/** each mishnah's own opening words (a perek-numbered commentary quotes them) */
const OPENING = (p: number, m: number) => `${['ראובן', 'שמעון', 'לוי'][p - 1]} ${['אמר', 'שאל', 'השיב', 'דרש', 'פסק'][m - 1]} ${['בבוקר', 'בערב', 'בלילה', 'בצהרים', 'בשבת'][m - 1]}`;
const MISHNAYOT = [4, 3, 5];
add('chapter', 'משנה טהרות', 0, { styleName: 'title' });
add('heading', 'משנה טהרות', 0, { styleName: 'heading1' });
const mishnahIds: string[][] = [];
for (let p = 1; p <= PERAKIM; p++) {
  add('chapter', `פרק ${hebrewNumeralBare(p)}`, 0);
  mishnahIds.push([]);
  for (let m = 1; m <= MISHNAYOT[p - 1]; m++) mishnahIds[p - 1].push(add('main_source', `(${hebrewNumeralBare(m)}) ${OPENING(p, m)} ${sentence(1 + ((p + m) % 3))}`, 0).id);
}
/** comment unit id → its (perek, mishnah) */
const anchorOf = new Map<string, [number, number]>();
const commentaryFile = (file: number, title: string, author: string, role: ContentUnit['role'], perComment: (p: number, m: number) => number, wrongLinks: boolean, byOt = false) => {
  let ot = 0;
  add('chapter', `${title} על משנה טהרות`, file, { styleName: 'title' });
  add('heading', `${title} על משנה טהרות`, file, { styleName: 'heading1' });
  add(role, author, file);
  for (let p = 1; p <= PERAKIM; p++) {
    add('chapter', `פרק ${hebrewNumeralBare(p)}`, file);
    ot = 0;
    for (let m = 1; m <= MISHNAYOT[p - 1]; m++) {
      if (!byOt) add('heading', `משנה ${hebrewNumeralBare(m)}`, file);
      for (let c = 0; c < perComment(p, m); c++) {
        // a wrong importer link: to the first mishnah of the masechet
        // Yachin: "אות X" headings numbered through the perek, and each
        // comment opens with the words of its mishnah
        if (byOt) add('heading', `אות ${hebrewNumeralBare(++ot)}`, file);
        const opening = byOt ? `${OPENING(p, m).split(' ').slice(0, 2).join(' ')} –` : `דבור המתחיל ${c + 1}.`;
        const u = add(role, `${opening} ${sentence(1 + ((c + m) % 2))}`, file, wrongLinks ? { linkedSourceId: mishnahIds[0][0] } : {});
        anchorOf.set(u.id, [p, m]);
      }
    }
  }
};
commentaryFile(1, 'ברטנורא', 'רבנו עובדיה מברטנורא', 'primary_comment', (p, m) => 1 + ((p * m) % 3), false);
// one long Tosafot Yom Tov comment (perek ב mishnah ב) runs over the page
commentaryFile(2, 'תוספות יום טוב', 'רבי יום טוב ליפמן הלר', 'secondary_comment', (p, m) => (p === 2 && m === 2 ? 26 : (p + m) % 2), true);
commentaryFile(3, 'יכין', 'רבי ישראל ליפשיץ', 'tertiary_comment', (p, m) => 1 + (m % 2), false, true);

const base = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
const settings = applyRecipeToSettingsById('mishnah-classic', base)!;
check('mishnah template → Mishnah page engine', usesMishnahPage(settings, units));
check('structure headings parse', structureNumber('פרק ראשון', 'פרק') === 1 && structureNumber('משנה יב', 'משנה') === 12 && structureNumber('פרקי אבות', 'פרק') === null);
const doc = PaginationEngine.paginateDocument({ title: 'משנה טהרות', layoutType: settings.layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings });
const pages = doc.pages.filter(p => !p.isTitlePage);
check('pages laid out by the Mishnah engine', pages.length > 2 && pages.every(p => (p as { mishnahPage?: boolean }).mishnahPage === true), `${pages.length} pages`);

const lines = (p: (typeof pages)[number]): TypesetLine[] => [...p.sourceLines, ...p.rashiLines, ...p.tosafotLines, ...p.footnoteLines, ...(p.marginLines ?? [])];
const textOf = (l: TypesetLine) => l.words.filter(w => !w.isSpace).map(w => w.text).join(' ');
const unitById = new Map(units.map(u => [u.id, u]));
const keyOf = (pm: [number, number]) => pm[0] * 100 + pm[1];

// 1. every mishnah once, in order; the masechet title once, each perek once
const mishnahPage = new Map<string, number>();
pages.forEach((p, i) => p.sourceLines.forEach(l => l.role === 'main_source' && !mishnahPage.has(l.unitId) && mishnahPage.set(l.unitId, i)));
const allIds = mishnahIds.flat();
check('every mishnah is set, in order', allIds.every(id => mishnahPage.has(id)) && allIds.every((id, i) => i === 0 || mishnahPage.get(id)! >= mishnahPage.get(allIds[i - 1])!));
const allText = pages.flatMap(p => lines(p).map(textOf));
check('masechet title once', allText.filter(t => t === 'משנה טהרות').length === 1);
check('each perek heading once (the commentary files\u2019 perakim are not text)', allText.filter(t => t === 'פרק ב').length === 1);
check('no "משנה X" structure lines in the text', !allText.some(t => /^משנה [א-ת]$/.test(t)));
check('the commentary file title is not text', !allText.some(t => t.includes('על משנה טהרות')));

// 2. bands: titled from the file, the author line once under the title
check('band titles from the files', ['ברטנורא', 'תוספות יום טוב', 'יכין'].every(t => allText.includes(t)));
check('author line once', allText.filter(t => t === 'רבנו עובדיה מברטנורא').length === 1 && allText.filter(t => t === 'רבי יום טוב ליפמן הלר').length === 1);

// 3. sync: a comment never prints before its mishnah, and (when nothing
//    is carried over) on the page of its mishnah
const mishnahKeyPage = new Map<number, number>();
for (let p = 1; p <= PERAKIM; p++) mishnahIds[p - 1].forEach((id, j) => mishnahKeyPage.set(keyOf([p, j + 1]), mishnahPage.get(id)!));
let early = 0;
let late = 0;
let commentsSeen = 0;
const firstPageOfComment = new Map<string, number>();
pages.forEach((p, i) => [...p.rashiLines, ...p.tosafotLines].forEach(l => {
  for (const w of l.words) if (w.unitId && anchorOf.has(w.unitId) && !firstPageOfComment.has(w.unitId)) firstPageOfComment.set(w.unitId, i);
}));
for (const [id, pm] of anchorOf) {
  const at = firstPageOfComment.get(id);
  if (at === undefined) continue;
  commentsSeen++;
  const mp = mishnahKeyPage.get(keyOf(pm))!;
  if (at < mp) early++;
  // (the third commentary waits behind a long comment above it: it is
  //  held only to never coming before its mishnah)
  if (at > mp + 1 && unitById.get(id)?.role !== 'tertiary_comment') late++;
}
check('every comment is set', commentsSeen === anchorOf.size, `${commentsSeen}/${anchorOf.size}`);
check('no comment before its mishnah (wrong importer links ignored)', early === 0, `${early} early`);
check('comments on the page of their mishnah (or the next, when carried)', late <= 2, `${late} late`);
// the long comment goes on overleaf: a page of commentary that continues
const longIds = new Set([...anchorOf].filter(([, pm]) => pm[0] === 2 && pm[1] === 2).map(([id]) => id));
const longPages = pages.map((p, i) => (p.tosafotLines.some(l => l.words.some(w => w.unitId && longIds.has(w.unitId))) ? i : -1)).filter(i => i >= 0);
check('a commentary that runs over continues on the next page', longPages.length >= 2 && longPages[1] === longPages[0] + 1, `pages ${longPages.join(',')}`);

// 4. Bartenura full measure; the further commentaries in two columns
const cw = settings.pageLayout.geometry.pageWidth - settings.pageLayout.geometry.marginInside - settings.pageLayout.geometry.marginOutside;
const bart = pages.flatMap(p => p.rashiLines).filter(l => l.role === 'primary_comment');
const tyt = pages.flatMap(p => p.tosafotLines).filter(l => l.role === 'secondary_comment');
// v0.10.76 — the L: Bartenura beside the Mishnah (a column on the left),
// then full measure under it
const lPages = pages.filter(p => p.sourceLines.some(l => l.role === 'main_source' && (l.xRight ?? 0) - (l.xLeft ?? 0) < cw * 0.7));
check('the L: Bartenura is a side column or full measure', bart.length > 0 && bart.every(l => { const w = (l.xRight ?? 0) - (l.xLeft ?? 0); return w > cw * 0.95 || (w < cw * 0.4 && (l.xLeft ?? 1) < 1); }));
check('the L: pages set the Mishnah in a column with Bartenura beside it', lPages.length >= 2 && lPages.every(p => {
  const main = p.sourceLines.filter(l => l.role === 'main_source');
  const side = p.rashiLines.filter(l => (l.xRight ?? 0) - (l.xLeft ?? 0) < cw * 0.4);
  const mTop = Math.min(...main.map(l => l.yTop!)), mBot = Math.max(...main.map(l => l.yBottom!));
  // (v0.10.85: the side column runs a little past the Mishnah's foot, so the full measure keeps clear of it)
  return side.length >= 3 && side.every(l => l.yTop! >= mTop - 30 && l.yBottom! <= mBot + 32) && main.every(l => (l.xLeft ?? 0) > cw * 0.3);
}), `${lPages.length} L pages`);
// v0.10.85 (the user's document) — the Mishnah and Bartenura start on the same
// baseline (Bartenura's title above, not on the Mishnah's first line); white
// between the Mishnah and the commentary beside it and under it
const lInfo = lPages.map(p => {
  const main = p.sourceLines.filter(l => l.role === 'main_source');
  const side = p.rashiLines.filter(l => (l.xRight ?? 0) - (l.xLeft ?? 0) < cw * 0.4).sort((a, b) => a.yBaseline - b.yBaseline);
  const wide = p.rashiLines.filter(l => (l.xRight ?? 0) - (l.xLeft ?? 0) > cw * 0.95).sort((a, b) => a.yBaseline - b.yBaseline);
  const m0 = main.sort((a, b) => a.yBaseline - b.yBaseline)[0];
  const mBot = Math.max(...main.map(l => l.yBottom!));
  const colGap = Math.min(...main.map(l => l.xLeft ?? 0)) - Math.max(...side.map(l => l.xRight ?? 0));
  return { dBase: Math.abs((side[0]?.yBaseline ?? 0) - (m0?.yBaseline ?? 0)), colGap, below: wide.length ? wide[0].yTop! - mBot : 99 };
});
check('the L: Mishnah and Bartenura start on the same baseline', lInfo.every(i => i.dBase < 0.6), lInfo.map(i => i.dBase.toFixed(1)).join(','));
check('the L: white between the Mishnah and Bartenura beside it (≥ 15pt)', lInfo.every(i => i.colGap >= 15), lInfo.map(i => i.colGap.toFixed(1)).join(','));
check('the L: white between the Mishnah and Bartenura under it (≥ 5pt)', lInfo.every(i => i.below >= 5), lInfo.map(i => i.below.toFixed(1)).join(','));
check('the L: under the Mishnah, Bartenura goes on full width', lPages.some(p => p.rashiLines.some(l => (l.xRight ?? 0) - (l.xLeft ?? 0) > cw * 0.95)));
const offL = applyRecipeToSettingsById('mishnah-classic', base)!;
offL.pageElements = { ...offL.pageElements, mishnahLShape: false };
const docOff = PaginationEngine.paginateDocument({ title: 'משנה טהרות', layoutType: offL.layoutType, units, geometry: offL.pageLayout.geometry, designSettings: offL });
check('the L can be turned off (Mishnah full width)', docOff.pages.every(p => p.sourceLines.filter(l => l.role === 'main_source').every(l => (l.xRight ?? 0) - (l.xLeft ?? 0) > cw * 0.95)));
check('Tosafot Yom Tov in two columns', tyt.length > 0 && tyt.every(l => (l.xRight ?? 0) - (l.xLeft ?? 0) < cw * 0.55) && new Set(tyt.map(l => Math.round(l.xLeft ?? 0))).size === 2);
// v0.10.78 — the mishnayot of a perek run on: a line may hold the end of
// one mishnah and the opening of the next, and only a perek's (or a page's)
// last line is short
const mainLs = pages.flatMap(p => p.sourceLines.filter(l => l.role === 'main_source'));
check('the mishnayot run on (two mishnayot share a line)', mainLs.some(l => new Set(l.words.filter(w => !w.isSpace && w.unitId).map(w => w.unitId)).size > 1));
const shortMid = pages.filter(p => p.sourceLines.filter(l => l.role === 'main_source' && l.isLastLine).length > 1 + p.sourceLines.filter(l => l.role === 'chapter').length);
check('no short line inside a perek on a page', shortMid.length === 0, `${shortMid.length} pages`);
// v0.10.78 — the main text's last lines fill the measure too
const mainLast = mainLs.filter(l => l.isLastLine && l.words.filter(w => !w.isSpace).length > 3);
const shortLast = mainLast.filter(l => l.words.reduce((a, w) => a + w.width, 0) + (l.isJustified ? (l.extraSpacePerWord ?? 0) * l.words.filter(w => w.isSpace).length : 0) < (l.targetWidth || l.width) - 1);
check('the Mishnah\u2019s last lines are filled to the end', mainLast.length > 0 && shortLast.length <= Math.floor(mainLast.length * 0.1), `${shortLast.length}/${mainLast.length} short`);
// v0.10.78 — a commentary paragraph's short last line is centred
const commentLast = pages.flatMap(p => [...p.rashiLines, ...p.tosafotLines]).filter(l => l.isLastLine && l.role !== 'heading' && l.role !== 'subtitle');
check('a commentary\u2019s short last line is centred', commentLast.length > 0 && commentLast.every(l => l.alignment === 'center' || l.words.reduce((a, w) => a + w.width, 0) >= (l.targetWidth || l.width) - 1));
// v0.10.77 — the L keeps one line grid: where Bartenura widens under the
// Mishnah it goes on at the next row (no larger gap)
const lGrid = lPages.every(p => {
  const b = p.rashiLines.filter(l => l.role === 'primary_comment').sort((x, y) => x.yTop - y.yTop);
  return b.every((l, i) => i === 0 || Math.abs((l.yTop - b[i - 1].yTop) - (b[1].yTop - b[0].yTop)) < 0.6);
});
check('the L: Bartenura keeps one line pitch where it widens', lGrid);
// v0.10.77 — both columns of a two-column band end at the same height
let unevenBands = 0;
for (const p of pages) {
  const byRole = new Map<string, TypesetLine[]>();
  for (const l of p.tosafotLines) byRole.set(l.role, [...(byRole.get(l.role) ?? []), l]);
  for (const ls of byRole.values()) {
    const right = ls.filter(l => (l.xLeft ?? 0) > cw / 3).length;
    if (right !== ls.length - right) unevenBands++;
  }
}
check('two-column bands end level (equal lines in both columns)', unevenBands === 0, `${unevenBands} uneven`);
check('each mishnah\u2019s comments open with its letter', bart.some(l => textOf(l).startsWith('(א)')) && bart.some(l => textOf(l).startsWith('(ב)')));

// 5. geometry: inside the text block, no two lines on top of each other
const ch = settings.pageLayout.geometry.pageHeight - settings.pageLayout.geometry.marginTop - settings.pageLayout.geometry.marginBottom;
let outside = 0;
let overlaps = 0;
for (const p of pages) {
  const ls = lines(p);
  for (const l of ls) if (l.yBottom! > ch + 1 || l.yTop! < -1) outside++;
  for (let a = 0; a < ls.length; a++) for (let b = a + 1; b < ls.length; b++) {
    const A = ls[a], B = ls[b];
    const xo = Math.min(A.xRight!, B.xRight!) - Math.max(A.xLeft!, B.xLeft!);
    const yo = Math.min(A.yBottom!, B.yBottom!) - Math.max(A.yTop!, B.yTop!);
    if (xo > 2 && yo > 1) overlaps++;
  }
}
check('every line inside the text block', outside === 0, `${outside} outside`);
check('no overlapping lines', overlaps === 0, `${overlaps} overlaps`);

// 6. the running head names the perek of the page
check('running head: the perek', pages.every(p => /^פרק [א-ת]$/.test(p.runningChapter ?? '')) && pages[pages.length - 1].runningChapter === 'פרק ג');
const perekOfFirst = (p: (typeof pages)[number]) => {
  const first = p.sourceLines.find(l => l.role === 'main_source');
  return first ? mishnahIds.findIndex(ids => ids.includes(first.unitId)) + 1 : 0;
};
check('the head names the perek of the page’s first mishnah', pages.every(p => !perekOfFirst(p) || p.runningChapter === `פרק ${hebrewNumeralBare(perekOfFirst(p))}`));
check('a page carrying commentary only names the perek it goes on with', pages.every((p, i) => perekOfFirst(p) > 0 || i === 0 || p.runningChapter === pages[i - 1].runningChapter || perekOfFirst(pages[i - 1]) === 0));

// 7. no paragraph reported as overset (the commentary files' structure
//    lines are stood for by their pages, not lost)
const overset = findOversetUnits(units, doc.pages, 'משנה טהרות');
check('no overset paragraphs', overset.length === 0, overset.slice(0, 3).map(u => u.rawText.slice(0, 20)).join(' | '));

// 8. the 'single_column' plain layout and other templates are untouched
const plain = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
check('a book without the Mishnah template keeps its engine', !usesMishnahPage(plain, units));
// v0.10.76 — a Mishnayos import saved as 'single_column' with the Mishnah
// template design opens as the Mishnah page, not running text
check('a saved single_column book with the Mishnah design opens as custom layout', reconcileBookLayoutType('single_column', settings) === 'custom_layout' && reconcileBookLayoutType('single_column', plain) === 'single_column' && reconcileBookLayoutType('two_column', base) === 'two_column');
const kehati = applyRecipeToSettingsById('mishnah-kehati', base);
check('the Kehati template keeps its boxes', !!kehati && !usesMishnahPage(kehati, units));

const out = process.argv[2];
if (out) {
  fs.mkdirSync(out, { recursive: true });
  pages.slice(0, 4).forEach((p, i) => fs.writeFileSync(path.join(out, `mishnah-${i + 1}.png`), (PdfExporter.renderPageToCanvas(p, 2) as any).toBuffer('image/png')));
}
console.log(failures === 0 ? '\nAll Mishnah page checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
