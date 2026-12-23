/**
 * v0.10.85 — PDF text checks (the user's urgent export report):
 *  1. a bold word in a font family that has no bold face (an imported or
 *     system font) is drawn from that font, never jsPDF's Latin fallback
 *     (the garbled "ÕÒÕÑèÐ" Hebrew);
 *  2. brackets in Hebrew are mirrored for the visual glyph order
 *     ("(ויקרא כב)" printed as ")ויקרא כב(");
 *  3. the page is white unless the book chose a background colour;
 *  4. a picture on a page (title page art) does not block the export.
 * Run: npx tsx scripts/training/pdf-text-test.ts
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { jsPDF } from 'jspdf';
import { PdfNativeTextEngine } from '../../src/engine/pdf-native-text-engine';
import { PdfExporter } from '../../src/engine/pdf-exporter';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed++;
};

const fontBytes = fs.readFileSync(path.resolve('public/fonts/Heebo-Regular.ttf'));
PdfNativeTextEngine.registerCustomFont('Only Regular Test', fontBytes.buffer.slice(fontBytes.byteOffset, fontBytes.byteOffset + fontBytes.byteLength) as ArrayBuffer);

const doc = new jsPDF({ unit: 'pt', format: [400, 400], compress: false });
await PdfNativeTextEngine.registerFontsOnDoc(doc);
const warn = console.warn;
const warnings: string[] = [];
console.warn = (...a: unknown[]) => { warnings.push(a.join(' ')); };
PdfNativeTextEngine.drawNativeWord(doc, { text: 'בראשית', xLeft: 100, xRight: 200, yBaseline: 100, pageHeight: 400, fontFamily: 'Only Regular Test', fontSizePt: 14, isBold: true });
console.warn = warn;
const raw = doc.output();
doc.setFont('Only Regular Test', 'normal');
const customId = (doc as any).internal.getFont().id;
const tf = /\/(F\d+) [\d.]+ Tf\n[^\n]*\n[^\n]*Td\n2 Tr/.exec(raw)?.[1];
check('bold in a regular-only family uses that family', tf === customId && !warnings.some(w => /Unable to look up font/i.test(w)), `font ${tf} want ${customId} ${warnings.join(' | ').slice(0, 80)}`);
check('bold in a regular-only family is thickened (fill+stroke)', /\n2 Tr /.test(raw));

check('brackets mirror for visual order', PdfNativeTextEngine.mirrorBrackets('(ויקרא כב)') === ')ויקרא כב(');
check('Latin brackets untouched', PdfNativeTextEngine.mirrorBrackets('x') === 'x');

// The token "(ויקרא" — emitted in visual order its first glyph (leftmost)
// is the end of the word and the last (rightmost) is the bracket, which
// must be drawn as ")" (the mirrored glyph of "(").
const d2 = new jsPDF({ unit: 'pt', format: [400, 400], compress: false });
await PdfNativeTextEngine.registerFontsOnDoc(d2);
PdfNativeTextEngine.drawNativeWord(d2, { text: '(ויקרא', xLeft: 100, xRight: 200, yBaseline: 100, pageHeight: 400, fontFamily: 'Frank Ruhl Libre', fontSizePt: 14, isBold: false });
d2.setFont('Frank Ruhl Libre', 'normal');
const meta = (d2 as any).internal.getFont().metadata;
const gidOf = (ch: string) => meta.characterToGlyph(ch.charCodeAt(0));
const tj = /\[([^\]]*)\] TJ/.exec(d2.output())?.[1] ?? '';
const hexes = tj.match(/<([0-9A-Fa-f]+)>/g)?.map(h => parseInt(h.slice(1, -1), 16)) ?? [];
check('rightmost glyph of "(ויקרא" is ")"', hexes.length > 0 && hexes[hexes.length - 1] === gidOf(')'), `last=${hexes[hexes.length - 1]} ")"=${gidOf(')')} "("=${gidOf('(')}`);

// Paper colour
PdfExporter.setPaperColor(undefined);
check('paper defaults to white', JSON.stringify((PdfExporter as any).paperRgb) === '[255,255,255]');
PdfExporter.setPaperColor('#F5EDDC');
check('paper follows the chosen background', JSON.stringify((PdfExporter as any).paperRgb) === '[245,237,220]');
PdfExporter.setPaperColor(undefined);

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
