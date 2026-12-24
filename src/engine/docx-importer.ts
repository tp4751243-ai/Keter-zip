/**
 * Keter Comprehensive DOCX Importer & Integrity Validation Engine
 * Parses word/document.xml, word/footnotes.xml, word/styles.xml,
 * preserves chapters, simanim, commentaries, footnotes, side notes, tables, images,
 * and performs strict post-import integrity validation.
 */

import JSZip from 'jszip';
import { classifyShasParagraph, detectDibburFromSource } from './vilna-shas';
import { classifyYiddishParagraph, detectYiddish } from './yiddish-sefarim';
import { ContentRole, ContentUnit, RavTextLink, TableData, TextRun, ValidationReport, YiddishKind } from '../types/typesetter';
import { HEBREW_MARKS_INFO } from './harfbuzz-emulator';
import {
  stripDirtyRunProperties,
  sanitizeNikudText,
  detectSectionHeader,
  findCitationSpans,
  findRemaGlossSpans,
  isShulchanAruchContext,
  tokenizeDibbur,
  splitRunsBySpans,
  runFontSizePt,
  computeModalFontSizePt,
} from './docx-semantics';
import { applyBraceTags, looksBraceTagged } from './brace-tags';

export interface DocxImportResult {
  fileName: string;
  units: ContentUnit[];
  links: RavTextLink[];
  validation: ValidationReport;
  metadata: {
    title: string;
    totalParagraphs: number;
    hasNikud: boolean;
    hasTaamim: boolean;
    hasFootnotes: boolean;
    hasTables: boolean;
    hasImages: boolean;
    /** Images found in the DOCX that could NOT be imported (name + reason). Never silent. */
    droppedImages: string[];
    detectedRoles: ContentRole[];
  };
}

/**
 * v0.8.0 Part E — embedded images in a DOCX.
 *
 * Word stores images as `w:drawing` (`a:blip r:embed`) or legacy `w:pict`
 * (`v:imagedata r:id`) runs whose `rId` resolves through
 * `word/_rels/document.xml.rels` to a `word/media/*` part. Only formats a
 * browser `<img>` can show are imported (PNG/JPEG/GIF/BMP/WebP/SVG);
 * anything else (EMF/WMF/TIFF, …) is reported in `droppedImages`, never
 * dropped silently.
 */
const DISPLAYABLE_IMAGE_EXTS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

interface ExtractedDocxImage {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  widthPx?: number;
  heightPx?: number;
  altText?: string;
}

/**
 * Confidence of a dibur-hamatchil → source match, on a 0–1 scale.
 *
 * - 1.0  exact match (verbatim, or normalized/nikud-stripped phrase match)
 * - ~0.8 normalized match where the dibbur differs only by nikud / ktiv-malei /
 *        punctuation / a rabbinic abbreviation expansion
 * - lower fuzzy / partial / contextual-fallback matches
 *
 * Confident matches (>= 0.8 by default) are applied exactly as before.
 * Anything below the threshold is NEVER applied silently — the import modal
 * holds it in a review queue (see `flagUncertainMatches` + DocxImportModal).
 */
export interface MatchConfidence {
  /** 0–1 confidence score. */
  score: number;
  /** Short Hebrew explanation of why this score was given. */
  reasonHe: string;
  /** Short English explanation of why this score was given. */
  reasonEn: string;
  /** The source text that was actually matched, when known. */
  matchedText?: string;
}

/** Default threshold: matches at or above this are treated as confident. */
export const CONFIDENT_MATCH_THRESHOLD = 0.8;

export function buildMatchConfidence(
  score: number,
  reasonHe: string,
  reasonEn: string,
  matchedText?: string
): MatchConfidence {
  return {
    score: Math.max(0, Math.min(1, score)),
    reasonHe,
    reasonEn,
    matchedText,
  };
}

/**
 * Returns the subset of links whose match confidence is below `threshold`
 * (default 0.8). These are the uncertain matches that must go through the
 * manual review queue instead of being applied silently.
 * Links without an explicit `matchConfidence` fall back to `confidenceScore`.
 */
export function flagUncertainMatches(
  links: RavTextLink[],
  threshold: number = CONFIDENT_MATCH_THRESHOLD
): RavTextLink[] {
  return links.filter(link => {
    const score = link.matchConfidence?.score ?? link.confidenceScore ?? 0;
    return score < threshold;
  });
}

/**
 * Human-readable description of a raw confidence score, for UI display
 * when a link carries no explicit `matchConfidence` detail.
 */
export function describeConfidence(score: number): MatchConfidence {
  if (score >= 1) {
    return buildMatchConfidence(score, 'התאמה מדויקת', 'Exact match');
  }
  if (score >= CONFIDENT_MATCH_THRESHOLD) {
    return buildMatchConfidence(
      score,
      'התאמה מנורמלת (ללא ניקוד / כתיב מלא)',
      'Normalized match (nikud / ktiv-malei stripped)'
    );
  }
  if (score >= 0.5) {
    return buildMatchConfidence(score, 'התאמה חלקית / מטושטשת', 'Partial / fuzzy match');
  }
  return buildMatchConfidence(score, 'קישור הקשרי — לא נמצאה התאמה ישירה', 'Contextual fallback — no direct match found');
}

/** A run whose text is a note's custom mark (<w:footnoteReference w:customMarkFollows="1"/> + its <w:t>). */
function isCustomMarkRun(r: Element | null): boolean {
  if (!r || r.nodeName !== 'w:r') return false;
  for (const tag of ['w:footnoteReference', 'w:endnoteReference']) {
    const refs = r.getElementsByTagName(tag);
    for (let i = 0; i < refs.length; i++) {
      const v = refs[i].getAttribute('w:customMarkFollows');
      if (v === '1' || v === 'true' || v === 'on') return true;
    }
  }
  return false;
}

/**
 * v0.10.83 — a run's text in document order: <w:t> text, and a space for a
 * tab or a line break (<w:tab/>, <w:br/>, <w:cr/>) — a word on each side of
 * a tab is two words, not one; a non-breaking hyphen is a hyphen.
 */
export function docxRunText(r: Element): string {
  let out = '';
  const walk = (n: Element) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      const el = c as Element;
      const name = el.nodeName;
      if (name === 'w:t') out += el.textContent || '';
      else if (name === 'w:tab' || name === 'w:br' || name === 'w:cr') out += ' ';
      else if (name === 'w:noBreakHyphen') out += '-';
      else if (name === 'w:rPr' || name === 'w:delText' || name === 'w:instrText') continue;
      else walk(el);
    }
  };
  walk(r);
  return out;
}

export class DocxImporter {
  /**
   * Import a DOCX file buffer and build the complete DocumentModel
   */
  public static async importDocx(fileData: ArrayBuffer | Blob, fileName: string): Promise<DocxImportResult> {
    const zip = await JSZip.loadAsync(fileData);
    const documentXmlFile = zip.file('word/document.xml');
    const footnotesXmlFile = zip.file('word/footnotes.xml');

    if (!documentXmlFile) {
      throw new Error('Invalid DOCX file: word/document.xml not found in archive.');
    }

    const docXml = await documentXmlFile.async('string');
    const parser = new DOMParser();
    const docDom = parser.parseFromString(docXml, 'application/xml');

    // v0.9.8 Phase 2 — strip dirty Word inline overrides (arbitrary
    // fonts, RGB colours, random spacing) from the parsed XML BEFORE
    // any run is read. Bold / italic / underline and w:sz survive (see
    // docx-semantics.stripDirtyRunProperties).
    stripDirtyRunProperties(docDom);

    // v0.8.0 Part E — image relationships: rId → word/media/* part.
    const relsMap = new Map<string, string>();
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      const relsDom = parser.parseFromString(relsXml, 'application/xml');
      const relNodes = relsDom.getElementsByTagName('Relationship');
      for (let i = 0; i < relNodes.length; i++) {
        const id = relNodes[i].getAttribute('Id') || '';
        const target = relNodes[i].getAttribute('Target') || '';
        if (id && target) relsMap.set(id, target);
      }
    }
    const droppedImages: string[] = [];
    const extractImagesFromElement = async (
      elem: Element
    ): Promise<ExtractedDocxImage[]> => {
      const found: ExtractedDocxImage[] = [];
      const blips = elem.getElementsByTagName('a:blip');
      const rIds: string[] = [];
      for (let i = 0; i < blips.length; i++) {
        const embed = blips[i].getAttribute('r:embed') || '';
        const link = blips[i].getAttribute('r:link') || '';
        if (embed) rIds.push(embed);
        else if (link) droppedImages.push('תמונה מקושרת (לא מוטמעת בקובץ) — לא יובאה');
      }
      const imageDatas = elem.getElementsByTagName('v:imagedata');
      for (let i = 0; i < imageDatas.length; i++) {
        const rid = imageDatas[i].getAttribute('r:id') || '';
        if (rid) rIds.push(rid);
      }
      // Alt text + extent live on the drawing's wp:docPr / wp:extent.
      const docPr = elem.getElementsByTagName('wp:docPr')[0];
      const altText =
        docPr?.getAttribute('descr') || docPr?.getAttribute('title') || undefined;
      const extent = elem.getElementsByTagName('wp:extent')[0];
      const cx = Number(extent?.getAttribute('cx') || 0);
      const cy = Number(extent?.getAttribute('cy') || 0);
      const widthPx = cx > 0 ? Math.round(cx / 9525) : undefined;
      const heightPx = cy > 0 ? Math.round(cy / 9525) : undefined;
      for (const rId of rIds) {
        const target = relsMap.get(rId);
        if (!target) {
          droppedImages.push(`תמונה (קישור ${rId}) — קובץ המדיה לא נמצא במסמך`);
          continue;
        }
        const partPath = target.startsWith('word/') ? target : `word/${target.replace(/^\//, '')}`;
        const fileName = partPath.split('/').pop() || partPath;
        const ext = (fileName.split('.').pop() || '').toLowerCase();
        const mimeType = DISPLAYABLE_IMAGE_EXTS[ext];
        if (!mimeType) {
          droppedImages.push(`התמונה "${fileName}" לא יובאה — פורמט ${ext.toUpperCase() || 'לא ידוע'} אינו נתמך בתצוגה`);
          continue;
        }
        const mediaFile = zip.file(partPath);
        if (!mediaFile) {
          droppedImages.push(`התמונה "${fileName}" לא יובאה — קובץ המדיה חסר בארכיון`);
          continue;
        }
        try {
          const b64 = await mediaFile.async('base64');
          found.push({ dataUrl: `data:${mimeType};base64,${b64}`, fileName, mimeType, widthPx, heightPx, altText });
        } catch {
          droppedImages.push(`התמונה "${fileName}" לא יובאה — קריאת קובץ המדיה נכשלה`);
        }
      }
      return found;
    };

    // v0.10.41 — Word footnotes AND endnotes, each kept with its runs
    // (bold / italic), its paragraphs (joined by a space), in Hebrew
    // (nikud sanitised like the body). The note's own reference mark
    // (<w:footnoteRef/>) and Word's separator notes (ids -1 / 0, or a
    // w:type) are skipped.
    type ParsedNote = { text: string; runs: TextRun[] };
    const parseNotes = async (part: string, tag: 'footnote' | 'endnote'): Promise<Map<string, ParsedNote>> => {
      const out = new Map<string, ParsedNote>();
      const file = zip.file(part);
      if (!file) return out;
      const dom = parser.parseFromString(await file.async('string'), 'application/xml');
      stripDirtyRunProperties(dom);
      const nodes = dom.getElementsByTagName(`w:${tag}`);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const id = n.getAttribute('w:id') || '';
        if (!id || id === '-1' || id === '0' || n.getAttribute('w:type')) continue;
        const runs: TextRun[] = [];
        const paras = n.getElementsByTagName('w:p');
        for (let pi = 0; pi < paras.length; pi++) {
          const rs = paras[pi].getElementsByTagName('w:r');
          let paraText = '';
          const paraRuns: TextRun[] = [];
          for (let ri = 0; ri < rs.length; ri++) {
            const rr = rs[ri];
            if (rr.getElementsByTagName(`w:${tag}Ref`).length > 0) continue;
            const ts = rr.getElementsByTagName('w:t');
            let t = '';
            for (let k = 0; k < ts.length; k++) t += ts[k].textContent || '';
            if (!t) continue;
            const rPr = rr.getElementsByTagName('w:rPr')[0];
            paraRuns.push({
              text: t,
              isBold: !!rPr && (rPr.getElementsByTagName('w:b').length > 0 || rPr.getElementsByTagName('w:bCs').length > 0),
              isItalic: !!rPr && (rPr.getElementsByTagName('w:i').length > 0 || rPr.getElementsByTagName('w:iCs').length > 0),
              isUnderline: !!rPr && rPr.getElementsByTagName('w:u').length > 0,
              isDibbur: false,
            });
            paraText += t;
          }
          if (!paraText.trim()) continue;
          if (runs.length) runs.push({ text: ' ', isBold: false, isItalic: false, isUnderline: false, isDibbur: false });
          runs.push(...paraRuns);
        }
        // trim the leading space Word puts after the reference mark
        while (runs.length && !runs[0].text.trim()) runs.shift();
        if (runs.length) runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, '') };
        const text = sanitizeNikudText(runs.map(r => r.text).join('').replace(/\s+/g, ' ').trim());
        if (text) out.set(id, { text, runs });
      }
      return out;
    };
    const footnotesMap = await parseNotes('word/footnotes.xml', 'footnote');
    const endnotesMap = await parseNotes('word/endnotes.xml', 'endnote');
    // Notes are numbered in the order they appear in the text (Word's
    // internal ids are not the printed numbers); a custom mark ("*")
    // stays the note's mark.
    const noteNumbers = new Map<string, number>();
    let footnoteSeq = 0;
    let endnoteSeq = 0;
    const noteNumber = (kind: 'footnote' | 'endnote', id: string): number => {
      const key = `${kind}:${id}`;
      if (!noteNumbers.has(key)) noteNumbers.set(key, kind === 'endnote' ? ++endnoteSeq : ++footnoteSeq);
      return noteNumbers.get(key)!;
    };
    const pushNoteUnits = (
      anchors: ReturnType<typeof DocxImporter.extractTextRunsAndFootnoteAnchors>['footnoteAnchors'],
      parentUnitId: string
    ) => {
      for (const anchor of anchors) {
        const kind = anchor.kind ?? 'footnote';
        const parsed = (kind === 'endnote' ? endnotesMap : footnotesMap).get(anchor.docxFootnoteId);
        if (!parsed) continue;
        const num = anchor.customMark ? undefined : anchor.number ?? noteNumber(kind, anchor.docxFootnoteId);
        const mark = anchor.customMark ?? String(num ?? '');
        const prefix = anchor.customMark ? `${mark} ` : `${mark}. `;
        units.push({
          id: anchor.footnoteUnitId,
          role: 'footnote',
          rawText: `${prefix}${parsed.text}`,
          textRuns: [{ text: prefix, isBold: false, isItalic: false, isUnderline: false, isDibbur: false }, ...parsed.runs],
          styleName: kind === 'endnote' ? 'Endnote Text' : 'Footnote Text',
          order: ++orderIndex,
          hierarchyLevel: 4,
          parentId: parentUnitId,
          footnoteAnchorUnitId: parentUnitId,
          footnoteAnchorWordIndex: anchor.anchorWordIndex,
          footnoteAnchorCharOffset: anchor.anchorCharOffset,
          docxFootnoteId: anchor.docxFootnoteId,
          ...(num !== undefined ? { footnoteNumber: num } : {}),
          noteKind: kind,
          ...(anchor.customMark ? { footnoteMark: anchor.customMark } : {}),
        });
        detectedRoles.add('footnote');
      }
    };

    // Process document body elements in document order
    const body = docDom.getElementsByTagName('w:body')[0];
    // Count actual Word paragraphs, including paragraphs nested inside table cells. This is
    // intentionally distinct from ContentUnit count (which also includes tables and footnotes).
    const totalParagraphs = docDom.getElementsByTagName('w:p').length;
    const units: ContentUnit[] = [];
    const importWarnings: string[] = [];
    const links: RavTextLink[] = [];
    let orderIndex = 0;
    let hasNikud = false;
    let hasTaamim = false;
    let currentChapterId: string | undefined;
    let currentSourceId: string | undefined;
    const detectedRoles = new Set<ContentRole>();
    const cleanFileSlug = fileName
      .replace(/\.[^/.]+$/, '')
      .replace(/[^\u0590-\u05FFa-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'doc';

    if (body) {
      // v0.8.0 Part E — one image unit per embedded image, in document
      // order; the paginator gives each its own image-only page.
      const pushImageUnits = (images: ExtractedDocxImage[]) => {
        for (const img of images) {
          units.push({
            id: `u-${cleanFileSlug}-${++orderIndex}`,
            role: 'image',
            rawText: img.altText ?? '',
            styleName: 'Image',
            order: orderIndex,
            hierarchyLevel: 3,
            imageData: {
              dataUrl: img.dataUrl,
              fileName: img.fileName,
              mimeType: img.mimeType,
              widthPx: img.widthPx,
              heightPx: img.heightPx,
              altText: img.altText,
            },
          });
          detectedRoles.add('image');
        }
      };
      for (let i = 0; i < body.childNodes.length; i++) {
        const node = body.childNodes[i];
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const elem = node as Element;

        // 1. Process Table <w:tbl>
        if (elem.nodeName === 'w:tbl') {
          // v0.8.0 Part E: images inside table cells are not imported yet
          // (cell-image layout does not exist) — count them and warn
          // instead of dropping them silently.
          const tableDrawings =
            elem.getElementsByTagName('w:drawing').length +
            elem.getElementsByTagName('w:pict').length;
          if (tableDrawings > 0) {
            droppedImages.push(
              `${tableDrawings} ${tableDrawings === 1 ? 'תמונה' : 'תמונות'} בתוך טבלה לא יובאו — תמונות בתאי טבלה אינן נתמכות עדיין`
            );
          }
          const tableUnit = this.parseTableElement(elem, ++orderIndex);
          units.push(tableUnit);
          detectedRoles.add('table');
          // v0.10.41 — notes referenced inside the table's cells
          const cellParas = elem.getElementsByTagName('w:p');
          for (let cp = 0; cp < cellParas.length; cp++) {
            const { footnoteAnchors: cellAnchors } = this.extractTextRunsAndFootnoteAnchors(cellParas[cp], 'regular_paragraph', '', tableUnit.id, undefined, noteNumber);
            pushNoteUnits(cellAnchors.map(a => ({ ...a, anchorWordIndex: 0, anchorCharOffset: 0 })), tableUnit.id);
          }
          continue;
        }

        // 2. Process Paragraph <w:p>
        if (elem.nodeName === 'w:p') {
          // Extract text (v0.10.41: a note's custom mark — "*" after a
          // <w:footnoteReference w:customMarkFollows> — is not body text)
          // v0.10.83 — run by run, so a tab or line break is a space
          const pRuns = elem.getElementsByTagName('w:r');
          let text = '';
          for (let j = 0; j < pRuns.length; j++) {
            if (isCustomMarkRun(pRuns[j])) continue;
            text += docxRunText(pRuns[j]);
          }
          text = text.trim();
          // v0.9.8 Phase 2 — nikud sanitisation (NFC, drop orphan marks,
          // collapse duplicate marks). Nikud itself is preserved.
          text = sanitizeNikudText(text);
          // v0.8.0 Part E: an image-only paragraph has no <w:t> text and
          // used to be skipped silently (`if (!text) continue`). Extract
          // its images first; only skip when there is neither text nor
          // an image.
          const paragraphImages = await extractImagesFromElement(elem);
          if (!text && paragraphImages.length === 0) continue;
          if (!text) {
            pushImageUnits(paragraphImages);
            continue;
          }

          // Detect Nikud & Taamim
          for (const ch of text) {
            const cp = ch.codePointAt(0) || 0;
            if ((cp >= 0x05B0 && cp <= 0x05BB) || cp === 0x05C7) hasNikud = true;
            if (cp >= 0x0591 && cp <= 0x05AF) hasTaamim = true;
          }

          // Semantic classification
          const pStyleNode = elem.getElementsByTagName('w:pStyle')[0];
          const styleVal = pStyleNode?.getAttribute('w:val')?.toLowerCase() || '';

          // v0.9.8 Phase 2 — centred / bold signals for the new section
          // header cases (detectSectionHeader owns ONLY those: Heading
          // styles, פרק/סימן/משנה/דף are already handled above/below).
          const pPrNode = elem.getElementsByTagName('w:pPr')[0];
          const jcVal = pPrNode?.getElementsByTagName('w:jc')[0]?.getAttribute('w:val') ?? '';
          const isCentered = jcVal === 'center';
          let boldChars = 0;
          let totalChars = 0;
          const earlyRuns = elem.getElementsByTagName('w:r');
          for (let ri = 0; ri < earlyRuns.length; ri++) {
            const rPrEarly = earlyRuns[ri].getElementsByTagName('w:rPr')[0];
            const isBoldEarly = rPrEarly
              ? rPrEarly.getElementsByTagName('w:b').length > 0 ||
                rPrEarly.getElementsByTagName('w:bCs').length > 0
              : false;
            const tEarly = earlyRuns[ri].getElementsByTagName('w:t');
            let runChars = 0;
            for (let ti = 0; ti < tEarly.length; ti++) runChars += (tEarly[ti].textContent || '').length;
            totalChars += runChars;
            if (isBoldEarly) boldChars += runChars;
          }
          const sectionHeader = detectSectionHeader(text, {
            styleVal,
            isCentered,
            isBold: totalChars > 0 && boldChars / totalChars >= 0.6,
          });

          let role: ContentRole = 'main_source';
          let hierarchyLevel = 2;
          let shasStyleName: string | undefined;
          let simanNumber: string | undefined;
          let seifLetter: string | undefined;
          // v0.8.0 Part D — Yiddish structure kind + language, stamped on
          // the unit so the Yiddish paginator can partition on it.
          let yiddishKind: YiddishKind | undefined;
          let unitLanguage: 'he' | 'yi' | undefined;

          if (styleVal.includes('title') || styleVal.includes('heading 1') || text.startsWith('פרק ') || text.startsWith('פֶּרֶק ')) {
            role = 'chapter';
            hierarchyLevel = 1;
            // A Yiddish parsha heading ("פרשת בראשית" + Yiddish text).
            const parshaYid = classifyYiddishParagraph(text, styleVal);
            if (parshaYid && parshaYid.yiddishKind === 'tzenerene') {
              yiddishKind = 'tzenerene';
              unitLanguage = 'yi';
              shasStyleName = 'Tzenerene Parsha Heading';
            }
          } else if (styleVal.includes('heading 2') || ((text.startsWith('סימן ') || text.startsWith('סִימָן ')) && text.trim().split(/\s+/).length <= 10)) {
            role = 'siman';
            hierarchyLevel = 2;
          } else if (styleVal.includes('heading') || styleVal.includes('subheading')) {
            role = 'heading';
            // keep Word's level (Heading 2 = parsha, Heading 3 = section)
            const lvl = /heading\s*(\d)/.exec(styleVal);
            hierarchyLevel = lvl ? Math.max(2, Number(lvl[1])) : 2;
            // v0.8.0 Part D — a Yiddish heading (e.g. a Tzenerene /
            // parsha heading carrying a Heading style) is classified by
            // the Yiddish classifier: a parsha heading becomes a chapter,
            // a Tzenerene opening stays a heading. Yiddish body text
            // that merely carries a heading style keeps the heading role
            // but is still stamped with its language/kind.
            const yidHead = classifyYiddishParagraph(text, styleVal);
            if (yidHead && (yidHead.role === 'chapter' || yidHead.role === 'heading')) {
              role = yidHead.role;
              shasStyleName = yidHead.styleName;
              yiddishKind = yidHead.yiddishKind;
              unitLanguage = yidHead.language;
              hierarchyLevel = yidHead.role === 'chapter' ? 1 : 2;
            } else if (yidHead) {
              yiddishKind = yidHead.yiddishKind;
              unitLanguage = yidHead.language;
            }
          } else if (classifyShasParagraph(text, styleVal) !== null) {
            // v0.7.0 Part 3 (M2) — Vilna semantic recognition: Mishna,
            // Ein Mishpat / Ner Mitzvah / Torah Or / Masoret HaShas and
            // marginal references, by style name or opening words.
            const shas = classifyShasParagraph(text, styleVal)!;
            role = shas.role;
            shasStyleName = shas.styleName;
            hierarchyLevel = shas.role === 'main_source' ? 2 : 3;
          } else if (classifyYiddishParagraph(text, styleVal) !== null) {
            // v0.8.0 Part D — Yiddish semantic recognition: Tzenerene,
            // Chassidic commentary, Yiddish translation, Biur, and plain
            // Yiddish running text, by style name, opening words, or
            // Yiddish-only codepoints / function words.
            const yid = classifyYiddishParagraph(text, styleVal)!;
            role = yid.role;
            shasStyleName = yid.styleName;
            yiddishKind = yid.yiddishKind;
            unitLanguage = yid.language;
            hierarchyLevel = yid.role === 'main_source' ? 2 : 3;
          } else if (
            styleVal.includes('rashi') || text.startsWith('רש"י') || text.startsWith('רַשִׁ"י') ||
            // a dibbur heading (ד"ה) near the START marks a commentary
            // paragraph; drush that QUOTES "תוספות ד"ה …" mid-paragraph is
            // body text (Kedushat Levi import)
            /^\S*\s*\S*\s*ד"ה/.test(text.trim())
          ) {
            role = 'primary_comment';
            hierarchyLevel = 3;
          } else if (styleVal.includes('tosafot') || text.startsWith('תוספות') || text.startsWith('תּוֹסָפוֹת')) {
            role = 'secondary_comment';
            hierarchyLevel = 3;
          } else if (sectionHeader) {
            // v0.9.8 Phase 2 — new header cases only, placed AFTER the
            // existing classifiers so they win: a centred bold `דף` line
            // stays a page_element (classifyShasParagraph), a centred
            // bold dibbur line stays a commentary (rashi/tosafot
            // branches above), `משנה` stays main_source. What is left
            // for this branch: centred bold short lines → heading, and
            // `סעיף X` markers → siman (+ seifLetter).
            role = sectionHeader.role;
            hierarchyLevel = 2;
            if (sectionHeader.simanNumber) simanNumber = sectionHeader.simanNumber;
            if (sectionHeader.seifLetter) seifLetter = sectionHeader.seifLetter;
          } else if (styleVal.includes('list') || elem.getElementsByTagName('w:numPr').length > 0) {
            role = 'list_item';
            hierarchyLevel = 3;
          }

          detectedRoles.add(role);

          const unitId = `u-${cleanFileSlug}-${++orderIndex}`;
          let dibburHamatchil: string | undefined;

          // Detect Dibbur HaMatchil for commentaries OR commentary files imported before role override
          // 1. First check if the paragraph begins with explicit bold run(s) (<w:b/> or <w:bCs/>)
          const rNodes = elem.getElementsByTagName('w:r');
          let boldLead = '';
          for (let ri = 0; ri < rNodes.length; ri++) {
            const rPr = rNodes[ri].getElementsByTagName('w:rPr')[0];
            const isRunBold = rPr
              ? rPr.getElementsByTagName('w:b').length > 0 ||
                rPr.getElementsByTagName('w:bCs').length > 0
              : false;
            const tNodesRun = rNodes[ri].getElementsByTagName('w:t');
            let rTxt = '';
            for (let ti = 0; ti < tNodesRun.length; ti++) {
              rTxt += tNodesRun[ti].textContent || '';
            }
            if (isRunBold && rTxt) {
              boldLead += rTxt;
            } else if (rTxt.trim().length > 0) {
              break;
            }
          }
          const cleanBoldLead = boldLead
            .replace(/^[\s[\]()]+|[\s[\]().:—–-]+$/g, '')
            .replace(/^(?:רש["״]י|תוספות|תוס['׳]|ד["״]ה|בד["״]ה)\s+/g, '')
            .replace(/[\s.:—–-]+$/g, '')
            .trim();
          let dibburSourceUnitId: string | undefined;
          if (cleanBoldLead.length >= 2 && cleanBoldLead.length <= 65) {
            dibburHamatchil = cleanBoldLead;
          } else if (role === 'primary_comment' || role === 'secondary_comment' || fileName.includes('רש') || fileName.includes('תוס') || fileName.toLowerCase().includes('rashi') || fileName.toLowerCase().includes('tosafot')) {
            // 2. Check for standard rabbinic DH delimiters: colon (:), em-dash (—), en-dash (–), spaced hyphen ( - ), or period (. )
            const delimMatch = text.match(/^([^.:—–\n]{2,55}?)(?:\s*[:—–]|\s+-\s+|\.\s+)/);
            if (delimMatch && delimMatch[1]) {
              dibburHamatchil = delimMatch[1]
                .replace(/^[\s[\]()]+/g, '')
                .replace(/^(?:רש["״]י|תוספות|תוס['׳]|ד["״]ה|בד["״]ה)\s+/g, '')
                .trim();
            }
          }
          // 3. v0.9.0 Part C — dibbur hamatchil AUTOMATIC detection from
          // the source text: when a commentary paragraph carries no bold
          // lead and no delimiter, match its opening words against the
          // Gemara units already imported. The matched source unit
          // becomes the link target (not just "the last source seen").
          if (!dibburHamatchil && (role === 'primary_comment' || role === 'secondary_comment' || role === 'tertiary_comment')) {
            const found = detectDibburFromSource(
              text,
              units.filter(u => u.role === 'main_source')
            );
            if (found) {
              dibburHamatchil = found.dibbur;
              dibburSourceUnitId = found.sourceUnitId;
            }
          }

          // Extract structured TextRuns preserving <w:rPr> bold/italic/underline, Dibbur HaMatchil, and <w:footnoteReference> anchors
          const { runs: textRuns, footnoteAnchors } = this.extractTextRunsAndFootnoteAnchors(
            elem,
            role,
            text,
            unitId,
            dibburHamatchil,
            noteNumber
          );

          const unit: ContentUnit = {
            id: unitId,
            role,
            rawText: text,
            textRuns,
            styleName: shasStyleName ?? (styleVal || (role === 'chapter' ? 'Heading 1' : 'Normal')),
            order: orderIndex,
            hierarchyLevel,
            parentId: role === 'chapter' ? undefined : currentChapterId,
            dibburHamatchil,
            // v0.8.0 Part D — language + Yiddish kind. A paragraph the
            // role chain did not classify as Yiddish still gets language
            // 'yi' when detection is confident, so the Yiddish paginator
            // and the search engine treat it as Yiddish text.
            language:
              unitLanguage ?? (detectYiddish(text).isYiddish ? 'yi' : undefined),
            yiddishKind,
          };

          // v0.10.94 — the paragraph's hand formatting (see ContentUnit.wordDirect)
          try {
            const wd = wordDirectOf(elem);
            if (wd) unit.wordDirect = wd;
          } catch {
            /* only a hint */
          }

          // v0.9.8 Phase 2 — סעיף marker captured by detectSectionHeader.
          if (simanNumber) unit.simanNumber = simanNumber;
          if (seifLetter) unit.seifLetter = seifLetter;

          if (role === 'chapter') {
            currentChapterId = unitId;
            unit.chapterTitle = text;
          } else if (role === 'main_source') {
            currentSourceId = unitId;
          }

          // Create Rav-Text link if commentary follows source.
          // v0.9.0 Part C — when the dibbur was detected from the source
          // text, the link points at the MATCHED source unit, not merely
          // the last source unit seen in document order.
          const linkSourceId = dibburSourceUnitId ?? currentSourceId;
          if ((role === 'primary_comment' || role === 'secondary_comment') && linkSourceId && dibburHamatchil) {
            links.push({
              linkId: `link-${links.length + 1}`,
              sourceUnitId: linkSourceId,
              commentaryUnitId: unitId,
              dibburHamatchil,
              isUserLocked: false,
              confidenceScore: 0.95,
              sourceSnippet: '',
              commentarySnippet: text.substring(0, 50),
              commentaryType:
                yiddishKind && yiddishKind !== 'hebrew_source'
                  ? 'Yiddish'
                  : role === 'primary_comment'
                    ? 'Rashi'
                    : 'Tosafot',
            });
          }

          // v0.9.8 Phase 2 — structured dibbur token wrapping the
          // detection above (existing behaviour untouched: the token
          // only records what was already found, for the later
          // CommentaryLinkerEngine). Tertiary commentaries get a node
          // too, even though the v0.9.7 link block only links primary/
          // secondary — the node carries no link by itself.
          if (dibburHamatchil) {
            const dibburNode = tokenizeDibbur(text, unitId, {
              boldLead: cleanBoldLead || undefined,
              sourceUnits: units.filter(u => u.role === 'main_source'),
              knownDibbur: dibburHamatchil,
              targetAnchorId: linkSourceId,
            });
            if (dibburNode) unit.dibburNode = dibburNode;
          }

          units.push(unit);

          // Footnote / endnote units for every reference in this paragraph
          pushNoteUnits(footnoteAnchors, unitId);

          // v0.8.0 Part E: inline images in this paragraph follow the text
          // unit (document order), as their own image units.
          pushImageUnits(paragraphImages);
        }
      }
    }

    // v0.8.0 Part D — document-level Yiddish context: a bare parsha
    // heading ("פרשת בראשית" with a plain Heading style) is ambiguous
    // paragraph-by-paragraph, but in a document whose text units are
    // mostly Yiddish it is a Tzenerene heading. Stamp those headings
    // (and only those) so the Yiddish paginator treats them as Yiddish.
    const yiddishUnits = units.filter(u => u.language === 'yi').length;
    const textUnitCount = units.filter(u => u.role !== 'footnote' && u.role !== 'table').length;
    if (textUnitCount > 0 && yiddishUnits * 2 > textUnitCount) {
      for (const u of units) {
        if (
          !u.yiddishKind &&
          (u.role === 'chapter' || u.role === 'heading') &&
          /^(פרשת|פרשה|פ׳)\s+\S+/.test(u.rawText.trim())
        ) {
          u.yiddishKind = 'tzenerene';
          u.language = 'yi';
        }
      }
    }

    // Layout training T8 — brace-tagged sources ({9…9} title, {2…2} perek,
    // {3…3} subtitle, {key: value} metadata): tags decide the structure.
    let braceMeta: Record<string, string> = {};
    if (looksBraceTagged(units)) {
      const tagged = applyBraceTags(units);
      units.splice(0, units.length, ...tagged.units);
      braceMeta = tagged.metadata;
      for (const w of tagged.warnings) importWarnings.push(w);
    }

    // v0.9.8 Phase 2 — second pass over the parsed units: citation
    // spans, small-type citations, and (Shulchan Aruch context only)
    // Rema glosses. Runs are split at span boundaries and flagged; the
    // typesetter renders citations slightly smaller and Rema glosses in
    // Rashi script (see typesetter-core.shapeContentUnit).
    const modalSize = computeModalFontSizePt(units);
    const remaContext = isShulchanAruchContext(fileName, units);
    for (const u of units) {
      if (!u.textRuns || u.textRuns.length === 0) continue;
      if (u.role === 'footnote' || u.role === 'table' || u.role === 'image') continue;
      const citationSpans = findCitationSpans(u.rawText);
      if (citationSpans.length > 0) {
        u.textRuns = splitRunsBySpans(u.textRuns, citationSpans, 'isCitation');
      }
      if (modalSize) {
        for (const r of u.textRuns) {
          if (r.fontSizePt && r.fontSizePt < modalSize * 0.8) r.isCitation = true;
        }
      }
      if (remaContext && u.role === 'main_source') {
        const remaSpans = findRemaGlossSpans(u.rawText);
        if (remaSpans.length > 0) {
          u.textRuns = splitRunsBySpans(u.textRuns, remaSpans, 'isRemaGloss');
          u.hasRemaGloss = true;
        }
      }
    }

    // Post-Import Integrity Check (Section 7 of Master Prompt)
    const validation = this.validateDocumentIntegrity(units, links);
    // v0.8.0 Part E: dropped images are a validation warning, never a
    // silent loss — the import modal shows them before the import lands.
    for (const dropped of droppedImages) {
      validation.warnings.push(dropped);
    }
    for (const w of importWarnings) validation.warnings.push(w);

    return {
      fileName,
      units,
      links,
      validation,
      metadata: {
        title: braceMeta.title?.trim() || fileName.replace(/\.[^/.]+$/, ''),
        totalParagraphs,
        hasNikud,
        hasTaamim,
        hasFootnotes: footnotesMap.size > 0,
        hasTables: detectedRoles.has('table'),
        hasImages: detectedRoles.has('image'),
        droppedImages,
        detectedRoles: Array.from(detectedRoles),
      },
    };
  }

  /**
   * Extracts structured TextRun[] and exact <w:footnoteReference> anchors from a DOCX <w:p> element,
   * preserving <w:b>, <w:i>, <w:u>, tagging Dibbur HaMatchil lead phrases, and attaching each
   * <w:footnoteReference w:id="..."> to the exact preceding word/TextRun without flattening.
   */
  public static extractTextRunsAndFootnoteAnchors(
    pElem: Element,
    role: ContentRole,
    fullText: string,
    unitId: string,
    dibburHamatchil?: string,
    /** v0.10.41 — the printed number of a note (order of appearance). */
    noteNumber?: (kind: 'footnote' | 'endnote', id: string) => number
  ): {
    runs: TextRun[];
    footnoteAnchors: Array<{
      docxFootnoteId: string;
      footnoteUnitId: string;
      anchorWordIndex: number;
      /** v0.9.8 Phase 2 — exact character offset in the paragraph text. */
      anchorCharOffset: number;
      kind?: 'footnote' | 'endnote';
      number?: number;
      customMark?: string;
    }>;
  } {
    const rNodes = pElem.getElementsByTagName('w:r');
    const runs: TextRun[] = [];
    const footnoteAnchors: Array<{
      docxFootnoteId: string;
      footnoteUnitId: string;
      anchorWordIndex: number;
      anchorCharOffset: number;
      kind?: 'footnote' | 'endnote';
      number?: number;
      customMark?: string;
    }> = [];
    let cumulativeWordCount = 0;
    // v0.9.8 Phase 2 — character offset of the text seen so far in this
    // paragraph (footnote anchors bind to it, not just to a word index).
    let cumulativeCharCount = 0;

    for (let i = 0; i < rNodes.length; i++) {
      const rElem = rNodes[i];
      let runText = docxRunText(rElem);
      // v0.10.41 — a custom note mark ("*") is the note's mark, not text
      const customMark = isCustomMarkRun(rElem) ? runText.trim() : undefined;
      if (customMark !== undefined) runText = '';

      const rPr = rElem.getElementsByTagName('w:rPr')[0];
      const isBold = rPr
        ? rPr.getElementsByTagName('w:b').length > 0 ||
          rPr.getElementsByTagName('w:bCs').length > 0
        : false;
      const isItalic = rPr
        ? rPr.getElementsByTagName('w:i').length > 0 ||
          rPr.getElementsByTagName('w:iCs').length > 0
        : false;
      const isUnderline = rPr ? rPr.getElementsByTagName('w:u').length > 0 : false;
      // v0.9.8 Phase 2 — keep the Word point size (w:sz survives the
      // dirty-override strip): small type marks citations.
      const fontSizePt = runFontSizePt(rPr);

      if (runText) {
        const wordTokens = runText.trim().split(/\s+/).filter(Boolean);
        const isLeadingDibburRun =
          runs.length === 0 &&
          isBold &&
          (role === 'primary_comment' ||
            role === 'secondary_comment' ||
            Boolean(dibburHamatchil));
        cumulativeWordCount += wordTokens.length;
        cumulativeCharCount += runText.length;
        runs.push({
          text: runText,
          isBold,
          isDibbur: isLeadingDibburRun,
          isItalic,
          isUnderline,
          fontSizePt,
        });
      }

      // Inspect <w:footnoteReference> / <w:endnoteReference> inside this <w:r>
      for (const kind of ['footnote', 'endnote'] as const) {
        const refs = rElem.getElementsByTagName(`w:${kind}Reference`);
        for (let f = 0; f < refs.length; f++) {
          const fnId = refs[f].getAttribute('w:id') || '';
          if (!fnId || fnId === '-1' || fnId === '0') continue;
          const footnoteUnitId = `${kind === 'endnote' ? 'en' : 'fn'}-${unitId}-${fnId}`;
          const anchorWordIndex = Math.max(0, cumulativeWordCount - 1);
          const anchorCharOffset = cumulativeCharCount;
          // a custom-marked note takes no number (as in Word)
          const number = customMark ? undefined : noteNumber ? noteNumber(kind, fnId) : Number(fnId) || undefined;
          footnoteAnchors.push({
            docxFootnoteId: fnId,
            footnoteUnitId,
            anchorWordIndex,
            anchorCharOffset,
            kind,
            ...(number !== undefined ? { number } : {}),
            ...(customMark ? { customMark } : {}),
          });
          // Attach the reference onto the current or immediately preceding TextRun
          if (runs.length > 0) {
            const targetRun = runs[runs.length - 1];
            targetRun.footnoteMarker = customMark || (number ?? fnId);
            targetRun.footnoteUnitId = footnoteUnitId;
            targetRun.footnoteAnchorWordIndex = anchorWordIndex;
            targetRun.footnoteAnchorCharOffset = anchorCharOffset;
          }
        }
      }
    }

    if (runs.length === 0 || (dibburHamatchil && !runs.some(r => r.isBold || r.isDibbur))) {
      const builtRuns = this.buildRunsFromRawText(fullText, role, dibburHamatchil);
      // Re-attach any extracted footnote anchors to the corresponding word position in builtRuns
      if (footnoteAnchors.length > 0 && builtRuns.length > 0) {
        let wordCursor = 0;
        for (const br of builtRuns) {
          const wCount = br.text.trim().split(/\s+/).filter(Boolean).length;
          for (const fa of footnoteAnchors) {
            if (fa.anchorWordIndex >= wordCursor && fa.anchorWordIndex < wordCursor + wCount) {
              br.footnoteMarker = fa.customMark || (fa.number ?? (Number(fa.docxFootnoteId) || fa.docxFootnoteId));
              br.footnoteUnitId = fa.footnoteUnitId;
              br.footnoteAnchorWordIndex = fa.anchorWordIndex;
              br.footnoteAnchorCharOffset = fa.anchorCharOffset;
            }
          }
          wordCursor += wCount;
        }
      }
      return { runs: builtRuns, footnoteAnchors };
    }

    return { runs, footnoteAnchors };
  }

  /**
   * Backward-compatible wrapper returning TextRun[]
   */
  public static extractTextRunsFromParagraph(
    pElem: Element,
    role: ContentRole,
    fullText: string,
    dibburHamatchil?: string
  ): TextRun[] {
    return this.extractTextRunsAndFootnoteAnchors(
      pElem,
      role,
      fullText,
      'u-temp',
      dibburHamatchil
    ).runs;
  }

  /**
   * Builds structured TextRun[] from rawText + dibburHamatchil (also detects inline "ד״ה ..." or "סעיף ..." segments)
   */
  public static buildRunsFromRawText(
    rawText: string,
    role: ContentRole,
    dibburHamatchil?: string
  ): TextRun[] {
    if (!rawText) return [];
    const isComment =
      role === 'primary_comment' ||
      role === 'secondary_comment' ||
      role === 'tertiary_comment' ||
      role === 'dibbur_hamatchil';

    if (isComment) {
      // Split on multiple Dibbur HaMatchil markers if a single unit contains multiple Dibburim
      // (e.g. "ד״ה ...:" or "ד\"ה ... —" or multiple paragraphs/sentences starting with a Dibbur)
      // or highlight the leading Dibbur up to and including the colon ':' or dash '—'
      // v0.10.85 (the user's document: "one side regular, the other bold")
      // — a dibbur opens the unit or follows the colon that ends the comment
      // before it, and runs to its period / dash. (The old pattern took any
      // short sentence AFTER a period up to a colon — the END of a comment —
      // so random sentences came out bold, more in one column than the other.)
      // A dibbur inside the unit (not at its start) is a "ד״ה …", one opened
      // by a "(ז)" marker (a plain sentence after a colon is not one).
      const multiDibburRegex = /(?:^|(?<=[:׃]\s+))((?:\([א-ת"״׳']{1,4}\)\s*)?(?:ד["״]ה\s+[^:.—–]{1,40}[.:—–]|[^.:—–()[\]]{2,40}(?:[.—–]|\s-\s)))/g;
      const matches = Array.from(rawText.matchAll(multiDibburRegex)).filter(
        m => (m.index ?? 0) === 0 || /^\(|^ד["״]ה/.test(m[0])
      );

      if (matches.length > 1) {
        const runs: TextRun[] = [];
        let lastIndex = 0;
        for (const match of matches) {
          const matchStart = match.index ?? 0;
          const matchText = match[0];
          if (matchStart > lastIndex) {
            runs.push({
              text: rawText.substring(lastIndex, matchStart),
              isBold: false,
              isDibbur: false,
            });
          }
          runs.push({
            text: matchText,
            isBold: true,
            isDibbur: true,
          });
          lastIndex = matchStart + matchText.length;
        }
        if (lastIndex < rawText.length) {
          runs.push({
            text: rawText.substring(lastIndex),
            isBold: false,
            isDibbur: false,
          });
        }
        return runs;
      }

      const colonIdx = rawText.indexOf(':');
      const dashIdx = rawText.indexOf('—');
      let splitIdx = -1;

      if (dibburHamatchil && rawText.startsWith(dibburHamatchil)) {
        const afterDibbur = rawText.substring(dibburHamatchil.length);
        const punctMatch = afterDibbur.match(/^(\s*[:—.-])/);
        splitIdx = dibburHamatchil.length + (punctMatch ? punctMatch[0].length : 0);
      } else {
        // v0.10.85 — the dibbur ends at its FIRST period / colon / dash
        // (it took the colon even past a period: "ויברך אתם. לפי …:")
        const m = /^[^.:—–]{2,44}?(?:[.:—–]|\s-\s)/.exec(rawText);
        if (m) splitIdx = m[0].length;
        else if (colonIdx > 0 && colonIdx < 45) splitIdx = colonIdx + 1;
        else if (dashIdx > 0 && dashIdx < 45) splitIdx = dashIdx + 1;
      }

      if (splitIdx > 0 && splitIdx < rawText.length) {
        return [
          {
            text: rawText.substring(0, splitIdx),
            isBold: true,
            isDibbur: true,
          },
          {
            text: rawText.substring(splitIdx),
            isBold: false,
            isDibbur: false,
          },
        ];
      }
    }

    if (role === 'chapter' || role === 'heading' || role === 'main_title' || role === 'siman') {
      return [{ text: rawText, isBold: true }];
    }

    // Highlight lead "מתניתין:" or "גמרא:" or "סעיף א:" in main_source
    const leadMatch = rawText.match(/^(מתניתין:|גמרא:|סעיף\s+[א-ת]+:)\s*/);
    if (leadMatch) {
      const leadLen = leadMatch[0].length;
      return [
        { text: rawText.substring(0, leadLen), isBold: true },
        { text: rawText.substring(leadLen), isBold: false },
      ];
    }

    return [{ text: rawText, isBold: false }];
  }

  private static parseTableElement(tableElem: Element, orderIndex: number): ContentUnit {
    const tableId = `tbl-${orderIndex}`;
    const trNodes = tableElem.getElementsByTagName('w:tr');
    const rows = [];
    let maxCols = 0;

    for (let r = 0; r < trNodes.length; r++) {
      const tcNodes = trNodes[r].getElementsByTagName('w:tc');
      const cells = [];
      maxCols = Math.max(maxCols, tcNodes.length);

      for (let c = 0; c < tcNodes.length; c++) {
        const tNodes = tcNodes[c].getElementsByTagName('w:t');
        let cellText = '';
        for (let t = 0; t < tNodes.length; t++) {
          cellText += tNodes[t].textContent || '';
        }
        cells.push({
          id: `${tableId}-r${r + 1}-c${c + 1}`,
          content: cellText.trim(),
          colSpan: 1,
          rowSpan: 1,
        });
      }

      rows.push({
        id: `${tableId}-r${r + 1}`,
        cells,
        isHeader: r === 0,
      });
    }

    const tableData: TableData = {
      id: tableId,
      rows,
      colCount: maxCols,
    };

    return {
      id: tableId,
      role: 'table',
      rawText: `[טבלה: ${rows.length} שורות, ${maxCols} עמודות]`,
      styleName: 'Table Normal',
      order: orderIndex,
      hierarchyLevel: 3,
      tableData,
    };
  }

  /**
   * Post-Import Integrity Validation (Section 7)
   */
  public static validateDocumentIntegrity(units: ContentUnit[], links: RavTextLink[]): ValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];
    const unitIds = new Set<string>();

    let totalFootnotes = 0;
    let totalTables = 0;
    let totalImages = 0;

    for (const unit of units) {
      // 1. Check for duplicate IDs
      if (unitIds.has(unit.id)) {
        errors.push(`Duplicate ContentUnit ID detected: '${unit.id}'.`);
      }
      unitIds.add(unit.id);

      if (unit.role === 'footnote') totalFootnotes++;
      if (unit.role === 'table') totalTables++;
      if (unit.role === 'image') totalImages++;

      // 2. Validate Nikud & Taamim combining marks
      if (unit.rawText) {
        let hasBaseConsonant = false;
        const chars = Array.from(unit.rawText);
        for (let i = 0; i < chars.length; i++) {
          const cp = chars[i].codePointAt(0) || 0;
          if (cp >= 0x05D0 && cp <= 0x05EA) {
            hasBaseConsonant = true;
          } else if (
            (cp >= 0x0591 && cp <= 0x05BD) ||
            cp === 0x05BF ||
            cp === 0x05C1 ||
            cp === 0x05C2 ||
            cp === 0x05C4 ||
            cp === 0x05C5 ||
            cp === 0x05C7
          ) {
            if (!hasBaseConsonant) {
              errors.push(`Orphan diacritic U+${cp.toString(16).toUpperCase()} detected at index ${i} in unit '${unit.id}'.`);
            }
          } else {
            hasBaseConsonant = false;
          }
        }
      }

      // 3. Validate Tables
      if (unit.tableData) {
        if (unit.tableData.rows.length === 0) {
          warnings.push(`Table '${unit.id}' contains no rows.`);
        }
      }
    }

    // 4. Validate Rav-Text Links
    for (const link of links) {
      if (!unitIds.has(link.sourceUnitId)) {
        errors.push(`Rav-Text Link '${link.linkId}' references missing source unit '${link.sourceUnitId}'.`);
      }
      if (!unitIds.has(link.commentaryUnitId)) {
        errors.push(`Rav-Text Link '${link.linkId}' references missing commentary unit '${link.commentaryUnitId}'.`);
      }
    }

    return {
      passed: errors.length === 0,
      totalUnits: units.length,
      totalLinks: links.length,
      totalFootnotes,
      totalTables,
      totalImages,
      errors,
      warnings,
    };
  }

  public static getSampleBerakhot(): ContentUnit[] {
    return [
      {
        id: 'unit-ch-1',
        role: 'chapter',
        rawText: 'מַסֶּכֶת בְּרָכוֹת — פֶּרֶק רִאשׁוֹן: מֵאֵימָתַי',
        styleName: 'Chapter-Title',
        order: 1,
        hierarchyLevel: 1,
        chapterTitle: 'מסכת ברכות · פרק ראשון: מאימתי',
      },
      {
        id: 'unit-gemara-1',
        role: 'main_source',
        rawText: 'מתניתין: מֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּעַרְבִית? מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִים לֶאֱכֹל בִּתְרוּמָתָן, עַד סוֹף הָאַשְׁמוּרָה הָרִאשׁוֹנָה, דִּבְרֵי רַבִּי אֱלִיעֶזֶר. וַחֲכָמִים אוֹמְרִים: עַד חֲצוֹת. רַבָּן גַּמְלִיאֵל אוֹמֵר: עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר.',
        styleName: 'Gemara-Source',
        order: 2,
        hierarchyLevel: 2,
        parentId: 'unit-ch-1',
      },
      {
        id: 'unit-gemara-2',
        role: 'main_source',
        rawText: 'מַעֲשֶׂה שֶׁבָּאוּ בָנָיו מִבֵּית הַמִּשְׁתֶּה, אָמְרוּ לוֹ: לֹא קָרִינוּ אֶת שְׁמַע. אָמַר לָהֶם: אִם לֹא עָלָה עַמּוּד הַשַּׁחַר, חַיָּבִין אַתֶּם לִקְרוֹת. וְלֹא זוֹ בִּלְבַד, אֶלָּא כָּל מַה שֶּׁאָמְרוּ חֲכָמִים "עַד חֲצוֹת" — מִצְוָתָן עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר׃',
        styleName: 'Gemara-Source',
        order: 3,
        hierarchyLevel: 2,
        parentId: 'unit-ch-1',
      },
      {
        id: 'unit-gemara-3',
        role: 'main_source',
        rawText: 'גמרא: תָּנָא הֵיכָא קָאֵי דְּקָתָנֵי "מֵאֵימָתַי"? וְתוּ, מַאי שְׁנָא דְּתָנֵי דְּעַרְבִית בְּרֵישָׁא, לִתְנֵי דְּשַׁחֲרִית בְּרֵישָׁא! תַּנָּא אַקְּרָא קָאֵי, דִּכְתִיב: "בְּשָׁכְבְּךָ וּבְקוּמֶךָ", וְהָכִי קָתָנֵי: זְמַן קְרִיאַת שְׁמַע דִּשְׁכִיבָה אֵימַת — מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִין לֶאֱכֹל בִּתְרוּמָתָן. וְאִי בָּעֵית אֵימָא: יָלֵיף מִבְּרִיָּתוֹ שֶׁל עוֹלָם, דִּכְתִיב: "וַיְהִי עֶרֶב וַיְהִי בֹקֶר יוֹם אֶחָד".',
        styleName: 'Gemara-Source',
        order: 4,
        hierarchyLevel: 2,
        parentId: 'unit-ch-1',
      },
      {
        id: 'unit-gemara-4',
        role: 'main_source',
        rawText: 'אִי הָכִי, סֵיפָא דְּקָתָנֵי: "בַּשַּׁחַר מְבָרֵךְ שְׁתַּיִם לְפָנֶיהָ וְאַחַת לְאַחֲרֶיהָ, וּבָעֶרֶב מְבָרֵךְ שְׁתַּיִם לְפָנֶיהָ וּשְׁתַּיִם לְאַחֲרֶיהָ", לִתְנֵי דְּעַרְבִית בְּרֵישָׁא! תַּנָּא פָּתַח בְּעַרְבִית וַהֲדַר תָּנֵי בְּשַׁחֲרִית, עַד דְּקָאֵי בְּשַׁחֲרִית פָּרֵישׁ מִילֵּי דְּשַׁחֲרִית, וַהֲדַר פָּרֵישׁ מִילֵּי דְּעַרְבִית.',
        styleName: 'Gemara-Source',
        order: 5,
        hierarchyLevel: 2,
        parentId: 'unit-ch-1',
      },
      {
        id: 'unit-rashi-1',
        role: 'primary_comment',
        rawText: 'מֵאֵימָתַי: מֵאֵיזֶה זְמַן. וְלֹא קָתָנֵי "מִשָּׁעָה שֶׁהַכּוֹכָבִים יוֹצְאִים", לְאַשְׁמְעִינַן מִלְּתָא אַגַּב אוֹרְחֵיהּ, דְּהַכֹּהֲנִים שֶׁנִּטְמְאוּ וְטָבְלוּ בַּיּוֹם וְהֶעֱרִיב שִׁמְשָׁן טְהוֹרִים לֶאֱכֹל בִּתְרוּמָה לְעֵת עֶרֶב, וְהוּא צֵאת הַכּוֹכָבִים, וְלִמְדָנוּ שֶׁבִּיאַת הַשֶּׁמֶשׁ מְעַכַּבְתּוֹ וְאֵין כַּפָּרָתוֹ מְעַכַּבְתּוֹ.',
        styleName: 'Rashi-Script',
        order: 6,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'מֵאֵימָתַי',
        linkedSourceId: 'unit-gemara-1',
      },
      {
        id: 'unit-rashi-2',
        role: 'primary_comment',
        rawText: 'שֶׁהַכֹּהֲנִים נִכְנָסִים: שֶׁנֶּאֱמַר "וּבָא הַשֶּׁמֶשׁ וְטָהֵר וְאַחַר יֹאכַל מִן הַקֳּדָשִׁים". בִּיאַת שִׁמְשׁוֹ מְעַכַּבְתּוֹ מִלֶּאֱכֹל בִּתְרוּמָה וְאֵין כַּפָּרָתוֹ מְעַכַּבְתּוֹ מִלֶּאֱכֹל. וְסֵדֶר טָהֳרָתָם כָּתוּב בְּפָרָשַׁת אֱמֹר אֶל הַכֹּהֲנִים שֶׁטּוֹבֵל וּמַעֲרִיב שִׁמְשׁוֹ.',
        styleName: 'Rashi-Script',
        order: 7,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'שֶׁהַכֹּהֲנִים נִכְנָסִים',
        linkedSourceId: 'unit-gemara-1',
      },
      {
        id: 'unit-rashi-3',
        role: 'primary_comment',
        rawText: 'עַד סוֹף הָאַשְׁמוּרָה: שְׁלִישִׁית הַלַּיְלָה, שֶׁהַלַּיְלָה נֶחֱלָק לְשָׁלֹשׁ מִשְׁמָרוֹת, וְאַחַר כָּךְ אֵינוֹ זְמַן שְׁכִיבָה אֶלָּא קִימָה. וַחֲכָמִים אוֹמְרִים עַד חֲצוֹת — סְבִירָא לְהוּ כְּרַבָּן גַּמְלִיאֵל, וְלֹא אָמְרוּ חֲצוֹת אֶלָּא כְּדֵי לְהַרְחִיק אֶת הָאָדָם מִן הָעֲבֵרָה שֶׁלֹּא יֹאמַר עוֹד יֵשׁ לִי שָׁעוֹת.',
        styleName: 'Rashi-Script',
        order: 8,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'עַד סוֹף הָאַשְׁמוּרָה',
        linkedSourceId: 'unit-gemara-1',
      },
      {
        id: 'unit-rashi-4',
        role: 'primary_comment',
        rawText: 'הֵיכָא קָאֵי: בְּאֵיזֶה מָקוֹם עָמַד שֶׁהֻצְרַךְ לִשְׁאוֹל מֵאֵימָתַי קוֹרִין, שֶׁמַּשְׁמָע שֶׁהוּא דָּבָר פָּשׁוּט וּמֻסְכָּם שֶׁצָּרִיךְ לִקְרוֹת וְלֹא חָסַר אֶלָּא קְבִיעַת הַזְּמַן לְבַד, וְעוֹד לָמָּה שָׁנָה קְרִיאַת שְׁמַע שֶׁל עַרְבִית תְּחִלָּה וְלֹא שָׁנָה שֶׁל שַׁחֲרִית.',
        styleName: 'Rashi-Script',
        order: 9,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'הֵיכָא קָאֵי',
        linkedSourceId: 'unit-gemara-3',
      },
      {
        id: 'unit-rashi-5',
        role: 'primary_comment',
        rawText: 'אַקְּרָא קָאֵי: עַל הַפָּסוּק הַכָּתוּב בַּתּוֹרָה הוּא נִסְמָךְ, שֶׁנֶּאֱמַר "וְשִׁנַּנְתָּם לְבָנֶיךָ וְדִבַּרְתָּ בָּם בְּשִׁבְתְּךָ בְּבֵיתֶךָ וּבְלֶכְתְּךָ בַדֶּרֶךְ וּבְשָׁכְבְּךָ וּבְקוּמֶךָ", וְהִקְדִּים הַכָּתוּב "בְּשָׁכְבְּךָ" שֶׁהוּא הַלַּיְלָה לִפְנֵי "בְקוּמֶךָ" שֶׁהוּא הַיּוֹם.',
        styleName: 'Rashi-Script',
        order: 10,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'אַקְּרָא קָאֵי',
        linkedSourceId: 'unit-gemara-3',
      },
      {
        id: 'unit-tosafot-1',
        role: 'secondary_comment',
        rawText: 'מֵאֵימָתַי קוֹרִין: תָּנָא הֵיכָא קָאֵי דְּקָתָנֵי מֵאֵימָתַי, וְתוּ מַאי שְׁנָא דְּתָנֵי דְּעַרְבִית בְּרֵישָׁא? תַּנָּא אַקְּרָא קָאֵי, דִּכְתִיב "בְּשָׁכְבְּךָ וּבְקוּמֶךָ", וְהָכִי קָתָנֵי: זְמַן קְרִיאַת שְׁמַע דִּשְׁכִיבָה אֵימַת — מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִין לֶאֱכֹל בִּתְרוּמָתָן. וְתֵימַהּ לְרִבָּ״ם דְּלָמָּה לֹא פָּתַח בִּתְפִלָּה תְּחִלָּה, וְיֵשׁ לוֹמַר שֶׁקְּרִיאַת שְׁמַע דְּאוֹרַיְתָא עֲדִיפָא לֵיהּ לְאַקְדּוֹמֵי.',
        styleName: 'Tosafot-Square',
        order: 11,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'מֵאֵימָתַי קוֹרִין',
        linkedSourceId: 'unit-gemara-1',
      },
      {
        id: 'unit-tosafot-2',
        role: 'secondary_comment',
        rawText: 'וְאִי בָּעֵית אֵימָא: יָלֵיף מִבְּרִיָּתוֹ שֶׁל עוֹלָם, דִּכְתִיב "וַיְהִי עֶרֶב וַיְהִי בֹקֶר יוֹם אֶחָד". וְאַף עַל גַּב דִּבְתָמִיד שָׁנִינָה שֶׁל שַׁחַר בְּרֵישָׁא, הָתָם מִשּׁוּם דִּכְתִיב "אֶת הַכֶּבֶשׂ אֶחָד תַּעֲשֶׂה בַבֹּקֶר", אֲבָל בִּבְרִיָּתוֹ שֶׁל עוֹלָם הַלַּיְלָה קָדַם לַיּוֹם וְכֵן בְּכָל מִצְוֹת הַתְּלוּיוֹת בַּזְּמַן.',
        styleName: 'Tosafot-Square',
        order: 12,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'וְאִי בָּעֵית אֵימָא',
        linkedSourceId: 'unit-gemara-3',
      },
      {
        id: 'unit-tosafot-3',
        role: 'secondary_comment',
        rawText: 'מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִין: פֵּרֵשׁ רַשִׁ״י שֶׁהוּא צֵאת הַכּוֹכָבִים. וְהִקְשׁוּ הַתּוֹסָפוֹת דְּהָא אָמְרִינַן בִּבְרָכוֹת קוֹרֵא אָדָם קְרִיאַת שְׁמַע מִבְּעוֹד יוֹם, וְתֵרְצוּ דְּהָתָם בְּצִבּוּר מִשּׁוּם טִרְחָא דְּצִבּוּרָא, אֲבָל לְכַתְּחִלָּה זְמַנָּהּ מִשֶּׁיֵּצְאוּ שְׁלֹשָׁה כּוֹכָבִים בֵּינוֹנִיִּים.',
        styleName: 'Tosafot-Square',
        order: 13,
        hierarchyLevel: 3,
        parentId: 'unit-ch-1',
        dibburHamatchil: 'מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִין',
        linkedSourceId: 'unit-gemara-1',
      },
      {
        id: 'unit-fn-1',
        role: 'footnote',
        rawText: '1. ויקרא כב, ז: "וּבָא הַשֶּׁמֶשׁ וְטָהֵר וְאַחַר יֹאכַל מִן הַקֳּדָשִׁים כִּי לַחְמוֹ הוּא".',
        styleName: 'Footnote',
        order: 14,
        hierarchyLevel: 4,
        parentId: 'unit-rashi-2',
        footnoteNumber: 1,
      },
      {
        id: 'unit-fn-2',
        role: 'footnote',
        rawText: '2. דברים ו, ז: "וְשִׁנַּנְתָּם לְבָנֶיךָ וְדִבַּרְתָּ בָּם בְּשִׁבְתְּךָ בְּבֵיתֶךָ וּבְלֶכְתְּךָ בַדֶּרֶךְ וּבְשָׁכְבְּךָ וּבְקוּמֶךָ".',
        styleName: 'Footnote',
        order: 15,
        hierarchyLevel: 4,
        parentId: 'unit-gemara-3',
        footnoteNumber: 2,
      },
    ];
  }

  public static getSampleBereishit(): ContentUnit[] {
    return [
      {
        id: 'unit-ch-ber',
        role: 'chapter',
        rawText: 'פָּרָשַׁת בְּרֵאשִׁית — פֶּרֶק א׳',
        styleName: 'Chapter-Title',
        order: 1,
        hierarchyLevel: 1,
        chapterTitle: 'פרשת בראשית — פרק א',
      },
      {
        id: 'unit-chumash-1',
        role: 'main_source',
        rawText: 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃ וְהָאָ֗רֶץ הָיְתָ֥ה תֹ֙הוּ֙ וָבֹ֔הוּ וְחֹ֖שֶׁךְ עַל־פְּנֵ֣י תְה֑וֹם וְר֣וּחַ אֱלֹהִ֔ים מְרַחֶ֖פֶת עַל־פְּנֵ֥י הַמָּֽיִם׃ וַיֹּ֥אמֶר אֱלֹהִ֖ים יְהִ֣י א֑וֹר וַֽיְהִי־אֽוֹר׃',
        styleName: 'Chumash-Source',
        order: 2,
        hierarchyLevel: 2,
        parentId: 'unit-ch-ber',
      },
      {
        id: 'unit-rashi-chumash-1',
        role: 'primary_comment',
        rawText: 'בְּרֵאשִׁית: אָמַר רַבִּי יִצְחָק, לֹא הָיָה צָרִיךְ לְהַתְחִיל אֶת הַתּוֹרָה אֶלָּא מֵ"הַחֹדֶשׁ הַזֶּה לָכֶם", שֶׁהִיא מִצְוָה רִאשׁוֹנָה שֶׁנִּצְטַוּוּ בָּהּ יִשְׂרָאֵל. וּמַה טַּעַם פָּתַח בִּבְרֵאשִׁית? מִשּׁוּם "כֹּחַ מַעֲשָׂיו הִגִּיד לְעַמּוֹ לָתֵת לָהֶם נַחֲלַת גּוֹיִם", שֶׁאִם יֹאמְרוּ אֻמּוֹת הָעוֹלָם לְיִשְׂרָאֵל: לִסְטִים אַתֶּם שֶׁכְּבַשְׁתֶּם אַרְצוֹת שִׁבְעָה גּוֹיִם! הֵם אוֹמְרִים לָהֶם: כָּל הָאָרֶץ שֶׁל הַקָּדוֹשׁ בָּרוּךְ הוּא הִיא, הוּא בְּרָאָהּ וּנְתָנָהּ לַאֲשֶׁר יָשַׁר בְּעֵינָיו.',
        styleName: 'Rashi-Chumash',
        order: 3,
        hierarchyLevel: 3,
        parentId: 'unit-ch-ber',
        dibburHamatchil: 'בְּרֵאשִׁית',
        linkedSourceId: 'unit-chumash-1',
      },
      {
        id: 'unit-onkelos-1',
        role: 'secondary_comment',
        rawText: 'בְּקַדְמִין בְּרָא יְיָ יָת שְׁמַיָּא וְיָת אַרְעָא׃ וְאַרְעָא הֲוָת צַדְיָא וְרֵיקָנְיָא וַחֲשׁוֹכָא עַל אַפֵּי תְהוֹמָא וְרוּחָא מִן קֳדָם יְיָ מְנַשְּׁבָא עַל אַפֵּי מַיָּא׃ וַאֲמַר יְיָ יְהֵי נְהוֹרָא וַהֲוָה נְהוֹרָא׃',
        styleName: 'Targum-Onkelos',
        order: 4,
        hierarchyLevel: 3,
        parentId: 'unit-ch-ber',
        dibburHamatchil: 'בְּקַדְמִין',
        linkedSourceId: 'unit-chumash-1',
      },
    ];
  }

  public static getSampleMussarSingleColumn(): ContentUnit[] {
    return [
      {
        id: 'unit-mussar-h1',
        role: 'chapter',
        rawText: 'מְסִלַּת יְשָׁרִים — פֶּרֶק א׳: בְּבֵאוּר כְּלַל חוֹבַת הָאָדָם בְּעוֹלָמוֹ',
        styleName: 'Chapter-Title',
        order: 1,
        hierarchyLevel: 1,
        chapterTitle: 'מסילת ישרים — פרק ראשון',
      },
      {
        id: 'unit-mussar-p1',
        role: 'main_source',
        rawText: 'יְסוֹד הַחֲסִידוּת וְשֹׁרֶשׁ הָעֲבוֹדָה הַתְּמִימָה הוּא: שֶׁיִּתְבָּרֵר וְיִתְאַמֵּת אֵצֶל הָאָדָם מַה חוֹבָתוֹ בְּעוֹלָמוֹ, וּלְמַה צָּרִיךְ שֶׁיָּשִׂים מַבָּטוֹ וּמְגַמָּתוֹ בְּכָל אֲשֶׁר הוּא עָמֵל כָּל יְמֵי חַיָּיו. וְהִנֵּה מַה שֶּׁהוֹרוּנוּ חֲכָמֵינוּ זִכְרוֹנָם לִבְרָכָה הוּא: שֶׁהָאָדָם לֹא נִבְרָא אֶלָּא לְהִתְעַנֵּג עַל ה׳ וּלְהִנָּאוֹת מִזִּיו שְׁכִינָתוֹ, שֶׁזֶּהוּ הַתַּעֲנוּג הָאֲמִתִּי וְהָעִדּוּן הַגָּדוֹל מִכָּל הָעִדּוּנִים שֶׁיְּכוֹלִים לְהִמָּצֵא.',
        styleName: 'Normal',
        order: 2,
        hierarchyLevel: 2,
        parentId: 'unit-mussar-h1',
      },
      {
        id: 'unit-mussar-p2',
        role: 'main_source',
        rawText: 'וּמְקוֹם הָעִדּוּן הַזֶּה בֶּאֱמֶת הוּא הָעוֹלָם הַבָּא, כִּי הוּא נִבְרָא בַּהֲכָנָה הַמִּצְטָרֶכֶת לַדָּבָר הַזֶּה. אַךְ הַדֶּרֶךְ כְּדֵי לְהַגִּיעַ אֶל מְחוֹז חֶפְצֵנוּ זֶה, הוּא זֶה הָעוֹלָם. וְהוּא מַה שֶּׁאָמְרוּ זִכְרוֹנָם לִבְרָכָה: "הָעוֹלָם הַזֶּה דּוֹמֶה לִפְרוֹזְדוֹר בִּפְנֵי הָעוֹלָם הַבָּא".',
        styleName: 'Normal',
        order: 3,
        hierarchyLevel: 2,
        parentId: 'unit-mussar-h1',
      },
      {
        id: 'unit-mussar-p3',
        role: 'main_source',
        rawText: 'וְהָאֶמְצָעִיִּים הַמַּגִּיעִים אֶת הָאָדָם לַמַּטָּרָה הַזֹּאת הֵם הַמִּצְוֹת אֲשֶׁר צִוָּנוּ עֲלֵיהֶן הָאֵל יִתְבָּרַךְ שְׁמוֹ. וּמְקוֹם עֲשִׂיַּת הַמִּצְוֹת הוּא רַק הָעוֹלָם הַזֶּה. עַל כֵּן הוּשַׂם הָאָדָם בָּזֶה הָעוֹלָם בַּתְּחִלָּה, כְּדֵי שֶׁעַל יְדֵי הָאֶמְצָעִיִּים הָאֵלֶּה הַמִּזְדַּמְּנִים לוֹ כָּאן, יוּכַל לְהַגִּיעַ אֶל הַמָּקוֹם אֲשֶׁר הוּכַן לוֹ, שֶׁהוּא הָעוֹלָם הַבָּא, לִשְׂבֹּעַ בַּטּוֹב אֲשֶׁר קָנָה לוֹ עַל יְדֵי אֵלֶּה הָאֶמְצָעִיִּים.',
        styleName: 'Normal',
        order: 4,
        hierarchyLevel: 2,
        parentId: 'unit-mussar-h1',
      },
      {
        id: 'unit-mussar-fn1',
        role: 'footnote',
        rawText: '1. אבות פרק ד, משנה טז: "התקן עצמך בפרוזדור כדי שתכנס לטרקלין".',
        styleName: 'Footnote',
        order: 5,
        hierarchyLevel: 4,
        footnoteNumber: 1,
      },
      {
        id: 'unit-mussar-fn2',
        role: 'footnote',
        rawText: '2. ברכות יז, ע"א: "מרגלא בפומיה דרב: העולם הבא אין בו לא אכילה ולא שתיה... אלא צדיקים יושבים ועטרותיהם בראשיהם ונהנים מזיו השכינה".',
        styleName: 'Footnote',
        order: 6,
        hierarchyLevel: 4,
        footnoteNumber: 2,
      },
    ];
  }

  public static getSampleShulchanAruchTwoColumn(): ContentUnit[] {
    return [
      {
        id: 'unit-sa-h1',
        role: 'chapter',
        rawText: 'שֻׁלְחָן עָרוּךְ — אֹרַח חַיִּים: סִימָן א׳',
        styleName: 'Chapter-Title',
        order: 1,
        hierarchyLevel: 1,
        chapterTitle: 'אורח חיים — סימן א׳',
      },
      {
        id: 'unit-sa-s1',
        role: 'main_source',
        rawText: 'סעיף א: יִתְגַּבֵּר כַּאֲרִי לַעֲמֹד בַּבֹּקֶר לַעֲבוֹדַת בּוֹרְאוֹ, שֶׁיְּהֵא הוּא מְעוֹרֵר הַשַּׁחַר. הגה: וְעַל כָּל פָּנִים לֹא יְאַחֵר זְמַן הַתְּפִלָּה שֶׁהַצִּבּוּר מִתְפַּלְּלִין. "שִׁוִּיתִי ה׳ לְנֶגְדִּי תָמִיד" — הוּא כְּלָל גָּדוֹל בַּתּוֹרָה וּבְמַעֲלוֹת הַצַּדִּיקִים אֲשֶׁר הוֹלְכִים לִפְנֵי הָאֱלֹהִים.',
        styleName: 'Normal',
        order: 2,
        hierarchyLevel: 2,
        simanNumber: 'א',
        seifLetter: 'א',
      },
      {
        id: 'unit-sa-s2',
        role: 'main_source',
        rawText: 'סעיף ב: כְּשֶׁיִּתְעוֹרֵר מִשְּׁנָתוֹ, יִזָּהֵר מְאֹד שֶׁלֹּא יֵלֵךְ אַרְבַּע אַמּוֹת בְּלֹא נְטִילַת יָדַיִם. וְיֹאמַר מִיָּד: "מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם שֶׁהֶחֱזַרְתָּ בִּי נִשְׁמָתִי בְּחֶמְלָה רַבָּה אֱמוּנָתֶךָ", וְאֵינוֹ צָרִיךְ נְטִילָה לָזֶה מִפְּנֵי שֶׁאֵין בּוֹ הַזְכָּרַת הַשֵּׁם.',
        styleName: 'Normal',
        order: 3,
        hierarchyLevel: 2,
        simanNumber: 'א',
        seifLetter: 'ב',
      },
      {
        id: 'unit-sa-s3',
        role: 'main_source',
        rawText: 'סעיף ג: יַלְבִּישׁ חֲלוּקוֹ מְיֻשָּׁב, וְאַל יִתְגַּלֶּה, וְיִזָּהֵר לִלְבֹּשׁ יָמִין תְּחִלָּה וְאַחַר כָּךְ שְׂמֹאל, וּבִנְעִילַת מִנְעָלִים נוֹעֵל שֶׁל יָמִין וְאֵינוֹ קוֹשְׁרוֹ, וְאַחַר כָּךְ נוֹעֵל שֶׁל שְׂמֹאל וְקוֹשְׁרוֹ, וְחוֹזֵר וְקוֹשֵׁר שֶׁל יָמִין.',
        styleName: 'Normal',
        order: 4,
        hierarchyLevel: 2,
        simanNumber: 'א',
        seifLetter: 'ג',
      },
      {
        id: 'unit-sa-s4',
        role: 'main_source',
        rawText: 'סעיף ד: טוֹב לְכָל יְרֵא שָׁמַיִם שֶׁיְּהֵא מֵצֵר וְדוֹאֵג עַל חֻרְבַּן בֵּית הַמִּקְדָּשׁ, וְיֹאמַר תִּקּוּן חֲצוֹת בְּכָל לַיְלָה, מִזְמוֹר "עַל נַהֲרוֹת בָּבֶל" וּמִזְמוֹר "אֱלֹהִים בָּאוּ גוֹיִם בְּנַחֲלָתֶךָ".',
        styleName: 'Normal',
        order: 5,
        hierarchyLevel: 2,
        simanNumber: 'א',
        seifLetter: 'ד',
      },
    ];
  }

  /** v0.10.34 — Mishnayot sample: Berakhot 1:1–1:3 with Bartenura below each Mishnah. */
  public static getSampleMishnayot(): ContentUnit[] {
    const out: ContentUnit[] = [];
    let n = 0;
    const add = (role: ContentUnit['role'], rawText: string, extra: Partial<ContentUnit> = {}) =>
      out.push({ id: `unit-mishnah-${n}`, role, rawText, styleName: role === 'primary_comment' ? 'Rashi-Script' : 'Normal', order: ++n, hierarchyLevel: role === 'chapter' ? 1 : role === 'primary_comment' ? 3 : 2, ...extra } as ContentUnit);
    add('chapter', 'מַסֶּכֶת בְּרָכוֹת — פֶּרֶק רִאשׁוֹן', { chapterTitle: 'ברכות פרק א' });
    add('main_source', 'מִשְׁנָה א: מֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּעַרְבִית. מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִים לֶאֱכֹל בִּתְרוּמָתָן, עַד סוֹף הָאַשְׁמוּרָה הָרִאשׁוֹנָה, דִּבְרֵי רַבִּי אֱלִיעֶזֶר. וַחֲכָמִים אוֹמְרִים, עַד חֲצוֹת. רַבָּן גַּמְלִיאֵל אוֹמֵר, עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר. מַעֲשֶׂה שֶׁבָּאוּ בָנָיו מִבֵּית הַמִּשְׁתֶּה, אָמְרוּ לוֹ, לֹא קָרִינוּ אֶת שְׁמַע. אָמַר לָהֶם, אִם לֹא עָלָה עַמּוּד הַשַּׁחַר, חַיָּבִין אַתֶּם לִקְרוֹת.');
    add('primary_comment', 'מאימתי. משעה שהכהנים נכנסים לאכול בתרומתן — כהנים שנטמאו וטבלו אין יכולים לאכול בתרומה עד שיעריב שמשן, דהיינו צאת הכוכבים. עד סוף האשמורה הראשונה — שליש הלילה, שהלילה נחלק לשלש משמרות. וחכמים אומרים עד חצות — ועשו סייג לתורה כדי להרחיק את האדם מן העבירה.', { dibburHamatchil: 'מאימתי' });
    add('main_source', 'מִשְׁנָה ב: מֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּשַׁחֲרִית. מִשֶּׁיַּכִּיר בֵּין תְּכֵלֶת לְלָבָן. רַבִּי אֱלִיעֶזֶר אוֹמֵר, בֵּין תְּכֵלֶת לְכַרְתֵּי. וְגוֹמְרָהּ עַד הָנֵץ הַחַמָּה. רַבִּי יְהוֹשֻׁעַ אוֹמֵר, עַד שָׁלֹשׁ שָׁעוֹת, שֶׁכֵּן דֶּרֶךְ בְּנֵי מְלָכִים לַעֲמֹד בְּשָׁלֹשׁ שָׁעוֹת. הַקּוֹרֵא מִכָּאן וָאֵילָךְ לֹא הִפְסִיד, כְּאָדָם הַקּוֹרֵא בַתּוֹרָה.');
    add('primary_comment', 'בין תכלת ללבן. בין צמר הצבוע תכלת לצמר לבן שבגיזה. בין תכלת לכרתי — כרתי הוא ירוק כעין הכרישין. עד שלש שעות — שעות זמניות, שליש היום, שכן דרך בני מלכים לעמוד משנתם. לא הפסיד — שכר ברכות, אבל לא קיים מצות קריאת שמע בזמנה.', { dibburHamatchil: 'בין תכלת ללבן' });
    add('main_source', 'מִשְׁנָה ג: בֵּית שַׁמַּאי אוֹמְרִים, בָּעֶרֶב כָּל אָדָם יַטּוּ וְיִקְרְאוּ, וּבַבֹּקֶר יַעַמְדוּ, שֶׁנֶּאֱמַר וּבְשָׁכְבְּךָ וּבְקוּמֶךָ. וּבֵית הִלֵּל אוֹמְרִים, כָּל אָדָם קוֹרֵא כְדַרְכּוֹ, שֶׁנֶּאֱמַר וּבְלֶכְתְּךָ בַדֶּרֶךְ. אִם כֵּן, לָמָּה נֶאֱמַר וּבְשָׁכְבְּךָ וּבְקוּמֶךָ, בְּשָׁעָה שֶׁבְּנֵי אָדָם שׁוֹכְבִים וּבְשָׁעָה שֶׁבְּנֵי אָדָם עוֹמְדִים.');
    add('primary_comment', 'יטו. על צדיהם. ובבקר יעמדו — דסבירא להו ובשכבך ובקומך, בשכיבה ובקימה ממש. כל אדם קורא כדרכו — בין עומד בין יושב בין מוטה, והלכה כבית הלל.', { dibburHamatchil: 'יטו' });
    return out;
  }

  /** v0.10.34 — Siddur sample: the morning blessings in one column. */
  public static getSampleSiddur(): ContentUnit[] {
    const out: ContentUnit[] = [];
    let n = 0;
    const add = (role: ContentUnit['role'], rawText: string, level = 2) =>
      out.push({ id: `unit-siddur-${n}`, role, rawText, styleName: role === 'main_source' ? 'Normal' : 'Heading', order: ++n, hierarchyLevel: level } as ContentUnit);
    add('chapter', 'סֵדֶר הַשְׁכָּמַת הַבֹּקֶר', 1);
    add('heading', 'מוֹדֶה אֲנִי');
    add('main_source', 'מוֹדֶה אֲנִי לְפָנֶיךָ, מֶלֶךְ חַי וְקַיָּם, שֶׁהֶחֱזַרְתָּ בִּי נִשְׁמָתִי בְּחֶמְלָה, רַבָּה אֱמוּנָתֶךָ.');
    add('heading', 'נְטִילַת יָדַיִם');
    add('main_source', 'בָּרוּךְ אַתָּה יְיָ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו, וְצִוָּנוּ עַל נְטִילַת יָדָיִם.');
    add('heading', 'אֲשֶׁר יָצַר');
    add('main_source', 'בָּרוּךְ אַתָּה יְיָ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר יָצַר אֶת הָאָדָם בְּחָכְמָה, וּבָרָא בוֹ נְקָבִים נְקָבִים, חֲלוּלִים חֲלוּלִים. גָּלוּי וְיָדוּעַ לִפְנֵי כִסֵּא כְבוֹדֶךָ, שֶׁאִם יִפָּתֵחַ אֶחָד מֵהֶם, אוֹ יִסָּתֵם אֶחָד מֵהֶם, אִי אֶפְשַׁר לְהִתְקַיֵּם וְלַעֲמוֹד לְפָנֶיךָ. בָּרוּךְ אַתָּה יְיָ, רוֹפֵא כָל בָּשָׂר וּמַפְלִיא לַעֲשׂוֹת.');
    add('heading', 'אֱלֹהַי נְשָׁמָה');
    add('main_source', 'אֱלֹהַי, נְשָׁמָה שֶׁנָּתַתָּ בִּי טְהוֹרָה הִיא. אַתָּה בְרָאתָהּ, אַתָּה יְצַרְתָּהּ, אַתָּה נְפַחְתָּהּ בִּי, וְאַתָּה מְשַׁמְּרָהּ בְּקִרְבִּי, וְאַתָּה עָתִיד לִטְּלָהּ מִמֶּנִּי, וּלְהַחֲזִירָהּ בִּי לֶעָתִיד לָבוֹא. כָּל זְמַן שֶׁהַנְּשָׁמָה בְקִרְבִּי, מוֹדֶה אֲנִי לְפָנֶיךָ, יְיָ אֱלֹהַי וֵאלֹהֵי אֲבוֹתַי, רִבּוֹן כָּל הַמַּעֲשִׂים, אֲדוֹן כָּל הַנְּשָׁמוֹת. בָּרוּךְ אַתָּה יְיָ, הַמַּחֲזִיר נְשָׁמוֹת לִפְגָרִים מֵתִים.');
    add('heading', 'בִּרְכוֹת הַתּוֹרָה');
    add('main_source', 'בָּרוּךְ אַתָּה יְיָ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו, וְצִוָּנוּ לַעֲסוֹק בְּדִבְרֵי תוֹרָה.');
    add('main_source', 'וְהַעֲרֶב נָא יְיָ אֱלֹהֵינוּ אֶת דִּבְרֵי תוֹרָתְךָ בְּפִינוּ וּבְפִי עַמְּךָ בֵּית יִשְׂרָאֵל, וְנִהְיֶה אֲנַחְנוּ וְצֶאֱצָאֵינוּ וְצֶאֱצָאֵי עַמְּךָ בֵּית יִשְׂרָאֵל, כֻּלָּנוּ יוֹדְעֵי שְׁמֶךָ וְלוֹמְדֵי תוֹרָתֶךָ לִשְׁמָהּ. בָּרוּךְ אַתָּה יְיָ, הַמְלַמֵּד תּוֹרָה לְעַמּוֹ יִשְׂרָאֵל.');
    add('main_source', 'בָּרוּךְ אַתָּה יְיָ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר בָּחַר בָּנוּ מִכָּל הָעַמִּים וְנָתַן לָנוּ אֶת תּוֹרָתוֹ. בָּרוּךְ אַתָּה יְיָ, נוֹתֵן הַתּוֹרָה.');
    return out;
  }

  /**
   * v0.10.34 — two-column Chassidic sefer sample (the trained
   * chassidic-drush design): a short introduction on its own page, then
   * parsha headings and drush paragraphs with bold opening words. The
   * text is written for Keter (not taken from any printed sefer).
   */
  public static getSampleChassidicTwoColumn(): ContentUnit[] {
    const out: ContentUnit[] = [];
    let n = 0;
    const add = (role: ContentUnit['role'], rawText: string, level = 2, opening?: string) =>
      out.push({
        id: `unit-drush-${n}`, role, rawText, styleName: role === 'main_source' ? 'Normal' : 'Heading', order: ++n, hierarchyLevel: level, language: 'he',
        ...(opening ? { textRuns: [
          { text: opening, isBold: true, isDibbur: false, isItalic: false, isUnderline: false },
          { text: rawText.slice(opening.length), isBold: false, isDibbur: false, isItalic: false, isUnderline: false },
        ] } : {}),
      } as ContentUnit);
    const para = (opening: string, body: string) => add('main_source', `${opening} ${body}`, 2, opening);
    add('heading', 'הקדמה');
    para('הנה', 'בעזרת השם יתברך אנו מגישים בזה לפני הלומדים דברים אחדים על סדר פרשיות התורה, אשר נאמרו בשבתות ובמועדים לפני הקהל. ובאנו לסדר את הדברים כפי שנשמעו, בלי להוסיף ובלי לגרוע, כדי שיהיו לתועלת למעיינים.');
    para('ובקשתנו', 'מכל המעיין, אם ימצא דבר שאינו מבואר כראוי, שידון לכף זכות, כי אין אדם שליט ברוחו לכוון כל הדברים על בוריים. והשם יתברך יאיר עינינו בתורתו ויזכנו ללמוד וללמד לשמור ולעשות. אמן.');
    add('heading', 'בראשית');
    para('בראשית ברא', 'אלהים את השמים ואת הארץ. יש לדקדק למה התחילה התורה באות בית ולא באות אלף. ונראה לפרש על פי מה שאמרו חכמינו ז"ל כי העולם נברא בשביל ישראל ובשביל התורה, שנקראו ראשית. ולכן התחילה התורה באות בית, לרמז שיש שני עולמות, עולם הזה ועולם הבא, וכל עבודת האדם בעולם הזה היא הכנה לעולם הבא.');
    para('או יאמר', 'על פי מה שכתוב בספרים הקדושים כי בכל יום ויום מתחדש מעשה בראשית, והבורא ברוך הוא מחיה את כל העולמות בכל רגע ורגע. ולכן צריך האדם להתחדש בעבודתו בכל יום, כאילו היום נברא העולם. וזהו שנאמר בראשית, כלומר בכל ראשית ובכל התחלה של עבודה, ברא אלהים, שהקדוש ברוך הוא מחדש את הבריאה בשבילו.');
    para('ויאמר אלהים', 'יהי אור ויהי אור. ופירשו חז"ל שהאור שנברא ביום ראשון גנזו הקדוש ברוך הוא לצדיקים לעתיד לבוא. והקשו היכן גנזו, ותירצו בתורה. ולפי זה מובן שכל מי שעוסק בתורה לשמה, זוכה לטעום מן האור הגנוז כבר בעולם הזה, וזהו שאמרו אור זרוע לצדיק.');
    para('וירא אלהים', 'את האור כי טוב. יש לומר כי הטוב האמיתי הוא כשהאדם רואה את האור שבכל דבר, אף בדברים שנראים לו בתחילה כחושך. ומי שמרגיל את עצמו להסתכל על הטוב, הוא מעורר טוב בעולמות העליונים, ומשם נמשך שפע ברכה לכל ישראל. והבן.');
    add('heading', 'נח');
    para('אלה תולדות נח', 'נח איש צדיק תמים היה בדורותיו. ופירש רש"י יש מרבותינו דורשים אותו לשבח ויש שדורשים אותו לגנאי. ויש לומר ששתי הדעות אמת, כי הצדיק צריך להיות שלם בעבודתו לעצמו, אבל גם להשפיע על דורו. ונח היה צדיק בעצמו, אבל לא התפלל על דורו כמו שהתפלל אברהם על סדום.');
    para('עוד יבואר', 'את האלהים התהלך נח. ובאברהם נאמר התהלך לפני. כי יש שתי מדרגות בעבודה, יש מי שצריך שהקדוש ברוך הוא יחזיק בידו ויוליכו, ויש מי שהולך מעצמו לפני ה׳ ומאיר את הדרך לאחרים. וכל אדם צריך לעלות ממדרגה למדרגה, עד שיזכה להיות מאיר לאחרים.');
    para('עשה לך תבת', 'עצי גפר. אמרו בספרים כי תבה היא גם תיבה של תפלה, שצריך האדם להכניס את עצמו לתוך תיבות התפלה ולהתדבק בהן, ועל ידי זה ינצל ממי המבול שהם הטרדות והדאגות של העולם הזה. וזהו שנאמר ובא אל התבה אתה וכל ביתך.');
    return out;
  }

  public static getSampleMishnahBerurahTopBottom(): ContentUnit[] {
    return [
      {
        id: 'unit-mb-h1',
        role: 'chapter',
        rawText: 'מִשְׁנָה בְּרוּרָה — הִלְכוֹת צִיצִית: סִימָן ח׳',
        styleName: 'Chapter-Title',
        order: 1,
        hierarchyLevel: 1,
        chapterTitle: 'הלכות ציצית — סימן ח׳',
      },
      {
        id: 'unit-mb-main',
        role: 'main_source',
        rawText: 'סעיף א: מִצְוָה לֶאֱחֹז הַצִּיצִית בִּשְׂמֹאלוֹ כְּנֶגֶד לִבּוֹ בִּשְׁעַת קְרִיאַת שְׁמַע, רֶמֶז לַדָּבָר "וְהָיוּ הַדְּבָרִים הָאֵלֶּה... עַל לְבָבֶךָ". וּכְשֶׁמַּגִּיעַ לְ"וּרְאִיתֶם אֹתוֹ", נוֹתְנָם עַל עֵינָיו וְרוֹאֶה אוֹתָם וְנוֹשְׁקָם, וְנָהֲגוּ לְהַעֲבִירָם עַל הָעֵינַיִם שָׁלֹשׁ פְּעָמִים.',
        styleName: 'Gemara-Source',
        order: 2,
        hierarchyLevel: 2,
      },
      {
        id: 'unit-mb-rashi',
        role: 'primary_comment',
        rawText: 'בֵּאוּר הֲלָכָה: "מִצְוָה לֶאֱחֹז הַצִּיצִית בִּשְׂמֹאלוֹ" — כָּתַב הַמָּגֵן אַבְרָהָם שֶׁהַטַּעַם הוּא כְּדֵי שֶׁיְּהֵא יְמִינוֹ פְּנוּיָה לְקַבֵּל עֹל מַלְכוּת שָׁמַיִם בִּקְרִיאַת פָּסוּק רִאשׁוֹן, וְעוֹד שֶׁהַלֵּב הוּא בִּשְׂמֹאל וְנֶאֱמַר "עַל לְבָבֶךָ". וְעַיֵּן בִּפְרִי מְגָדִים שֶׁמַּשְׁמַע דַּאֲפִלּוּ אִטֵּר אוֹחֵז בִּשְׂמֹאל דְּעָלְמָא.',
        styleName: 'Rashi-Script',
        order: 3,
        hierarchyLevel: 3,
        dibburHamatchil: 'מִצְוָה לֶאֱחֹז הַצִּיצִית בִּשְׂמֹאלוֹ',
      },
      {
        id: 'unit-mb-tosafot',
        role: 'secondary_comment',
        rawText: 'שַׁעַר הַצִּיּוּן: (א) בֵּית יוֹסֵף בְּשֵׁם הַמַּנְהִיג. (ב) שַׁלְהָ״ק וּכְנֶסֶת הַגְּדוֹלָה. (ג) דַּוְקָא הַצִּיצִיּוֹת שֶׁל שְׁנֵי כְּנָפַיִם הַקִּדְמִיּוֹת, אַךְ יֵשׁ נוֹהֲגִין לֶאֱחֹז אֶת כָּל הָאַרְבַּע כַּנְפוֹת.',
        styleName: 'Tosafot-Square',
        order: 4,
        hierarchyLevel: 3,
        dibburHamatchil: 'שַׁעַר הַצִּיּוּן',
      },
    ];
  }

  /**
   * v0.8.0 Part D — Tzenerene-style Yiddish sample: a parsha heading, a
   * pointed Hebrew verse, its Yiddish translation (facing column), the
   * Tzenerene Yiddish commentary woven around it (with the Yiddish
   * digraphs װ ױ ײ, פּ with orthographic dagesh and פֿ with rafe), a
   * Biur, a Chassidic commentary, a mixed Yiddish paragraph carrying a
   * Hebrew quote, and a footnote. Repeated enough to paginate over
   * more than one page, so the smoke test exercises continuation.
   */
  public static getSampleYiddishSefer(): ContentUnit[] {
    const tzenerene =
      'די צאינה וראינה דערצײלט אונדז: װען דער מענטש לערנט די תּורה מיט דעם האַרצן, װערט ער אַ נײַער מענטש. די װעלט איז באַשאַפֿן געװאָרן מיט חסד, און דער װעג צום בורא איז אָפֿן פֿאַר יעדן װאָס זוכט אים מיט אַן עכט האַרץ. דער פּסוק לערנט אונדז אַז אַלץ װאָס דער אױבערשטער האָט באַשאַפֿן, האָט ער באַשאַפֿן מיט אַ תּכלית, און יעדער מענטש קען געפֿינען זײַן אױגענעם װעג אין דער תּורה. ';
    return [
      {
        id: 'unit-yi-ch-1',
        role: 'chapter',
        rawText: 'פרשת בראשית',
        styleName: 'Tzenerene Parsha Heading',
        order: 1,
        hierarchyLevel: 1,
        chapterTitle: 'פרשת בראשית',
        language: 'yi',
        yiddishKind: 'tzenerene',
      },
      {
        id: 'unit-yi-he-1',
        role: 'main_source',
        rawText: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ. וְהָאָרֶץ הָיְתָה תֹהוּ וָבֹהוּ וְחֹשֶׁךְ עַל־פְּנֵי תְהוֹם.',
        styleName: 'Hebrew Source',
        order: 2,
        hierarchyLevel: 2,
        parentId: 'unit-yi-ch-1',
        language: 'he',
        yiddishKind: 'hebrew_source',
      },
      {
        id: 'unit-yi-tr-1',
        role: 'primary_comment',
        rawText: 'אין אָנהײב האָט גאָט באַשאַפֿן דעם הימל און די ערד, און די ערד איז געװען װיסט און לער, און פֿינצטערניש איז געװען אױף דעם תּהום. און גאָט האָט געזאָגט: עס זאָל װערן ליכט, און עס איז געװאָרן ליכט.',
        styleName: 'Yiddish Translation',
        order: 3,
        hierarchyLevel: 3,
        parentId: 'unit-yi-ch-1',
        language: 'yi',
        yiddishKind: 'translation',
      },
      {
        id: 'unit-yi-tz-1',
        role: 'main_source',
        rawText: tzenerene.repeat(6),
        styleName: 'Tzenerene',
        order: 4,
        hierarchyLevel: 2,
        parentId: 'unit-yi-ch-1',
        language: 'yi',
        yiddishKind: 'tzenerene',
      },
      {
        id: 'unit-yi-mixed-1',
        role: 'main_source',
        rawText: 'װי עס שטײט געשריבן: "בראשית ברא אלהים" — דאָס איז דער ערשטער פּסוק אין דער תּורה, און פֿון אים לערנען מיר אַז די װעלט האָט אַן אָנהײב און אַ תּכלית.',
        styleName: 'Tzenerene',
        order: 5,
        hierarchyLevel: 2,
        parentId: 'unit-yi-ch-1',
        language: 'yi',
        yiddishKind: 'tzenerene',
      },
      {
        id: 'unit-yi-biur-1',
        role: 'secondary_comment',
        rawText: 'ביאור: דאָס װאָרט "בראשית" איז דער אָנהײב פֿון אַלץ, און עס לערנט אונדז אַז די װעלט האָט אַ תּכלית, און אַז יעדער מענטש האָט אַ חלק אין איר.',
        styleName: 'Biur',
        order: 6,
        hierarchyLevel: 3,
        parentId: 'unit-yi-ch-1',
        language: 'yi',
        yiddishKind: 'biur',
      },
      {
        id: 'unit-yi-chas-1',
        role: 'primary_comment',
        rawText: 'דער רבי האָט געזאָגט: װער עס לערנט תּורה מיט אַ פֿרײלעך האַרץ, דער עפֿנט זיך דער הימל, און אַלע שערים װערן אָפֿן פֿאַר אים.',
        styleName: 'Chassidic Commentary',
        order: 7,
        hierarchyLevel: 3,
        parentId: 'unit-yi-ch-1',
        language: 'yi',
        yiddishKind: 'chassidic_commentary',
      },
      {
        id: 'unit-yi-fn-1',
        role: 'footnote',
        rawText: '1. די צאינה וראינה איז געדרוקט געװאָרן צום ערשטן מאָל אין יאָר 1616.',
        styleName: 'Footnote Text',
        order: 8,
        hierarchyLevel: 4,
        parentId: 'unit-yi-tz-1',
        language: 'yi',
        footnoteAnchorUnitId: 'unit-yi-tz-1',
        footnoteNumber: 1,
      },
    ];
  }

  /**
   * Auto-detect the semantic role of a DOCX file based on filename and contents
   */
  public static autoDetectRole(fileName: string, sampleText: string): ContentRole {
    // v0.9.7 — hyphens/underscores split words in file names
    // ('ein-mishpat.docx' must match 'ein mishpat').
    const name = fileName.toLowerCase().replace(/[-_]+/g, ' ');
    if (name.includes('רש"י') || name.includes('רשי') || name.includes('rashi')) return 'primary_comment';
    if (name.includes('תוספות') || name.includes('תוס') || name.includes('tosafot')) return 'secondary_comment';
    // v0.9.7 — Targum is a verse file (the engine's 'verse' role; see
    // DocxImportHub role table), Ein Mishpat / Masoret is tertiary.
    if (name.includes('תרגום') || name.includes('targum') || name.includes('אונקלוס') || name.includes('onkelos')) return 'verse';
    if (name.includes('עין משפט') || name.includes('ein mishpat') || name.includes('מסורת') || name.includes('masoret')) return 'tertiary_comment';
    if (name.includes('הערות') || name.includes('footnote')) return 'footnote';
    if (name.includes('גמרא') || name.includes('מקור') || name.includes('משנה') || name.includes('chumash') || name.includes('gemara')) return 'main_source';
    
    // Check text contents
    if (sampleText.includes('רש״י') || sampleText.includes('פירש״י') || sampleText.includes('בד״ה')) return 'primary_comment';
    if (sampleText.includes('תוספות') || sampleText.includes('תוס׳')) return 'secondary_comment';
    return 'main_source';
  }

  /**
   * Automatically discovers Rav-Text links between Commentary files and Main Source files
   * by analyzing Dibbur HaMatchil and locating the exact phrase in the source text.
   */
  public static autoLinkCommentariesToSource(
    sourceUnits: ContentUnit[],
    commentaryUnits: ContentUnit[]
  ): RavTextLink[] {
    const links: RavTextLink[] = [];
    // Strips Hebrew vowel points, cantillation marks, punctuation, and normalizes rabbinic orthography
    const normalizeHebrew = (str: string) =>
      str
        .replace(/[\u0591-\u05C7]/g, '')
        .replace(/[״"׳',.:;!?—–\-()[\]]/g, ' ')
        .replace(/\b(?:כו|וכו|גמ|מתני|ה"ג|גרסינן|גרסי)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const normalizeWord = (w: string) =>
      w
        .replace(/[\u0591-\u05C7״"׳',.:;!?—–\-()[\]]/g, '')
        .replace(/וו/g, 'ו')
        .replace(/יי/g, 'י');

    const expandRabbinicAbbrev = (str: string) =>
      str
        .replace(/ב["״]ש/g, 'בית שמאי')
        .replace(/ב["״]ה/g, 'בית הלל')
        .replace(/מ["״]ט/g, 'מאי טעמא')
        .replace(/קמ["״]ל/g, 'קמשמע לן')
        .replace(/ש["״]פ/g, 'שוה פרוטה')
        .replace(/ג['׳]/g, 'שלש')
        .replace(/ח['׳]/g, 'שמנה');

    // Track last matched source index per commentary role so sequential commentaries naturally advance with the sugya
    // v0.9.7 — tertiary_comment has its own cursor: a third mefaresh
    // advances through the sugya on its own track, not Rashi's.
    const lastMatchedIdxByRole: Record<string, number> = {
      primary_comment: 0,
      secondary_comment: 0,
      tertiary_comment: 0,
    };

    const validSources = sourceUnits
      .map((u, idx) => ({ unit: u, idx, normText: normalizeHebrew(u.rawText), normWords: normalizeHebrew(u.rawText).split(' ').map(normalizeWord).filter(Boolean) }))
      .filter(s => s.unit.role !== 'chapter' && s.unit.role !== 'main_title' && s.unit.role !== 'heading');

    // word → positions in validSources (keys: the word and the word
    // without its first letter, matching hasExactTokenSubseq's prefix
    // tolerance).
    const sourceWordIndex = new Map<string, number[]>();
    validSources.forEach((s, i) => {
      for (const w of s.normWords) {
        for (const k of [w, w.slice(1)]) {
          if (!k) continue;
          const arr = sourceWordIndex.get(k);
          if (!arr) sourceWordIndex.set(k, [i]);
          else if (arr[arr.length - 1] !== i) arr.push(i);
        }
      }
    });

    for (const com of commentaryUnits) {
      let dibbur = com.dibburHamatchil;
      if (!dibbur) {
        const delimMatch = com.rawText.match(/^([^.:—–\n]{2,55}?)(?:\s*[:—–]|\s+-\s+|\.\s+)/);
        if (delimMatch && delimMatch[1]) {
          dibbur = delimMatch[1]
            .replace(/^[\s[\]()]+/g, '')
            .replace(/^(?:רש["״]י|תוספות|תוס['׳]|ד["״]ה|בד["״]ה)\s+/g, '')
            .trim();
        } else {
          const colonIdx = com.rawText.indexOf(':');
          if (colonIdx > 0 && colonIdx < 40) {
            dibbur = com.rawText.substring(0, colonIdx).trim();
          } else {
            dibbur = com.rawText.split(/\s+/).slice(0, 3).join(' ');
          }
        }
      }

      if (!dibbur) continue;
      const expandedDibbur = expandRabbinicAbbrev(dibbur);
      const normDibbur = normalizeHebrew(expandedDibbur);
      const dibburWords = normDibbur
        .split(' ')
        .map(normalizeWord)
        .filter(w => w.length >= 2 && !['ופרכינן', 'ומשני', 'פירוש', 'כלומר', 'דקתני', 'דתנן'].includes(w));

      const roleKey =
        com.role === 'secondary_comment'
          ? 'secondary_comment'
          : com.role === 'tertiary_comment'
            ? 'tertiary_comment'
            : 'primary_comment';
      const lastSrcIdx = lastMatchedIdxByRole[roleKey] ?? 0;

      let matchedSrc: ContentUnit | undefined;
      let matchedPos = lastSrcIdx;
      // v0.3.0: confidence of the chosen match. Exact / pre-set = 1.0,
      // normalized = ~0.8, fuzzy lower, contextual fallback lowest.
      // Confident matches behave exactly as before; uncertain ones are
      // flagged for the review queue by flagUncertainMatches().
      let matchConfidence: MatchConfidence | undefined;

      // 1. Explicit pre-set link
      if (com.linkedSourceId) {
        const exp = validSources.find(s => s.unit.id === com.linkedSourceId);
        if (exp) {
          matchedSrc = exp.unit;
          matchedPos = exp.idx;
          matchConfidence = buildMatchConfidence(
            1.0,
            'קישור מוגדר מראש על ידי המשתמש',
            'Pre-set link chosen by the user',
            exp.unit.rawText.substring(0, 60)
          );
        }
      }

      // 2. Exact normalized phrase / token-sequence match (preferring nearby forward match within 6 segments of lastSrcIdx)
      if (!matchedSrc && dibburWords.length > 0) {
        const hasExactTokenSubseq = (srcWords: string[], dWords: string[]) => {
          if (dWords.length === 0 || srcWords.length < dWords.length) return false;
          for (let i = 0; i <= srcWords.length - dWords.length; i++) {
            let allMatch = true;
            for (let j = 0; j < dWords.length; j++) {
              if (srcWords[i + j] !== dWords[j] && srcWords[i + j].slice(1) !== dWords[j] && dWords[j].slice(1) !== srcWords[i + j]) {
                allMatch = false;
                break;
              }
            }
            if (allMatch) return true;
          }
          return false;
        };

        // Only sources containing the dibbur's first word (or it with one
        // prefix letter dropped) can match: look them up in the word
        // index instead of scanning every source (a whole Chumash with
        // Rashi is 2,000 × 1,500). Same test, same order, same result.
        const d0 = dibburWords[0];
        const candIdx = new Set<number>([...(sourceWordIndex.get(d0) ?? []), ...(sourceWordIndex.get(d0.slice(1)) ?? [])]);
        const candidates = [...candIdx]
          .sort((a, b) => a - b)
          .map(i => validSources[i])
          .filter(s => hasExactTokenSubseq(s.normWords, dibburWords));
        const maxJump = dibburWords.length <= 2 ? 6 : 15;
        const nearbyForwardCand = candidates.find(
          c => c.idx >= Math.max(0, lastSrcIdx - 1) && c.idx <= lastSrcIdx + maxJump
        );
        const anyForwardCand = dibburWords.length >= 3 ? candidates.find(c => c.idx >= Math.max(0, lastSrcIdx - 1)) : undefined;
        const chosen =
          nearbyForwardCand ??
          anyForwardCand ??
          (candidates[0] && candidates[0].idx >= lastSrcIdx - 2 && candidates[0].idx <= lastSrcIdx + maxJump
            ? candidates[0]
            : undefined);
        if (chosen) {
          matchedSrc = chosen.unit;
          matchedPos = chosen.idx;
          // Exact normalized phrase / token-sequence match.
          // Verbatim dibbur in the source raw text is a perfect 1.0;
          // a normalized (nikud-stripped) phrase match scores ~0.9 —
          // still confident, but recorded as normalized rather than exact.
          const verbatim = chosen.unit.rawText.includes(dibbur);
          matchConfidence = buildMatchConfidence(
            verbatim ? 1.0 : 0.9,
            verbatim
              ? 'התאמה מדויקת של דיבור המתחיל'
              : 'התאמה מדויקת לאחר נירמול (ללא ניקוד / סימני פיסוק)',
            verbatim
              ? 'Exact dibur-hamatchil match'
              : 'Exact match after normalization (nikud / punctuation stripped)',
            chosen.unit.rawText.substring(0, 60)
          );
        }
      }

      // 3. Anchor-word / prefix-tolerant match within a forward-biased window around `lastSrcIdx`
      if (!matchedSrc && dibburWords.length > 0) {
        let bestScore = 0;
        let bestCoverage = 0;
        let bestCand: typeof validSources[0] | undefined;

        const wordsMatchFuzzy = (dw: string, sw: string) => {
          if (dw === sw) return true;
          const stripKtifMalei = (x: string) => x.replace(/[וי]/g, '');
          if (stripKtifMalei(dw) === stripKtifMalei(sw) && stripKtifMalei(dw).length >= 2) return true;
          // Allow 1-letter Aramaic/Hebrew prefix difference (ו, ד, ב, ל, מ, ש, ה)
          if (dw.length >= 3 && sw.length >= 3) {
            if (dw.slice(1) === sw || sw.slice(1) === dw) return true;
            if (stripKtifMalei(dw.slice(1)) === stripKtifMalei(sw) || stripKtifMalei(sw.slice(1)) === stripKtifMalei(dw)) return true;
          }
          return false;
        };

        for (const s of validSources) {
          if (s.idx < lastSrcIdx - 2) continue;
          if (dibburWords.length <= 2 && s.idx > lastSrcIdx + 7) continue;
          let hitCount = 0;
          for (const dw of dibburWords) {
            if (s.normWords.some(sw => wordsMatchFuzzy(dw, sw))) {
              hitCount++;
            }
          }
          if (hitCount === 0) continue;

          const coverage = hitCount / dibburWords.length;
          // Prefer sources at or slightly ahead of `lastSrcIdx`
          const dist = s.idx >= lastSrcIdx - 1 ? s.idx - lastSrcIdx : (lastSrcIdx - s.idx) * 2.5;
          const proximityBonus = Math.max(0, 1 - dist / 18) * 0.35;
          const score = coverage + (hitCount >= 2 ? 0.25 : 0) + proximityBonus;

          if ((coverage >= 0.5 || hitCount >= 2) && score > bestScore) {
            bestScore = score;
            bestCoverage = coverage;
            bestCand = s;
          }
        }

        if (bestCand) {
          matchedSrc = bestCand.unit;
          matchedPos = bestCand.idx;
          // Fuzzy / partial match: 0.5 + coverage * 0.4, capped at 0.9.
          // Full coverage of a 1–2 word dibbur can reach ~0.9 (confident);
          // partial coverage lands below 0.8 and goes to the review queue.
          matchConfidence = buildMatchConfidence(
            Math.min(0.9, 0.5 + bestCoverage * 0.4),
            'התאמה חלקית / מטושטשת של מילות דיבור המתחיל',
            'Partial / fuzzy match on dibur-hamatchil words',
            bestCand.unit.rawText.substring(0, 60)
          );
        }
      }

      // 4. Contextual fallback: if a commentary quotes a secondary verse or paraphrases the current sugya step,
      // keep it anchored to the current sugya source (`validSources[lastSrcIdx]`) rather than leaving it unlinked
      // and dumped at the end of the book!
      if (!matchedSrc && validSources.length > 0) {
        const fallback = validSources.find(s => s.idx === lastSrcIdx) ?? validSources[0];
        matchedSrc = fallback.unit;
        matchedPos = fallback.idx;
        // Contextual fallback — no direct match at all. Lowest confidence,
        // always below the review threshold: never applied silently.
        matchConfidence = buildMatchConfidence(
          0.4,
          'קישור הקשרי — לא נמצאה התאמה ישירה לדיבור המתחיל',
          'Contextual fallback — no direct dibur-hamatchil match found',
          fallback.unit.rawText.substring(0, 60)
        );
      }

      if (matchedSrc) {
        lastMatchedIdxByRole[roleKey] = Math.max(lastSrcIdx, matchedPos);
        const confidence = matchConfidence ?? describeConfidence(0.95);
        links.push({
          linkId: `link-${com.id}-${matchedSrc.id}`,
          sourceUnitId: matchedSrc.id,
          commentaryUnitId: com.id,
          dibburHamatchil: dibbur,
          isUserLocked: false,
          confidenceScore: confidence.score,
          matchConfidence: confidence,
          sourceSnippet: matchedSrc.rawText.substring(0, 60),
          commentarySnippet: com.rawText.substring(0, 60),
          commentaryType: com.role === 'primary_comment' ? 'Rashi' : 'Tosafot',
        });
        com.linkedSourceId = matchedSrc.id;
        com.dibburHamatchil = dibbur;
      }
    }

    return links;
  }
}



/**
 * v0.10.94 — the hand formatting of a Word paragraph: its alignment (w:jc)
 * and the font / size / bold that ALL its text runs share (the run's own
 * w:rPr, else the paragraph mark's). Undefined when nothing is set by hand.
 */
export function wordDirectOf(p: Element): ContentUnit['wordDirect'] | undefined {
  const pPr = p.getElementsByTagName('w:pPr')[0];
  const jc = pPr?.getElementsByTagName('w:jc')[0]?.getAttribute('w:val') ?? undefined;
  const markRPr = pPr?.getElementsByTagName('w:rPr')[0];
  const fontOf = (rPr: Element | undefined | null) => {
    const f = rPr?.getElementsByTagName('w:rFonts')[0];
    return f ? f.getAttribute('w:cs') || f.getAttribute('w:ascii') || f.getAttribute('w:hAnsi') || undefined : undefined;
  };
  const boldOf = (rPr: Element | undefined | null) => !!rPr && (rPr.getElementsByTagName('w:b').length > 0 || rPr.getElementsByTagName('w:bCs').length > 0);
  const runs = Array.from(p.getElementsByTagName('w:r')).filter(r => (r.textContent ?? '').trim());
  const fonts = new Set<string | undefined>();
  const sizes = new Set<number | undefined>();
  let allBold = runs.length > 0;
  for (const r of runs) {
    const rPr = r.getElementsByTagName('w:rPr')[0];
    fonts.add(fontOf(rPr) ?? fontOf(markRPr));
    sizes.add(runFontSizePt(rPr) ?? runFontSizePt(markRPr));
    if (!boldOf(rPr)) allBold = false;
  }
  const font = fonts.size === 1 ? [...fonts][0] : undefined;
  const sizePt = sizes.size === 1 ? [...sizes][0] : undefined;
  const out: NonNullable<ContentUnit['wordDirect']> = {};
  if (jc) out.align = jc;
  if (font) out.font = font;
  if (sizePt) out.sizePt = sizePt;
  if (allBold) out.bold = true;
  return Object.keys(out).length ? out : undefined;
}
