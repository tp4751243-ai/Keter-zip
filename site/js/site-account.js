/*
 * Tzurat HaDaf landing page ↔ the site's server:
 * log in / sign up / forgot password, the account buttons in the menu,
 * plan buttons → payment (Stripe or PayPal), reviews (moderated, from the
 * server), and problem reports. Uses the page's own i18n, modal and styles.
 */
(function () {
  'use strict';

  const T = {
    en: {
      navOpenApp: 'Open the App', navLogout: 'Log Out', navAdmin: 'Admin',
      authForgot: 'Forgot your password?',
      errBadLogin: 'The email or password is not right.',
      errExists: 'This email already has an account. Log in instead.',
      errShort: 'The password needs at least 8 characters.',
      errEmail: 'Please enter a valid email address.',
      errConfirm: 'Please confirm your email first: we sent you a link.',
      errSuspended: 'This account is suspended. Please contact us.',
      errMany: 'Too many attempts. Please wait a few minutes.',
      errGeneric: 'Something went wrong. Please try again.',
      okCheckEmail: 'Almost done: we sent a confirmation link to {email}. Open it to log in.',
      okLoggedIn: 'Logged in. Opening the app…',
      forgotAsk: 'Enter your email above, then click “Forgot your password?” again.',
      forgotSent: 'If {email} has an account, a reset link is on its way.',
      payTitle: 'Choose how to pay',
      payCard: 'Pay by card (Stripe)', payPaypal: 'Pay with PayPal',
      payNotReady: 'Online payment is being set up. Email us and we will add your credits by hand.',
      payRedirect: 'Taking you to the secure payment page…',
      payFailed: 'The payment did not go through. You were not charged.',
      payCredits: '{n} book credit(s) · one credit removes the watermark from one book, forever.',
      revThanks: 'Thank you! Your review will appear after a quick check.',
      revFail: 'The review could not be sent. Please try again.',
      testBanner: 'TEST SITE — payments here are in test mode and nothing is charged.',
      replyLabel: 'Reply from Tzurat HaDaf',
      okConfirmed: 'Your email is confirmed. Log in to start.',
    },
    he: {
      navOpenApp: 'כניסה לתוכנה', navLogout: 'התנתקות', navAdmin: 'ניהול',
      authForgot: 'שכחתם את הסיסמה?',
      errBadLogin: 'האימייל או הסיסמה אינם נכונים.',
      errExists: 'לאימייל הזה כבר יש חשבון. היכנסו במקום להירשם.',
      errShort: 'הסיסמה צריכה לפחות 8 תווים.',
      errEmail: 'נא להזין כתובת אימייל תקינה.',
      errConfirm: 'נא לאשר קודם את האימייל: שלחנו לכם קישור.',
      errSuspended: 'החשבון הזה מושעה. אנא צרו קשר.',
      errMany: 'יותר מדי ניסיונות. המתינו כמה דקות.',
      errGeneric: 'משהו השתבש. נסו שוב.',
      okCheckEmail: 'כמעט סיימנו: שלחנו קישור אישור אל {email}. פתחו אותו כדי להיכנס.',
      okLoggedIn: 'נכנסתם. פותחים את התוכנה…',
      forgotAsk: 'הזינו את האימייל למעלה, ולחצו שוב על "שכחתם את הסיסמה?".',
      forgotSent: 'אם ל־{email} יש חשבון, קישור לאיפוס בדרך אליכם.',
      payTitle: 'בחרו איך לשלם',
      payCard: 'תשלום בכרטיס אשראי (Stripe)', payPaypal: 'תשלום ב־PayPal',
      payNotReady: 'התשלום המקוון עדיין בהקמה. שלחו לנו אימייל ונוסיף לכם את הקרדיטים ידנית.',
      payRedirect: 'עוברים לדף התשלום המאובטח…',
      payFailed: 'התשלום לא עבר. לא חויבתם.',
      payCredits: '{n} קרדיטים לספר · קרדיט אחד מסיר את סימן המים מספר אחד, לתמיד.',
      revThanks: 'תודה! הביקורת תופיע אחרי בדיקה קצרה.',
      revFail: 'לא הצלחנו לשלוח את הביקורת. נסו שוב.',
      testBanner: 'אתר בדיקה — התשלומים כאן במצב בדיקה ושום דבר לא מחויב.',
      replyLabel: 'תגובת צורת הדף',
      okConfirmed: 'האימייל אושר. היכנסו כדי להתחיל.',
    },
  };
  for (const lang of ['en', 'he']) Object.assign(i18n[lang], T[lang]);
  const tr = (k, vars) => {
    let s = (i18n[currentLang] && i18n[currentLang][k]) || T.en[k] || k;
    for (const [a, b] of Object.entries(vars || {})) s = s.split('{' + a + '}').join(String(b));
    return s;
  };

  let me = null;
  let config = null;
  let pendingPlan = null;
  const params = new URLSearchParams(location.search);
  const nextUrl = (() => {
    const n = params.get('next') || '';
    return /^\/(app|admin)\/?$/.test(n) ? n : '/app/';
  })();

  async function api(path, body, method) {
    const res = await fetch(path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    return { ok: res.ok, status: res.status, data: data || {} };
  }

  function feedback(msg, isError) {
    authFeedback.textContent = msg;
    authFeedback.style.background = isError ? '#FBEAEA' : '';
    authFeedback.style.color = isError ? '#8A1F1F' : '';
    authFeedback.classList.add('show');
  }

  function errorText(code) {
    return ({
      BAD_LOGIN: tr('errBadLogin'), EMAIL_EXISTS: tr('errExists'), PASSWORD_TOO_SHORT: tr('errShort'),
      BAD_EMAIL: tr('errEmail'), EMAIL_NOT_CONFIRMED: tr('errConfirm'), ACCOUNT_SUSPENDED: tr('errSuspended'),
      TOO_MANY_ATTEMPTS: tr('errMany'),
    })[code] || tr('errGeneric');
  }

  function renderAccount() {
    const show = (sel, on) => document.querySelectorAll(sel).forEach(el => { el.style.display = on ? '' : 'none'; });
    show('.th-guest', !me);
    show('.th-member', !!me);
    show('.th-admin', !!(me && me.isAdmin));
  }

  // ───── log in / sign up ─────
  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('authSubmitBtn');
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPass').value;
    const name = document.getElementById('authName').value.trim();
    btn.disabled = true;
    try {
      const r = authMode === 'signup'
        ? await api('/api/auth/signup', { email, password, name, plan: pendingPlan || '' })
        : await api('/api/auth/login', { email, password });
      if (!r.ok) return feedback(errorText(r.data.error), true);
      if (authMode === 'signup' && !r.data.loggedIn) return feedback(tr('okCheckEmail', { email }), false);
      await loadMe();
      if (pendingPlan) { closeAuthModal(); return openPay(pendingPlan); }
      feedback(tr('okLoggedIn'), false);
      location.href = (r.data.isAdmin && params.get('next') === '/admin') ? '/admin' : nextUrl;
    } catch {
      feedback(tr('errGeneric'), true);
    } finally {
      btn.disabled = false;
    }
  });

  window.thForgot = async function (e) {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    if (!email) return feedback(tr('forgotAsk'), false);
    const r = await api('/api/auth/forgot', { email });
    feedback(r.status === 429 ? tr('errMany') : tr('forgotSent', { email }), r.status === 429);
  };

  window.thLogout = async function () {
    await api('/api/auth/logout', {});
    me = null;
    renderAccount();
  };

  window.thStartFree = function () {
    if (me) location.href = '/app/';
    else openAuthModal('signup', currentLang === 'he' ? 'תצוגה מקדימה חינם ($0)' : 'Free Trial Preview ($0)');
  };

  window.thChoosePlan = function (plan, label) {
    pendingPlan = plan;
    if (me) openPay(plan);
    else openAuthModal('signup', label);
  };

  // ───── payment chooser ─────
  const payModal = document.createElement('div');
  payModal.className = 'modal-overlay';
  payModal.setAttribute('role', 'dialog');
  payModal.setAttribute('aria-modal', 'true');
  payModal.innerHTML = `
    <div class="modal-box">
      <div class="modal-head">
        <strong style="font-family:var(--font-serif);font-size:20px" id="payTitle"></strong>
        <button class="modal-close" type="button" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <div class="plan-banner show" id="payPlan"></div>
        <p id="payCredits" style="margin:6px 0 16px;color:var(--ink-muted);font-size:14px"></p>
        <button class="btn btn-primary btn-block" type="button" id="payStripe"></button>
        <button class="btn btn-outline btn-block" type="button" id="payPaypal" style="margin-top:10px"></button>
        <div class="auth-feedback" id="payFeedback"></div>
      </div>
    </div>`;
  document.body.appendChild(payModal);
  payModal.querySelector('.modal-close').onclick = () => payModal.classList.remove('open');
  payModal.addEventListener('click', e => { if (e.target === payModal) payModal.classList.remove('open'); });
  const payFeedback = payModal.querySelector('#payFeedback');

  function openPay(planId) {
    const plan = (config && config.plans || []).find(p => p.id === planId);
    if (!plan) return;
    payModal.querySelector('#payTitle').textContent = tr('payTitle');
    payModal.querySelector('#payPlan').textContent = (currentLang === 'he' ? plan.nameHe : plan.name) + ' · $' + (plan.amountCents / 100).toFixed(0);
    payModal.querySelector('#payCredits').textContent = tr('payCredits', { n: plan.credits });
    const stripeBtn = payModal.querySelector('#payStripe');
    const paypalBtn = payModal.querySelector('#payPaypal');
    stripeBtn.textContent = tr('payCard');
    paypalBtn.textContent = tr('payPaypal');
    stripeBtn.disabled = !config.payments.stripe;
    paypalBtn.disabled = !config.payments.paypal;
    payFeedback.classList.remove('show');
    if (!config.payments.stripe && !config.payments.paypal) {
      payFeedback.textContent = tr('payNotReady');
      payFeedback.classList.add('show');
    }
    stripeBtn.onclick = () => checkout('stripe', planId);
    paypalBtn.onclick = () => checkout('paypal', planId);
    payModal.classList.add('open');
  }

  async function checkout(provider, plan) {
    payFeedback.textContent = tr('payRedirect');
    payFeedback.classList.add('show');
    const r = await api('/api/checkout/' + provider, { plan });
    if (r.ok && r.data.url) { location.href = r.data.url; return; }
    payFeedback.textContent = /NOT_CONFIGURED/.test(r.data.error || '') ? tr('payNotReady') : tr('errGeneric');
  }

  // ───── reviews ─────
  async function loadReviews() {
    const r = await api('/api/reviews');
    const list = document.getElementById('reviewsList');
    const empty = document.getElementById('reviewsEmpty');
    list.innerHTML = '';
    const rows = r.ok && Array.isArray(r.data) ? r.data : [];
    empty.style.display = rows.length ? 'none' : 'block';
    for (const v of rows) {
      const card = document.createElement('div');
      card.className = 'review-card';
      card.innerHTML = `
        <div class="review-head">
          <div><div class="review-author" dir="auto"></div><div class="review-role" dir="auto"></div></div>
          <div class="review-stars"></div>
        </div>
        <p class="review-body" dir="auto"></p>`;
      card.querySelector('.review-author').textContent = v.name + (v.featured ? ' ★' : '');
      card.querySelector('.review-role').textContent = v.role || '';
      card.querySelector('.review-stars').textContent = '★'.repeat(v.rating) + '☆'.repeat(5 - v.rating);
      card.querySelector('.review-stars').setAttribute('aria-label', v.rating + ' / 5');
      card.querySelector('.review-body').textContent = v.body;
      if (v.admin_reply || v.admin_reaction) {
        const reply = document.createElement('div');
        reply.style.cssText = 'margin-top:10px;padding:10px 12px;border-inline-start:3px solid var(--gold);background:var(--surface-alt,#f6efe2);border-radius:8px;font-size:14px';
        const head = document.createElement('strong');
        head.textContent = (v.admin_reaction ? v.admin_reaction + ' ' : '') + tr('replyLabel');
        reply.appendChild(head);
        if (v.admin_reply) {
          const p = document.createElement('div');
          p.dir = 'auto';
          p.textContent = v.admin_reply;
          reply.appendChild(p);
        }
        card.appendChild(reply);
      }
      list.appendChild(card);
    }
  }

  document.getElementById('reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const body = {
      name: document.getElementById('revName').value.trim(),
      role: document.getElementById('revRole').value.trim(),
      rating: selectedRating,
      body: document.getElementById('revText').value.trim(),
    };
    const r = await api('/api/reviews', body);
    let note = form.querySelector('.th-review-note');
    if (!note) {
      note = document.createElement('div');
      note.className = 'auth-feedback th-review-note';
      form.appendChild(note);
    }
    note.textContent = r.ok ? tr('revThanks') : tr('revFail');
    note.classList.add('show');
    if (r.ok) {
      form.reset();
      selectedRating = 5;
      document.querySelectorAll('#starPicker .star-btn').forEach(b => b.classList.add('active'));
    }
  });

  // ───── problem reports ─────
  let reported = 0;
  function report(message, stack) {
    if (reported++ > 5) return;
    api('/api/errors', { message: 'Site: ' + String(message).slice(0, 900), stack: String(stack || '').slice(0, 5000), url: location.href }).catch(() => {});
  }
  window.addEventListener('error', e => report(e.message, e.error && e.error.stack));
  window.addEventListener('unhandledrejection', e => report(e.reason && e.reason.message || e.reason, e.reason && e.reason.stack));

  // ───── start ─────
  async function loadMe() {
    const r = await api('/api/me');
    me = r.ok ? r.data : null;
    renderAccount();
  }

  (async function init() {
    const c = await api('/api/config');
    config = c.ok ? c.data : { payments: {}, plans: [] };
    if (config.siteEnv === 'test') {
      const bar = document.createElement('div');
      bar.setAttribute('data-i18n', 'testBanner');
      bar.textContent = tr('testBanner');
      bar.style.cssText = 'position:fixed;bottom:0;inset-inline:0;z-index:999;background:#7D6526;color:#fff;text-align:center;font:600 13px/1.4 system-ui,sans-serif;padding:6px 10px';
      document.body.appendChild(bar);
    }
    await loadMe();
    applyLanguage(currentLang);
    renderAccount();
    loadReviews();
    if (params.get('login') === '1' && !me) {
      openAuthModal('login');
      if (params.get('confirmed') === '1') feedback(tr('okConfirmed'), false);
    }
    if (params.get('payment') === 'failed') {
      openAuthModal('login');
      feedback(tr('payFailed'), true);
    }
  })();
})();
