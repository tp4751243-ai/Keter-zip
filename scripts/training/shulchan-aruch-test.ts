/**
 * v0.10.67 — the Shulchan Aruch page, trained on the user's reference
 * pages (a modern Mishnah Berurah page and a classic Orach Chaim folio,
 * 2026-12-18). Before this a Shulchan Aruch book was plain two-column
 * prose.
 *
 *   npx tsx scripts/training/shulchan-aruch-test.ts
 *
 * The test text is written here (no user file is committed). With an
 * output folder it also writes page PNGs for a visual check:
 *   npx tsx scripts/training/shulchan-aruch-test.ts /tmp/sa
 */
import * as path from 'node:path';
import * as fs from 'node:fs';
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
import { applyRecipeToSettingsById } from '../../src/engine/auto-layout';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { halachaBandKind, isShulchanAruchBook, looksLikeShulchanAruch, simanOfHeading } from '../../src/engine/shulchan-aruch';
import { hebrewNumeralBare } from '../../src/engine/hebrew-numerals';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

// ── unit checks
check('"סימן קטו" names siman 115', simanOfHeading('סימן קטו') === 115);
check('"הלכות שבת" names no siman', simanOfHeading('הלכות שבת') === null);
check('באר הגולה is the margin column', halachaBandKind('באר הגולה') === 'margin');
check('שערי תשובה and באר היטב share a row', halachaBandKind('שערי תשובה') === 'pair' && halachaBandKind('באר היטב') === 'pair');
check('משנה ברורה is a full band', halachaBandKind('משנה ברורה') === 'major');
check('שער הציון is the foot band', halachaBandKind('שער הציון') === 'footer');

// ── the book: the main file, then one file per commentary
const FILL = [
  'ישתדל אדם לעשות כל מעשיו לשם שמים ולא יאחר את הזמן',
  'וטוב לומר קודם כל מצוה הריני מוכן ומזומן לקיים מצות בוראי',
  'ואם אינו יכול לעשות כן מכל מקום לא יאחר יותר מזמן התפלה',
  'ויש אומרים שאין לחוש לזה אלא במקום שנהגו להחמיר',
  'ומנהג העולם כדברי המקילים ואין למחות בידם',
];
const text = (k: number, len: number) => Array.from({ length: len }, (_, j) => FILL[(k + j) % FILL.length]).join(', ') + '.';
let n = 0;
const units: ContentUnit[] = [];
const add = (file: number, role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
  units.push({ id: `u${n}`, role, rawText, styleName: role, order: n++, hierarchyLevel: 2, language: 'he', importFileIndex: file, ...extra } as ContentUnit);

const SIMANIM = 4;
const SEIFIM = [5, 3, 7, 4];
add(0, 'main_title', 'שולחן ערוך אורח חיים', { hierarchyLevel: 1 });
for (let s = 0; s < SIMANIM; s++) {
  add(0, 'chapter', `סימן ${hebrewNumeralBare(s + 1)}`, { hierarchyLevel: 2 });
  add(0, 'heading', `דין השכמת הבוקר ובו ${hebrewNumeralBare(SEIFIM[s])} סעיפים`, { hierarchyLevel: 3 });
  for (let k = 0; k < SEIFIM[s]; k++) add(0, 'main_source', `(${hebrewNumeralBare(k + 1)}) ${text(k + s, 4 + (k % 3))}`);
}
const commentary = (file: number, title: string, perSiman: number, len: number, role: ContentUnit['role'] = 'primary_comment') => {
  add(file, 'heading', title, { hierarchyLevel: 1 });
  for (let s = 0; s < SIMANIM; s++) {
    add(file, 'heading', `סימן ${hebrewNumeralBare(s + 1)}`, { hierarchyLevel: 2 });
    for (let k = 0; k < perSiman; k++) add(file, role, `(${hebrewNumeralBare(k + 1)}) ${FILL[(k + s) % 5].split(' ').slice(0, 3).join(' ')}. ${text(k + s + 1, len)}`);
  }
};
commentary(1, 'באר הגולה', 4, 1, 'side_note');
commentary(2, 'שערי תשובה', 3, 2, 'secondary_comment');
commentary(3, 'באר היטב', 4, 2, 'secondary_comment');
commentary(4, 'משנה ברורה', 8, 4, 'primary_comment');
commentary(5, 'שער הציון', 6, 1, 'footnote');

check('the book is recognised as a Shulchan Aruch', looksLikeShulchanAruch(units));

let settings = applyRecipeToSettingsById('shulchan-aruch', DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' }));
check('the Shulchan Aruch recipe sets the halacha sefer type', settings.pageLayout?.seferType === 'halacha', String(settings.pageLayout?.seferType));
settings = { ...settings, pageLayout: { ...settings.pageLayout, seferType: 'halacha' } };
const doc = PaginationEngine.paginateDocument({ title: 'שולחן ערוך', layoutType: 'two_column', units, geometry: settings.pageLayout.geometry, designSettings: settings });
const pages = doc.pages as PageTypesetResult[];
check('pages are laid out by the halacha page engine', pages.length > 0 && pages.every(p => p.halachaPage === true || p.isTitlePage), `${pages.length} pages`);

const g = settings.pageLayout.geometry;
const contentW = g.pageWidth - g.marginInside - g.marginOutside;
const contentH = g.pageHeight - g.marginTop - g.marginBottom;
const allLines = (p: PageTypesetResult): TypesetLine[] => [...(p.sourceLines ?? []), ...(p.marginLines ?? [])];
const textOf = (l: TypesetLine) => l.words.filter(w => !w.isSpace && w.text.trim()).map(w => w.text.trim()).join(' ');
const body = pages.filter(p => p.halachaPage);

// every se'if printed once, in order
const mainUnitIds = units.filter(u => u.role === 'main_source').map(u => u.id);
const printed: string[] = [];
for (const p of body) for (const l of p.sourceLines ?? []) if (l.unitId && printed[printed.length - 1] !== l.unitId) printed.push(l.unitId);
check('every se\'if prints, in order, once', JSON.stringify(printed) === JSON.stringify(mainUnitIds), `${printed.length}/${mainUnitIds.length}`);

// nothing outside the text block, nothing overlapping
let outside = 0;
let overlaps = 0;
for (const p of body) {
  const ls = allLines(p);
  for (const l of ls) if (l.xLeft < -0.5 || l.xRight > contentW + 0.5 || l.yTop < -0.5 || l.yBottom > contentH + 2) outside++;
  for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
    const a = ls[i];
    const b = ls[j];
    const xo = Math.min(a.xRight, b.xRight) - Math.max(a.xLeft, b.xLeft);
    const yo = Math.min(a.yBottom, b.yBottom) - Math.max(a.yTop, b.yTop);
    if (xo > 1 && yo > 1.5) { overlaps++; if (overlaps <= 3) console.log('   overlap:', textOf(a).slice(0, 30), '|', textOf(b).slice(0, 30), a.yTop, b.yTop); }
  }
}
check('no line leaves the text block', outside === 0, `${outside}`);
check('no two lines overlap', overlaps === 0, `${overlaps}`);

// siman titles centred, with the topic line
const titleLines = body.flatMap(p => (p.marginLines ?? []).filter(l => /^סימן/.test(textOf(l))));
check('each siman opens with its title', titleLines.length >= SIMANIM, `${titleLines.length}`);
check('the siman title is centred (over the page at the top, over the main column lower down)', titleLines.every(l => l.alignment === 'center'));
check('running head names the siman', body.every(p => /^סימן /.test(p.runningChapter ?? '')), body.map(p => p.runningChapter).join(','));

// main text full width minus the margin column, margin on the outer side
const p0 = body[0];
const mainLine = (p0.sourceLines ?? [])[0];
const mainW = mainLine.xRight - mainLine.xLeft;
check('Mechaber text runs nearly full width (beside the Be\'er HaGolah column)', mainW > contentW * 0.78 && mainW < contentW * 0.9, `${(mainW / contentW * 100).toFixed(0)}%`);
const margTitle = (p0.marginLines ?? []).find(l => textOf(l) === 'באר הגולה');
check('Be\'er HaGolah is titled, on the outer side of a recto (left)', !!margTitle && margTitle.xLeft === 0, margTitle ? `${margTitle.xLeft}-${margTitle.xRight}` : 'none');
const p1 = body[1];
const margTitle1 = p1 && (p1.marginLines ?? []).find(l => textOf(l) === 'באר הגולה');
check('… and on the right of a verso', !p1 || !margTitle1 || Math.abs(margTitle1.xRight - contentW) < 0.5);

// pairs side by side, majors below them, foot band last
const titleY = (p: PageTypesetResult, t: string) => (p.marginLines ?? []).find(l => textOf(l) === t);
const st = titleY(p0, 'שערי תשובה');
const bh = titleY(p0, 'באר היטב');
check('שערי תשובה and באר היטב sit side by side on one row', !!st && !!bh && Math.abs(st.yTop - bh.yTop) < 0.5 && st.xLeft > bh.xLeft, st && bh ? `${st.yTop} / ${bh.yTop}` : 'missing');
const mb = titleY(p0, 'משנה ברורה');
const sz = titleY(p0, 'שער הציון');
check('משנה ברורה comes below the small commentaries', !!mb && !!st && mb.yTop > st.yTop);
check('שער הציון is the last band', !!sz && !!mb && sz.yTop > mb.yTop);
const lastMain = Math.max(...(p0.sourceLines ?? []).map(l => l.yBottom));
check('commentaries start below the main text', !!st && st.yTop >= lastMain - 0.5);
const mbLines = (p0.marginLines ?? []).filter(l => l.fontFamily === 'Noto Rashi Hebrew' && l.yTop > (mb?.yTop ?? 0) && l.yTop < (sz?.yTop ?? 1e9));
const mbCols = new Set(mbLines.map(l => Math.round(l.xLeft)));
check('משנה ברורה runs in two columns', mbCols.size === 2, [...mbCols].join(','));

// sizes: main > commentary > pair > foot
const size = (l?: TypesetLine) => l?.fontSizePt ?? 0;
const mbBody = mbLines[0];
const pairBody = (p0.marginLines ?? []).find(l => st && l.yTop > st.yTop && l.xLeft > contentW / 2 && l !== st && l.fontSizePt! < 12);
check('type sizes step down: Mechaber > Mishnah Berurah > small commentaries', size(mainLine) > size(mbBody) && size(mbBody) > size(pairBody), `${size(mainLine)} / ${size(mbBody)} / ${size(pairBody)}`);

// every commentary line printed (none lost)
const commentWords = (title: string) => units.filter(u => u.importFileIndex === [1, 2, 3, 4, 5].find(f => units.find(x => x.importFileIndex === f)?.rawText === title) && u.role !== 'heading').length;
void commentWords;
const commentUnits = units.filter(u => (u.importFileIndex ?? 0) > 0 && u.role !== 'heading');
const seen = new Set<string>();
for (const p of body) for (const l of p.marginLines ?? []) for (const w of l.words) if (w.unitId) seen.add(w.unitId);
const lost = commentUnits.filter(u => !seen.has(u.id));
check('no comment is lost', lost.length === 0, `${lost.length} lost of ${commentUnits.length}`);

// a plain halacha book (no commentary) stays two-column prose
const plain = units.filter(u => (u.importFileIndex ?? 0) === 0);
check('a halacha book without commentaries is not a Shulchan Aruch page', !looksLikeShulchanAruch(plain));

// ── optional PNGs
const out = process.argv[2];
if (out) {
  fs.mkdirSync(out, { recursive: true });
  body.slice(0, 3).forEach((p, i) => {
    const sc = 2;
    const c = createCanvas(g.pageWidth * sc, g.pageHeight * sc);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(sc, sc);
    const ox = i % 2 === 0 ? g.marginInside : g.marginOutside;
    ctx.translate(ox, g.marginTop);
    ctx.fillStyle = '#111';
    ctx.font = `10px "Frank Ruhl Libre"`;
    if (p.runningChapter) ctx.fillText(p.runningChapter, contentW / 2 - 20, -14);
    for (const l of allLines(p)) {
      ctx.font = `${(l.fontWeight ?? 400) >= 700 ? 'bold ' : ''}${l.fontSizePt}px "${l.fontFamily ?? 'Frank Ruhl Libre'}"`;
      ctx.direction = 'rtl' as CanvasDirection;
      const t = textOf(l);
      if (l.alignment === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(t, (l.xLeft + l.xRight) / 2, l.yBaseline);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(t, l.xRight, l.yBaseline, l.xRight - l.xLeft);
      }
    }
    fs.writeFileSync(path.join(out, `sa-${i + 1}.png`), c.toBuffer('image/png'));
  });
  console.log('wrote', out);
}

// ── v0.10.79 — the CLASSIC page (the user's Orach Chaim with Taz, Magen
// Avraham, Be'er HaGolah and the Gra, saved as a Gemara book): the
// Mechaber in the middle, Taz and Magen Avraham beside it and then under
// it, Be'er HaGolah on the outer edge, the Gra across the foot
{
  let m = 0;
  const cu: ContentUnit[] = [];
  const put = (file: number, role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) => {
    const u = { id: `c${m}`, role, rawText, styleName: role, order: m++, hierarchyLevel: 2, language: 'he', importFileIndex: file, ...extra } as ContentUnit;
    cu.push(u);
    return u;
  };
  const CS = 6;
  const CSEIF = [9, 4, 6, 5, 8, 3];
  put(0, 'heading', 'שולחן ערוך, אורח חיים', { hierarchyLevel: 1 });
  put(0, 'main_source', 'רבנו יוסף קארו');
  const seifIds: string[][] = [];
  for (let s = 0; s < CS; s++) {
    put(0, 'siman', `סימן ${hebrewNumeralBare(s + 1)}`);
    put(0, 'main_source', s === 3 ? 'כוונת הברכות. ובו סעיף אחד:' : `דין הלכה ${hebrewNumeralBare(s + 1)}. ובו ${hebrewNumeralBare(CSEIF[s])} סעיפים:`);
    seifIds.push([]);
    for (let k = 0; k < CSEIF[s]; k++) {
      // the last se'if of siman ב came in tagged as a comment
      const role: ContentUnit['role'] = s === 1 && k === CSEIF[s] - 1 ? 'primary_comment' : 'main_source';
      const extra = s === 0 && k === 6 ? ' והמדקדק בשמירת הגבולין יזהר' : '';
      seifIds[s].push(put(0, role, `(${hebrewNumeralBare(k + 1)}) ${text(k + s, 3 + (k % 4))}${extra}.`).id);
    }
  }
  const lastSeif = seifIds[CS - 1][CSEIF[CS - 1] - 1];
  const comm = (file: number, title: string, role: ContentUnit['role'], per: number, len: number) => {
    put(file, 'heading', title, { hierarchyLevel: 1 });
    for (let s = 0; s < CS; s++) {
      put(file, 'siman', `סימן ${hebrewNumeralBare(s + 1)}`);
      for (let k = 0; k < per; k++) put(file, role, `(${hebrewNumeralBare(k + 1)}) ${FILL[(k + s) % 5].split(' ').slice(0, 2).join(' ')}. ${text(k + s + 2, len)}`);
    }
  };
  comm(1, 'מגן אברהם', 'primary_comment', 5, 3);
  comm(2, 'ביאור הגר״א', 'secondary_comment', 4, 2);
  // Be'er HaGolah notes linked (by an import slip) to the book's last se'if
  put(3, 'heading', 'באר הגולה', { hierarchyLevel: 1 });
  const bhIds: Array<{ id: string; siman: number }> = [];
  for (let s = 0; s < CS; s++) {
    put(3, 'siman', `סימן ${hebrewNumeralBare(s + 1)}`);
    for (let k = 0; k < 3; k++) bhIds.push({ id: put(3, 'tertiary_comment', `(${hebrewNumeralBare(k + 1)}) טור ורמב"ם פ"ג`, { linkedSourceId: lastSeif }).id, siman: s });
  }
  put(4, 'heading', 'טורי זהב', { hierarchyLevel: 1 });
  let tazLate = '';
  for (let s = 0; s < CS; s++) {
    put(4, 'siman', `סימן ${hebrewNumeralBare(s + 1)}`);
    for (let k = 0; k < 3; k++) put(4, 'tertiary_comment', `(${hebrewNumeralBare(k + 1)}) ${FILL[(k + s + 1) % 5].split(' ').slice(0, 2).join(' ')}. ${text(k + s, 3)}`);
    if (s === 0) tazLate = put(4, 'tertiary_comment', '(ד) והמדקדק בשמירת הגבולין. כלומר שיזהר בכל דבר.').id;
  }

  check('a Shulchan Aruch saved as a Gemara book is recognised', isShulchanAruchBook(cu, 'talmud'));
  const gemara = [{ ...cu[0], rawText: 'מסכת ברכות' }, ...cu.slice(1).map(u => (u.role === 'siman' && u.importFileIndex === 0 ? { ...u, role: 'heading' as const, rawText: u.rawText.replace('סימן', 'דף') } : u))];
  check('… but a Gemara is not', !isShulchanAruchBook(gemara, 'talmud'));

  let cs = DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' });
  cs = { ...cs, pageLayout: { ...cs.pageLayout, seferType: 'talmud' } };
  const t0 = Date.now();
  const cdoc = PaginationEngine.paginateDocument({ title: 'שולחן ערוך', layoutType: 'rav_text', units: cu, geometry: cs.pageLayout.geometry, designSettings: cs });
  const cp = (cdoc.pages as PageTypesetResult[]).filter(p => p.halachaPage);
  check('the Gemara-saved Shulchan Aruch lays out on the halacha engine, quickly', cp.length > 0 && cp.length === cdoc.pages.length && Date.now() - t0 < 20000, `${cp.length} pages, ${Date.now() - t0} ms`);
  check('no Gemara opening frame or daf folio on its pages', cp.every(p => !p.openingWordBox) && cp.map(p => (p as { folioDisplay?: string }).folioDisplay).join(',').startsWith('א,ב'), cp.map(p => (p as { folioDisplay?: string }).folioDisplay).join(','));
  const cg = cs.pageLayout.geometry;
  const cW = cg.pageWidth - cg.marginInside - cg.marginOutside;
  const cH = cg.pageHeight - cg.marginTop - cg.marginBottom;
  const titled = (p: PageTypesetResult, t: string) => allLines(p).find(l => l.role === 'heading' && textOf(l) === t);
  const p1 = cp[0];
  const taz = titled(p1, 'טורי זהב');
  const ma = titled(p1, 'מגן אברהם');
  const bh = titled(p1, 'באר הגולה');
  const mainLines = (p1.sourceLines ?? []).filter(l => l.role === 'main_source');
  const mainL = Math.min(...mainLines.map(l => l.xLeft));
  const mainR = Math.max(...mainLines.map(l => l.xRight));
  check('Taz on the right of the Mechaber, Magen Avraham on the left, titled on one row', !!taz && !!ma && taz.xLeft >= mainR - 0.5 && ma.xRight <= mainL + 0.5 && Math.abs(taz.yTop - ma.yTop) < 0.5, taz && ma ? `${taz.xLeft}/${mainR} ${ma.xRight}/${mainL}` : 'missing');
  check('Be\'er HaGolah on the outer edge of the first (recto) page', !!bh && bh.xLeft === 0 && (!ma || bh.xRight < ma.xLeft));
  const topic = cu.find(u => u.rawText.startsWith('כוונת הברכות'))!;
  check('a siman\'s topic line ("ובו סעיף אחד") is its subtitle, not a se\'if', cp.every(p => !(p.sourceLines ?? []).some(l => l.role === 'main_source' && l.unitId === topic.id)) && cp.some(p => allLines(p).some(l => textOf(l).startsWith('כוונת הברכות'))));
  check('the book title and byline open page 1, not as se\'ifim', mainLines.every(l => !textOf(l).includes('קארו')) && allLines(p1).some(l => textOf(l).includes('קארו')));
  const gra = allLines(p1).find(l => l.role === 'heading' && textOf(l).includes('הגר'));
  // v0.10.81 — the Gra spans the main block only (as wide as the Taz,
  // Mechaber and Magen Avraham above it), never under Be'er HaGolah
  const graBody = allLines(p1).filter(l => l.role !== 'heading' && l.yTop > (gra?.yTop ?? Infinity));
  check('the Gra runs across the foot of the main block, not under Be\'er HaGolah', !!gra && !!bh && !!ma && !!taz && gra.yTop > Math.max(...mainLines.map(l => l.yBottom)) && graBody.length > 0 && graBody.every(l => l.xLeft >= bh.xRight - 0.5) && Math.min(...graBody.map(l => l.xLeft)) <= ma.xLeft + 2 && Math.max(...graBody.map(l => l.xRight)) >= taz.xRight - 2, gra && bh ? `${Math.min(...graBody.map(l => l.xLeft))}..${Math.max(...graBody.map(l => l.xRight))} margin ..${bh.xRight}` : 'missing');
  // every se'if once, in order — the one tagged as a comment too
  const want = seifIds.flat();
  const got: string[] = [];
  for (const p of cp) for (const l of p.sourceLines ?? []) if (l.role === 'main_source' && l.unitId && want.includes(l.unitId) && got[got.length - 1] !== l.unitId) got.push(l.unitId);
  check('every se\'if prints once, in order (one tagged as a comment too)', JSON.stringify(got) === JSON.stringify(want), `${got.length}/${want.length}`);
  let bad = 0;
  for (const p of cp) {
    const ls = allLines(p);
    for (const l of ls) if (l.xLeft < -0.5 || l.xRight > cW + 0.5 || l.yTop < -0.5 || l.yBottom > cH + 2) bad++;
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const xo = Math.min(ls[i].xRight, ls[j].xRight) - Math.max(ls[i].xLeft, ls[j].xLeft);
      const yo = Math.min(ls[i].yBottom, ls[j].yBottom) - Math.max(ls[i].yTop, ls[j].yTop);
      if (xo > 1 && yo > 1.5) bad++;
    }
  }
  check('classic pages: nothing overlaps or leaves the text block', bad === 0, `${bad}`);
  const pageOf = (id: string) => cp.findIndex(p => allLines(p).some(l => l.unitId === id || l.words.some(w => w.unitId === id)));
  const commentIds = cu.filter(u => u.importFileIndex !== 0 && u.role !== 'heading' && u.role !== 'siman').map(u => u.id);
  const lostC = commentIds.filter(id => pageOf(id) < 0);
  check('classic pages: no comment is lost', lostC.length === 0, `${lostC.length} ${lostC.slice(0, 3).map(id => cu.find(u => u.id === id)?.rawText.slice(0, 20)).join(' | ')}`);
  const seifPage = (s: number, k: number) => pageOf(seifIds[s][k]);
  check('a comment goes with the se\'if its opening words quote', pageOf(tazLate) >= seifPage(0, 6) - 0 && pageOf(tazLate) <= seifPage(0, 6) + 1, `${pageOf(tazLate)} vs ${seifPage(0, 6)}`);
  const strayBh = bhIds.filter(b => pageOf(b.id) > seifPage(b.siman, CSEIF[b.siman] - 1) + 1);
  check('a link into another siman does not drag a note to the end of the book', strayBh.length === 0, `${strayBh.length} stray`);
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAIL`);
process.exit(fails === 0 ? 0 : 1);
