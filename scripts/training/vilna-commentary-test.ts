/**
 * v0.10.51 — Vilna Rashi / Tosafot and the Gemara's section markers,
 * from the user's Bava Kamma report (built here from the public-domain
 * Sefaria Berakhot corpus, never from the user's file):
 *
 *   - Rashi and Tosafot run on: no blank line between dibburim, even
 *     when a dibbur is set in larger square letters;
 *   - the divrei hamatchil are bold and NOT underlined;
 *   - גמ׳ in the Gemara is always bold (a book setting can turn it off);
 *   - a leading מתני׳ (even with nikud) never goes into the opening box:
 *     the next word does.
 *
 *   npx tsx scripts/training/vilna-commentary-test.ts
 */
import * as fs from 'node:fs';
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

import type { ContentRole, ContentUnit, TextRun, TypesetLine } from '../../src/types/typesetter';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { linkByDafHeadings } from '../../src/engine/chumash-linker';
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { hebrewNumeralBare } from '../../src/engine/hebrew-numerals';
import { extractOpeningWord } from '../../src/engine/vilna-opening-frame';
import { isSectionMarkerWord } from '../../src/engine/typesetter-core';

type Amud = { daf: number; amud: 'a' | 'b'; gemara: string[]; rashi: string[]; tosafot: string[] };
const corpus = JSON.parse(fs.readFileSync('training/vilna/berakhot/corpus.json', 'utf8')) as { amudim: Amud[] };
const strip = (t: string) => t.replace(/<[^>]+>/g, '').trim();

let fails = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) fails++;
};

const units: ContentUnit[] = [];
let order = 0;
const add = (file: number, role: ContentRole, text: string, textRuns?: TextRun[]) =>
  units.push({ id: `u${order}`, role, rawText: text, textRuns, styleName: role, order: order++, hierarchyLevel: 0, importFileIndex: file } as ContentUnit);
const dibburRuns = (t: string): TextRun[] | undefined => {
  const m = / [-–] /.exec(t);
  const i = m ? m.index : -1;
  if (i <= 0 || i > 60) return undefined;
  return [{ text: t.slice(0, i), isBold: true, isDibbur: true }, { text: t.slice(i), isBold: false, isDibbur: false }];
};
const amudim = corpus.amudim.slice(0, 3);
const files: Array<[number, string, ContentRole, keyof Amud]> = [
  [0, 'ברכות', 'main_source', 'gemara'],
  [1, 'רש"י על ברכות', 'primary_comment', 'rashi'],
  [2, 'תוספות על ברכות', 'secondary_comment', 'tosafot'],
];
let gemaraSeg = 0;
for (const [file, title, role, key] of files) {
  add(file, 'chapter', title);
  add(file, 'heading', title);
  for (const a of amudim) {
    add(file, 'heading', `דף ${hebrewNumeralBare(a.daf)}${a.amud === 'a' ? '.' : ':'}`);
    for (const raw of (a[key] as unknown[]).flat(3) as string[]) {
      if (typeof raw !== 'string' || !strip(raw)) continue;
      const t = strip(raw);
      if (role === 'main_source') {
        gemaraSeg++;
        // as Word gives it: the book opens "מַתְנִי׳ <word> …", and a later
        // section opens with a גְּמָ׳ run marked as a dibbur
        if (gemaraSeg === 1) add(file, role, `מַתְנִי׳ ${t}`, [{ text: 'מַתְנִי׳ ' }, { text: t }]);
        else if (gemaraSeg === 4) add(file, role, `גְּמָ׳ ${t}`, [{ text: 'גְּמָ׳', isBold: true, isDibbur: true }, { text: ` ${t}` }]);
        else if (gemaraSeg === 2 || gemaraSeg === 3) {
          // modern punctuation as a Word file has it
          const w = t.split(' ');
          const p = `״${w[0]}״ – ב״${w[1]} ${w.slice(2, -1).join(' ')} ר״ה ${w[w.length - 1]}${gemaraSeg === 2 ? '?!' : '!'}`;
          add(file, role, p);
        } else add(file, role, t);
      } else add(file, role, t, dibburRuns(t));
    }
  }
}

// the opening box
check(isSectionMarkerWord('גְּמָ׳') && isSectionMarkerWord("מתני'") && !isSectionMarkerWord('גמרא'), 'גמ׳ / מתני׳ are recognised with or without nikud');
const ex = extractOpeningWord(units.filter(u => u.importFileIndex === 0 && u.role === 'main_source'), 1);
check(!!ex && !/מתני/.test(ex.text.replace(/[֑-ׇ]/g, '')) && ex.text.length > 0, `a leading מַתְנִי׳ never goes into the opening box — box: "${ex?.text}"`);

const links = linkByDafHeadings(units)?.links ?? [];
const run = (settings = applyRecipeToSettingsById('vilna-shas', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }))) => {
  const log = console.log;
  console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('Diagnostic:')) return; log(...a); };
  try {
    return PaginationEngine.paginateDocument({ title: 'ברכות', layoutType: 'rav_text', units, links, geometry: settings.pageLayout.geometry, designSettings: settings });
  } finally { console.log = log; }
};
const settings = applyRecipeToSettingsById('vilna-shas', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }));
// the user's book sets its divrei hamatchil in larger square letters
settings.roleStyles.dibbur_hamatchil = {
  ...(settings.roleStyles.dibbur_hamatchil ?? DesignSettingsEngine.resolveStyle(settings, { role: 'dibbur_hamatchil' })),
  character: { ...DesignSettingsEngine.resolveStyle(settings, { role: 'dibbur_hamatchil' }).character, fontFamily: 'Frank Ruhl Libre', fontSizePt: 10.5 },
} as any;
const doc = run(settings);
const body = doc.pages.filter(p => !(p as any).isTitlePage);

let gaps = 0, lines = 0, underlined = 0, dibburWords = 0, boldDibbur = 0;
for (const p of body) for (const ls of [p.rashiLines, p.tosafotLines] as TypesetLine[][]) {
  for (let i = 1; i < ls.length; i++) {
    lines++;
    if (ls[i].zoneType === ls[i - 1].zoneType && ls[i].yBaseline - ls[i - 1].yBaseline > 1.5 * ls[i].height) gaps++;
  }
  for (const l of ls) for (const w of l.words) {
    if (w.isSpace) continue;
    if (w.isUnderline || l.isUnderline) underlined++;
    if (w.isDibbur) { dibburWords++; if (w.isBold) boldDibbur++; }
  }
}
check(lines > 100 && gaps === 0, `Rashi / Tosafot run on with no blank line between dibburim (${gaps} gaps in ${lines} lines)`);
check(dibburWords > 20 && boldDibbur === dibburWords, `the divrei hamatchil are bold (${boldDibbur}/${dibburWords})`);
check(underlined === 0, `… and not underlined (${underlined})`);
const canvas = fs.readFileSync('src/components/PageCanvas.tsx', 'utf8');
check(!/word\.isDibbur\s*\n?\s*\?\s*'[^']*underline/.test(canvas), 'the editor does not draw an underline under a dibbur');

const gemWord = (d: typeof doc) => d.pages.flatMap(p => p.sourceLines).flatMap(l => l.words.map(w => ({ w, l }))).find(({ w }) => w.text === 'גְּמָ׳');
const g = gemWord(doc);
check(!!g && !!g.w.isBold && !g.w.isDibbur && (g.w.fontSizePt ?? 0) > (g.l.fontSizePt ?? 99) && g.w.fontFamily === g.l.fontFamily,
  `גמ׳ in the Gemara is bold, in the Gemara's font, a little larger (${g?.w.fontSizePt} vs ${g?.l.fontSizePt})`);
const off = applyRecipeToSettingsById('vilna-shas', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }));
off.ravText = { ...(off.ravText as any), sectionMarkersBold: false };
const g2 = gemWord(run(off));
check(!!g2 && !g2.w.isBold, '… unless the book turns that off');
const box = (doc.pages[0] as any).openingWordBox?.text ?? '';
check(box.length > 0 && !/מתני/.test(box.replace(/[֑-ׇ]/g, '')), `the page's opening box holds the word after מתני׳ ("${box}")`);

// v0.10.52 — no modern punctuation in the Gemara (unless allowed)
const gemaraText = (d: typeof doc) => d.pages.flatMap(p => p.sourceLines).filter(l => l.role === 'main_source').flatMap(l => l.words.filter(w => !w.isSpace).map(w => w.text));
const wordsIn = gemaraText(doc);
const modern = wordsIn.filter(w => /[?!–—]|^-$|^[״"“”]|[״"“”]$|[״"](?:[\u0591-\u05C7]*[\u05D0-\u05EA]){2}/.test(w));
const sourceHas = units.some(u => u.role === 'main_source' && /[?!–—״"]/.test(u.rawText));
check(sourceHas && wordsIn.length > 200 && modern.length === 0, `the Gemara is set without quotes, ? ! or dashes (${modern.length} left: ${modern.slice(0, 5).join(' ')})`);
check(wordsIn.some(w => /\S״\S|\S"\S/.test(w)) || !units.some(u => u.role === 'main_source' && /[א-ת]["״][א-ת]/.test(u.rawText)), '… while abbreviations keep their gershayim (ר״ה)');
const allow = applyRecipeToSettingsById('vilna-shas', DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' }));
allow.ravText = { ...(allow.ravText as any), allowModernPunctuation: true };
check(gemaraText(run(allow)).some(w => /[?!–—״"]/.test(w)), '… and the setting keeps them');
const comWords = (d: typeof doc) => d.pages.flatMap(p => [...p.rashiLines, ...p.tosafotLines]).flatMap(l => l.words.filter(w => !w.isSpace).map(w => w.text));
const withDash = comWords(doc).filter(w => /[–—]|^-|-$/.test(w));
check(units.some(u => /comment/.test(u.role) && / [-–] /.test(u.rawText)) && withDash.length === 0, `Rashi / Tosafot lose their dashes, the one after the dibbur too (${withDash.length} left)`);
check(comWords(run(allow)).some(w => /[–-]/.test(w)), '… and the same setting keeps them');

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
