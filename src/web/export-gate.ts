/**
 * Every PDF and Word export passes through here (called from inside the
 * exporters, so no export path can skip it). On the web site:
 *  - a book unlocked with a credit exports clean;
 *  - otherwise the person may spend a credit on this book now, or export
 *    with the Tzurat HaDaf watermark (free version), or buy credits.
 * The decision is made by the server (/api/export/authorize). If the
 * server cannot be reached the export is watermarked (fails closed).
 * Outside the web site (desktop build, tests) nothing is watermarked.
 */
import { translateUiString as t } from '../i18n/LanguageContext';
import { currentAccount, isWebSite, refreshAccount, webApi } from './account';

export class ExportCancelled extends Error {
  constructor() { super(t('הייצוא בוטל.')); }
}

export interface ExportInfo { title: string; format: 'pdf' | 'docx'; pages: number; words: number }

/** books the person chose to export with the watermark this session (no need to ask again) */
const acceptedWatermark = new Set<string>();

type Choice = 'credit' | 'watermark' | 'buy' | 'cancel';

function dialog(title: string, body: string, buttons: { id: Choice; label: string; primary?: boolean }[]): Promise<Choice> {
  return new Promise(resolve => {
    const rtl = document.documentElement.dir !== 'ltr';
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(30,20,10,.45);display:flex;align-items:center;justify-content:center;font-family:Heebo,Assistant,system-ui,sans-serif';
    const box = document.createElement('div');
    box.dir = rtl ? 'rtl' : 'ltr';
    box.style.cssText = 'background:#fffdf8;color:#2a1d12;border-radius:16px;max-width:460px;width:92vw;padding:22px 22px 18px;box-shadow:0 20px 50px rgba(0,0,0,.25);border:1px solid #e6dbc6';
    const h = document.createElement('div');
    h.style.cssText = 'display:flex;align-items:center;gap:10px;font-size:19px;font-weight:700;margin-bottom:10px';
    h.innerHTML = '<svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="13" fill="#5A3414"/><rect x="13" y="6" width="38" height="52" rx="2.5" fill="#F4EAD5"/><rect x="33" y="11" width="13.5" height="42" fill="#A8895A"/><rect x="17.5" y="11" width="13.5" height="42" fill="#7D6526"/><rect x="24" y="19" width="16" height="26" fill="#22150C"/></svg>';
    const ht = document.createElement('span');
    ht.textContent = title;
    h.appendChild(ht);
    const p = document.createElement('div');
    p.style.cssText = 'font-size:15px;line-height:1.6;color:#5b4a3a;white-space:pre-line';
    p.textContent = body;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:18px';
    const done = (c: Choice) => { overlay.remove(); document.removeEventListener('keydown', onKey); resolve(c); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') done('cancel'); };
    document.addEventListener('keydown', onKey);
    for (const b of buttons) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.label;
      el.dataset.choice = b.id;
      el.style.cssText = b.primary
        ? 'flex:1 1 auto;padding:10px 14px;border-radius:10px;border:0;background:#5A3414;color:#fff;font-weight:700;font-size:14px;cursor:pointer'
        : 'flex:1 1 auto;padding:10px 14px;border-radius:10px;border:1px solid #d9ccb4;background:#fff;color:#5A3414;font-weight:600;font-size:14px;cursor:pointer';
      el.onclick = () => done(b.id);
      row.appendChild(el);
    }
    box.append(h, p, row);
    overlay.appendChild(box);
    overlay.addEventListener('click', e => { if (e.target === overlay) done('cancel'); });
    document.body.appendChild(overlay);
    (row.querySelector('button') as HTMLButtonElement | null)?.focus();
  });
}

/** true = draw the watermark on this export. Throws ExportCancelled if the person cancels. */
export async function webExportGate(info: ExportInfo): Promise<boolean> {
  if (!isWebSite()) return false;
  const bookName = (info.title || '').trim() || 'ספר';
  let auth: { ok: boolean; data: any };
  try {
    auth = await webApi('/api/export/authorize', { bookName, format: info.format, pages: info.pages, words: info.words });
  } catch {
    return true;
  }
  if (!auth.ok) return true;
  if (!auth.data.watermark) return false;
  if (acceptedWatermark.has(bookName)) return true;

  const acct = currentAccount() ?? (await refreshAccount());
  const credits = acct?.credits ?? 0;
  if (credits > 0) {
    const choice = await dialog(
      t('הסרת סימן המים מהספר'),
      t('הספר "{name}" עדיין בגרסה החינמית, ולכן הייצוא יישא את סימן המים של צורת הדף.').replace('{name}', bookName) + '\n' +
        t('יש לכם {n} קרדיטים. קרדיט אחד משחרר את הספר הזה לתמיד: כל הייצואים שלו יהיו נקיים.').replace('{n}', String(credits)),
      [
        { id: 'credit', label: t('השתמשו בקרדיט אחד'), primary: true },
        { id: 'watermark', label: t('ייצוא עם סימן מים') },
        { id: 'cancel', label: t('ביטול') },
      ],
    );
    if (choice === 'cancel') throw new ExportCancelled();
    if (choice === 'credit') {
      const r = await webApi('/api/books/unlock', { bookName, pages: info.pages, words: info.words });
      await refreshAccount();
      if (r.ok) return false;
      // no credit after all (spent in another tab): fall through to the watermark
    }
    acceptedWatermark.add(bookName);
    return true;
  }

  const choice = await dialog(
    t('גרסה חינמית'),
    t('בגרסה החינמית הייצוא נושא את סימן המים של צורת הדף בכל עמוד.') + '\n' +
      t('לייצוא נקי לדפוס קנו קרדיט: קרדיט אחד משחרר ספר אחד לתמיד.'),
    [
      { id: 'buy', label: t('קניית קרדיטים'), primary: true },
      { id: 'watermark', label: t('ייצוא עם סימן מים') },
      { id: 'cancel', label: t('ביטול') },
    ],
  );
  if (choice === 'cancel') throw new ExportCancelled();
  if (choice === 'buy') {
    window.dispatchEvent(new CustomEvent('th-open-billing'));
    throw new ExportCancelled();
  }
  acceptedWatermark.add(bookName);
  return true;
}

/** Rough page and word counts of a typeset book, for the server's records. */
export function bookStats(pages: { sourceLines?: any[]; rashiLines?: any[]; tosafotLines?: any[]; column2Lines?: any[] }[]): { pages: number; words: number } {
  let words = 0;
  for (const p of pages) {
    for (const l of [...(p.sourceLines ?? []), ...(p.column2Lines ?? []), ...(p.rashiLines ?? []), ...(p.tosafotLines ?? [])]) {
      words += Array.isArray(l?.words) ? l.words.length : 0;
    }
  }
  return { pages: pages.length, words };
}
