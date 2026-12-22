/**
 * v0.10.84 — English UI check: every Hebrew string the UI passes to t()
 * as a literal has an English value in src/i18n/strings.ts, and the
 * run-time message translator (tm) handles labels built from known pieces.
 * Run: npx tsx scripts/training/english-ui-test.ts
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EN_STRINGS } from '../../src/i18n/strings';
import { translateUiMessage } from '../../src/i18n/LanguageContext';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const SKIP = /AutomatedTestPanel|Milestone1ReportModal|ChromiumPdfDiagnostic|backup/; // developer-only panels
const files: string[] = [];
const walk = (d: string) => {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.tsx$/.test(f) && !SKIP.test(p)) files.push(p);
  }
};
walk(path.join(ROOT, 'components'));
files.push(path.join(ROOT, 'App.tsx'));

const HEB = /[\u05D0-\u05EA]/;
const missing: string[] = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)')\s*\)/g)) {
    const raw = m[1] ?? m[2] ?? '';
    const key = raw.replace(/\\(["'\\])/g, '$1');
    if (HEB.test(key) && !(key in EN_STRINGS)) missing.push(`${path.relative(ROOT, f)}: ${key}`);
  }
}

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed++;
};
check('every literal t() key has English', missing.length === 0, missing.slice(0, 10).join(' | '));
check('tm: piece + id', translateUiMessage('פיצול פסקה (u12)', 'en') === 'Split paragraph (u12)', translateUiMessage('פיצול פסקה (u12)', 'en'));
check('tm: phrase + number', translateUiMessage('דחיפת שורה מעמוד 4', 'en') === 'Push a line from page 4', translateUiMessage('דחיפת שורה מעמוד 4', 'en'));
check('tm: prefix + error', translateUiMessage('שגיאה בהפקת PDF: boom', 'en') === 'PDF export failed: boom', translateUiMessage('שגיאה בהפקת PDF: boom', 'en'));
check('tm: Hebrew UI untouched', translateUiMessage('פיצול פסקה (u12)', 'he') === 'פיצול פסקה (u12)');
check('tm: book text kept', translateUiMessage('עריכת תוכן: באר הגולה', 'en') === 'Edit content: באר הגולה', translateUiMessage('עריכת תוכן: באר הגולה', 'en'));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
