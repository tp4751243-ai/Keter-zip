/**
 * Word footnotes and endnotes are imported with their link to the word they
 * belong to (word/footnotes.xml, word/endnotes.xml, <w:footnoteReference>,
 * <w:endnoteReference>), in Hebrew, without leaking marks into the text.
 * The test builds its own small .docx (no user file is used).
 *
 *   npx tsx scripts/training/docx-footnotes-test.ts
 */
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
(globalThis as any).DOMParser = (globalThis as any).DOMParser ?? DOMParser;
(globalThis as any).Node = (globalThis as any).Node ?? { ELEMENT_NODE: 1, TEXT_NODE: 3 };
import { DocxImporter } from '../../src/engine/docx-importer';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) fails++; };

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const r = (t: string, bold = false) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const fnRef = (id: number) => `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
const enRef = (id: number) => `<w:r><w:rPr><w:rStyle w:val="EndnoteReference"/></w:rPr><w:endnoteReference w:id="${id}"/></w:r>`;
const p = (inner: string, style?: string) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/><w:bidi/></w:pPr>` : '<w:pPr><w:bidi/></w:pPr>'}${inner}</w:p>`;

const body = [
  p(r('הקדמה'), 'Heading1'),
  p(r('בראשית ברא אלהים') + fnRef(5) + r(' את השמים ואת הארץ') + fnRef(7) + r(' והארץ היתה תהו.')),
  p(r('ויאמר אלהים יהי אור') + `<w:r><w:footnoteReference w:customMarkFollows="1" w:id="9"/><w:t>*</w:t></w:r>` + r(' ויהי אור.')),
  `<w:tbl><w:tr><w:tc>${p(r('תא בטבלה') + fnRef(11))}</w:tc><w:tc>${p(r('תא שני'))}</w:tc></w:tr></w:tbl>`,
  p(r('וירא אלהים את האור כי טוב') + enRef(2) + r(' ויבדל.')),
  p(r('פרק שני') + fnRef(12), 'Heading2'),
  p(r('ויכלו השמים והארץ וכל צבאם.')),
];
const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body.join('')}</w:body></w:document>`;
const note = (tag: 'footnote' | 'endnote', id: number, paras: string[]) =>
  `<w:${tag} w:id="${id}">${paras.map((x, i) => `<w:p><w:pPr><w:bidi/></w:pPr>${i === 0 ? `<w:r><w:${tag}Ref/></w:r>` : ''}${x}</w:p>`).join('')}</w:${tag}>`;
const sep = (tag: string) => `<w:${tag} w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:${tag}><w:${tag} w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:${tag}>`;
const fnXml = `<?xml version="1.0" encoding="UTF-8"?><w:footnotes ${W}>${sep('footnote')}${[
  note('footnote', 5, [r(' עיין רש"י שם.')]),
  note('footnote', 7, [r(' ראה '), r('רמב"ן', true) + r(' על התורה.'), r('ועוד שם בפרק ב.')]),
  note('footnote', 9, [r(' הערה בכוכבית.')]),
  note('footnote', 11, [r(' הערה מתוך הטבלה.')]),
  note('footnote', 12, [r(' הערה על הכותרת.')]),
].join('')}</w:footnotes>`;
const enXml = `<?xml version="1.0" encoding="UTF-8"?><w:endnotes ${W}>${sep('endnote')}${note('endnote', 2, [r(' הערת סיום: כך מובא בספרים.')])}</w:endnotes>`;

const zip = new JSZip();
zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
zip.file('word/document.xml', docXml);
zip.file('word/footnotes.xml', fnXml);
zip.file('word/endnotes.xml', enXml);
const buf = await zip.generateAsync({ type: 'arraybuffer' });
const res = await DocxImporter.importDocx(buf, 'footnotes-test.docx');
const units = (res as any).units;
const notes = units.filter((u: any) => u.role === 'footnote');
if (process.argv.includes('--dump')) for (const u of units) console.log(u.role, JSON.stringify(u.rawText), u.footnoteNumber ?? '', u.footnoteAnchorUnitId ?? '', u.noteKind ?? '');

const mainText = units.filter((u: any) => u.role !== 'footnote').map((u: any) => u.rawText).join(' ');
check('every footnote and endnote is imported (5 footnotes + 1 endnote)', notes.length === 6, `${notes.length}`);
check('each note is linked to the paragraph it belongs to', notes.every((n: any) => n.footnoteAnchorUnitId && units.some((u: any) => u.id === n.footnoteAnchorUnitId)));
check('numbered by order of appearance (1, 2, *, 3, 4), not by Word\'s internal ids', JSON.stringify(notes.filter((n: any) => n.noteKind !== 'endnote').map((n: any) => n.footnoteMark ?? n.footnoteNumber)) === JSON.stringify([1, 2, '*', 3, 4]),
  JSON.stringify(notes.map((n: any) => n.footnoteMark ?? n.footnoteNumber)));
const two = notes.find((n: any) => /רמב"ן/.test(n.rawText));
check('a footnote with two paragraphs keeps both, with a space between them', !!two && /על התורה\.\s+ועוד שם/.test(two.rawText), two?.rawText);
check('… and its bold run stays bold', !!two?.textRuns?.some((t: any) => t.isBold && /רמב"ן/.test(t.text)));
check('a custom mark (*) is the note\'s mark and does not leak into the body text', !/\*/.test(mainText) && notes.some((n: any) => n.footnoteMark === '*'), mainText.slice(0, 120));
check('a footnote inside a table is imported', notes.some((n: any) => /מתוך הטבלה/.test(n.rawText)));
check('a footnote on a heading is imported', notes.some((n: any) => /על הכותרת/.test(n.rawText)));
check('endnotes are imported and marked as endnotes', notes.some((n: any) => n.noteKind === 'endnote' && /הערת סיום/.test(n.rawText)));
check('no footnote text is lost from the body, and the body keeps its words', /בראשית ברא אלהים את השמים ואת הארץ והארץ היתה תהו/.test(mainText.replace(/\s+/g, ' ')));
const anchored = units.find((u: any) => /בראשית ברא/.test(u.rawText));
const runsWithMarks = (anchored?.textRuns ?? []).filter((t: any) => t.footnoteMarker !== undefined);
check('the reference mark sits on the word it follows (אלהים, הארץ)', runsWithMarks.length === 2 && /אלהים\s*$/.test(runsWithMarks[0].text) && /הארץ\s*$/.test(runsWithMarks[1].text), JSON.stringify(runsWithMarks.map((t: any) => [t.text, t.footnoteMarker])));
check('the notes keep Hebrew text whole (no separators, no stray reference digits)', notes.every((n: any) => /[א-ת]/.test(n.rawText) && !/^\d+\.\s*\d/.test(n.rawText)));

console.log(fails === 0 ? '\nWord footnotes: all pass' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
