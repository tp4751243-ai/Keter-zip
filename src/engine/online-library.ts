/**
 * v0.10.85 (the user's document, item 29: "connect the Otzaria and Sefaria
 * APIs so books can be pulled from there for layout").
 *
 * Both libraries are turned into the same small Word file the user's own
 * files are (Title / Heading 1–3 / body paragraphs, bold dibbur hamatchil),
 * so a pulled book goes through exactly the same import as a .docx: file
 * levels, commentary linking, template detection.
 *
 * - Otzaria: the open Otzaria library (its files list and plain-text books,
 *   "<h1>…</h1>" headings and "<b>…</b>" bold, one paragraph per line).
 * - Sefaria: the public API — title search (/api/name) and the Hebrew text
 *   of a whole book (/api/v3/texts), headings from the book's section names.
 */
import JSZip from 'jszip';
import { hebrewNumeralBare } from './hebrew-numerals';

export type OnlineLibrary = 'sefaria' | 'otzaria';
export interface OnlineBookHit {
  library: OnlineLibrary;
  /** Sefaria: the book's English key; Otzaria: the file's path in the library */
  id: string;
  /** the Hebrew name shown to the user */
  title: string;
  /** where it sits in the library (category path) */
  category?: string;
}

const OTZARIA_RAW = 'https://raw.githubusercontent.com/Sivan22/otzaria-library/main/';
const SEFARIA = 'https://www.sefaria.org';

let otzariaFiles: string[] | null = null;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');
const norm = (s: string) => s.replace(/[\u0591-\u05C7]/g, '').replace(/[״"]/g, '').replace(/[׳']/g, '').trim();

/** Books whose name has every word of the query (Otzaria). */
export async function searchOtzaria(query: string, limit = 40): Promise<OnlineBookHit[]> {
  if (!otzariaFiles) {
    const manifest = (await getJson(`${OTZARIA_RAW}files_manifest.json`)) as Record<string, unknown>;
    otzariaFiles = Object.keys(manifest).filter(p => p.endsWith('.txt'));
  }
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: OnlineBookHit[] = [];
  for (const path of otzariaFiles) {
    const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.txt$/, '');
    const n = norm(name);
    if (!words.every(w => n.includes(w))) continue;
    hits.push({ library: 'otzaria', id: path, title: name, category: path.split('/').slice(1, -1).join(' › ') });
    if (hits.length >= limit * 3) break;
  }
  // the closest names first (shorter = closer to the query)
  return hits.sort((a, b) => a.title.length - b.title.length).slice(0, limit);
}

/** Book titles that match the query (Sefaria). */
export async function searchSefaria(query: string, limit = 25): Promise<OnlineBookHit[]> {
  const q = query.trim();
  if (!q) return [];
  const data = (await getJson(`${SEFARIA}/api/name/${encodeURIComponent(q)}?limit=${limit}&type=ref`)) as {
    completion_objects?: Array<{ title: string; key: unknown; type: string }>;
  };
  return (data.completion_objects ?? [])
    .filter(o => o.type === 'ref' && typeof o.key === 'string')
    .map(o => ({ library: 'sefaria' as const, id: o.key as string, title: o.title }));
}

export async function searchOnlineLibrary(library: OnlineLibrary, query: string): Promise<OnlineBookHit[]> {
  return library === 'otzaria' ? searchOtzaria(query) : searchSefaria(query);
}

/** An Otzaria book as its own lines ("<h2>פרק א</h2>", "<b>…</b> …"). */
export async function fetchOtzariaLines(path: string): Promise<string[]> {
  const res = await fetch(OTZARIA_RAW + encodePath(path));
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return (await res.text()).split(/\r?\n/);
}

const SECTION_HE: Record<string, string> = {
  Chapter: 'פרק', Perek: 'פרק', Mishnah: 'משנה', Halakhah: 'הלכה', Halacha: 'הלכה', Verse: 'פסוק', Siman: 'סימן',
  Seif: 'סעיף', Daf: 'דף', Section: 'סעיף', Parasha: 'פרשה', Psalm: 'מזמור', Paragraph: '', Comment: '', Line: '', 'Seif Katan': 'ס״ק',
};

/** Sefaria's HTML in a segment → our line markup (bold kept, notes and tags dropped). */
function cleanSefariaHtml(html: string): string {
  return html
    .replace(/<sup[^>]*>.*?<\/sup>/gs, '')
    .replace(/<i class="footnote">.*?<\/i>/gs, '')
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<(?!\/?b>)[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A whole Sefaria book (Hebrew) as lines in the Otzaria markup. */
export async function fetchSefariaLines(key: string): Promise<string[]> {
  const data = (await getJson(`${SEFARIA}/api/v3/texts/${encodeURIComponent(key.replace(/ /g, '_'))}?version=hebrew`)) as {
    heTitle?: string;
    heIndexTitle?: string;
    sectionNames?: string[];
    addressTypes?: string[];
    isComplex?: boolean;
    versions?: Array<{ text?: unknown }>;
  };
  const text = data.versions?.[0]?.text;
  if (text === undefined) throw new Error('no Hebrew text');
  const names = data.sectionNames ?? [];
  const types = data.addressTypes ?? [];
  const out: string[] = [`<h1>${data.heIndexTitle ?? data.heTitle ?? key}</h1>`];
  const label = (depth: number, i: number): string => {
    if (types[depth] === 'Talmud') {
      // Sefaria counts amudim from 1a: index 2 = daf ב amud א
      const daf = Math.floor(i / 2) + 1;
      return `דף ${hebrewNumeralBare(daf)}${i % 2 === 0 ? '.' : ':'}`;
    }
    const he = SECTION_HE[names[depth]] ?? '';
    return he ? `${he} ${hebrewNumeralBare(i + 1)}` : '';
  };
  const walk = (node: unknown, depth: number) => {
    if (typeof node === 'string') {
      const line = cleanSefariaHtml(node);
      if (line) out.push(line);
      return;
    }
    if (!Array.isArray(node)) return;
    const isLeafLevel = node.every(x => typeof x === 'string');
    node.forEach((child, i) => {
      const empty = Array.isArray(child) ? JSON.stringify(child).replace(/[[\]",\s]/g, '') === '' : !String(child ?? '').trim();
      if (empty) return;
      if (!isLeafLevel || depth < names.length - 1) {
        const l = label(depth, i);
        if (l) out.push(`<h${Math.min(6, depth + 2)}>${l}</h${Math.min(6, depth + 2)}>`);
      }
      walk(child, depth + 1);
    });
  };
  walk(text, 0);
  return out;
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One paragraph's runs: "<b>…</b>" parts bold, the rest regular. */
function runsXml(line: string): string {
  const parts = line.split(/(<b>.*?<\/b>)/s).filter(p => p !== '');
  return parts
    .map(p => {
      const bold = p.startsWith('<b>');
      const t = xmlEscape(p.replace(/<\/?b>/g, '').replace(/<[^>]+>/g, ''));
      if (!t) return '';
      return `<w:r><w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`;
    })
    .join('');
}

const para = (style: string, inner: string, center = false) =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/><w:bidi/><w:jc w:val="${center ? 'center' : 'both'}"/><w:rPr><w:rtl/></w:rPr></w:pPr>${inner}</w:p>`;

/** The lines as a Word file — the same shape as the user's own book files. */
export async function linesToDocx(lines: string[]): Promise<Blob> {
  const body: string[] = [];
  let titled = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const h = /^<h([1-6])>(.*?)<\/h\1>$/s.exec(line);
    if (h) {
      const level = Number(h[1]);
      const text = h[2].replace(/<[^>]+>/g, '').trim();
      if (!text) continue;
      if (level === 1 && !titled) {
        body.push(para('Title', runsXml(text), true));
        titled = true;
      }
      body.push(para(`Heading${Math.min(3, level)}`, runsXml(text), true));
      continue;
    }
    body.push(para('BodyRtl', runsXml(line)));
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const style = (id: string, name: string, size: number, bold: boolean) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/></w:pPr><w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rtl/></w:rPr></w:style>`;
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
  );
  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/></w:pPr><w:rPr><w:rtl/></w:rPr></w:style>${style('Title', 'Title', 40, true)}${style('Heading1', 'heading 1', 32, true)}${style('Heading2', 'heading 2', 28, true)}${style('Heading3', 'heading 3', 24, true)}${style('BodyRtl', 'Body Rtl', 24, false)}</w:styles>`
  );
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body.join('')}<w:sectPr/></w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/** A pulled book as a .docx File, ready for the Word import. */
export async function fetchOnlineBookAsDocx(hit: OnlineBookHit): Promise<File> {
  const lines = hit.library === 'otzaria' ? await fetchOtzariaLines(hit.id) : await fetchSefariaLines(hit.id);
  if (lines.filter(l => l.trim() && !/^<h\d>/.test(l.trim())).length === 0) throw new Error('empty book');
  const blob = await linesToDocx(lines);
  const safe = hit.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'book';
  return new File([blob], `${safe}.docx`, { type: blob.type });
}
