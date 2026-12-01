/**
 * Writes the feature-string catalogue section of docs/FEATURE-STRINGS.md
 * from the code itself (feature-strings.ts + sefer-profiles.ts), so the list
 * can never drift from what the engine does.
 *
 *   npx tsx scripts/feature-catalog.ts          # rewrite the generated part
 *   npx tsx scripts/feature-catalog.ts --check  # fail if it is out of date
 */
import * as fs from 'node:fs';
import { FEATURES, formatFeatureString } from '../src/engine/feature-strings';
import { SEFER_PROFILES, DEFAULT_PROFILE } from '../src/engine/sefer-profiles';
import { getHistoricalLayoutLibrary } from '../src/engine/historical-layouts';

const DOC = 'docs/FEATURE-STRINGS.md';
const START = '<!-- generated:start -->';
const END = '<!-- generated:end -->';
const CAT: Record<string, string> = { text: 'Letters', paragraph: 'Paragraph', headings: 'Headings', columns: 'Columns', 'head-foot': 'Running head and foot', folio: 'Page numbers', talmud: 'Gemara page', page: 'Page and margins', engine: 'Engine and sefer type' };
const lines: string[] = [];
lines.push(`### All feature strings (${FEATURES.filter(f => !f.internal).length})`, '');
for (const cat of Object.keys(CAT)) {
  const fs_ = FEATURES.filter(f => f.category === cat && !f.internal);
  if (!fs_.length) continue;
  lines.push(`#### ${CAT[cat]}`, '', '| String | Hebrew name | What it does | Parameters |', '|---|---|---|---|');
  for (const f of fs_) {
    const example = formatFeatureString(f.id, Object.fromEntries(f.params.filter(p => p.default !== undefined).map(p => [p.key, p.default!])));
    const params = f.params.map(p => `\`${p.key}\`${p.default !== undefined ? ` = ${p.default}` : ''}${p.choices ? ` (${p.choices.join(' / ')})` : ''}`).join(', ') || '—';
    const full = f.params.length ? `${f.id}(${f.params.map(p => `${p.key}=${p.default ?? '…'}`).join(', ')})` : f.id;
    lines.push(`| \`${full}\` | ${f.labelHe} | ${f.descriptionHe}${f.remove ? '' : ' *(cannot be removed, only replaced)*'} | ${params} |`);
    void example;
  }
  lines.push('');
}
const names = new Map(getHistoricalLayoutLibrary().map(e => [e.id, `${e.nameHe} — ${e.nameEn}`]));
lines.push(`### Every trained sefer type as strings (${Object.keys(SEFER_PROFILES).length})`, '');
for (const [id, list] of Object.entries(SEFER_PROFILES)) {
  lines.push(`**${names.get(id) ?? id}** (\`${id}\`)`, '', '```', ...list, '```', '');
}
lines.push('**Any other design** (`default`)', '', '```', ...DEFAULT_PROFILE, '```', '');
lines.push('After the list, every design also gets its engine strings: `engine(rav_text)` for a Vilna folio, `engine(mikraot_gedolot)` for a Chumash, the base layout\'s engine for a plain design (head + body + notes), and always `sefer-type(…)`.');
const generated = `${START}\n${lines.join('\n')}\n${END}`;
const doc = fs.readFileSync(DOC, 'utf8');
const next = doc.replace(new RegExp(`${START}[\\s\\S]*${END}`), generated);
if (process.argv.includes('--check')) {
  if (next !== doc) { console.log('docs/FEATURE-STRINGS.md is out of date: run npx tsx scripts/feature-catalog.ts'); process.exit(1); }
  console.log('catalogue up to date');
} else {
  fs.writeFileSync(DOC, next);
  console.log(`wrote ${FEATURES.length} features, ${Object.keys(SEFER_PROFILES).length} profiles`);
}
