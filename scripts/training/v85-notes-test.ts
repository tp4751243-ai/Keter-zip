/**
 * v0.10.89 — the user's notes on 0.10.85 (items 3–10):
 *  - "table of contents in the book" builds the canvas contents pages
 *    (after the title page), not an export-only page in front of it;
 *  - the catchword in the text's own font and size;
 *  - no paragraph's lone line at a column foot / head, never a chalon
 *    split by a column break, and a strict setting;
 *  - heading ornaments: distance, both sides, end-of-chapter centred on
 *    the page, a colour or the book's colour scheme, every listed
 *    ornament drawn in its own shape.
 *
 *   npx tsx scripts/training/v85-notes-test.ts
 *
 * The test text is written here (no user file is committed).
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

import type { ContentUnit, PageTypesetResult, TypesetLine } from '../../src/types/typesetter';
import { classifyForImport, applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

// ── the book: title, parshiyot (Heading 2), the same heading again as Heading 3, drush paragraphs
const PARSHIYOT = ['בראשית', 'נח', 'לך לך', 'וירא', 'חיי שרה'];
const FILLER = [
  'הכלל שהבורא ברוך הוא ברא הכל והוא הכל והוא היה הוה ויהיה',
  'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך',
  'וזהו שאמרו רבותינו זכרונם לברכה במדרש על פסוק זה והבן',
  'כי באמת כל מעשה האדם צריך להיות לשם שמים ובזה מעורר רחמים רבים',
  'ובזה יבואר הפסוק כי השם יתברך משפיע חסד לכל העולמות בכל רגע',
];
let n = 0;
const units: ContentUnit[] = [];
const add = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
  units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: 2, language: 'he', ...extra } as ContentUnit);
add('chapter', 'קדושת לוי', { hierarchyLevel: 1 });
add('heading', 'הסכמות', { hierarchyLevel: 2 });
for (let h = 0; h < 3; h++) {
  add('main_source', `הסכמת הרב הגאון החסיד המפורסם מספר ${h + 1}`);
  for (let k = 0; k < (h === 1 ? 40 : 3); k++) add('main_source', FILLER.join(', ') + ':'); // the second is longer than a page
}
add('heading', 'הקדמה', { hierarchyLevel: 2 });
for (let k = 0; k < 6; k++) add('main_source', FILLER.join(', ') + ':');
add('heading', 'בראשית', { hierarchyLevel: 2 }); // Word: Heading 2 = the sefer
PARSHIYOT.forEach((p, pi) => {
  add('heading', p, { hierarchyLevel: 3 }); // Heading 3 = the parsha
  if (pi === 0) add('heading', p, { hierarchyLevel: 3 }); // a repeated heading
  for (let k = 0; k < 40; k++) {
    const opening = ['או יאמר', 'עוד יבואר', 'ונראה לפרש', 'בפסוק', 'במדרש'][k % 5];
    let body = Array.from({ length: 5 + (k % 4) }, (_, j) => FILLER[(k + j + pi) % FILLER.length]).join(', ') + ':';
    if (k % 9 === 0) body = 'והוא דרוש נפלא. ' + body; // Chassidic markers
    if (k === 7) body = 'תנו רבנן ' + body; // a Gemara quote now and then
    add('main_source', `${opening} ${body}`, {
      textRuns: [
        { text: opening, isBold: true, isDibbur: false, isItalic: false, isUnderline: false },
        { text: ' ' + body, isBold: false, isDibbur: false, isItalic: false, isUnderline: false },
      ] as ContentUnit['textRuns'],
    });
  }
});
import { readSpec, writeSpec } from '../../src/engine/book-spec';
import { COLOR_SCHEMES, applyColorScheme, ornamentColorOf } from '../../src/engine/color-schemes';
import { OrnamentLibraryEngine } from '../../src/engine/ornament-library';
import type { HeadingOrnamentRule } from '../../src/types/design-settings';
import { applyFrameEdit } from '../../src/engine/frame-edit';
import { EngineHardRulesEngine } from '../../src/engine/engine-hard-rules';
import { TypesetterEngine } from '../../src/engine/typesetter-core';
import { layoutTitlePageFields } from '../../src/engine/title-page-borders';
import { DEFAULT_TITLE_PAGE_SETTINGS } from '../../src/types/design-settings';
import { matchLabel, parseIndexReply } from '../../src/engine/ai-index';
import { PdfNativeTextEngine } from '../../src/engine/pdf-native-text-engine';
import { bookTocEntries, buildBookTocPages } from '../../src/engine/book-toc-pages';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';

void classifyForImport;
const log = console.log;
const quiet = () => { console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); }; };
const base = () => applyRecipeToSettingsById('chassidic-drush', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }));
const run = (settings: ReturnType<typeof base>) => {
  quiet();
  const doc = PaginationEngine.paginateDocument({ title: 'קדושת לוי', layoutType: 'two_column', units, geometry: settings.pageLayout.geometry, designSettings: settings });
  console.log = log;
  return doc;
};

// ── items 3/4: the table of contents switch
{
  const s = writeSpec(base(), 'special.toc', true);
  check('"table of contents in the book" turns on the canvas contents pages', s.bookToc?.enabled === true, JSON.stringify(s.bookToc));
  check('… and reads back as on', readSpec(s, 'special.toc') === true);
  const off = writeSpec(s, 'special.toc', false);
  check('… and off again', off.bookToc?.enabled === false && readSpec(off, 'special.toc') === false);
}

// ── item 6: the catchword
{
  const s0 = base();
  const s = { ...s0, pageElements: { ...s0.pageElements, catchword: true } };
  const doc = run(s);
  // the catchword is a head item at the page foot (below the text block)
  const all = doc.pages.flatMap(p => (p.vilnaHeader?.items ?? []).filter(it => it.yBaseline > p.geometry.pageHeight - p.geometry.marginBottom));
  const body = DesignSettingsEngine.resolveStyle(s, { role: 'main_source' }).character;
  check('the catchword is on the pages', all.length > 3, `${all.length}`);
  check('the catchword is in the text\'s font and size', all.length > 0 && all.every(c => Math.abs((c.fontSizePt ?? 0) - body.fontSizePt) < 0.6 && c.fontFamily === body.fontFamily), JSON.stringify(all[0]) + ` body ${body.fontFamily} ${body.fontSizePt}`);
  check('the catchword can be turned off', readSpec(writeSpec(s, 'footer.catchword', false), 'footer.catchword') === false);
}

// ── items 5/7: lone lines and the chalon in two columns
const g = base().pageLayout.geometry;
const cw = g.pageWidth - g.marginInside - g.marginOutside;
const mid = cw / 2;
const measure = (doc: ReturnType<typeof run>) => {
  const cols: TypesetLine[][] = [];
  let uneven = 0;
  for (const p of doc.pages.filter(p => !p.isTitlePage)) {
    const ls = [...p.sourceLines, ...(p.column2Lines ?? [])].filter(l => !((l.xLeft ?? 0) < mid - 1 && (l.xRight ?? cw) > mid + 1));
    const R = ls.filter(l => (l.xLeft ?? 0) >= mid - 1).sort((a, b) => a.yBaseline - b.yBaseline);
    const L = ls.filter(l => (l.xLeft ?? 0) < mid - 1).sort((a, b) => a.yBaseline - b.yBaseline);
    if (R.length && L.length && Math.abs(R[R.length - 1].yBaseline - L[L.length - 1].yBaseline) > 2) uneven++;
    cols.push(R, L);
  }
  const ne = cols.filter(c => c.length);
  let orphans = 0, widows = 0, chalon = 0;
  for (let i = 0; i + 1 < ne.length; i++) {
    const a = ne[i], b = ne[i + 1];
    const last = a[a.length - 1], first = b[0];
    if (last.unitId !== first.unitId || last.role !== 'main_source') continue;
    if (a.filter(l => l.unitId === last.unitId).length === 1 && a.length > 1) orphans++;
    if (b.filter(l => l.unitId === first.unitId).length === 1 && b.length > 1) widows++;
    if ((first.hangingIndentPt ?? 0) > 0) chalon++;
  }
  return { orphans, widows, chalon, uneven };
};
const withChalon = (strict: boolean) => {
  const s0 = DesignSettingsEngine.updateRoleParagraphStyle(base(), 'main_source', { indentMode: 'chalon_window', chalonLineCount: 2, chalonIndentPt: 18 } as never, 'user');
  return { ...s0, pageElements: { ...s0.pageElements, strictWidowsOrphans: strict } };
};
{
  const m = measure(run(withChalon(false)));
  check('a chalon is never split by a column or page break', m.chalon === 0, JSON.stringify(m));
  check('no paragraph\'s first line alone at a column foot', m.orphans === 0, JSON.stringify(m));
  check('both columns of every page still end level', m.uneven === 0, JSON.stringify(m));
  const st = measure(run(withChalon(true)));
  check('strict: no lone first line and no lone last line anywhere', st.orphans === 0 && st.widows === 0 && st.chalon === 0, JSON.stringify(st));
  check('strict: the columns still end level', st.uneven === 0, JSON.stringify(st));
  check('the strict setting reads and writes', readSpec(writeSpec(base(), 'page.strictWidows', true), 'page.strictWidows') === true);
}

// ── items 8–10: heading ornaments
{
  const orn = (rules: HeadingOrnamentRule[], s0 = base()) => run({ ...s0, headingOrnaments: rules });
  // sides, with a distance
  const d1 = orn([{ role: 'heading', position: 'sides', ornamentId: 'orn-tp-ring-divider', heightPt: 12, gapPt: 10 }]);
  const pairs = d1.pages.flatMap(p => {
    const os = p.placedOrnaments ?? [];
    const heads = [...p.sourceLines, ...(p.column2Lines ?? [])].filter(l => l.role === 'heading');
    return heads.map(h => {
      const tl = p.geometry.textLeftPt ?? p.geometry.marginInside;
      const c = tl + ((h.xLeft ?? 0) + (h.xRight ?? cw)) / 2;
      const mine = os.filter(o => o.unitId === h.unitId);
      return { c, w: h.width, mine, h };
    }).filter(x => x.mine.length);
  });
  check('"on both sides": two ornaments beside a heading', pairs.length > 2 && pairs.every(x => x.mine.length === 2), `${pairs.length}`);
  check('… one each side, clear of the heading text by the distance set', pairs.every(x => {
    const [a, b] = [...x.mine].sort((p, q) => p.x - q.x);
    return a.x + a.width <= x.c - x.w / 2 - 9.5 && b.x >= x.c + x.w / 2 + 9.5;
  }));
  check('… on the heading\'s line', pairs.every(x => x.mine.every(o => o.y < x.h.yBaseline && o.y + o.height > x.h.yBaseline - x.h.ascent)));
  // distance below
  const near = orn([{ role: 'heading', position: 'below', ornamentId: 'orn-sugya-diamond', gapPt: 2 }]);
  const far = orn([{ role: 'heading', position: 'below', ornamentId: 'orn-sugya-diamond', gapPt: 20 }]);
  const firstGap = (d: ReturnType<typeof run>) => {
    for (const p of d.pages) for (const o of p.placedOrnaments ?? []) {
      const ls = [...p.sourceLines, ...(p.column2Lines ?? [])].filter(l => l.unitId === o.unitId);
      if (ls.length) { const last = ls.reduce((m, l) => (l.yBaseline > m.yBaseline ? l : m)); return o.y - (last.yBaseline + last.descent); }
    }
    return NaN;
  };
  check('"distance from the heading" moves the ornament', Math.abs(firstGap(near) - 2) < 0.5 && Math.abs(firstGap(far) - 20) < 0.5, `${firstGap(near)} / ${firstGap(far)}`);
  // end of chapter: centred on the page when the band is free
  const ce = orn([{ role: 'heading', position: 'chapter_end', ornamentId: 'orn-sugya-diamond' }]);
  let centred = 0, inColumn = 0, onText = 0;
  for (const p of ce.pages) for (const o of p.placedOrnaments ?? []) {
    const tl = p.geometry.textLeftPt ?? p.geometry.marginInside;
    const c = o.x + o.width / 2 - tl;
    if (Math.abs(c - cw / 2) < 1) centred++; else inColumn++;
    const all = [...p.sourceLines, ...(p.column2Lines ?? [])];
    const x0 = o.x - tl, x1 = x0 + o.width;
    if (all.some(l => (l.xLeft ?? 0) < x1 && (l.xRight ?? cw) > x0 && l.yBaseline + l.descent > o.y + 0.5 && l.yBaseline - l.ascent < o.y + o.height - 0.5)) onText++;
  }
  check('the end-of-chapter ornament is centred on the page', centred >= 2, `centred ${centred}, in a column ${inColumn}`);
  check('… and never sits on text', onText === 0, `${onText}`);
  // colours
  const blue = orn([{ role: 'heading', position: 'above', ornamentId: 'orn-sugya-diamond', color: '#1F3A68' }]);
  check('an ornament takes the colour chosen for it', blue.pages.some(p => (p.placedOrnaments ?? []).length) && blue.pages.every(p => (p.placedOrnaments ?? []).every(o => o.color === '#1F3A68')));
  const sch = applyColorScheme(base(), 'burgundy');
  const auto = orn([{ role: 'heading', position: 'above', ornamentId: 'orn-sugya-diamond', color: 'auto' }], sch);
  const burg = COLOR_SCHEMES.find(c => c.id === 'burgundy')!;
  check('"automatic" follows the book\'s colour scheme', auto.pages.every(p => (p.placedOrnaments ?? []).every(o => o.color === burg.ornament)));
  check('a colour scheme sets the paper and the headings', sch.pageBackground?.color === burg.page && DesignSettingsEngine.resolveStyle(sch, { role: 'heading' }).character.textColor === burg.heading);
  check('a colour from a book file that is not #rrggbb is never used', ornamentColorOf({ color: '"><script>' }, { ...sch, colorScheme: { ...sch.colorScheme!, ornament: 'red;x' } }) === '#78350F');
  check('there are colour schemes for sifrei kodesh', COLOR_SCHEMES.length >= 6);
  // every ornament of the heading list has its own drawing
  const listed = ['orn-siman-scroll', 'orn-header-bar', 'orn-hadran-finial', 'orn-tp-leaf-divider', 'orn-tp-ring-divider', 'orn-tp-pearl-curl', 'orn-tp-knot-curl'];
  const marks = listed.map(id => OrnamentLibraryEngine.titlePageOrnamentSvgMarkup(id, '#123456'));
  check('every listed ornament draws its own shape (not the diamond)', marks.every(m => m.length > 40) && new Set(marks).size === listed.length);
  check('… in the colour given', marks.every(m => m.includes('#123456')));
}

// ── the user's Kedushat Levi (ספר הזכירות): paragraphs with many long notes
// left the left column empty — every paragraph's notes were counted up to
// the notes' cap by themselves, so a second one "needed" more than the page
{
  const FILLER2 = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך והבן';
  const kl: ContentUnit[] = [];
  let q = 0;
  const put = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
    kl.push({ id: `k${q}`, role, rawText, styleName: role, order: q++, hierarchyLevel: 2, language: 'he', ...extra } as ContentUnit);
  for (let pi = 0; pi < 14; pi++) {
    put('main_source', Array.from({ length: 9 }, () => FILLER2).join(', ') + ':');
    const anchor = `k${q - 1}`;
    for (let f = 0; f < 20; f++) put('footnote', `${pi * 20 + f + 1}. ` + Array.from({ length: 3 }, () => FILLER2).join(' '), { footnoteAnchorUnitId: anchor });
  }
  const doc = (() => { quiet(); const d = PaginationEngine.paginateDocument({ title: 'ספר הזכירות', layoutType: 'two_column', units: kl, geometry: base().pageLayout.geometry, designSettings: base() }); console.log = log; return d; })();
  const bodyPages = doc.pages.filter(p => !p.isTitlePage && p.sourceLines.length);
  const emptyLeft = bodyPages.slice(0, -1).filter(p => {
    const ls = [...p.sourceLines, ...(p.column2Lines ?? [])];
    return ls.some(l => (l.xLeft ?? 0) >= mid - 1) && !ls.some(l => (l.xRight ?? cw) <= mid + 1);
  });
  check('a page with notes never leaves its left column empty while text remains', emptyLeft.length === 0, `${emptyLeft.length} of ${bodyPages.length} pages`);
}
// v0.10.90 — paragraphs that START in the left column bring their own
// notes: the left column used to stop after a few lines (the right one was
// already filled down to the old foot). Both columns end level.
{
  const FILLER3 = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך והבן';
  const kl: ContentUnit[] = [];
  let q = 0;
  const put = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
    kl.push({ id: `m${q}`, role, rawText, styleName: role, order: q++, hierarchyLevel: 2, language: 'he', ...extra } as ContentUnit);
  for (let pi = 0; pi < 30; pi++) {
    put('main_source', Array.from({ length: 3 + (pi % 3) }, () => FILLER3).join(', ') + ':');
    const anchor = `m${q - 1}`;
    if (pi % 2) for (let f = 0; f < 3; f++) put('footnote', `${pi * 3 + f + 1}. ` + Array.from({ length: 2 }, () => FILLER3).join(' '), { footnoteAnchorUnitId: anchor });
  }
  quiet();
  const doc = PaginationEngine.paginateDocument({ title: 'ספר הזכירות', layoutType: 'two_column', units: kl, geometry: base().pageLayout.geometry, designSettings: base() });
  console.log = log;
  const body = doc.pages.filter(p => !p.isTitlePage && p.sourceLines.length).slice(0, -1);
  const uneven = body.filter(p => {
    const ls = [...p.sourceLines, ...(p.column2Lines ?? [])].filter(l => (l.xRight ?? 0) - (l.xLeft ?? 0) < cw * 0.6);
    const foot = (side: 'R' | 'L') => Math.max(0, ...ls.filter(l => (side === 'R' ? (l.xLeft ?? 0) >= mid - 1 : (l.xRight ?? cw) <= mid + 1)).map(l => l.yBottom ?? l.yBaseline));
    return Math.abs(foot('R') - foot('L')) > 2 * 17;
  });
  check('both columns end level on pages whose left column brings notes', uneven.length === 0, `${uneven.length} of ${body.length} pages uneven`);
}

// ── items 13/14: Shulchan Aruch — each commentary its own mark; the space between commentaries
{
  const FILL = ['ישתדל אדם לעשות כל מעשיו לשם שמים ולא יאחר את הזמן', 'וטוב לומר קודם כל מצוה הריני מוכן ומזומן לקיים מצות בוראי', 'ואם אינו יכול לעשות כן מכל מקום לא יאחר יותר מזמן התפלה'];
  const txt = (k: number, len: number) => Array.from({ length: len }, (_, j) => FILL[(k + j) % FILL.length]).join(', ') + '.';
  let m = 0;
  const sa: ContentUnit[] = [];
  const put = (file: number, role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
    sa.push({ id: `s${m}`, role, rawText, styleName: role, order: m++, hierarchyLevel: 2, language: 'he', importFileIndex: file, ...extra } as ContentUnit);
  const L = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];
  put(0, 'main_title', 'שולחן ערוך אורח חיים', { hierarchyLevel: 1 });
  for (let si = 0; si < 2; si++) {
    put(0, 'chapter', `סימן ${L[si]}`);
    for (let k = 0; k < 5; k++) put(0, 'main_source', `(${L[k]}) ${txt(k + si, 4)}`);
  }
  const com = (file: number, title: string, role: ContentUnit['role']) => {
    put(file, 'heading', title, { hierarchyLevel: 1 });
    for (let si = 0; si < 2; si++) {
      put(file, 'heading', `סימן ${L[si]}`);
      for (let k = 0; k < 5; k++) put(file, role, `(${L[k]}) ${FILL[k % 3].split(' ').slice(0, 3).join(' ')}. ${txt(k + 1, 3)}`);
    }
  };
  com(1, 'טורי זהב', 'primary_comment');
  com(2, 'מגן אברהם', 'primary_comment');
  let s0 = applyRecipeToSettingsById('shulchan-aruch', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }));
  s0 = { ...s0, pageLayout: { ...s0.pageLayout, seferType: 'halacha' } };
  const runSa = (s: typeof s0) => { quiet(); const d = PaginationEngine.paginateDocument({ title: 'שולחן ערוך', layoutType: 'two_column', units: sa, geometry: s.pageLayout.geometry, designSettings: s }); console.log = log; return d; };
  // the marks printed on the pages (the main text's se'if letters are not in brackets)
  const marks = (d: ReturnType<typeof runSa>) => {
    const c = { paren: 0, square: 0, curly: 0, half: 0 };
    for (const p of d.pages) for (const l of [...p.sourceLines, ...(p.marginLines ?? [])]) {
      if (l.role === 'main_source' || l.role === 'heading' || l.role === 'chapter' || l.role === 'main_title') continue;
      for (const w of l.words) {
        const t = w.text.trim();
        if (/^\([א-ת]{1,3}\)$/.test(t)) c.paren++;
        else if (/^\[[א-ת]{1,3}\]$/.test(t)) c.square++;
        else if (/^\{[א-ת]{1,3}\}$/.test(t)) c.curly++;
        else if (/^[א-ת]{1,3}\)$/.test(t)) c.half++;
      }
    }
    return c;
  };
  const d0 = runSa(s0);
  const m0 = marks(d0);
  check('two commentaries get different marks by themselves: ( ) and [ ]', m0.paren >= 10 && m0.square >= 10, JSON.stringify(m0));
  check('the book lists its commentaries for the settings', (d0.commentaryBands ?? []).length === 2, JSON.stringify(d0.commentaryBands));
  const key = (d0.commentaryBands ?? []).find(b => b.title.includes('מגן'))?.key ?? '';
  const pick = (st: string) => marks(runSa({ ...s0, pageElements: { ...s0.pageElements, commentaryMarkStyles: { [key]: st } } }));
  check('a commentary\'s mark can be chosen: { }', (m => m.curly >= 10 && m.square === 0)(pick('curly')), JSON.stringify(pick('curly')));
  check('… one bracket: א)', (m => m.half >= 10 && m.square === 0)(pick('half')));
  check('… the letter alone', (m => m.square === 0 && m.curly === 0 && m.half === 0 && m.paren >= 10)(pick('plain')));
  // the space between commentaries side by side
  const gapOf = (d: ReturnType<typeof runSa>) => {
    let best = Infinity;
    for (const p of d.pages) {
      // any two lines side by side (a commentary beside the text or beside another commentary)
      const ls = [...p.sourceLines, ...(p.marginLines ?? [])].filter(l => l.role !== 'heading' && l.role !== 'chapter' && l.role !== 'main_title');
      for (const a of ls) for (const b of ls) {
        if (a === b || Math.abs(a.yBaseline - b.yBaseline) > 3) continue;
        const ga = (b.xLeft ?? 0) - (a.xRight ?? 0);
        if (ga > 0 && ga < best) best = ga;
      }
    }
    return best;
  };
  const wide = runSa({ ...s0, pageElements: { ...s0.pageElements, saColumnGapPt: 30 } });
  check('"space between commentaries" opens the gap between them', gapOf(wide) > gapOf(d0) + 10 && gapOf(d0) < 16, `${gapOf(d0).toFixed(1)} → ${gapOf(wide).toFixed(1)}`);
  check('the spaces read and write', readSpec(writeSpec(s0, 'sa.columnGap', 20), 'sa.columnGap') === 20 && readSpec(writeSpec(s0, 'sa.bandGap', 12), 'sa.bandGap') === 12);
}

// ── v0.10.91 — the print PDF of the user's Kedushat Levi was refused:
// (a) Word split "כׇּל" into runs "כ" "ׇ" "ּל" and the last was set as a word
// with no letter; (b) a note was set a page before its mark, or waited for
// the next page with no record of it
{
  const te = new TypesetterEngine(14, undefined as never, base());
  const u = { id: 'kl', role: 'main_source', rawText: 'כׇּל יְמֵי', styleName: 'n', order: 0, hierarchyLevel: 3, language: 'he',
    textRuns: [{ text: 'כ' }, { text: 'ׇ', fontSizePt: 12 }, { text: 'ּל ' }, { text: 'יְמֵי' }] } as unknown as ContentUnit;
  const ws = te.shapeContentUnit(u).filter(w => !w.isSpace).map(w => w.text);
  check('a word Word split into a letter and its marks is one word', JSON.stringify(ws) === JSON.stringify(['כׇּל', 'יְמֵי']), JSON.stringify(ws));

  const FILL = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך והבן';
  const units: ContentUnit[] = [];
  let q = 0, n = 0;
  for (let pi = 0; pi < 16; pi++) {
    const id = `p${q}`;
    const runs: Array<Record<string, unknown>> = [];
    const notes: ContentUnit[] = [];
    // long paragraphs (each runs over a page) with their marks spread
    // through them, the last ones near the end
    for (let k = 0; k < 8; k++) {
      n++;
      const nid = `fn${n}`;
      runs.push({ text: `${FILL} ${FILL} ${FILL} ${FILL} ${FILL} ${FILL} ${FILL}`, footnoteMarker: n, footnoteUnitId: nid });
      runs.push({ text: ' ' });
      notes.push({ id: nid, role: 'footnote', rawText: `${n}. ${FILL}${k % 3 === 0 ? ' ' + FILL + ' ' + FILL : ''}`, styleName: 'fn', order: 0, hierarchyLevel: 4, language: 'he', footnoteAnchorUnitId: id } as ContentUnit);
    }
    units.push({ id, role: 'main_source', rawText: runs.map(r => r.text).join('').trim(), styleName: 'n', order: q++, hierarchyLevel: 3, language: 'he', textRuns: runs } as unknown as ContentUnit);
    for (const x of notes) units.push({ ...x, order: q++ });
  }
  quiet();
  const doc = PaginationEngine.paginateDocument({ title: 't', layoutType: 'two_column', units, geometry: base().pageLayout.geometry, designSettings: base() });
  console.log = log;
  const notePage = new Map<string, number>();
  const markPage = new Map<string, number>();
  doc.pages.forEach((p, i) => {
    for (const l of p.footnoteLines) if (l.unitId && !notePage.has(l.unitId)) notePage.set(l.unitId, i);
    for (const l of [...p.sourceLines, ...(p.column2Lines ?? [])]) for (const w of l.words) if (w.footnoteUnitId && !markPage.has(w.footnoteUnitId)) markPage.set(w.footnoteUnitId, i);
  });
  const early = [...markPage].filter(([id, pg]) => (notePage.get(id) ?? -1) < pg);
  check('no note is set before the page of its mark', early.length === 0, `${early.length} of ${markPage.size}: ${early.slice(0, 3).map(([id, pg]) => `${id} mark p${pg + 1} note p${(notePage.get(id) ?? -1) + 1}`).join(', ')}`);
  let blocked = '';
  try { EngineHardRulesEngine.assertExportAllowed({ bookDoc: doc, links: doc.links }); } catch (e) { blocked = String((e as Error).message).slice(0, 200); }
  check('a note-heavy two-column book passes the print-PDF check', blocked === '', blocked);
}

// ── v0.10.91 — the title page: a typed size is kept on a cover design
// (it was shrunk back to the zone, so changing it did nothing), and bold
// is a choice per field
{
  const tp = JSON.parse(JSON.stringify(DEFAULT_TITLE_PAGE_SETTINGS));
  Object.assign(tp, { enabled: true, coverDesignId: 'sefer-37', customBorderImage: { dataUrl: 'x' } });
  tp.title = { ...tp.title, text: 'ספר הזכירות', fontSizePt: 58.5 };
  tp.author = { ...tp.author, text: 'מקדושת לוי' };
  const row = (s: typeof tp, id = 'title') => layoutTitlePageFields(s, 't', 963, 680).find(r => r.fieldId === id)!;
  const sizes = [40, 50, 72].map(z => row({ ...tp, title: { ...tp.title, fontSizePt: z, sizeSetByUser: true } }).fontSizePt);
  check('a title size typed on a cover design is the size set', JSON.stringify(sizes) === '[40,50,72]', JSON.stringify(sizes));
  check('bold can be turned off on the title and on for the author',
    row({ ...tp, title: { ...tp.title, bold: false } }).isBold === false && row({ ...tp, author: { ...tp.author, bold: true } }, 'author').isBold === true);
  // the index: page labels the AI writes as "עמוד ט", "ט׳" or 9
  const labels = new Set(['א', 'ט', 'יב']);
  const got = ['עמוד ט', 'ט׳', '9', '[[יב]]', 'כ'].map(x => matchLabel(x, labels) ?? '-').join(',');
  check('index page labels the AI writes differently are matched', got === 'ט,ט,ט,יב,-', got);
  const entries = parseIndexReply('{"entries":[{"term":"זכירת שבת","pages":["עמוד א","12"]}]}', labels);
  check('an AI index entry is kept when its pages are written as "עמוד א" / 12', entries.length === 1 && entries[0].pages.join(',') === 'א,יב', JSON.stringify(entries));
}

// ── v0.10.92 — the user's print PDF stopped: 'The font "Times New Roman"
// has no embeddable font file'. A font with no file is read from the
// computer's font folder before export; one found nowhere prints in the
// closest bundled face and is reported, never stopping the export.
{
  PdfNativeTextEngine.resetSubstitutedFonts();
  let got = '';
  try { got = PdfNativeTextEngine.resolveEmbeddedFontFamily('Times New Roman'); } catch (e) { got = 'THREW ' + String((e as Error).message).slice(0, 60); }
  const rashi = PdfNativeTextEngine.resolveEmbeddedFontFamily('Some Rashi Script');
  check('a font with no file does not stop the PDF export', got === 'Frank Ruhl Libre' && rashi === 'Noto Rashi Hebrew', `${got} / ${rashi}`);
  check('the fonts printed in another face are reported', PdfNativeTextEngine.substitutedFonts.get('Times New Roman') === 'Frank Ruhl Libre');
  check('a bundled font is embedded as itself', PdfNativeTextEngine.canEmbedFamily('David Libre') && !PdfNativeTextEngine.canEmbedFamily('Times New Roman'));
  PdfNativeTextEngine.resetSubstitutedFonts();
}

// ── v0.10.93 — the user's PDF: Hebrew in a Latin display font printed as
// boxes; the table of contents of a book whose section titles are plain
// centred paragraphs was empty, and its dotted lines overlapped the titles
{
  const fake = new Uint8Array(64);
  check('a font with no cmap is not called Latin-only', PdfNativeTextEngine.fontHasCodePoint(fake, 0x5d0) !== false);
  const units: ContentUnit[] = [];
  let q = 0;
  const FILL = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך והבן היטב';
  units.push({ id: 'open', role: 'main_source', rawText: 'ספר הזיכרונות', styleName: 'n', order: q++, hierarchyLevel: 3 } as ContentUnit);
  for (const name of ['זכירת שבת', 'זכירת המן', 'זכירת עמלק']) {
    units.push({ id: `t${q}`, role: 'main_source', rawText: name, styleName: 'n', order: q++, hierarchyLevel: 3 } as ContentUnit);
    for (let k = 0; k < 6; k++) units.push({ id: `p${q}`, role: 'main_source', rawText: `${FILL} ${FILL} ${FILL}`, styleName: 'n', order: q++, hierarchyLevel: 3 } as ContentUnit);
  }
  let ds = base();
  for (const u of units) if (u.rawText.length < 20) ds = DesignSettingsEngine.setLocalUnitOverride(ds, u.id, { paragraph: { alignment: 'center', lastLineAlignment: 'center' } as never }, 'ai');
  quiet();
  const doc = PaginationEngine.paginateDocument({ title: 't', layoutType: 'two_column', units, geometry: base().pageLayout.geometry, designSettings: ds });
  const tocDs = { ...ds, bookToc: { enabled: true, position: 'start' as const, columns: 1 as const, maxLevel: 2 } };
  const entries = bookTocEntries(doc.pages, tocDs, 't', units);
  const tocPages = buildBookTocPages(entries, { title: 't', designSettings: tocDs, layoutType: 'two_column', blankPage: () => ({ ...doc.pages[0], sourceLines: [], footnoteLines: [], column2Lines: [] }), firstSideIndex: 0 });
  console.log = log;
  check('centred one-line section titles are the contents (the opening line is not)', entries.map(e => e.title).join('|') === 'זכירת שבת|זכירת המן|זכירת עמלק', entries.map(e => e.title).join('|'));
  let blocked = '';
  try { EngineHardRulesEngine.assertExportAllowed({ bookDoc: { ...doc, pages: [...tocPages, ...doc.pages] }, links: doc.links }); } catch (e) { blocked = String((e as Error).message).slice(0, 160); }
  check('a contents page with dotted lines passes the print-PDF check', tocPages.length === 1 && blocked === '', blocked);
}

// ── item 1: the text frame edited in place (one editor for the frame's
// paragraphs; the book changes in one step)
{
  const mk = (id: string, text: string, role: ContentUnit['role'] = 'main_source'): ContentUnit =>
    ({ id, role, rawText: text, styleName: role, order: 0, hierarchyLevel: 3, language: 'he' } as ContentUnit);
  const book = [mk('a', 'אחד שתים שלש ארבע'), mk('b', 'חמש שש שבע'), mk('c', 'שמונה תשע עשר אחת עשרה')];
  // the frame: all of a, b, and the first two words of c (c goes on in the next column)
  const frame = [
    { unitId: 'a', start: 0, end: 4, text: 'אחד שתים שלש ארבע' },
    { unitId: 'b', start: 0, end: 3, text: 'חמש שש שבע' },
    { unitId: 'c', start: 0, end: 2, text: 'שמונה תשע' },
  ];
  const txt = (us: ContentUnit[]) => us.map(u => u.rawText);
  const words2 = (t: string) => t.trim().split(/\s+/);
  const same = applyFrameEdit(book, [], frame, frame.map(f => ({ unitId: f.unitId, text: f.text })));
  check('a frame closed with no change changes nothing', !same.changed && same.units === book);
  // Enter in a (the browser copies a's mark onto the new block)
  const split = applyFrameEdit(book, [], frame, [
    { unitId: 'a', text: 'אחד שתים' }, { unitId: 'a', text: 'שלש ארבע' }, { unitId: 'b', text: 'חמש שש שבע' }, { unitId: 'c', text: 'שמונה תשע' },
  ]);
  check('Enter in the frame splits that paragraph', JSON.stringify(txt(split.units)) === JSON.stringify(['אחד שתים', 'שלש ארבע', 'חמש שש שבע', 'שמונה תשע עשר אחת עשרה']), txt(split.units).join(' | '));
  // Backspace at b's start: b's block is gone, its text joined into a
  const joined = applyFrameEdit(book, [], frame, [{ unitId: 'a', text: 'אחד שתים שלש ארבע חמש שש שבע' }, { unitId: 'c', text: 'שמונה תשע' }]);
  check('joining two paragraphs in the frame makes one', JSON.stringify(txt(joined.units)) === JSON.stringify(['אחד שתים שלש ארבע חמש שש שבע', 'שמונה תשע עשר אחת עשרה']), txt(joined.units).join(' | '));
  // edits in two paragraphs at once, one of them partly on the page
  const two = applyFrameEdit(book, [], frame, [{ unitId: 'a', text: 'אחד שתים שלש ארבע' }, { unitId: 'b', text: 'חמש מתוקן שבע' }, { unitId: 'c', text: 'שמונה חדש' }]);
  check('several paragraphs edited at once, in one step', JSON.stringify(txt(two.units)) === JSON.stringify(['אחד שתים שלש ארבע', 'חמש מתוקן שבע', 'שמונה חדש עשר אחת עשרה']), txt(two.units).join(' | '));
  // a selection over the end of a and all of b deleted
  const del = applyFrameEdit(book, [], frame, [{ unitId: 'a', text: 'אחד שתים' }, { unitId: 'c', text: 'שמונה תשע' }]);
  check('deleting over paragraphs removes the paragraph that was emptied', JSON.stringify(txt(del.units)) === JSON.stringify(['אחד שתים', 'שמונה תשע עשר אחת עשרה']), txt(del.units).join(' | '));
  // c's words in the next column are kept when its part here is deleted
  const delC = applyFrameEdit(book, [], frame, [{ unitId: 'a', text: 'אחד שתים שלש ארבע' }, { unitId: 'b', text: 'חמש שש שבע' }]);
  check("a paragraph's words in the next column stay when its part here goes", JSON.stringify(txt(delC.units)) === JSON.stringify(['אחד שתים שלש ארבע', 'חמש שש שבע', 'עשר אחת עשרה']), txt(delC.units).join(' | '));
  // text typed above the first paragraph goes to the first
  const typedAbove = applyFrameEdit(book, [], frame, [{ unitId: null, text: 'פתיחה' }, ...frame.map(f => ({ unitId: f.unitId, text: f.text }))]);
  check('a new paragraph above the first becomes a paragraph of the book', txt(typedAbove.units)[0] === 'פתיחה' && txt(typedAbove.units)[1] === 'אחד שתים שלש ארבע', txt(typedAbove.units).join(' | '));
  check('paragraph order numbers stay in sequence', split.units.every((u, i) => u.order === i));
  // Backspace at c's start: c joins b WHOLE — also its words in the next column
  const join = applyFrameEdit(book, [], frame, [
    { unitId: 'a', text: 'אחד שתים שלש ארבע' }, { unitId: 'b', text: 'חמש שש שבע שמונה תשע', joined: ['c'] },
  ]);
  {
    // as the Word import stores them: each note right after its paragraph,
    // pointing at its word by index
    const n0 = { ...mk('n0', '1. הערה על שש', 'footnote'), footnoteAnchorUnitId: 'b', footnoteAnchorWordIndex: 1 } as ContentUnit;
    const n1 = { ...mk('n1', '2. הערה על תשע', 'footnote'), footnoteAnchorUnitId: 'c', footnoteAnchorWordIndex: 1 } as ContentUnit;
    const withNotes = [book[0], book[1], n0, book[2], n1].map((u, i) => ({ ...u, order: i }));
    const j2 = applyFrameEdit(withNotes, [], frame, [
      { unitId: 'a', text: 'אחד שתים שלש ארבע' }, { unitId: 'b', text: 'חמש שש שבע שמונה תשע', joined: ['c'] },
    ]);
    const nb = j2.units.find(u => u.id === 'n1');
    const mb = j2.units.find(u => u.id === 'b');
    check("the joined paragraph's notes go with the paragraph that took it, at the same word",
      nb?.footnoteAnchorUnitId === 'b' && mb !== undefined && words2(mb.rawText)[nb.footnoteAnchorWordIndex ?? -1] === 'תשע' && !j2.units.some(u => u.id === 'c'),
      `${nb?.footnoteAnchorUnitId} @${nb?.footnoteAnchorWordIndex} in "${mb?.rawText}"`);
  }
  check('Backspace joins the whole paragraph, with its words in the next column', JSON.stringify(txt(join.units)) === JSON.stringify(['אחד שתים שלש ארבע', 'חמש שש שבע שמונה תשע עשר אחת עשרה']), txt(join.units).join(' | '));
}

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
