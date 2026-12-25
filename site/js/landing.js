/* Tzurat HaDaf landing page: language, animations, and the hooks site-account.js uses. */
const BRAND_NAME_EN = 'Tzurat HaDaf';
const BRAND_NAME_HE = 'צורת הדף';
const CONTACT_EMAIL = 'tzurathadaf1@gmail.com';
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let currentLang = 'en';
let authMode = 'login';
let selectedRating = 5;

// English comes from the page itself (read at start); Hebrew is here.
const i18n = {
  en: {
    navLogin: 'Log In', navSignup: 'Sign Up',
    cntCopied: 'tzurathadaf1@gmail.com is copied.',
    cntSubj1: 'Tzurat HaDaf — Help with my sefer',
    cntSubj2: 'Tzurat HaDaf — Pricing & bundles',
    cntSubj3: 'Tzurat HaDaf — Report a problem',
    cntSubj4: 'Tzurat HaDaf — Question',
    fontWaitOk: 'Thank you — we will email you when the fonts are ready.',
    fontWaitFail: 'That did not go through. Please try again, or email us.',
    marquee: ['Vilna Shas', 'Shulchan Aruch', 'Mikraot Gedolot', 'Mishnah', 'Mishnah Berurah', 'One-column sefer', 'Two-column sefer', 'Yiddish', 'Free layout', '140+ title pages'],
    logoModes: ['The mark', 'Tzurat HaDaf', 'Sefer', 'The daf'],
    calcSaveNone: '—',
  },
  he: (window.TH_I18N && window.TH_I18N.he) || {},
};

// When the server sent the page already in Hebrew (/?lang=he), it also sends the English text.
if (window.TH_I18N_EN) Object.assign(i18n.en, window.TH_I18N_EN);
// Read the English text from the page before anything is translated.
document.querySelectorAll('[data-i18n]').forEach(el => {
  const k = el.getAttribute('data-i18n');
  if (!(k in i18n.en)) i18n.en[k] = el.innerHTML;
});
document.querySelectorAll('[data-i18n-alt]').forEach(el => {
  const k = el.getAttribute('data-i18n-alt');
  if (!(k in i18n.en)) i18n.en[k] = el.alt || i18n.en[k];
});
// Tour pictures have their caption as alt text.
document.querySelectorAll('img[data-i18n-alt]').forEach(img => {
  if (!img.alt) img.alt = (i18n.en[img.getAttribute('data-i18n-alt')] || '').replace(/<[^>]+>/g, '');
});

const authModal = document.getElementById('authModal');
const authFeedback = document.getElementById('authFeedback');
const planBanner = document.getElementById('planBanner');

function applyLanguage(lang) {
  currentLang = lang;
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'he' ? 'rtl' : 'ltr';
  document.getElementById('langLabel').textContent = lang === 'he' ? 'EN' : 'עב';
  const brand = lang === 'he' ? BRAND_NAME_HE : BRAND_NAME_EN;
  document.querySelectorAll("[data-brand='true']").forEach(el => { el.textContent = brand; });
  const dict = i18n[lang];
  const pick = k => (dict[k] !== undefined ? dict[k] : i18n.en[k]);
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const v = pick(el.getAttribute('data-i18n'));
    if (v !== undefined) el.innerHTML = v;
  });
  document.querySelectorAll('[data-mail-subject]').forEach(el => {
    const v = pick(el.getAttribute('data-mail-subject'));
    if (v !== undefined) el.href = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent(v);
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(el => {
    const v = pick(el.getAttribute('data-i18n-alt'));
    if (v !== undefined) el.alt = String(v).replace(/<[^>]+>/g, '');
  });
  buildMarquee();
  if (window.thLogo) window.thLogo.relabel();
  updateCalc();
  updateAuthUI();
}

document.getElementById('langToggle').addEventListener('click', () => {
  applyLanguage(currentLang === 'en' ? 'he' : 'en');
  try { localStorage.setItem('th-lang', currentLang); } catch { /* private mode */ }
  // Keep the address in step, so a shared link opens in the same language.
  const u = new URL(location.href);
  if (currentLang === 'he') u.searchParams.set('lang', 'he'); else u.searchParams.delete('lang');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
});

// ───── navbar: scrolled state, progress bar, active link ─────
const navbar = document.getElementById('navbar');
const scrollBar = document.getElementById('scrollBar');
const navLinks = [...document.querySelectorAll('.nav-links a')];
const sectionsForNav = navLinks.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
function onScroll() {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  scrollBar.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
  navbar.classList.toggle('scrolled', y > 20);
  let current = null;
  for (const s of sectionsForNav) if (s.getBoundingClientRect().top < 140) current = s.id;
  navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + current));
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

const mobileBtn = document.getElementById('mobileMenuBtn');
const mobileDrawer = document.getElementById('mobileDrawer');
mobileBtn.addEventListener('click', () => mobileDrawer.classList.toggle('open'));
mobileDrawer.querySelectorAll('a').forEach(a => a.addEventListener('click', () => mobileDrawer.classList.remove('open')));

// ───── reveal on scroll ─────
const revealer = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
  : null;
document.querySelectorAll('.reveal').forEach(el => (revealer ? revealer.observe(el) : el.classList.add('in')));

// ───── count-up numbers ─────
const counter = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  counter.unobserve(e.target);
  const el = e.target, end = Number(el.dataset.count), suffix = el.dataset.suffix || '';
  if (REDUCED || end === 0) { el.textContent = end + suffix; return; }
  const t0 = performance.now(), dur = 1400;
  const tick = now => {
    const p = Math.min(1, (now - t0) / dur), eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(end * eased) + suffix;
    if (p < 1) requestAnimationFrame(tick);
  };
  el.textContent = '0' + suffix;
  requestAnimationFrame(tick);
}), { threshold: 0.6 }) : null;
document.querySelectorAll('[data-count]').forEach(el => counter && counter.observe(el));

// ───── marquee ─────
function buildMarquee() {
  const track = document.getElementById('marqueeTrack');
  const items = (i18n[currentLang].marquee || i18n.en.marquee);
  const html = items.map(t => `<span class="marquee-item">${t}</span>`).join('');
  track.innerHTML = html + html;
}

// ───── before / after slider ─────
(function compare() {
  const box = document.getElementById('compareBox');
  const after = document.getElementById('compareAfter');
  const handle = document.getElementById('compareHandle');
  let dragging = false;
  const set = pct => {
    pct = Math.max(3, Math.min(97, pct));
    after.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    handle.style.left = pct + '%';
  };
  const fromX = x => { const r = box.getBoundingClientRect(); set(((x - r.left) / r.width) * 100); };
  box.addEventListener('pointerdown', e => { dragging = true; box.setPointerCapture(e.pointerId); fromX(e.clientX); });
  box.addEventListener('pointermove', e => { if (dragging) fromX(e.clientX); });
  box.addEventListener('pointerup', () => { dragging = false; });
  box.addEventListener('pointercancel', () => { dragging = false; });
  // A short sweep the first time the slider comes into view, to show it moves.
  if (!REDUCED && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = now => {
        if (dragging) return;
        const t = (now - t0) / 1600;
        if (t >= 1) { set(50); return; }
        set(50 + Math.sin(t * Math.PI * 2) * 22 * (1 - t));
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.5 });
    io.observe(box);
  }
})();

// ───── steps timeline ─────
const steps = document.getElementById('steps');
if (revealer) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { steps.classList.add('in'); o.disconnect(); } }, { threshold: 0.4 }).observe(steps);

// ───── card spotlight + tilt ─────
document.querySelectorAll('.spot, .tilt').forEach(card => {
  card.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    card.style.setProperty('--x', x + 'px');
    card.style.setProperty('--y', y + 'px');
    if (card.classList.contains('tilt') && !REDUCED && e.pointerType === 'mouse') {
      card.style.transform = `perspective(900px) rotateY(${(x / r.width - 0.5) * 6}deg) rotateX(${(0.5 - y / r.height) * 6}deg) translateY(-4px)`;
    }
  });
  card.addEventListener('pointerleave', () => { card.style.transform = ''; });
});

// ───── book type filter ─────
document.querySelectorAll('.filter-btn').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const f = btn.getAttribute('data-filter');
  document.querySelectorAll('#templatesGrid .tpl-card').forEach(card => {
    card.classList.toggle('hidden', !(f === 'all' || card.getAttribute('data-cat') === f));
  });
}));

// ───── product tour tabs ─────
document.querySelectorAll('.tour-tab').forEach(tab => tab.addEventListener('click', () => {
  document.querySelectorAll('.tour-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tour-panel').forEach(p => p.classList.remove('active'));
  tab.classList.add('active');
  document.getElementById('tour-' + tab.getAttribute('data-tour')).classList.add('active');
}));

// ───── font specimens: magnifier ─────
document.querySelectorAll('.specimen').forEach(box => {
  const inner = box.querySelector('.specimen-inner');
  box.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = box.getBoundingClientRect();
    inner.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    inner.style.transform = 'scale(1.6)';
  });
  box.addEventListener('pointerleave', () => { inner.style.transform = ''; });
});

// ───── fonts waitlist (goes to the admin inbox) ─────
document.getElementById('fontWaitlist').addEventListener('submit', async e => {
  e.preventDefault();
  const email = document.getElementById('fontEmail').value.trim();
  const msg = document.getElementById('fontWaitMsg');
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  try {
    const r = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, topic: 'Fonts waitlist', body: 'Please let me know when the Hebrew fonts can be downloaded. (' + currentLang + ')', source: 'site' }),
    });
    msg.textContent = r.ok ? (i18n[currentLang].fontWaitOk || i18n.en.fontWaitOk) : (i18n[currentLang].fontWaitFail || i18n.en.fontWaitFail);
    if (r.ok) e.target.reset();
  } catch {
    msg.textContent = i18n[currentLang].fontWaitFail || i18n.en.fontWaitFail;
  } finally {
    btn.disabled = false;
  }
});

// ───── pricing calculator ─────
const calcSlider = document.getElementById('calcSlider');
const calcPrice = document.getElementById('calcPrice');
function ourCost(n) { // the cheapest mix of five-book bundles and single books
  let best = Infinity;
  for (let b = 0; b <= Math.ceil(n / 5); b++) best = Math.min(best, b * 499 + Math.max(0, n - b * 5) * 149);
  return best;
}
function money(v) { return '$' + Math.round(v).toLocaleString(currentLang === 'he' ? 'he-IL' : 'en-US'); }
function updateCalc() {
  const n = Number(calcSlider.value), price = Math.max(0, Number(calcPrice.value) || 0);
  document.getElementById('calcN').textContent = n;
  const ours = ourCost(n), save = n * price - ours;
  document.getElementById('calcOurs').textContent = money(ours);
  document.getElementById('calcSave').textContent = save > 0 ? money(save) : i18n.en.calcSaveNone;
}
calcSlider.addEventListener('input', updateCalc);
calcPrice.addEventListener('input', updateCalc);

// ───── FAQ ─────
document.querySelectorAll('.faq-q').forEach(btn => btn.addEventListener('click', () => {
  const item = btn.closest('.faq-item');
  const wasOpen = item.classList.contains('open');
  document.querySelectorAll('.faq-item').forEach(i => { i.classList.remove('open'); i.querySelector('.faq-q').setAttribute('aria-expanded', 'false'); });
  if (!wasOpen) { item.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }
}));

// ───── log in / sign up window (site-account.js does the work) ─────
function updateAuthUI() {
  const isSignup = authMode === 'signup';
  document.getElementById('tabLogin').classList.toggle('active', !isSignup);
  document.getElementById('tabSignup').classList.toggle('active', isSignup);
  document.getElementById('nameField').style.display = isSignup ? 'block' : 'none';
  document.getElementById('authPass').setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  document.getElementById('authSubmitBtn').textContent = isSignup ? i18n[currentLang].navSignup : i18n[currentLang].navLogin;
}
function openAuthModal(mode, planText = '') {
  authMode = mode || 'login';
  authFeedback.classList.remove('show');
  if (planText) {
    planBanner.textContent = (currentLang === 'he' ? 'נבחר: ' : 'Selected: ') + planText;
    planBanner.classList.add('show');
  } else {
    planBanner.classList.remove('show');
  }
  updateAuthUI();
  authModal.classList.add('open');
  setTimeout(() => document.getElementById(authMode === 'signup' ? 'authName' : 'authEmail').focus(), 50);
}
function closeAuthModal() { authModal.classList.remove('open'); }
function switchAuthTab(mode) { authMode = mode; authFeedback.classList.remove('show'); updateAuthUI(); }
authModal.addEventListener('click', e => { if (e.target === authModal) closeAuthModal(); });

document.querySelectorAll('#starPicker .star-btn').forEach(btn => btn.addEventListener('click', () => {
  selectedRating = Number(btn.getAttribute('data-star'));
  document.querySelectorAll('#starPicker .star-btn').forEach(b => b.classList.toggle('active', Number(b.getAttribute('data-star')) <= selectedRating));
}));

// ───── contact ─────
document.getElementById('copyEmailBtn').addEventListener('click', async () => {
  const fb = document.getElementById('copyFeedback');
  try { await navigator.clipboard.writeText(CONTACT_EMAIL); } catch {
    const t = document.createElement('input');
    t.value = CONTACT_EMAIL; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    t.remove();
  }
  fb.textContent = i18n[currentLang].cntCopied || i18n.en.cntCopied;
  fb.classList.add('show');
});

// ───── lightbox ─────
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightboxImg');
document.querySelectorAll('img.zoomable').forEach(img => img.addEventListener('click', () => {
  lightboxImg.src = img.currentSrc || img.src;
  lightboxImg.alt = img.alt;
  lightbox.classList.add('open');
}));
lightbox.addEventListener('click', () => lightbox.classList.remove('open'));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  lightbox.classList.remove('open');
  document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
});

// ───── Hebrew letters burst from button clicks ─────
const ALEF_BET = 'אבגדהוזחטיכלמנסעפצקרשת';
document.addEventListener('click', e => {
  if (REDUCED || !e.target.closest('.btn-primary, .btn-gold, .logo-replay')) return;
  for (let i = 0; i < 12; i++) {
    const p = document.createElement('span');
    p.className = 'spark';
    p.textContent = ALEF_BET[(Math.random() * 22) | 0];
    p.style.left = e.clientX + 'px';
    p.style.top = e.clientY + 'px';
    document.body.appendChild(p);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      p.style.transform = `translate(${(Math.random() - 0.5) * 220}px, ${(Math.random() - 0.5) * 220}px) rotate(${Math.random() * 540}deg)`;
      p.style.opacity = '0';
    }));
    setTimeout(() => p.remove(), 900);
  }
});

// ───── the logo: breaks into Hebrew letters and rebuilds ─────
// The mark → "צורת הדף" → "ספר" → a Gemara page → the mark. Click breaks it; the pointer pushes the letters.
window.thLogo = (function logo() {
  const cv = document.getElementById('logoCanvas');
  if (!cv || !cv.getContext) return null;
  const x = cv.getContext('2d');
  const off = document.createElement('canvas');
  const o = off.getContext('2d', { willReadFrequently: true });
  const modeEl = document.getElementById('logoMode');
  const GOLD = '#C2A070';
  let W = 0, H = 0, dpr = 1, P = [], shape = 0, mx = -999, my = -999, timer = 0, raf = 0, solid = 90, visible = true;

  // The mark itself, drawn once at high resolution.
  const mark = document.createElement('canvas');
  mark.width = mark.height = 384;
  (function drawMark(c) {
    const s = 384 / 100;
    const r = (x0, y0, w, h, rad, fill) => {
      c.fillStyle = fill; c.beginPath();
      if (c.roundRect) c.roundRect(x0 * s, y0 * s, w * s, h * s, rad * s); else c.rect(x0 * s, y0 * s, w * s, h * s);
      c.fill();
    };
    r(0, 0, 100, 100, 22, '#543214');
    r(19, 13, 62, 74, 8, '#F4ECD8');
    r(26, 21, 22, 58, 1.5, '#7B6B28');
    r(52, 21, 22, 58, 1.5, '#A88B5D');
    r(37, 34, 26, 32, 1, '#231A10');
    r(49.2, 34, 1.6, 32, 0, '#7A7269');
  })(mark.getContext('2d'));

  const fit = () => { const k = Math.min((W * 0.78) / 384, (H * 0.82) / 384); const w = 384 * k; return [(W - w) / 2, (H - w) / 2, w]; };
  const grid = () => (W < 600 ? 6 : 8) * dpr;

  function targets() {
    off.width = W; off.height = H;
    o.clearRect(0, 0, W, H);
    o.fillStyle = '#000';
    const m = shape % 4;
    if (m === 0) { const [l, t, w] = fit(); o.drawImage(mark, l, t, w, w); }
    else if (m === 1 || m === 2) {
      const text = m === 1 ? 'צורת הדף' : 'ספר';
      let s = H * 0.5;
      o.font = `900 ${s}px "Frank Ruhl Libre", serif`;
      s = Math.min(s, (s * W * 0.86) / o.measureText(text).width);
      o.font = `900 ${s}px "Frank Ruhl Libre", serif`;
      o.textAlign = 'center'; o.textBaseline = 'middle'; o.direction = 'rtl';
      o.fillText(text, W / 2, H / 2);
    } else { // a Gemara page: two commentaries around a centred block, closing in beneath it
      const w = Math.min(W * 0.62, H * 0.7), l = (W - w) / 2, h = H * 0.8, top = H * 0.1, u = w / 10;
      [[0, 0, 2.4, 1], [2.7, 0, 4.6, 0.62], [7.6, 0, 2.4, 1], [2.7, 0.67, 4.6, 0.33]].forEach(([a, b, cw, ch]) => o.fillRect(l + a * u, top + b * h, cw * u, ch * h));
    }
    const d = o.getImageData(0, 0, W, H).data, g = grid(), T = [];
    for (let yy = 0; yy < H; yy += g) for (let xx = 0; xx < W; xx += g) {
      const k = (yy * W + xx) * 4;
      if (d[k + 3] > 128) T.push([xx, yy, m === 0 ? `rgb(${d[k]},${d[k + 1]},${d[k + 2]})` : null]);
    }
    return T;
  }
  function build() {
    const T = targets();
    P = T.map((t, i) => {
      const p = P[i] || { x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, ch: ALEF_BET[i % 22] };
      p.tx = t[0]; p.ty = t[1]; p.col = t[2];
      return p;
    });
    relabel();
  }
  function relabel() {
    const modes = (i18n[currentLang] && i18n[currentLang].logoModes) || i18n.en.logoModes;
    if (modeEl) modeEl.textContent = modes[shape % 4];
  }
  function smash() { solid = -40; P.forEach(p => { p.vx = (Math.random() - 0.5) * 45 * dpr; p.vy = (Math.random() - 0.5) * 45 * dpr; }); }
  function next() {
    smash();
    clearTimeout(timer);
    setTimeout(() => { shape++; build(); }, 450);
    timer = setTimeout(next, 4800);
  }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.width = (cv.clientWidth * dpr) | 0;
    H = cv.height = (cv.clientHeight * dpr) | 0;
    if (W && H) build();
  }
  function draw() {
    raf = 0;
    if (!visible) return;
    x.clearRect(0, 0, W, H);
    const g = grid();
    x.font = `700 ${(W < 600 * dpr ? 8 : 11) * dpr}px "Frank Ruhl Libre", serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const p of P) {
      if (REDUCED) { p.x = p.tx; p.y = p.ty; }
      else {
        const dx = p.x - mx, dy = p.y - my, dist = Math.hypot(dx, dy) || 1;
        if (dist < 70 * dpr) { p.vx += (dx / dist) * 4 * dpr; p.vy += (dy / dist) * 4 * dpr; }
        p.vx = (p.vx + (p.tx - p.x) * 0.025) * 0.87;
        p.vy = (p.vy + (p.ty - p.y) * 0.025) * 0.87;
        p.x += p.vx; p.y += p.vy;
      }
      if (p.col) {
        const z = g + 1, f = Math.hypot(p.vx, p.vy);
        x.fillStyle = p.col;
        x.save(); x.translate(p.x, p.y); x.rotate(f / 9); x.fillRect(0, 0, z, z); x.restore();
      } else {
        x.fillStyle = Math.hypot(p.vx, p.vy) > 3 * dpr ? '#FFF6E2' : GOLD;
        x.fillText(p.ch, p.x, p.y);
      }
    }
    if (shape % 4 === 0) { // fade the crisp mark in over the settled squares
      solid = Math.min(solid + 1, 90);
      const [l, t, w] = fit();
      x.globalAlpha = REDUCED ? 1 : Math.max(0, (solid - 45) / 45);
      x.drawImage(mark, l, t, w, w);
      x.globalAlpha = 1;
    }
    raf = requestAnimationFrame(draw);
  }
  const start = () => { if (!raf) raf = requestAnimationFrame(draw); };
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) * dpr; my = (e.clientY - r.top) * dpr; });
  cv.addEventListener('pointerleave', () => { mx = my = -999; });
  cv.addEventListener('click', next);
  document.getElementById('logoReplay').addEventListener('click', next);
  // Stop drawing while the hero is off screen or the tab is hidden.
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }).observe(cv);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) start(); });
  let resizeT = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(size, 150); });
  const fontReady = document.fonts && document.fonts.load ? document.fonts.load('900 100px "Frank Ruhl Libre"', 'צ') : Promise.resolve();
  Promise.race([fontReady, new Promise(r => setTimeout(r, 2500))]).catch(() => {}).finally(() => {
    size(); start();
    if (!REDUCED) timer = setTimeout(next, 3600);
  });
  return { relabel, next };
})();

// ───── start ─────
// The address decides first (/?lang=he is the Hebrew page search engines index),
// then the visitor's last choice, then the browser's language.
let startLang = 'en';
const urlLang = new URLSearchParams(location.search).get('lang');
if (urlLang === 'he' || urlLang === 'en') startLang = urlLang;
else if (document.documentElement.lang === 'he') startLang = 'he';
else {
  try { startLang = localStorage.getItem('th-lang') || (/^(he|yi)\b/i.test(navigator.language || '') ? 'he' : 'en'); } catch { /* private mode */ }
}
applyLanguage(startLang === 'he' ? 'he' : 'en');
