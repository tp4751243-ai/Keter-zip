/**
 * v0.10.85 — the indexes the book settings offer (sources, names, topics)
 * are real: built from the book's pages on this computer when no AI index
 * was made, and set as pages at the end of the book.
 * Run: npx tsx scripts/training/indexes-test.ts
 */
import { buildLocalIndex, requestedIndexes } from '../../src/engine/ai-index';
import { writeSpec } from '../../src/engine/book-spec';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';
import type { PageTypesetResult } from '../../src/types/typesetter';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed++;
};
const line = (text: string, role = 'main_source') => ({ role, words: text.split(' ').map(t => ({ text: t, isSpace: false })) });
const page = (n: string, lines: ReturnType<typeof line>[]) =>
  ({ pageNumber: 1, folioDisplay: n, sourceLines: lines, rashiLines: [], tosafotLines: [] } as unknown as PageTypesetResult);
const pages = [
  page('א', [line('פרק ראשון', 'chapter'), line('דכתיב (ויקרא כב, ז) ובא השמש אמר רבי יהושע בן לוי'), line('ועי\' (ברכות ב.) ור\' מאיר אומר')]),
  page('ב', [line('כמ"ש (ויקרא כב, ז) וגו\' ורבי יהושע בן לוי פליג (רמב"ם הלכות שבת ה)')]),
];
const src = buildLocalIndex('sources', pages);
const terms = src.entries.map(e => `${e.term}:${e.pages.join(',')}`);
check('sources: verse found on both pages', terms.includes('ויקרא כב ז:א,ב'), terms.join(' | '));
check('sources: Talmud folio found', terms.some(t => t.startsWith('ברכות ב')), terms.join(' | '));
check('sources: Rambam found', terms.some(t => t.startsWith('רמב״ם')), terms.join(' | '));
const names = buildLocalIndex('names', pages).entries.map(e => `${e.term}:${e.pages.join(',')}`);
check('names: רבי יהושע בן לוי on both pages', names.includes('רבי יהושע בן לוי:א,ב'), names.join(' | '));
check('names: ר׳ מאיר → רבי מאיר', names.includes('רבי מאיר:א'), names.join(' | '));
const topics = buildLocalIndex('subjects', pages).entries.map(e => e.term);
check('topics: the book\'s headings', topics.includes('פרק ראשון'), topics.join(' | '));

let s = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
check('nothing asked → no index pages', requestedIndexes(s, pages).length === 0);
s = writeSpec(s, 'special.indexSources', true);
s = writeSpec(s, 'special.indexNames', true);
const req = requestedIndexes(s, pages);
check('settings toggles → indexes built', req.map(i => i.kind).join(',') === 'sources,names', req.map(i => i.kind).join(','));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
