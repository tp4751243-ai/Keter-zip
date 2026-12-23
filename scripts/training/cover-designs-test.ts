/**
 * v0.10.88 — the cover designs (the user's two cover collections): every
 * design is shipped, every zone is on the page, and the title-page text is
 * laid out inside the design's own zones.
 *
 *   npx tsx scripts/training/cover-designs-test.ts
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import { PdfExporter } from '../../src/engine/pdf-exporter';
import { PdfNativeTextEngine } from '../../src/engine/pdf-native-text-engine';
import { join } from 'node:path';
import { COVER_DESIGNS, COVER_DESIGN_GROUPS, applyCoverDesign, coverZoneRect, getCoverDesign } from '../../src/engine/cover-designs';
import { layoutTitlePageFields } from '../../src/engine/title-page-borders';
import { titlePageSettingsToCoverData } from '../../src/engine/toc-engine';
import { DEFAULT_TITLE_PAGE_SETTINGS, type TitlePageSettings } from '../../src/types/design-settings';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

const ROOT = process.cwd();
const count = (g: string) => COVER_DESIGNS.filter(d => d.g === g).length;
check('142 designs: 37 sefer covers, 79 covers, 7 gemara gates, 19 frames', COVER_DESIGNS.length === 142 && count('sefer') === 37 && count('cover') === 79 && count('gemara') === 7 && count('frame') === 19, `${COVER_DESIGNS.length}`);
check('every group has a name', COVER_DESIGN_GROUPS.every(g => g.he && g.en && count(g.id) > 0));
check('ids are unique', new Set(COVER_DESIGNS.map(d => d.id)).size === COVER_DESIGNS.length);

let missing = 0;
let tooBig = 0;
let badZone = 0;
for (const d of COVER_DESIGNS) {
  const img = join(ROOT, 'src', 'assets', 'covers', `${d.id}.jpg`);
  const thumb = join(ROOT, 'public', 'covers', 'thumbs', `${d.id}.jpg`);
  if (!existsSync(img) || !existsSync(thumb)) missing++;
  // stored with the book as a data URL: must stay under the 1 MB limit
  else if (statSync(img).size * 1.37 > 1_000_000) tooBig++;
  for (const z of [d.main, d.top, d.bottom]) {
    if (!z) continue;
    const [x, y, w, h] = z;
    if (!(x >= 0 && y >= 0 && w > 0.03 && h > 0.02 && x + w <= 1.001 && y + h <= 1.001)) badZone++;
  }
}
check('every design has its artwork and thumbnail', missing === 0, `${missing} missing`);
check('every artwork fits in the project file', tooBig === 0, `${tooBig} too big`);
check('every zone lies on the page', badZone === 0, `${badZone} bad`);

const W = 481.9; // 17 × 24 cm
const H = 680.3;
const base = (): TitlePageSettings => {
  const tp = JSON.parse(JSON.stringify(DEFAULT_TITLE_PAGE_SETTINGS)) as TitlePageSettings;
  tp.title.text = 'ספר הזכירות מקדושת לוי';
  tp.subtitle.text = 'דברי תורה על סדר הפרשיות';
  tp.author.text = 'מאת רבי לוי יצחק מברדיטשוב';
  tp.publisher.text = 'הוצאת ספרים';
  tp.year.text = 'תשפ״ז';
  tp.title.xOffsetPt = 40;
  return tp;
};
const fake = 'data:image/jpeg;base64,AAAA';

// Every design: the text lands inside the design's zones.
let outside = 0;
let titleNotInTop = 0;
let footNotInBottom = 0;
for (const d of COVER_DESIGNS) {
  const tp = applyCoverDesign(base(), d.id, fake);
  const rows = layoutTitlePageFields(tp, 'x', H, W);
  const zones = [d.main, d.top, d.bottom].filter(Boolean).map(z => coverZoneRect(z!, W, H));
  for (const r of rows) {
    const inside = zones.some(z => r.yBaselinePt - r.fontSizePt * 0.75 >= z.y - 1 && r.yBaselinePt <= z.y + z.h + 1 && (r.leftPt ?? 0) >= z.x - 0.5 && (r.rightPt ?? W) <= z.x + z.w + 0.5);
    if (!inside) outside++;
  }
  if (d.top) {
    const top = coverZoneRect(d.top, W, H);
    const t = rows.find(r => r.fieldId === 'title')!;
    if (!(t.yBaselinePt > top.y && t.yBaselinePt <= top.y + top.h + 1)) titleNotInTop++;
  }
  if (d.bottom) {
    const b = coverZoneRect(d.bottom, W, H);
    const p = rows.find(r => r.fieldId === 'publisher')!;
    if (!(p.yBaselinePt > b.y && p.yBaselinePt <= b.y + b.h + 1)) footNotInBottom++;
  }
}
check('every design: each line sits inside one of its zones', outside === 0, `${outside} lines outside`);
check('designs with a top plaque: the title is in it', titleNotInTop === 0, `${titleNotInTop} wrong`);
check('designs with a bottom plaque: the publisher is in it', footNotInBottom === 0, `${footNotInBottom} wrong`);

// Applying a design
const tp2 = applyCoverDesign({ ...base(), templateId: 'classic_centered' } as TitlePageSettings, 'sefer-02', fake);
check('applying: the title page is on, with the artwork and the design id', tp2.enabled && tp2.coverDesignId === 'sefer-02' && tp2.customBorderImage?.dataUrl === fake);
check('applying: the artwork fills the page (no inset)', tp2.border.insetMm === 0 && tp2.border.paddingMm === 0 && tp2.border.scalePct === 100);
check('applying: the old template is cleared', !(tp2 as unknown as Record<string, unknown>).templateId);
check('applying: the text is kept, old drags reset', tp2.title.text === base().title.text && tp2.title.xOffsetPt === 0);

// Dark zone → light text
const dark = COVER_DESIGNS.find(d => d.main[4] === 1)!;
const darkRows = layoutTitlePageFields(applyCoverDesign(base(), dark.id, fake), 'x', H, W);
check(`a dark zone prints light text (${dark.id})`, darkRows.filter(r => r.fieldId === 'title' || r.fieldId === 'author').every(r => r.colorHex === '#F6F2E8'));

// A long title shrinks to the zone width
const narrow = getCoverDesign('cover-02')!;
const longTp = applyCoverDesign(base(), narrow.id, fake);
longTp.title.text = 'ספר הזכירות מקדושת לוי על התורה והמועדים';
const longRows = layoutTitlePageFields(longTp, 'x', H, W);
const zw = coverZoneRect(narrow.main, W, H).w;
const lt = longRows.find(r => r.fieldId === 'title')!;
const ltLines = lt.text.split('\n');
check('a long title breaks into lines before it shrinks much', ltLines.length >= 2 && lt.fontSizePt >= 14 && ltLines.every(l => l.length * lt.fontSizePt * 0.56 <= zw + 0.5), `${ltLines.length} lines at ${lt.fontSizePt}pt in ${zw.toFixed(0)}pt`);
check('the broken lines keep every word', ltLines.join(' ') === longTp.title.text);

// A drag still moves the line
const dragged = applyCoverDesign(base(), 'cover-02', fake);
const r0 = layoutTitlePageFields(dragged, 'x', H, W).find(r => r.fieldId === 'author')!;
dragged.author.yOffsetPt = 20;
const r1 = layoutTitlePageFields(dragged, 'x', H, W).find(r => r.fieldId === 'author')!;
check('a dragged line still moves by its offset', Math.abs(r1.yBaselinePt - r0.yBaselinePt - 20) < 0.01);

// Without the artwork the old stacked layout applies
const noImg = { ...applyCoverDesign(base(), 'cover-02', fake), customBorderImage: null };
const plain = layoutTitlePageFields(noImg, 'x', H, W);
check('without the artwork: the plain stacked layout', plain.every(r => r.leftPt === undefined));

// The export form carries the design
const cover = titlePageSettingsToCoverData(applyCoverDesign(base(), 'sefer-02', fake), 'x', H);
check('the PDF cover data carries the design id', cover.coverDesignId === 'sefer-02' && cover.customBorderImageDataUrl === fake);

// The PDF: the artwork fills the page and the text is drawn on it
{
  const url = 'data:image/jpeg;base64,' + readFileSync(join(ROOT, 'src', 'assets', 'covers', 'sefer-02.jpg')).toString('base64');
  const c = PdfExporter.asInteriorTitlePage(titlePageSettingsToCoverData(applyCoverDesign(base(), 'sefer-02', url), 'x', H));
  const doc = new jsPDF({ unit: 'pt', format: [W, H], compress: false });
  await PdfNativeTextEngine.registerFontsOnDoc(doc);
  const geometry = { pageWidth: W, pageHeight: H, marginTop: 50, marginBottom: 50, marginInside: 50, marginOutside: 40, isVerso: false };
  let err = '';
  try {
    PdfExporter.renderCoverPageToPdf(doc, c, geometry as never, { bleedPt: 0 });
  } catch (e) {
    err = String(e);
  }
  const raw = doc.output();
  const img = /\/Subtype \/Image[\s\S]*?\/Width (\d+)[\s\S]*?\/Height (\d+)/.exec(raw);
  const cm = /([\d.]+) 0 0 ([\d.]+) (-?[\d.]+) (-?[\d.]+) cm\s*\/I\d+ Do/.exec(raw);
  check('PDF: the cover renders without an error', !err, err.slice(0, 120));
  check('PDF: the artwork is embedded', !!img, img ? `${img[1]}×${img[2]}` : 'no image');
  check('PDF: the artwork covers the whole page', !!cm && Math.abs(Number(cm[1]) - W) < 1 && Math.abs(Number(cm[2]) - H) < 1, cm ? cm.slice(1).join(' ') : 'no placement');
  check('PDF: the title and author are drawn', (raw.match(/ Tj| TJ/g) ?? []).length >= 4);
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAIL`);
process.exit(fails === 0 ? 0 : 1);
