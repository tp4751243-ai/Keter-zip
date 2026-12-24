/**
 * v0.10.94 — the user's notes on 0.10.92 (sixteen items). The engine parts:
 *
 *   - run-on (רציפה) and two-column notes in the two-column sefer;
 *   - a two-column table of contents ends level;
 *   - Otzaria / Sefaria short segments joined into paragraphs;
 *   - the mefarshim's levels from the file names (Taz → second, Gra → small);
 *   - new styles: made, put on paragraphs, changed for all, removed;
 *   - text formatted by hand in Word found and offered as a style;
 *   - the Shulchan Aruch knee under the end of Be'er HaGolah.
 *
 *   npx tsx scripts/training/v94-notes-test.ts
 */
import * as path from 'node:path';
import * as fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT_DIR = path.resolve('public/fonts');
for (const f of fs.readdirSync(FONT_DIR)) if (/\.(ttf|otf)$/i.test(f)) GlobalFonts.registerFromPath(path.join(FONT_DIR, f));
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };

import type { ContentUnit, PageTypesetResult } from '../../src/types/typesetter';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { EngineHardRulesEngine } from '../../src/engine/engine-hard-rules';
import { buildBookTocPages } from '../../src/engine/book-toc-pages';
import { joinShortSegments } from '../../src/engine/online-library';
import { levelFromFileName } from '../../src/components/DocxImportHub';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import {
  acceptManualFormatting,
  assignCustomStyle,
  clearCustomStyle,
  createCustomStyle,
  customStyleOfUnit,
  deleteCustomStyle,
  detectManualFormatting,
  updateCustomStyle,
} from '../../src/engine/custom-styles';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const quiet = <T,>(f: () => T): T => {
  const l = console.log;
  const w = console.warn;
  console.log = () => {};
  console.warn = () => {};
  try { return f(); } finally { console.log = l; console.warn = w; }
};

const FILL = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך והבן';

// ── 1. run-on and two-column notes in the two-column sefer
{
  const units: ContentUnit[] = [];
  let q = 0;
  let n = 0;
  for (let pi = 0; pi < 10; pi++) {
    const id = `p${pi}`;
    const runs: Array<Record<string, unknown>> = [];
    const notes: ContentUnit[] = [];
    for (let k = 0; k < 6; k++) {
      n++;
      runs.push({ text: `${FILL} ${FILL} ${FILL}`, footnoteMarker: n, footnoteUnitId: `fn${n}` }, { text: ' ' });
      notes.push({ id: `fn${n}`, role: 'footnote', rawText: `${n}. ע"פ דפוס ראשון.`, styleName: 'fn', order: 0, hierarchyLevel: 4, language: 'he', footnoteAnchorUnitId: id } as ContentUnit);
    }
    units.push({ id, role: 'main_source', rawText: runs.map(r => r.text).join('').trim(), styleName: 'Normal', order: q++, hierarchyLevel: 3, language: 'he', textRuns: runs } as unknown as ContentUnit);
    for (const x of notes) units.push({ ...x, order: q++ });
  }
  const base = DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' });
  const run = (mode: string) => {
    const ds = { ...base, bookSpec: { ...(base.bookSpec ?? {}), 'notes.layout': mode } };
    const doc = quiet(() => PaginationEngine.paginateDocument({ title: 't', layoutType: 'two_column', units, geometry: base.pageLayout.geometry, designSettings: ds } as any));
    let blocked = '';
    try { EngineHardRulesEngine.assertExportAllowed({ bookDoc: doc as any, links: (doc as any).links }); } catch (e) { blocked = String((e as Error).message).slice(0, 120); }
    const fnLines = doc.pages.reduce((a, p) => a + (p.footnoteLines?.length ?? 0), 0);
    const placed = new Set<string>();
    for (const p of doc.pages) for (const l of p.footnoteLines ?? []) { if (l.unitId) placed.add(l.unitId); for (const x of l.alsoNoteIds ?? []) placed.add(x); }
    const xs = new Set(doc.pages.flatMap(p => (p.footnoteLines ?? []).map(l => Math.round(l.xLeft ?? 0))));
    return { pages: doc.pages.length, fnLines, blocked, placed: placed.size, xs: xs.size };
  };
  const col = run('עמודה');
  const ro = run('פסקה רציפה');
  const two = run('2');
  check('run-on notes: the notes run on in a paragraph (fewer lines than one note a line)', ro.fnLines < col.fnLines * 0.6, `${ro.fnLines} vs ${col.fnLines}`);
  check('run-on notes: every note is printed', ro.placed === 60, `${ro.placed}/60`);
  check('run-on notes: the book passes the export check', !ro.blocked, ro.blocked);
  check('two-column notes: set in two columns', two.xs >= 2, `${two.xs} column starts`);
  check('two-column notes: every note is printed and the export check passes', two.placed === 60 && !two.blocked, `${two.placed} ${two.blocked}`);
}

// ── 2. a two-column table of contents ends level
{
  const ds0 = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
  const entries = Array.from({ length: 27 }, (_, i) => ({ id: 'e' + i, title: 'פרק ' + (i + 1), level: 1, pageNumber: i * 5 + 1, folioLabel: String(i * 5 + 1) })) as any;
  const g = ds0.layout.geometry;
  const mid = (g.pageWidth - g.marginInside - g.marginOutside) / 2;
  const cols = (balance: boolean) => {
    const ds = { ...ds0, bookToc: { enabled: true, columns: 2 as const, balance } };
    const blank = () => ({ geometry: g, sourceLines: [], footnoteLines: [], column2Lines: [], rashiLines: [], tosafotLines: [] }) as any;
    const pages = buildBookTocPages(entries, { title: 't', designSettings: ds, layoutType: 'single_column', blankPage: blank, firstSideIndex: 0 } as any) as PageTypesetResult[];
    const last = pages[pages.length - 1];
    const xs = last.sourceLines.filter(l => /פרק/.test(l.words.map(w => w.text).join('')));
    const right = xs.filter(l => (l.xRight ?? 0) > mid).length;
    return [right, xs.length - right];
  };
  const [r, l] = cols(true);
  check('a two-column table of contents ends level', Math.abs(r - l) <= 1, `${r}/${l}`);
}

// ── 3. short Otzaria / Sefaria segments are joined into paragraphs
{
  const lines = ['<h2>פרק א</h2>', ...Array.from({ length: 30 }, (_, i) => `שלש מילים ${i}:`)];
  const out = joinShortSegments(lines);
  check('short segments (three words each) become one paragraph', out.length === 2 && out[1].split(' ').length >= 80, `${out.length} lines`);
  const long = Array.from({ length: 10 }, () => FILL + ' ' + FILL);
  check('real paragraphs stay as they are', joinShortSegments(long).length === 10);
}

// ── 4. the mefarshim's levels from the file names
check('Taz is the second commentary', levelFromFileName('טורי זהב.docx').role === 'secondary_comment');
check('Magen Avraham is the main commentary', levelFromFileName('מגן אברהם.docx').role === 'primary_comment');
check("Be'er HaGolah is the small one", levelFromFileName('באר הגולה.docx').role === 'tertiary_comment');

// ── 5. new styles
{
  const ds0 = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
  const made = createCustomStyle(ds0, { name: 'שורת פתיחה', kind: 'paragraph', basedOn: 'main_source', character: { fontSizePt: 19, isBold: true }, paragraph: { alignment: 'center' } as any });
  let ds = assignCustomStyle(made.settings, made.style.id, ['u1', 'u2']);
  const st = (d: typeof ds, id: string) => DesignSettingsEngine.resolveRoleAndUnitStyle(d, 'main_source', id);
  check('a new style changes the paragraphs that carry it', st(ds, 'u1').character.fontSizePt === 19 && st(ds, 'u1').character.fontWeight >= 700 && st(ds, 'u1').paragraph.alignment === 'center');
  check('paragraphs without it are untouched', st(ds, 'u3').character.fontSizePt !== 19);
  check('the paragraph knows its style', customStyleOfUnit(ds, 'u2')?.name === 'שורת פתיחה');
  ds = updateCustomStyle(ds, made.style.id, { character: { fontSizePt: 22 } });
  check('changing the style changes every paragraph with it', st(ds, 'u1').character.fontSizePt === 22 && st(ds, 'u2').character.fontSizePt === 22);
  ds = clearCustomStyle(ds, ['u2']);
  check('a paragraph can go back to the book style', st(ds, 'u2').character.fontSizePt !== 22 && st(ds, 'u1').character.fontSizePt === 22);
  ds = deleteCustomStyle(ds, made.style.id);
  check('deleting the style removes it from its paragraphs', st(ds, 'u1').character.fontSizePt !== 22 && !(ds.customStyles ?? []).length);
}

// ── 6. text formatted by hand in Word
{
  const mk = (id: string, text: string, wd?: ContentUnit['wordDirect'], bold = false): ContentUnit =>
    ({ id, role: 'main_source', rawText: text, styleName: 'Normal', order: 0, hierarchyLevel: 3, textRuns: [{ text, isBold: bold }], wordDirect: wd } as ContentUnit);
  const units = [
    mk('t1', 'זכירת שבת', { align: 'center' }),
    mk('b1', FILL + ' ' + FILL, { align: 'both' }),
    mk('t2', 'זכירת עמלק', { align: 'center' }),
    mk('b2', FILL + ' ' + FILL + ' ' + FILL, { align: 'both' }),
    mk('t3', 'זכירת מרים', { align: 'center' }),
    mk('b3', FILL + ' ' + FILL, { align: 'both' }),
  ];
  const groups = detectManualFormatting(units);
  const g = groups[0];
  check('centred short lines made by hand are found as one look', groups.length === 1 && g.unitIds.join() === 't1,t2,t3', groups.map(x => x.labelHe + ':' + x.unitIds.join()).join(' | '));
  check('they are offered as headings', !!g?.looksLikeHeading);
  if (g) {
    const r = acceptManualFormatting(DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' }), units, g, 'כותרת זכירה', true);
    check('saying yes makes a style for all of them and makes them headings', r.units.filter(u => u.role === 'heading').length === 3 && customStyleOfUnit(r.settings, 't2')?.name === 'כותרת זכירה');
  }
  const styled = units.map(u => ({ ...u, styleName: 'Heading 1' }));
  check('paragraphs with a Word style are not asked about', detectManualFormatting(styled).length === 0);
}

// ── 7. the Shulchan Aruch knee: the Mechaber widens under the end of Be'er HaGolah
{
  let n = 0;
  const units: ContentUnit[] = [];
  const add = (file: number, role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
    units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: 2, language: 'he', importFileIndex: file, ...extra } as ContentUnit);
  add(0, 'main_title', 'שולחן ערוך אורח חיים', { hierarchyLevel: 1 });
  add(0, 'chapter', 'סימן א', { hierarchyLevel: 2 });
  for (let k = 0; k < 8; k++) add(0, 'main_source', `(${'אבגדהוזח'[k]}) ${FILL} ${FILL} ${FILL} ${FILL}`);
  const file = (f: number, title: string, role: ContentUnit['role'], count: number, len: number) => {
    add(f, 'heading', title, { hierarchyLevel: 1 });
    add(f, 'heading', 'סימן א', { hierarchyLevel: 2 });
    for (let k = 0; k < count; k++) add(f, role, `(${'אבגדהוזח'[k % 8]}) ` + FILL.split(' ').slice(0, len).join(' '));
  };
  file(1, 'באר הגולה', 'tertiary_comment', 2, 6);
  file(2, 'מגן אברהם', 'primary_comment', 3, 12);
  const ds0 = DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' });
  const ds = { ...applyRecipeToSettingsById('shulchan-aruch', ds0), layoutType: 'rav_text' } as typeof ds0;
  const settings = { ...ds, pageLayout: { ...ds.pageLayout, seferType: 'halacha' } } as typeof ds0;
  const doc = quiet(() => PaginationEngine.paginateDocument({ title: 'שולחן ערוך', layoutType: 'rav_text', units, geometry: settings.pageLayout.geometry, designSettings: settings } as any));
  const body = doc.pages.filter(p => p.halachaPage);
  const widths = new Set(body.flatMap(p => (p.sourceLines ?? []).filter(l => l.role === 'main_source').map(l => Math.round((l.xRight ?? 0) - (l.xLeft ?? 0)))));
  check("the Mechaber widens under the end of Be'er HaGolah (a knee)", widths.size >= 2, [...widths].join('/'));
  const p0 = body[0];
  const margTitle = p0?.marginLines?.find(l => l.words.map(w => w.text).join('').includes('באר'));
  const firstMain = p0?.sourceLines?.find(l => l.role === 'main_source');
  check("Be'er HaGolah's title stands on the Mechaber's first baseline (or the siman title's)", !!margTitle && !!firstMain && (Math.abs((margTitle.yBaseline ?? 0) - (firstMain.yBaseline ?? 0)) < 1.5 || (margTitle.yBaseline ?? 0) < (firstMain.yBaseline ?? 0)), `${margTitle?.yBaseline?.toFixed(1)} / ${firstMain?.yBaseline?.toFixed(1)}`);
}

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
