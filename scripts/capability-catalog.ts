/**
 * Writes Keter's full capability lists from src/engine/capability-catalog.ts:
 *   docs/KETER-CAPABILITIES-EN.md  (English terminology)
 *   docs/KETER-CAPABILITIES-HE.md  (Hebrew terminology)
 *
 *   npx tsx scripts/capability-catalog.ts          # write
 *   npx tsx scripts/capability-catalog.ts --check  # fail if out of date (CI)
 */
import * as fs from 'node:fs';
import { capabilityCatalog } from '../src/engine/capability-catalog';

const sections = capabilityCatalog();
const cell = (s?: string) => (s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const code = (s?: string) => (s ? `\`${s}\`` : '');
const total = sections.reduce((n, s) => n + s.entries.length, 0);

const write = (lang: 'en' | 'he') => {
  const he = lang === 'he';
  const out: string[] = [];
  if (he) out.push('<div dir="rtl">', '');
  out.push(he ? '# כתר — כל היכולות, ההגדרות והתכונות' : '# Keter — every capability, setting and feature', '');
  out.push(he
    ? `הרשימה המלאה של מה שהתוכנה יודעת: ${total} פריטים ב-${sections.length} חלקים. נכתבה אוטומטית מהקוד (src/engine/capability-catalog.ts); בדיקה במערכת נכשלת אם יש בקוד הגדרה שאין לה שם כאן. לכל פריט: שמו, המקום שלו בהגדרות (או הערך), ומחרוזת התכונה שמפעילה אותו — כדי לאמן את התוכנה הלאה במילים האלה.`
    : `The full list of what the software knows: ${total} items in ${sections.length} sections. Written from the code (src/engine/capability-catalog.ts); a CI check fails if the code has a setting that is not named here. For each item: its name, where it lives in the settings (or its value), and the feature string that sets it — the words to train the software further with.`, '');
  out.push(he ? '## תוכן' : '## Contents', '');
  sections.forEach((s, i) => out.push(`${i + 1}. ${he ? s.titleHe : s.titleEn} (${s.entries.length})`));
  out.push('');
  sections.forEach((s, i) => {
    out.push(`## ${i + 1}. ${he ? s.titleHe : s.titleEn}`, '');
    const intro = he ? s.introHe : s.introEn;
    if (intro) out.push(intro, '');
    const hasFeature = s.entries.some(x => x.feature);
    const hasDesc = s.entries.some(x => (he ? x.descHe : x.descEn));
    const head = he
      ? ['שם', s.kind === 'setting' ? 'הגדרה' : 'מזהה', ...(hasFeature ? ['מחרוזת תכונה'] : []), ...(hasDesc ? ['מה זה עושה'] : [])]
      : ['Name', s.kind === 'setting' ? 'Setting' : 'Id', ...(hasFeature ? ['Feature string'] : []), ...(hasDesc ? ['What it does'] : [])];
    out.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`);
    for (const x of s.entries) {
      const row = [cell(he ? x.he : x.en), code(x.key), ...(hasFeature ? [code(x.feature)] : []), ...(hasDesc ? [cell(he ? x.descHe : x.descEn)] : [])];
      out.push(`| ${row.join(' | ')} |`);
    }
    out.push('');
  });
  if (he) out.push('</div>', '');
  return out.join('\n');
};

const files: Array<[string, string]> = [['docs/KETER-CAPABILITIES-EN.md', write('en')], ['docs/KETER-CAPABILITIES-HE.md', write('he')]];
if (process.argv.includes('--check')) {
  const stale = files.filter(([f, t]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t).map(([f]) => f);
  if (stale.length) { console.log(`out of date: ${stale.join(', ')} — run npx tsx scripts/capability-catalog.ts`); process.exit(1); }
  console.log('capability lists up to date');
} else {
  for (const [f, t] of files) fs.writeFileSync(f, t);
  console.log(`wrote ${total} items in ${sections.length} sections (English and Hebrew)`);
}
