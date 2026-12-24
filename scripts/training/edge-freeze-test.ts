/**
 * v0.10.94 — the user's note on 0.10.92: "it froze again; fix it and make
 * sure it never happens, with edge tests". Every page engine is run on the
 * hard cases (an empty book, a word longer than the line, a paragraph of
 * thousands of words, a note taller than the page, a page with almost no
 * room, a huge letter size, commentaries without a main text, a Shulchan
 * Aruch with only Be'er HaGolah). Each case runs in its own process with a
 * time limit: a case that does not finish in time is a freeze and fails.
 *
 *   npx tsx scripts/training/edge-freeze-test.ts
 */
import * as path from 'node:path';
import * as fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import type { BookLayoutType, ContentUnit } from '../../src/types/typesetter';

const LAYOUTS: BookLayoutType[] = ['single_column', 'two_column', 'rav_text', 'source_top_commentary_bottom', 'mikraot_gedolot', 'yiddish_sefer', 'custom_layout'];
const CASES = ['empty', 'heading-only', 'giant-word', 'huge-paragraph', 'giant-note', 'tiny-page', 'huge-font', 'commentary-only', 'many-short', 'halacha-margin-only', 'halacha-no-main'] as const;
type Case = (typeof CASES)[number];
const LIMIT_MS = 45_000;

const FILL = 'ונראה לפרש על פי מה שכתוב בספרי קודש כי כל העולמות מקבלים שפע מהבורא יתברך';
const words = (n: number) => Array.from({ length: n }, (_, i) => FILL.split(' ')[i % 14]).join(' ');

function book(c: Case): { units: ContentUnit[]; halacha: boolean; geo?: Record<string, number>; font?: number } {
  let n = 0;
  const units: ContentUnit[] = [];
  const add = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
    units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: 3, language: 'he', ...extra } as ContentUnit);
  switch (c) {
    case 'empty':
      break;
    case 'heading-only':
      add('heading', 'פרק ראשון', { hierarchyLevel: 1 });
      break;
    case 'giant-word':
      add('main_source', 'א'.repeat(3000) + ' ' + words(20));
      add('primary_comment', 'ב'.repeat(2000));
      break;
    case 'huge-paragraph':
      add('main_source', words(6000));
      add('primary_comment', words(3000));
      break;
    case 'giant-note': {
      add('main_source', words(80), { textRuns: [{ text: words(80), footnoteMarker: 1, footnoteUnitId: 'fnA' }] } as Partial<ContentUnit>);
      units.push({ id: 'fnA', role: 'footnote', rawText: '1. ' + words(5000), styleName: 'fn', order: n++, hierarchyLevel: 4, language: 'he', footnoteAnchorUnitId: 'u0' } as ContentUnit);
      add('main_source', words(200));
      break;
    }
    case 'tiny-page':
      add('heading', 'כותרת ארוכה מאוד שאינה נכנסת בשורה אחת בעמוד הקטן הזה', { hierarchyLevel: 1 });
      add('main_source', words(400));
      add('primary_comment', words(300));
      return { units, halacha: false, geo: { pageWidth: 90, pageHeight: 120, marginTop: 30, marginBottom: 30, marginInside: 25, marginOutside: 25 } };
    case 'huge-font':
      add('main_source', words(300));
      add('primary_comment', words(200));
      return { units, halacha: false, font: 96 };
    case 'commentary-only':
      add('primary_comment', words(900));
      add('secondary_comment', words(700));
      break;
    case 'many-short':
      for (let i = 0; i < 1500; i++) add(i % 50 === 0 ? 'heading' : 'main_source', i % 50 === 0 ? `פרק ${i / 50 + 1}` : words(3));
      break;
    case 'halacha-margin-only':
    case 'halacha-no-main': {
      add('main_title', 'שולחן ערוך אורח חיים', { hierarchyLevel: 1 });
      if (c === 'halacha-margin-only') {
        add('chapter', 'סימן א', { hierarchyLevel: 2 });
        add('main_source', '(א) ' + words(30), { importFileIndex: 0 } as Partial<ContentUnit>);
      }
      add('heading', 'באר הגולה', { hierarchyLevel: 1, importFileIndex: 1 } as Partial<ContentUnit>);
      add('heading', 'סימן א', { hierarchyLevel: 2, importFileIndex: 1 } as Partial<ContentUnit>);
      for (let k = 0; k < 400; k++) add('side_note', `(${k + 1}) ` + words(12), { importFileIndex: 1 } as Partial<ContentUnit>);
      if (c === 'halacha-no-main') {
        add('heading', 'מגן אברהם', { hierarchyLevel: 1, importFileIndex: 2 } as Partial<ContentUnit>);
        add('heading', 'סימן א', { hierarchyLevel: 2, importFileIndex: 2 } as Partial<ContentUnit>);
        for (let k = 0; k < 50; k++) add('primary_comment', `(${k + 1}) ` + words(60), { importFileIndex: 2 } as Partial<ContentUnit>);
      }
      return { units, halacha: true };
    }
  }
  return { units, halacha: false };
}

async function runOne(layout: BookLayoutType, c: Case) {
  const FONT_DIR = path.resolve('public/fonts');
  for (const f of fs.readdirSync(FONT_DIR)) if (/\.(ttf|otf)$/i.test(f)) GlobalFonts.registerFromPath(path.join(FONT_DIR, f));
  (globalThis as any).document = { createElement: () => { const cv = createCanvas(1, 1) as any; cv.setAttribute = () => {}; cv.style = {}; return cv; } };
  console.log = () => {};
  console.warn = () => {};
  const { DesignSettingsEngine } = await import('../../src/engine/design-settings-engine');
  const { PaginationEngine } = await import('../../src/engine/pagination-engine');
  const { applyRecipeToSettingsById } = await import('../../src/engine/auto-layout');
  const b = book(c);
  let ds = DesignSettingsEngine.createDefaultSettings({ layoutType: layout });
  if (b.halacha) ds = { ...applyRecipeToSettingsById('shulchan-aruch', ds), layoutType: layout } as typeof ds;
  if (b.halacha) ds = { ...ds, pageLayout: { ...ds.pageLayout, seferType: 'halacha' } } as typeof ds;
  const geometry = { ...ds.pageLayout.geometry, ...(b.geo ?? {}) };
  const t0 = Date.now();
  const doc = PaginationEngine.paginateDocument({ title: 'בדיקה', layoutType: layout, units: b.units, geometry, designSettings: ds, ...(b.font ? { sourceFontSize: b.font, commentaryFontSize: b.font } : {}) } as any);
  process.stdout.write(JSON.stringify({ pages: doc.pages.length, ms: Date.now() - t0 }) + '\n');
}

const [, , layoutArg, caseArg] = process.argv;
if (layoutArg && caseArg) {
  runOne(layoutArg as BookLayoutType, caseArg as Case).then(
    () => process.exit(0),
    e => { process.stdout.write(JSON.stringify({ error: String(e?.message ?? e).slice(0, 200) }) + '\n'); process.exit(2); },
  );
} else {
  const self = fileURLToPath(import.meta.url);
  let fails = 0;
  let worst = 0;
  for (const layout of LAYOUTS) {
    for (const c of CASES) {
      if ((c === 'halacha-margin-only' || c === 'halacha-no-main') && layout !== 'two_column' && layout !== 'rav_text') continue;
      const t0 = Date.now();
      const r = spawnSync(process.execPath, [...process.execArgv, self, layout, c], { encoding: 'utf8', timeout: LIMIT_MS, stdio: ['ignore', 'pipe', 'pipe'] });
      const ms = Date.now() - t0;
      worst = Math.max(worst, ms);
      const line = (r.stdout ?? '').trim().split('\n').pop() ?? '';
      let res: { pages?: number; ms?: number; error?: string } = {};
      try { res = JSON.parse(line); } catch { /* no output */ }
      const timedOut = r.error && (r.error as NodeJS.ErrnoException).code === 'ETIMEDOUT' || r.signal === 'SIGTERM';
      // a page with no room for one word may refuse with a clear message (the
      // program shows it); it must never hang or fail silently
      const refused = !!res.error && /Refusing to skip/.test(res.error) && c === 'tiny-page';
      const ok = !timedOut && ((r.status === 0 && typeof res.pages === 'number') || refused);
      if (!ok) fails++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${layout} / ${c} — ${timedOut ? `FROZE (over ${LIMIT_MS / 1000}s)` : res.error ? `error: ${res.error}` : `${res.pages} pages, ${res.ms} ms`}${!ok && r.stderr ? ' ' + r.stderr.slice(-300) : ''}`);
    }
  }
  console.log(`slowest case ${worst} ms`);
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
