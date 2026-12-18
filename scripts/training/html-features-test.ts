/**
 * v0.10.49 — the nine rules and tools taken from the user's sample HTML.
 * Each one changes the output only when its setting is on; with no
 * setting the pages are exactly what they were before.
 * The test builds its own small .docx (no user file is used).
 *
 *   npx tsx scripts/training/html-features-test.ts
 */
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
(globalThis as any).DOMParser = (globalThis as any).DOMParser ?? DOMParser;
(globalThis as any).Node = (globalThis as any).Node ?? { ELEMENT_NODE: 1, TEXT_NODE: 3 };
import { jsPDF } from 'jspdf';
import { DocxImporter } from '../../src/engine/docx-importer';
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import { TypesetterEngine } from '../../src/engine/typesetter-core';
import { optimalBreaks } from '../../src/engine/line-breaker';
import { openingWordsIndentPt } from '../../src/engine/typesetter-core';
import { applySpecValues, getSpecItem } from '../../src/engine/book-spec';
import {
  applyDivineDisplay, divineNoBreakAfter, gemaraKeyPhraseIndices, hagahRanges, formatNoteMark, bracketNoteMark,
} from '../../src/engine/sefer-text-rules';
import { runPrintChecks } from '../../src/engine/print-checks';
import { PdfNativeTextEngine } from '../../src/engine/pdf-native-text-engine';
import { settingsAreaOf } from '../../src/engine/settings-areas';
import type { BookTypesetDocument, ContentUnit, ShapedWord, TypesetLine } from '../../src/types/typesetter';
import type { ProfessionalDesignSettings } from '../../src/types/design-settings';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const quiet = <T>(f: () => T): T => {
  const log = console.log, warn = console.warn;
  console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && /^(Diagnostic|\[)/.test(a[0])) return; log(...a); };
  console.warn = () => undefined;
  try { return f(); } finally { console.log = log; console.warn = warn; }
};

// ── 1. Divine Name ──────────────────────────────────────────────────────
check('ה׳: the Tetragrammaton with a prefix and punctuation', applyDivineDisplay('ויהוה,', 'ה׳') === 'וה׳,', applyDivineDisplay('ויהוה,', 'ה׳'));
check('ד׳ / יקוק forms', applyDivineDisplay('יְהוָה', 'ד׳') === 'ד׳' && applyDivineDisplay('ליהוה', 'יקוק') === 'ליקוק');
check('אלקים: Elokim with ק, nikud kept', applyDivineDisplay('אֱלֹהִים', 'אלקים') === 'אֱלֹקִים' && applyDivineDisplay('ואלהינו:', 'אלקים') === 'ואלקינו:', applyDivineDisplay('אֱלֹהִים', 'אלקים'));
check('מלא and no setting change nothing; "האלה" (these) is not a Name', applyDivineDisplay('יהוה', 'מלא') === 'יהוה' && applyDivineDisplay('יהוה', undefined) === 'יהוה' && applyDivineDisplay('האלה', 'אלקים') === 'האלה');
check('a lone ה׳ is never touched (it can be a number)', applyDivineDisplay('ה׳', 'ד׳') === 'ה׳');
const nb = divineNoBreakAfter(['ויאמר', 'ה׳', 'צבאות', 'אל', 'שדי', 'אל', 'הבית']);
check('no line break inside ה׳ צבאות / אל שדי, but "אל הבית" may break', nb.has(1) && nb.has(3) && !nb.has(5), [...nb].join(','));
{
  // the line breaker keeps the pair together
  const widths = [40, 40, 40, 40, 40, 40];
  const free = optimalBreaks(widths, () => 5, () => 130);
  const kept = optimalBreaks(widths, () => 5, () => 130, new Set(), { noBreakAfter: new Set([free[0]]) });
  check('the line breaker never ends a line inside a two-word Name', !kept.slice(0, -1).includes(free[0]) && kept[kept.length - 1] === 5, `${free} → ${kept}`);
}

// ── 4. Gemara key phrases ───────────────────────────────────────────────
{
  const idx = gemaraKeyPhraseIndices(['תנו', 'רבנן', 'מאימתי', 'אמר', 'רבא', 'ת"ר', 'מתני\'']);
  check('key phrases found (תנו רבנן, אמר רבא, ת"ר, מתני\')', [0, 1, 3, 4, 5, 6].every(i => idx.has(i)) && !idx.has(2), [...idx].join(','));
  const r = hagahRanges(['דבר', '[הגה"ה', 'כך', 'נראה]', 'ועוד'], false);
  check('a bracketed הגה"ה span is found', r.length === 1 && r[0][0] === 1 && r[0][1] === 3);
}

// ── 2. note marks ───────────────────────────────────────────────────────
check('mark formats: digits, letters, gematria, asterisks', formatNoteMark(15, 'ספרות') === '15' && formatNoteMark(15, 'אותיות') === 'טו' && formatNoteMark(2, 'גימטריה') === 'ב׳' && formatNoteMark(3, 'כוכביות') === '***');
check('mark brackets', bracketNoteMark('א', '( )') === '(א)' && bracketNoteMark('א', '[ ]') === '[א]' && bracketNoteMark('א', 'ללא') === 'א');

// ── the spec items are live ─────────────────────────────────────────────
const liveIds = ['divine.display', 'divine.noBreak', 'notes.numberFormat', 'notes.restart', 'anchor.brackets', 'notes.layout', 'notes.maxArea', 'hagah.mark', 'hagah.scale', 'dh.font', 'dh.underline', 'gemara.keyPhrasesBold', 'notes.separatorLength', 'output.textBlack', 'page.bleed'];
const notLive = liveIds.filter(id => getSpecItem(id)?.status !== 'live');
check('the HTML settings are live in the book spec', notLive.length === 0, notLive.join(', '));
check('they are on the book-design screen in their topic', settingsAreaOf(getSpecItem('notes.layout')!) === 'notes' && settingsAreaOf(getSpecItem('divine.display')!) === 'niq' && settingsAreaOf(getSpecItem('hagah.mark')!) === 'notes');

// ── a test book with footnotes ──────────────────────────────────────────
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const r = (t: string) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
const fnRef = (id: number) => `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
const p = (inner: string, style?: string) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}<w:bidi/></w:pPr>${inner}</w:p>`;
const para = 'תנו רבנן מאימתי קורין את שמע בערבית אמר רבא ויאמר יהוה צבאות אל משה ואלהים דבר את כל הדברים האלה לאמר והיה כי יביאך אל הארץ אשר נשבע לאבתיך ';
const body: string[] = [];
const notes: string[] = [];
let id = 2;
for (let ch = 1; ch <= 2; ch++) {
  body.push(p(r(`פרק ${ch === 1 ? 'ראשון' : 'שני'}`), 'Heading1'));
  for (let k = 0; k < 12; k++) {
    body.push(p(r(para.repeat(3)) + fnRef(id) + r(para) + fnRef(id + 1) + r('[הגה"ה כך נראה לי בזה] ועוד.')));
    notes.push(`<w:footnote w:id="${id}"><w:p><w:pPr><w:bidi/></w:pPr><w:r><w:footnoteRef/></w:r>${r(' עיין שם בפירוש ' + 'והוא דבר נכון מאד בעיקר הדין '.repeat(k % 3 === 0 ? 34 : 3))}</w:p></w:footnote>`);
    notes.push(`<w:footnote w:id="${id + 1}"><w:p><w:pPr><w:bidi/></w:pPr><w:r><w:footnoteRef/></w:r>${r(' ראה עוד.')}</w:p></w:footnote>`);
    id += 2;
  }
}
const zip = new JSZip();
zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body.join('')}</w:body></w:document>`);
zip.file('word/footnotes.xml', `<?xml version="1.0" encoding="UTF-8"?><w:footnotes ${W}>${notes.join('')}</w:footnotes>`);
const res = await DocxImporter.importDocx(await zip.generateAsync({ type: 'arraybuffer' }), 'html-features-test.docx');
const units = (res as { units: ContentUnit[] }).units;

const base = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
const withSpec = (values: Record<string, string | number | boolean>): ProfessionalDesignSettings => {
  const { settings, errors } = applySpecValues(base, values);
  if (errors.length) console.log('spec errors', errors);
  return DesignSettingsEngine.sanitizeAndEnforceHardRules(settings).settings;
};
const layout = (s: ProfessionalDesignSettings): BookTypesetDocument =>
  quiet(() => PaginationEngine.paginateDocument({ title: 'בדיקה', layoutType: 'single_column', units, geometry: s.pageLayout.geometry, designSettings: s }));
const allLines = (d: BookTypesetDocument): TypesetLine[] => d.pages.flatMap(pg => [...pg.sourceLines, ...(pg.column2Lines ?? []), ...pg.footnoteLines]);
const allWords = (d: BookTypesetDocument): ShapedWord[] => allLines(d).flatMap(l => l.words.filter(w => !w.isSpace));
const sig = (d: BookTypesetDocument) => JSON.stringify(d.pages.map(pg => [pg.sourceLines.map(l => l.words.map(w => w.text).join(' ')), pg.footnoteLines.map(l => [l.words.map(w => w.text).join(' '), Math.round(l.yBaseline), Math.round(l.xRight ?? -1)])]));

const plain = layout(base);
check('the test book has several pages with notes', plain.pages.length >= 3 && plain.pages.filter(pg => pg.footnoteLines.length > 0).length >= 2, `${plain.pages.length} pages`);
check('an empty book spec lays out exactly as before', sig(layout(withSpec({}))) === sig(plain));
check('setting a rule to its "off" value changes nothing', sig(layout(withSpec({ 'divine.display': 'מלא', 'notes.numberFormat': 'ספרות', 'notes.restart': 'ללא', 'anchor.brackets': 'ללא', 'hagah.mark': 'ללא' }))) === sig(plain));
check('no Name is changed by default', allWords(plain).some(w => w.text.includes('יהוה')));

{
  const d = layout(withSpec({ 'divine.display': 'ה׳', 'divine.noBreak': true }));
  const words = allWords(d);
  check('divine.display ה׳ writes the Name on the page', !words.some(w => /יהוה/.test(w.text)) && words.some(w => w.text === 'ה׳'));
  const lines = d.pages.flatMap(pg => pg.sourceLines);
  const broken = lines.filter((l, i) => {
    const ws = l.words.filter(w => !w.isSpace);
    return ws.length > 0 && ws[ws.length - 1].text === 'ה׳' && lines[i + 1]?.words.find(w => !w.isSpace)?.text === 'צבאות';
  });
  check('divine.noBreak: no line ends between ה׳ and צבאות', broken.length === 0, `${broken.length}`);
  check('the pair is marked no-break', words.some(w => w.text === 'ה׳' && w.noBreakAfter));
}
{
  const d = layout(withSpec({ 'divine.display': 'אלקים' }));
  check('divine.display אלקים: ואלהים → ואלקים', allWords(d).some(w => w.text === 'ואלקים') && !allWords(d).some(w => w.text === 'ואלהים'));
}
{
  const before = allWords(plain).filter(w => (w.text === 'רבנן' || w.text === 'רבא') && w.isBold).length;
  const d = layout(withSpec({ 'gemara.keyPhrasesBold': true }));
  const ws = allWords(d);
  check('Gemara key phrases are bold only when set', before === 0 && ws.some(w => w.text === 'רבנן' && w.isBold) && ws.some(w => w.text === 'רבא' && w.isBold) && !ws.some(w => w.text === 'מאימתי' && w.isBold), `${before}`);
}
{
  const d = layout(withSpec({ 'hagah.mark': 'עיגול', 'hagah.scale': 80 }));
  const ws = allWords(d);
  const open = ws.find(w => w.text.startsWith('(הגה'));
  const mainSize = ws.find(w => w.text === 'מאימתי')?.fontSizePt ?? 0;
  check('hagah in round brackets', Boolean(open) && ws.some(w => w.text === 'בזה)'), open?.text);
  check('hagah set smaller (80%)', Boolean(open?.fontSizePt) && Math.abs((open!.fontSizePt ?? 0) - mainSize * 0.8) < 0.05, `${open?.fontSizePt} vs ${mainSize}`);
}
{
  // the dibbur: underline + its own font (shaper level)
  const s = withSpec({ 'dh.underline': true, 'dh.font': 'David Libre' });
  const eng = new TypesetterEngine(12, undefined, s);
  const unit = { id: 'u-dh', role: 'primary_comment', rawText: 'ויאמר. פירוש הדבר כך', textRuns: [{ text: 'ויאמר.', isBold: true, isItalic: false, isUnderline: false, isDibbur: true }, { text: ' פירוש הדבר כך', isBold: false, isItalic: false, isUnderline: false, isDibbur: false }] } as unknown as ContentUnit;
  const ws = eng.shapeContentUnit(unit);
  const plainWs = new TypesetterEngine(12, undefined, base).shapeContentUnit(unit);
  check('dibbur underline and font only when set', ws[0].isUnderline === true && ws[0].fontFamily === 'David Libre' && !ws[1].isUnderline && plainWs[0].fontFamily !== 'David Libre' && !plainWs[0].isUnderline, `${ws[0].fontFamily}`);
}

// ── 2. note numbering ───────────────────────────────────────────────────
{
  const d = layout(withSpec({ 'notes.numberFormat': 'אותיות', 'anchor.brackets': '( )', 'notes.restart': 'עמוד' }));
  const firstPerPage = d.pages
    .map(pg => pg.sourceLines.flatMap(l => l.words).find(w => w.footnoteMarker !== undefined)?.footnoteMarker)
    .filter(Boolean);
  check('marks are letters in brackets, starting again on every page', firstPerPage.length >= 2 && firstPerPage.every(m => m === '(א)'), firstPerPage.join(' '));
  const notePrefix = d.pages.find(pg => pg.footnoteLines.length > 0)!.footnoteLines[0].words.find(w => !w.isSpace)?.text;
  check('the note text starts with the same mark', notePrefix === '(א)', notePrefix);
  check('the plain book keeps its numbers', plain.pages.flatMap(pg => pg.sourceLines.flatMap(l => l.words)).some(w => w.footnoteMarker === 3));
  const ch = layout(withSpec({ 'notes.restart': 'פרק' }));
  const marks = ch.pages.flatMap(pg => pg.sourceLines.flatMap(l => l.words)).filter(w => w.footnoteMarker !== undefined).map(w => w.footnoteMarker);
  check('restart per chapter: chapter 2 starts again at 1', marks.length === 48 && marks[24] === '1' && marks[23] === '24', `${marks[23]} ${marks[24]}`);
}

// ── 3. notes area ───────────────────────────────────────────────────────
{
  const g = base.pageLayout.geometry;
  const contentW = g.pageWidth - g.marginInside - g.marginOutside;
  const contentH = g.pageHeight - g.marginTop - g.marginBottom;
  const d = layout(withSpec({ 'notes.layout': '2' }));
  const fnLines = d.pages.flatMap(pg => pg.footnoteLines);
  const rights = new Set(fnLines.map(l => Math.round(l.xRight ?? 0)));
  check('notes in two columns: two right edges, each line half the width', rights.size === 2 && fnLines.every(l => l.targetWidth < contentW / 2 + 1), [...rights].join(','));
  const overlaps = d.pages.some(pg => pg.footnoteLines.some(f => pg.sourceLines.some(s => s.yBaseline + (s.descent ?? 3) > f.yBaseline - (f.ascent ?? 9) && s.words.length > 0)));
  check('two-column notes never overlap the text', !overlaps);
  check('two-column notes take fewer pages or the same', d.pages.length <= plain.pages.length, `${d.pages.length} vs ${plain.pages.length}`);
  const runOn = layout(withSpec({ 'notes.layout': 'פסקה רציפה' }));
  const runOnLines = runOn.pages.reduce((a, pg) => a + pg.footnoteLines.length, 0);
  const plainLines = plain.pages.reduce((a, pg) => a + pg.footnoteLines.length, 0);
  check('run-on notes use fewer lines', runOnLines < plainLines, `${runOnLines} vs ${plainLines}`);
  const capped = layout(withSpec({ 'notes.maxArea': 25 }));
  const tallest = Math.max(...capped.pages.map(pg => pg.footnoteLines.length === 0 ? 0 : (pg.footnoteLines[pg.footnoteLines.length - 1].yBaseline - pg.footnoteLines[0].yBaseline + 13) / contentH));
  const plainTallest = Math.max(...plain.pages.map(pg => pg.footnoteLines.length === 0 ? 0 : (pg.footnoteLines[pg.footnoteLines.length - 1].yBaseline - pg.footnoteLines[0].yBaseline + 13) / contentH));
  check('notes.maxArea 25%: no page has more notes than that', tallest <= 0.27, `${Math.round(tallest * 100)}% (before ${Math.round(plainTallest * 100)}%)`);
  const sep = withSpec({ 'notes.separatorLength': 50 });
  check('separator length writes the footnote setting', Math.abs(sep.footnotes.separatorWidthRatio - 0.5) < 1e-6);

  // ── 7. preflight ──
  const checks = runPrintChecks(plain, {});
  const cappedChecks = runPrintChecks(capped, { 'notes.maxArea': 25 });
  check('the plain test book has a page with notes over 25%', plainTallest > 0.25, `${Math.round(plainTallest * 100)}%`);
  check('preflight flags notes over 25% and offers a fix', checks.some(c => c.kind === 'notes_area' && c.fix.values['notes.maxArea'] === 25), `${checks.filter(c => c.kind === 'notes_area').length}`);
  check('after the fix the notes-area warning is gone', !cappedChecks.some(c => c.kind === 'notes_area' && c.fix.values['notes.maxArea'] !== undefined));
  const fake: BookTypesetDocument = {
    ...plain,
    pages: [
      { ...plain.pages[0], footnoteLines: [], sourceLines: [mk('a', 0), mk('a', 1), mk('b', 2)] },
      { ...plain.pages[1], footnoteLines: [], sourceLines: [mk('b', 0), mk('b', 1), mk('c', 2)] },
    ],
  };
  const lone = runPrintChecks(fake, {});
  check('preflight finds a lone line at the foot of a column', lone.some(c => c.kind === 'lone_line_foot' && c.pageNumber === fake.pages[0].pageNumber && c.fix.values['page.orphans'] === 2));
}
function mk(unitId: string, i: number): TypesetLine {
  return { lineIndex: i, words: [{ text: 'מילה', glyphs: [], width: 20, isSpace: false, unitId, role: 'main_source' }], width: 20, targetWidth: 100, xStart: 0, yBaseline: 20 + i * 15, height: 15, ascent: 10, descent: 3, isLastLine: false, isJustified: false, extraSpacePerWord: 0, role: 'main_source', unitId } as TypesetLine;
}

// ── 6. print black ──────────────────────────────────────────────────────
const fontB64 = (await import('node:fs')).readFileSync('public/fonts/FrankRuhlLibre-Regular.ttf').toString('base64');
{
  const draw = (on: boolean) => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: false });
    doc.addFileToVFS('FrankRuhlLibre-Regular.ttf', fontB64);
    doc.addFont('FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre', 'normal');
    if (on) PdfNativeTextEngine.enableTextBlackOverprint(doc);
    PdfNativeTextEngine.drawNativeWord(doc, { text: 'Keter', xLeft: 50, xRight: 120, yBaseline: 100, pageHeight: 842, fontFamily: 'Frank Ruhl Libre', fontSizePt: 12, isBold: false, textColorHex: '#121214' });
    return doc.output();
  };
  const on = draw(true);
  const off = draw(false);
  check('print black: text written as 0 0 0 1 k (100% K)', /0 0 0 1 k/.test(on) && !/0 0 0 1 k/.test(off));
  check('print black: an overprint graphics state is in the file', /\/OP true \/op true \/OPM 1/.test(on) && !/\/OP true/.test(off));
  check('coloured text is never forced to black', !PdfNativeTextEngine.isNearBlack([0.55, 0.15, 0]) && PdfNativeTextEngine.isNearBlack([0.07, 0.07, 0.08]));
}

// ── v0.10.50: the chalon as in the printed sefarim ───────────────────────
{
  for (const role of ['main_source', 'primary_comment'] as const) {
    const s0 = DesignSettingsEngine.createDefaultSettings({ layoutType: 'two_column' });
    const s = DesignSettingsEngine.updateRoleParagraphStyle(s0, role, { indentMode: 'chalon_opening_word', openingWordsBold: 1, openingWordsScale: 1.12, chalonIndentPt: 18 }, 'user');
    const eng = new TypesetterEngine(13, undefined, s);
    const text = 'והברייתא שם אזלא כר׳ יהודה דהנך פסולי דינם לירד ולכן אין חייבין עליהם משום שחוטי חוץ דאינם מתקבלים בפנים והק׳ בטהרת הקודש דלפי המל״מ דמהני משילת האור';
    const unit = { id: `u-chalon-${role}`, role, rawText: text } as unknown as ContentUnit;
    const lines = eng.typesetContentUnit(unit, 220, 16.5, true);
    const l1 = lines[0], l2 = lines[1];
    const want = openingWordsIndentPt(l1, 1);
    const firstW = l1.words.find(w => !w.isSpace)!.width;
    check(`chalon (${role}): line 2 starts under line 1's second word`, lines.length >= 3 && Math.abs((l2.hangingIndentPt ?? 0) - want) < 0.01 && want > firstW, `${l2.hangingIndentPt?.toFixed(1)} vs ${want.toFixed(1)} (word ${firstW.toFixed(1)})`);
    check(`chalon (${role}): line 2 fits its narrower width, line 3 is full width`, l2.width <= 220 - want + 0.5 && (lines[2].hangingIndentPt ?? 0) === 0);
    const words = eng.shapeContentUnit(unit);
    const counted = eng.countGreedyLines(words, 0, words.length, 220, role, unit.id);
    check(`chalon (${role}): the page planner counts the same lines`, counted === lines.length, `${counted} vs ${lines.length}`);
  }
  const { getSpecItem: gi } = await import('../../src/engine/book-spec');
  const viaSpec = applySpecValues(DesignSettingsEngine.createDefaultSettings({ layoutType: 'custom_layout' }), { 'para.hangingIndent': 18 }).settings;
  check('a chalon chosen in the custom layout (book spec) is this chalon', viaSpec.roleStyles.main_source.paragraph.indentMode === 'chalon_opening_word' && Boolean(gi('para.hangingIndent')));
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
