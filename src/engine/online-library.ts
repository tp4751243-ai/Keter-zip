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
  // a busy library answers 429 ("too many requests"): wait and ask again
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 && attempt < 5) {
      const after = Number(res.headers.get('retry-after'));
      await new Promise(r => setTimeout(r, Number.isFinite(after) && after > 0 ? Math.min(after, 20) * 1000 : 1500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return res.json();
  }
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

/**
 * A whole Sefaria book (Hebrew) as lines in the Otzaria markup.
 * v0.10.94 — a "complex" book (Kedushat Levi, Tanya, …: parts made of
 * named sections) has no text at its root, and Sefaria answered 400: the
 * import failed. Such a book is now read part by part, from the list of
 * its sections, each section under its own heading.
 */
export async function fetchSefariaLines(key: string): Promise<string[]> {
  try {
    return await fetchSimpleSefariaLines(key, 0);
  } catch (e) {
    const parts = await sefariaLeafRefs(key);
    if (!parts.length) throw e;
    const out: string[] = [];
    const bookHe = parts[0].heBook ?? '';
    out.push(`<h1>${parts[0].heTitle.split(/,\s*/)[0] || bookHe || key}</h1>`);
    let prev: string[] = [];
    const texts = await mapLimit(parts, 3, async p => {
      try {
        return await fetchSimpleSefariaLines(p.title, 0);
      } catch {
        return [] as string[];
      }
    });
    parts.forEach((p, i) => {
      // "קדושת לוי, שמות, וארא" → headings שמות (when it changes), וארא
      const names = p.heTitle.split(/[,;]\s*/).slice(1).filter(Boolean);
      names.forEach((n, d) => {
        if (prev[d] === n && names.slice(0, d).every((x, k) => prev[k] === x)) return;
        const h = Math.min(6, d + 2);
        out.push(`<h${h}>${n}</h${h}>`);
      });
      prev = names;
      // each part's own lines, without its own title line, its headings one level down
      for (const l of texts[i].slice(1)) {
        const m = /^<h([1-6])>(.*)<\/h\1>$/s.exec(l);
        if (m) {
          const h = Math.min(6, Number(m[1]) + names.length);
          out.push(`<h${h}>${m[2]}</h${h}>`);
        } else out.push(l);
      }
    });
    if (out.filter(l => !l.startsWith('<h')).length === 0) throw e;
    return out;
  }
}

interface SefariaLeaf { title: string; heTitle: string; heBook?: string }

/** The named sections of a complex Sefaria book, in order (Sefaria's "shape"). */
async function sefariaLeafRefs(key: string): Promise<SefariaLeaf[]> {
  const shape = (await getJson(`${SEFARIA}/api/shape/${encodeURIComponent(key.replace(/ /g, '_'))}`)) as unknown;
  const out: SefariaLeaf[] = [];
  const walk = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    const o = n as { title?: string; heTitle?: string; heBook?: string; chapters?: unknown; isComplex?: boolean };
    const kids = Array.isArray(o.chapters) ? o.chapters : [];
    const nested = kids.some(k => k && typeof k === 'object');
    if (nested) return kids.forEach(walk);
    if (o.title && o.heTitle) out.push({ title: o.title, heTitle: o.heTitle, heBook: o.heBook });
  };
  walk(shape);
  return out;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}

async function fetchSimpleSefariaLines(key: string, _depth: number): Promise<string[]> {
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

/**
 * v0.10.94 — a commentary in the libraries (Rashi, the Bach's notes, a
 * Mishnah Berurah) keeps each short comment on its own line: imported as
 * is, the book came out as a column of tiny paragraphs, "every three words
 * a paragraph of its own". In print such comments run on, one after the
 * other, in one paragraph under their heading — so when most of a book's
 * lines are short, the lines under each heading are joined. Ordinary prose
 * (long lines) is left as it is.
 */
export function joinShortSegments(lines: string[]): string[] {
  const isHead = (l: string) => /^<h[1-6]>/.test(l.trim());
  const words = (l: string) => l.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const body = lines.map(l => l.trim()).filter(l => l && !isHead(l));
  if (body.length < 8) return lines;
  const counts = body.map(words).sort((a, b) => a - b);
  const median = counts[Math.floor(counts.length / 2)];
  const shortShare = counts.filter(n => n <= 6).length / counts.length;
  if (median > 10 && shortShare < 0.4) return lines;
  const out: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length) out.push(run.join(' '));
    run = [];
  };
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (isHead(l)) {
      flush();
      out.push(l);
      continue;
    }
    run.push(l);
    // a very long run is still split, at a comment's end, every ~250 words
    if (run.reduce((n, x) => n + words(x), 0) > 250 && /[:.]\s*$/.test(l)) flush();
  }
  flush();
  return out;
}

/** A pulled book as a .docx File, ready for the Word import. */
export async function fetchOnlineBookAsDocx(hit: OnlineBookHit): Promise<File> {
  const fetched = hit.library === 'otzaria' ? await fetchOtzariaLines(hit.id) : await fetchSefariaLines(hit.id);
  // the author line right under the title (Otzaria) stays its own line
  const lines = joinShortSegments(fetched);
  if (lines.filter(l => l.trim() && !/^<h\d>/.test(l.trim())).length === 0) throw new Error('empty book');
  const blob = await linesToDocx(lines);
  const safe = hit.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'book';
  return new File([blob], `${safe}.docx`, { type: blob.type });
}
