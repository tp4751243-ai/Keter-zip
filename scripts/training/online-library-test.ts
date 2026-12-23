/**
 * v0.10.85 — books pulled from Otzaria and Sefaria go through the Word
 * import like the user's own files (network test; run by hand):
 *
 *   npx tsx scripts/training/online-library-test.ts
 *
 * Pulls Bartenura on Mishnah Berakhot from both libraries, turns each into
 * a .docx, imports it, and checks the headings, the bold dibbur hamatchil
 * and the detected template.
 */
import { createCanvas } from '@napi-rs/canvas';
import { DOMParser } from '@xmldom/xmldom';
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
(globalThis as any).DOMParser = DOMParser;
(globalThis as any).Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
import { searchOnlineLibrary, fetchOnlineBookAsDocx } from '../../src/engine/online-library';
import { DocxImporter } from '../../src/engine/docx-importer';
import { classifyForImport } from '../../src/engine/auto-layout';

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failed++;
};

async function main() {
  const log = console.log;
  for (const lib of ['otzaria', 'sefaria'] as const) {
    const hits = await searchOnlineLibrary(lib, 'ברטנורא על משנה ברכות');
    check(hits.length > 0, `${lib}: the search finds Bartenura on Berakhot (${hits.slice(0, 3).map(h => h.title).join(' | ')})`);
    const hit = hits.find(h => /ברכות/.test(h.title)) ?? hits[0];
    if (!hit) continue;
    const file = await fetchOnlineBookAsDocx(hit);
    const buf = await file.arrayBuffer();
    console.log = () => {};
    const r = await DocxImporter.importDocx(buf, file.name);
    console.log = log;
    const roles: Record<string, number> = {};
    for (const u of r.units) roles[u.role] = (roles[u.role] ?? 0) + 1;
    check(r.units.length > 200, `${lib}: imported ${r.units.length} paragraphs ${JSON.stringify(roles)}`);
    check((roles.chapter ?? 0) >= 9, `${lib}: the chapters are headings (${roles.chapter ?? 0})`);
    const bold = r.units.filter(u => u.textRuns?.some(t => t.isBold)).length;
    check(bold > 100, `${lib}: the dibbur hamatchil is bold (${bold} paragraphs)`);
    const d = classifyForImport(r.units, [], { fileName: file.name });
    check(d.decision.recipeId === 'mishnah-classic', `${lib}: detected template ${d.decision.recipeId}`);
  }
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
  process.exit(failed ? 1 : 0);
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
