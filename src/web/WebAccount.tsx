/**
 * The web site's account parts of the app (shown only when the app is
 * served by the site): the credits chip in the top bar, the account items
 * in the "עוד" menu, and the windows they open (credits & billing,
 * feedback). They talk through window events so the header and App stay
 * loosely coupled.
 */
import React, { useEffect, useState } from 'react';
import { Coins, CreditCard, LogOut, MessageSquare, Shield, X, BookOpenCheck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  isWebSite, onAccountChange, refreshAccount, sendFeedback, startCheckout, logout, webApi, type WebAccount,
} from './account';

const openBilling = () => window.dispatchEvent(new CustomEvent('th-open-billing'));
const openFeedback = () => window.dispatchEvent(new CustomEvent('th-open-feedback'));

function useAccount() {
  const [acct, setAcct] = useState<WebAccount | null>(null);
  useEffect(() => onAccountChange(setAcct), []);
  return acct;
}

/** Top bar: credits left (or "free version") and a buy button. */
export function WebAccountChip() {
  const { t } = useLanguage();
  const acct = useAccount();
  if (!isWebSite() || !acct) return null;
  return (
    <button
      onClick={openBilling}
      data-testid="web-credits-chip"
      className="px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-primary)] transition-colors"
      title={t('הקרדיטים שלכם: קרדיט אחד מסיר את סימן המים מספר אחד')}
    >
      <Coins className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
      {acct.credits > 0 || acct.unlockedBooks.length > 0
        ? <span>{acct.credits} {t('קרדיטים')}</span>
        : <span>{t('גרסה חינמית')}</span>}
      <span className="text-[var(--ui-accent)] font-bold">· {t('קניית קרדיטים')}</span>
    </button>
  );
}

/** Items at the top of the "עוד" menu. */
export function WebMenuItems({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const acct = useAccount();
  if (!isWebSite()) return null;
  const item = 'w-full px-3 py-2 text-start hover:bg-[var(--ui-surface-hover)] flex items-center gap-2.5 text-[var(--ui-text-primary)]';
  return (
    <>
      {acct && (
        <div className="px-3 py-1.5 text-[11px] text-[var(--ui-text-secondary)] truncate" dir="ltr" title={acct.email}>
          {acct.email}
        </div>
      )}
      <button className={item} onClick={() => { onClose(); openBilling(); }} data-testid="menu-billing">
        <CreditCard className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
        <span>{t('החשבון והקרדיטים שלי')}</span>
      </button>
      <button className={item} onClick={() => { onClose(); openFeedback(); }} data-testid="menu-feedback">
        <MessageSquare className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
        <span>{t('שליחת הערה או בעיה')}</span>
      </button>
      {acct?.isAdmin && (
        <a className={item} href="/admin" target="_blank" rel="noopener">
          <Shield className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
          <span>{t('לוח הניהול')}</span>
        </a>
      )}
      <button className={item} onClick={() => { onClose(); void logout(); }} data-testid="menu-logout">
        <LogOut className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
        <span>{t('התנתקות')}</span>
      </button>
      <div className="my-1 border-t border-[var(--ui-border)]" />
    </>
  );
}

function Modal({ title, onClose, children, testId }: { title: string; onClose: () => void; children: React.ReactNode; testId?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[9000] bg-black/40 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-lg max-h-[88vh] overflow-auto rounded-2xl bg-[var(--ui-surface)] text-[var(--ui-text-primary)] border border-[var(--ui-border)] shadow-2xl" data-testid={testId}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--ui-border)]">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-[var(--ui-surface-hover)]" aria-label="close"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

interface PlanInfo { id: 'single' | 'bundle'; name: string; nameHe: string; credits: number; amountCents: number }

function BillingModal({ onClose }: { onClose: () => void }) {
  const { t, lang: uiLang } = useLanguage();
  const acct = useAccount();
  const [cfg, setCfg] = useState<{ payments: { stripe: boolean; paypal: boolean }; plans: PlanInfo[] } | null>(null);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    void refreshAccount();
    webApi('/api/config').then(r => r.ok && setCfg(r.data));
    webApi('/api/my/purchases').then(r => r.ok && Array.isArray(r.data) && setPurchases(r.data));
  }, []);
  const pay = async (provider: 'stripe' | 'paypal', plan: 'single' | 'bundle') => {
    setBusy(provider + plan);
    setNote(t('עוברים לדף התשלום המאובטח…'));
    const err = await startCheckout(provider, plan);
    if (err) {
      setBusy('');
      setNote(/NOT_CONFIGURED/.test(err) ? t('התשלום המקוון עדיין בהקמה. שלחו לנו הודעה ונוסיף לכם את הקרדיטים ידנית.') : t('התשלום לא נפתח. נסו שוב בעוד רגע.'));
    }
  };
  const noPayments = cfg && !cfg.payments.stripe && !cfg.payments.paypal;
  return (
    <Modal title={t('החשבון והקרדיטים שלי')} onClose={onClose} testId="web-billing">
      <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] p-4 mb-4 flex items-center gap-3">
        <Coins className="w-8 h-8 text-[var(--ui-accent)] shrink-0" />
        <div>
          <div className="text-2xl font-bold" data-testid="web-credits-count">{acct?.credits ?? 0} <span className="text-sm font-medium">{t('קרדיטים')}</span></div>
          <div className="text-xs text-[var(--ui-text-secondary)]">{t('קרדיט אחד משחרר ספר אחד לתמיד: כל הייצואים שלו יהיו בלי סימן מים.')}</div>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {(cfg?.plans ?? []).map(p => (
          <div key={p.id} className="rounded-xl border border-[var(--ui-border)] p-4 flex flex-col gap-2">
            <div className="text-sm font-bold">{uiLang === 'he' ? p.nameHe : p.name}</div>
            <div className="text-2xl font-bold">${(p.amountCents / 100).toFixed(0)}</div>
            <button disabled={!cfg?.payments.stripe || !!busy} onClick={() => pay('stripe', p.id)} data-testid={`pay-stripe-${p.id}`}
              className="px-3 py-2 rounded-lg text-xs font-bold bg-[var(--ui-accent)] text-white disabled:opacity-40">
              {t('תשלום בכרטיס אשראי')}
            </button>
            <button disabled={!cfg?.payments.paypal || !!busy} onClick={() => pay('paypal', p.id)} data-testid={`pay-paypal-${p.id}`}
              className="px-3 py-2 rounded-lg text-xs font-bold border border-[var(--ui-border)] disabled:opacity-40">
              PayPal
            </button>
          </div>
        ))}
      </div>
      {(note || noPayments) && (
        <p className="mt-3 text-xs rounded-lg bg-[var(--ui-surface-subtle)] p-3" role="status">
          {note || t('התשלום המקוון עדיין בהקמה. שלחו לנו הודעה ונוסיף לכם את הקרדיטים ידנית.')}
        </p>
      )}
      {!!acct?.unlockedBooks.length && (
        <div className="mt-5">
          <h3 className="text-sm font-bold mb-2 flex items-center gap-1.5"><BookOpenCheck className="w-4 h-4" />{t('ספרים משוחררים (בלי סימן מים)')}</h3>
          <ul className="text-xs space-y-1">
            {acct.unlockedBooks.map(b => <li key={b.key} className="flex justify-between gap-2"><span>{b.name}</span><span className="text-[var(--ui-text-secondary)]" dir="ltr">{b.at.slice(0, 10)}</span></li>)}
          </ul>
        </div>
      )}
      {!!purchases.length && (
        <div className="mt-5">
          <h3 className="text-sm font-bold mb-2">{t('היסטוריית תשלומים')}</h3>
          <ul className="text-xs space-y-1">
            {purchases.map((p, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{p.credits} {t('קרדיטים')} · {p.provider === 'admin' ? t('הוספה ידנית') : p.provider}{p.status === 'refunded' ? ' · ' + t('הוחזר') : ''}</span>
                <span dir="ltr">{p.amount_cents ? `$${(p.amount_cents / 100).toFixed(2)} · ` : ''}{String(p.created_at).slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function FeedbackModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const [topic, setTopic] = useState('הערה');
  const [body, setBody] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const topics = ['הערה', 'בעיה בתוכנה', 'בעיה בעימוד', 'בקשה לתכונה', 'תשלום וקרדיטים'];
  const send = async () => {
    setState('sending');
    const ok = await sendFeedback(topic, body.trim());
    setState(ok ? 'sent' : 'error');
  };
  return (
    <Modal title={t('שליחת הערה או בעיה')} onClose={onClose} testId="web-feedback">
      {state === 'sent' ? (
        <p className="text-sm" role="status">{t('תודה! ההודעה נשלחה לצוות צורת הדף.')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="text-xs font-bold">{t('נושא')}
            <select value={topic} onChange={e => setTopic(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2 text-sm">
              {topics.map(x => <option key={x} value={x}>{t(x)}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold">{t('ההודעה')}
            <textarea value={body} onChange={e => setBody(e.target.value)} rows={5} data-testid="feedback-body"
              className="mt-1 w-full rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2 text-sm"
              placeholder={t('מה קרה, באיזה ספר ובאיזה עמוד?')} />
          </label>
          {state === 'error' && <p className="text-xs text-red-700">{t('ההודעה לא נשלחה. נסו שוב.')}</p>}
          <button disabled={body.trim().length < 2 || state === 'sending'} onClick={send} data-testid="feedback-send"
            className="self-start px-4 py-2 rounded-lg text-sm font-bold bg-[var(--ui-accent)] text-white disabled:opacity-40">
            {t('שליחה')}
          </button>
        </div>
      )}
    </Modal>
  );
}

/** Mounted once in App: the windows, the "payment received" notice, the test-site ribbon. */
export function WebAccountModals({ notify }: { notify: (msg: string, kind: 'success' | 'info' | 'warning') => void }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState<'billing' | 'feedback' | null>(null);
  const acct = useAccount();
  useEffect(() => {
    if (!isWebSite()) return;
    const b = () => setOpen('billing');
    const f = () => setOpen('feedback');
    window.addEventListener('th-open-billing', b);
    window.addEventListener('th-open-feedback', f);
    // back from a payment page: the webhook can take a few seconds
    const paid = new URLSearchParams(location.search).get('paid');
    if (paid) {
      history.replaceState(null, '', location.pathname);
      notify(t('תודה! התשלום התקבל. הקרדיטים יופיעו בחשבון תוך רגעים.'), 'success');
      let n = 0;
      const id = window.setInterval(async () => {
        const before = acct?.credits ?? 0;
        const a = await refreshAccount();
        if (++n > 10 || (a && a.credits > before)) window.clearInterval(id);
      }, 3000);
    }
    return () => {
      window.removeEventListener('th-open-billing', b);
      window.removeEventListener('th-open-feedback', f);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!isWebSite()) return null;
  return (
    <>
      {acct?.siteEnv === 'test' && (
        <div className="fixed bottom-1 inset-s-1 z-[8000] pointer-events-none rounded bg-[#7D6526] text-white text-[10px] font-bold px-2 py-0.5 opacity-80">
          {t('אתר בדיקה')}
        </div>
      )}
      {open === 'billing' && <BillingModal onClose={() => setOpen(null)} />}
      {open === 'feedback' && <FeedbackModal onClose={() => setOpen(null)} />}
    </>
  );
}
