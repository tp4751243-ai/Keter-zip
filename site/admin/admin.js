/* Tzurat HaDaf admin dashboard. Plain JS; every value from the database is
   escaped (esc) or set with textContent before it reaches the page. */
(function () {
  'use strict';

  // ───── helpers ─────
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = c => '$' + (Number(c || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const num = n => Number(n || 0).toLocaleString('en-US');
  const date = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const dateTime = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const ago = iso => {
    if (!iso) return 'never';
    const s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 30) return Math.floor(s / 86400) + ' d ago';
    return date(iso);
  };
  const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function api(path, body, method) {
    const res = await fetch('/api/admin' + path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    if (res.status === 401) { location.href = '/?login=1&next=/admin'; throw new Error('logged out'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { toast('Error: ' + (data.error || res.status)); throw new Error(data.error || res.status); }
    return data;
  }
  const patch = (path, body) => api(path, body, 'PATCH');
  const del = path => api(path, {}, 'DELETE');

  function table(cols, rows, opts = {}) {
    if (!rows.length) return `<div class="empty">${esc(opts.empty || 'Nothing here yet.')}</div>`;
    return `<div class="table-wrap"><table><thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${
      rows.map((r, i) => `<tr class="${opts.onRow ? 'click' : ''}" data-i="${i}">${cols.map(c => `<td class="${c.num ? 'num' : ''}" dir="auto">${c.html ? c.html(r) : esc(c.get ? c.get(r) : r[c.key])}</td>`).join('')}</tr>`).join('')
    }</tbody></table></div>`;
  }
  function bindRows(container, rows, onRow) {
    $$('tr.click', container).forEach(tr => tr.addEventListener('click', e => {
      if (e.target.closest('button,a,input,select,textarea')) return;
      onRow(rows[Number(tr.dataset.i)]);
    }));
  }

  // ───── tooltip ─────
  const tip = $('#tip');
  function showTip(e, html) {
    tip.innerHTML = html;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY - r.height - 10;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y < 8) y = e.clientY + 16;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  const hideTip = () => { tip.hidden = true; };

  // ───── charts (SVG; hover tooltip; table view) ─────
  const niceMax = v => {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    // steps whose quarters are whole numbers (axis ticks at 0, ¼, ½, ¾, max)
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 8 ? 8 : 12) * p;
  };
  const shortDay = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  /**
   * kind: 'bar' (one series), 'stack' (two series), 'line' (one series)
   * series: [{ key, label, cls }]; fmt: value formatter
   */
  function chart(el, { title, total, data, series, kind, fmt = num, minMax = 4 }) {
    const W = 640, H = 190, padL = 44, padR = 8, padT = 10, padB = 24;
    const iw = W - padL - padR, ih = H - padT - padB;
    const totals = data.map(d => series.reduce((s, x) => s + (d[x.key] || 0), 0));
    const max = niceMax(Math.max(minMax, ...totals));
    const y = v => padT + ih - (v / max) * ih;
    const n = data.length;
    const step = iw / Math.max(1, n);
    const bw = Math.max(2, Math.min(28, step - 2)); // 2px surface gap between bars
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i, yy = y(v);
      g += `<line class="gridline" x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}"/><text class="axis-label" x="${padL - 6}" y="${yy + 3.5}" text-anchor="end">${esc(fmt(v))}</text>`;
    }
    const labelEvery = Math.ceil(n / 7);
    data.forEach((d, i) => {
      if (i % labelEvery === 0 || i === n - 1) g += `<text class="axis-label" x="${padL + step * i + step / 2}" y="${H - 6}" text-anchor="middle">${esc(shortDay(d.day))}</text>`;
    });
    let marks = '';
    if (kind === 'line') {
      const pts = data.map((d, i) => [padL + step * i + step / 2, y(d[series[0].key] || 0)]);
      if (pts.length) {
        marks += `<path class="area" d="M${pts[0][0]},${y(0)} ${pts.map(p => 'L' + p.join(',')).join(' ')} L${pts[pts.length - 1][0]},${y(0)}Z"/>`;
        marks += `<path class="line" d="${pts.map((p, i) => (i ? 'L' : 'M') + p.join(',')).join(' ')}"/>`;
      }
      marks += `<line class="cross" id="${el.id}-cross" x1="0" x2="0" y1="${padT}" y2="${padT + ih}" visibility="hidden"/><circle class="dot" id="${el.id}-dot" r="4.5" visibility="hidden"/>`;
    } else {
      data.forEach((d, i) => {
        const x = padL + step * i + (step - bw) / 2;
        let base = 0;
        series.forEach((s, si) => {
          const v = d[s.key] || 0;
          if (!v) return;
          const top = y(base + v), bottom = y(base);
          const h = Math.max(1, bottom - top - (si > 0 ? 2 : 0)); // 2px gap between stacked segments
          const isTop = si === series.length - 1 || series.slice(si + 1).every(x2 => !d[x2.key]);
          const r = isTop ? Math.min(4, bw / 2, h) : 0;
          // 4px rounded data end, square at the baseline
          marks += r
            ? `<path class="${s.cls}" d="M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${top + h} Z"/>`
            : `<rect class="${s.cls}" x="${x}" y="${top}" width="${bw}" height="${h}"/>`;
          base += v;
        });
      });
    }
    // hit targets: one full-height column per day, wider than the mark
    let hits = '';
    data.forEach((d, i) => { hits += `<rect class="hit" data-i="${i}" x="${padL + step * i}" y="${padT}" width="${step}" height="${ih}"/>`; });
    const legend = series.length > 1
      ? `<div class="legend">${series.map(s => `<span><i style="background:var(--${s.cls === 'bar1' ? 'series-1' : 'series-2'})"></i>${esc(s.label)}</span>`).join('')}</div>`
      : '';
    el.innerHTML = `<h3>${esc(title)}<span class="total">${esc(total)}</span></h3>${legend}
      <div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(title)}">${g}${marks}${hits}</svg></div>
      <button class="table-toggle" type="button">Show as table</button><div class="chart-table" hidden></div>`;
    const svg = $('svg', el);
    $$('.hit', svg).forEach(h => {
      h.addEventListener('mousemove', e => {
        const d = data[Number(h.dataset.i)];
        showTip(e, `<b>${esc(date(d.day + 'T00:00:00'))}</b>${series.map(s => `${esc(s.label)}: ${esc(fmt(d[s.key] || 0))}`).join('<br>')}${series.length > 1 ? `<br>Total: ${esc(fmt(totals[Number(h.dataset.i)]))}` : ''}`);
        if (kind === 'line') {
          const cx = padL + step * Number(h.dataset.i) + step / 2;
          const cross = $('#' + el.id + '-cross'), dot = $('#' + el.id + '-dot');
          cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
          dot.setAttribute('cx', cx); dot.setAttribute('cy', y(d[series[0].key] || 0)); dot.setAttribute('visibility', 'visible');
        }
      });
      h.addEventListener('mouseleave', () => {
        hideTip();
        if (kind === 'line') { $('#' + el.id + '-cross').setAttribute('visibility', 'hidden'); $('#' + el.id + '-dot').setAttribute('visibility', 'hidden'); }
      });
    });
    const tbl = $('.chart-table', el);
    $('.table-toggle', el).addEventListener('click', e => {
      tbl.hidden = !tbl.hidden;
      e.target.textContent = tbl.hidden ? 'Show as table' : 'Hide table';
      if (!tbl.hidden) tbl.innerHTML = table([{ label: 'Day', get: r => date(r.day + 'T00:00:00') }, ...series.map(s => ({ label: s.label, num: true, get: r => fmt(r[s.key] || 0) }))], [...data].reverse());
    });
  }

  function barsList(el, entries, fmt = num) {
    if (!entries.length) { el.innerHTML = '<div class="empty">No data yet.</div>'; return; }
    const max = Math.max(...entries.map(e => e[1]), 1);
    el.innerHTML = `<div class="bars-list">${entries.map(([k, v, sub]) => `<div class="row"><span dir="auto">${esc(k)}${sub ? ` <span class="muted small">${esc(sub)}</span>` : ''}</span><b>${esc(fmt(v))}</b><div class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></div></div>`).join('')}</div>`;
  }

  const EVENT_NAMES = {
    signup: 'Signed up', login: 'Logged in', app_open: 'Opened the app', purchase: 'Bought credits',
    checkout_started: 'Started a payment', book_unlocked: 'Unlocked a book', credits_adjusted: 'Credits changed by admin',
    book_created: 'Created a book', ai_used: 'Used the AI assistant', import_online: 'Imported from Sefaria/Otzaria',
  };
  const PLAN_NAMES = { single: 'Single Sefer (1 credit)', bundle: '5-Book Bundle', manual: 'Added by admin' };

  // ───── navigation ─────
  const TITLES = { overview: 'Overview', users: 'Users', billing: 'Billing', usage: 'Usage', reviews: 'Reviews', messages: 'Messages & comments', problems: 'Problems', settings: 'Settings & health' };
  let view = 'overview';
  const loaders = {};
  function go(v) {
    view = v;
    $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    $$('.view').forEach(s => { s.hidden = s.id !== 'v-' + v; });
    $('#viewTitle').textContent = TITLES[v];
    history.replaceState(null, '', '#' + v);
    load();
  }
  async function load() {
    try {
      await loaders[view]();
      $('#lastUpdated').textContent = 'Updated ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { console.error(e); }
  }
  $$('#nav button').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
  $('#refreshBtn').addEventListener('click', load);

  // ───── overview ─────
  let overview = null;
  loaders.overview = async () => {
    const o = overview = await api('/overview?days=' + $('#period').value);
    const u = o.users, b = o.billing, us = o.usage, ib = o.inbox;
    const kpi = (label, value, sub, goTo) => `<div class="kpi${goTo ? ' click' : ''}" ${goTo ? `data-go="${goTo}"` : ''}><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div>`;
    $('#kpis').innerHTML = [
      kpi(`Revenue · ${o.days} days`, money(b.revenuePeriod), `${money(b.revenue7)} in the last 7 days`, 'billing'),
      kpi('Revenue · all time', money(b.revenueTotal), `${num(b.purchases)} payments · average ${money(b.averageOrder)}`, 'billing'),
      kpi('Users', num(u.total), `+${num(u.newPeriod)} in ${o.days} days · +${num(u.new7)} this week`, 'users'),
      kpi('Active users', num(u.active7), `${num(u.active1)} today · ${num(u.active30)} in 30 days`, 'usage'),
      kpi('Paying customers', num(u.paying), `${us.conversion}% of users bought`, 'billing'),
      kpi('Credits', num(b.creditsOutstanding), `unused · ${num(b.creditsSold)} sold · ${num(b.booksUnlocked)} books unlocked`, 'billing'),
      kpi(`Exports · ${o.days} days`, num(us.exportsPeriod), `${num(us.cleanPeriod)} clean · ${num(us.watermarkedPeriod)} watermarked`, 'usage'),
      kpi('Reviews', ib.averageRating ? '★ ' + ib.averageRating : '—', `${num(ib.reviewsApproved)} on the site · ${num(ib.reviewsPending)} waiting`, 'reviews'),
      kpi('Messages', num(ib.messagesNew), 'new, not answered yet', 'messages'),
      kpi('Problems', num(ib.errorsOpen), `open · ${num(ib.errors24h)} in the last 24 h`, 'problems'),
    ].join('');
    $$('#kpis .kpi.click').forEach(k => k.addEventListener('click', () => go(k.dataset.go)));

    const alerts = [];
    if (ib.errors24h > 0) alerts.push(['bad', `⚠️ ${ib.errors24h} problem report(s) in the last 24 hours.`, 'problems', 'See problems']);
    if (ib.messagesNew > 0) alerts.push(['warn', `✉️ ${ib.messagesNew} message(s) waiting for an answer.`, 'messages', 'Open messages']);
    if (ib.reviewsPending > 0) alerts.push(['warn', `⭐ ${ib.reviewsPending} review(s) waiting for approval.`, 'reviews', 'Review them']);
    if (!alerts.length) alerts.push(['good', '✓ All clear: no new messages, reviews or problems.', '', '']);
    $('#alerts').innerHTML = alerts.map(([c, t, g, l]) => `<div class="alert ${c}">${esc(t)}${g ? `<button class="btn sm" data-go="${g}">${esc(l)}</button>` : ''}</div>`).join('');
    $$('#alerts [data-go]').forEach(x => x.addEventListener('click', () => go(x.dataset.go)));

    const s = o.series;
    const sum = k => s.reduce((a, d) => a + (d[k] || 0), 0);
    chart($('#c-revenue'), { title: 'Revenue per day', total: money(sum('revenue')), data: s, kind: 'bar', series: [{ key: 'revenue', label: 'Revenue', cls: 'single' }], fmt: v => money(v), minMax: 20000 });
    chart($('#c-signups'), { title: 'New users per day', total: num(sum('signups')), data: s, kind: 'bar', series: [{ key: 'signups', label: 'New users', cls: 'single' }] });
    const ex = s.map(d => ({ ...d, clean: (d.exports || 0) - (d.watermarked || 0) }));
    chart($('#c-exports'), { title: 'Exports per day', total: num(sum('exports')), data: ex, kind: 'stack', series: [{ key: 'clean', label: 'Clean (paid)', cls: 'bar1' }, { key: 'watermarked', label: 'Watermarked (free)', cls: 'bar2' }] });
    chart($('#c-active'), { title: 'Active users per day', total: '', data: s, kind: 'line', series: [{ key: 'active', label: 'Active users', cls: 'single' }] });

    barsList($('#byPlan'), Object.entries(b.byPlan).map(([k, v]) => [PLAN_NAMES[k] || k, v.revenue, `${v.count} sold`]), money);
    barsList($('#eventCounts'), Object.entries(us.eventCounts).sort((a, c) => c[1] - a[1]).map(([k, v]) => [EVENT_NAMES[k] || k, v]));
    barsList($('#formatCounts'), Object.entries(us.formatCounts).sort((a, c) => c[1] - a[1]).map(([k, v]) => [k.toUpperCase(), v]));
    $('#topBooks').innerHTML = table([
      { label: 'Book', key: 'book_name' }, { label: 'User', key: 'email' },
      { label: 'Exports', key: 'exports', num: true }, { label: 'Pages', key: 'pages', num: true },
      { label: '', html: r => r.watermarked === r.exports ? '<span class="pill warn">free</span>' : '<span class="pill good">paid</span>' },
    ], o.topBooks, { empty: 'No exports yet.' });
    $('#recent').innerHTML = o.recent.length
      ? o.recent.map(e => `<div><span>${esc(EVENT_NAMES[e.kind] || e.kind)}</span><span class="muted" dir="auto">${esc(e.email || '')}</span><time>${esc(ago(e.created_at))}</time></div>`).join('')
      : '<div class="empty">No activity yet.</div>';
    setBadges(o);
  };
  $('#period').addEventListener('change', load);

  function setBadges(o) {
    $('#b-users').textContent = o.users.total || '';
    $('#b-reviews').textContent = o.inbox.reviewsPending || '';
    $('#b-messages').textContent = o.inbox.messagesNew || '';
    $('#b-problems').textContent = o.inbox.errorsOpen || '';
  }

  // ───── users ─────
  loaders.users = async () => {
    const q = $('#userSearch').value.trim();
    const rows = await api('/users?limit=500' + (q ? '&q=' + encodeURIComponent(q) : ''));
    const el = $('#usersTable');
    el.innerHTML = table([
      { label: 'Email', html: r => `<b>${esc(r.email)}</b>${r.is_admin ? ' <span class="pill good">admin</span>' : ''}${r.banned ? ' <span class="pill bad">suspended</span>' : ''}` },
      { label: 'Name', key: 'name' },
      { label: 'Credits', key: 'credits', num: true },
      { label: 'Joined', get: r => date(r.created_at) },
      { label: 'Last seen', get: r => ago(r.last_seen_at) },
      { label: 'Note', get: r => (r.admin_note || '').slice(0, 40) },
    ], rows, { onRow: true, empty: q ? 'No user matches.' : 'No users yet.' });
    bindRows(el, rows, r => openUser(r.id));
  };
  $('#userSearch').addEventListener('input', debounce(() => loaders.users()));

  async function openUser(id) {
    const d = await api('/users/' + encodeURIComponent(id));
    const p = d.profile;
    $('#drawerTitle').textContent = p.email;
    const body = $('#drawerBody');
    body.innerHTML = `
      <div class="kpis">
        <div class="kpi"><div class="label">Credits</div><div class="value" id="u-credits">${esc(p.credits)}</div></div>
        <div class="kpi"><div class="label">Paid</div><div class="value">${esc(money(d.purchases.filter(x => x.status !== 'refunded' && x.provider !== 'admin').reduce((s, x) => s + x.amount_cents, 0)))}</div></div>
        <div class="kpi"><div class="label">Books unlocked</div><div class="value">${esc(d.unlocks.length)}</div></div>
        <div class="kpi"><div class="label">Exports</div><div class="value">${esc(d.exports.length)}</div></div>
      </div>
      <div class="card">
        <h3>Account</h3>
        <div class="muted small">Name: <span dir="auto">${esc(p.name || '—')}</span> · joined ${esc(date(p.created_at))} · last seen ${esc(ago(p.last_seen_at))}</div>
        <div class="form-row"><b>Credits</b>
          <input type="number" id="u-delta" value="1" style="width:80px">
          <input type="text" id="u-reason" placeholder="Reason (optional)" style="flex:1;min-width:160px">
          <button class="btn sm" id="u-add">Add</button><button class="btn sm ghost" id="u-remove">Remove</button>
        </div>
        <div class="form-row"><b>Record a payment made outside the site</b>
          <input type="number" id="u-mcredits" value="1" min="1" style="width:70px" title="credits"> credits for $
          <input type="number" id="u-mamount" value="149" min="0" style="width:90px" title="amount in dollars">
          <button class="btn sm ghost" id="u-manual">Record</button>
        </div>
        <div class="form-row"><b>Note</b><input type="text" id="u-note" value="${esc(p.admin_note || '')}" style="flex:1"><button class="btn sm ghost" id="u-savenote">Save</button></div>
        <div class="form-row">
          <button class="btn sm ghost" id="u-admin">${p.is_admin ? 'Remove admin' : 'Make admin'}</button>
          <button class="btn sm ghost" id="u-ban">${p.banned ? 'Lift suspension' : 'Suspend account'}</button>
          <a class="btn sm ghost" href="mailto:${encodeURIComponent(p.email)}">Email ✉️</a>
          <button class="btn sm danger" id="u-delete">Delete account</button>
        </div>
      </div>
      <div class="card"><h3>Payments</h3>${table([{ label: 'Date', get: r => date(r.created_at) }, { label: 'Plan', get: r => PLAN_NAMES[r.plan] || r.plan }, { label: 'Via', key: 'provider' }, { label: 'Credits', key: 'credits', num: true }, { label: 'Amount', get: r => money(r.amount_cents), num: true }, { label: 'Status', html: statusPill }], d.purchases, { empty: 'No payments.' })}</div>
      <div class="card"><h3>Unlocked books</h3>${table([{ label: 'Book', key: 'book_name' }, { label: 'Pages', key: 'pages', num: true }, { label: 'Words', key: 'words', num: true }, { label: 'Unlocked', get: r => date(r.created_at) }], d.unlocks, { empty: 'None.' })}</div>
      <div class="card"><h3>Exports</h3>${table([{ label: 'When', get: r => dateTime(r.created_at) }, { label: 'Book', key: 'book_name' }, { label: 'Format', get: r => r.format.toUpperCase() }, { label: 'Pages', key: 'pages', num: true }, { label: '', html: r => r.watermarked ? '<span class="pill warn">watermark</span>' : '<span class="pill good">clean</span>' }], d.exports.slice(0, 50), { empty: 'None.' })}</div>
      <div class="card"><h3>Activity</h3>${table([{ label: 'When', get: r => dateTime(r.created_at) }, { label: 'What', get: r => EVENT_NAMES[r.kind] || r.kind }, { label: 'Details', get: r => r.detail && Object.keys(r.detail).length ? JSON.stringify(r.detail) : '' }], d.events.slice(0, 60), { empty: 'None.' })}</div>
      <div class="card"><h3>Messages and reviews</h3>${table([{ label: 'When', get: r => date(r.created_at) }, { label: 'Kind', get: r => r.rating ? 'Review ' + '★'.repeat(r.rating) : 'Message' }, { label: 'Text', get: r => String(r.body).slice(0, 140) }], [...d.messages, ...d.reviews].sort((a, b) => String(b.created_at).localeCompare(a.created_at)), { empty: 'None.' })}</div>
      <div class="card"><h3>Problems this person hit</h3>${table([{ label: 'When', get: r => dateTime(r.created_at) }, { label: 'Message', get: r => String(r.message).slice(0, 160) }], d.errors, { empty: 'None.' })}</div>`;
    const credits = async sign => {
      const delta = sign * Math.abs(Math.trunc(Number($('#u-delta').value) || 0));
      if (!delta) return;
      const r = await patch('/users/' + id, { creditsDelta: delta, reason: $('#u-reason').value });
      $('#u-credits').textContent = r.credits;
      toast(`Credits now ${r.credits}`);
    };
    $('#u-add').onclick = () => credits(1);
    $('#u-remove').onclick = () => credits(-1);
    $('#u-manual').onclick = async () => {
      const r = await api('/purchases/manual', { userId: id, credits: Number($('#u-mcredits').value), amountCents: Math.round(Number($('#u-mamount').value) * 100) });
      toast('Payment recorded');
      $('#u-credits').textContent = r.credits;
    };
    $('#u-savenote').onclick = async () => { await patch('/users/' + id, { admin_note: $('#u-note').value }); toast('Note saved'); };
    $('#u-admin').onclick = async () => { await patch('/users/' + id, { is_admin: !p.is_admin }); toast('Saved'); openUser(id); };
    $('#u-ban').onclick = async () => {
      if (!p.banned && !confirm(`Suspend ${p.email}? They will not be able to log in or use the app.`)) return;
      await patch('/users/' + id, { banned: !p.banned }); toast('Saved'); openUser(id);
    };
    $('#u-delete').onclick = async () => {
      if (prompt(`This deletes the account ${p.email} and cannot be undone. Type DELETE to confirm.`) !== 'DELETE') return;
      await del('/users/' + id);
      toast('Account deleted');
      closeDrawer();
      loaders.users();
    };
    $('#drawer').hidden = false;
  }
  function closeDrawer() { $('#drawer').hidden = true; if (view !== 'overview') load(); }
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#drawer').addEventListener('click', e => { if (e.target.id === 'drawer') closeDrawer(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#drawer').hidden) closeDrawer(); });

  function statusPill(r) {
    const c = r.status === 'paid' ? 'good' : r.status === 'refunded' ? 'bad' : '';
    return `<span class="pill ${c}">${esc(r.status)}</span>`;
  }

  // ───── billing ─────
  loaders.billing = async () => {
    if (!overview) overview = await api('/overview?days=30');
    const b = overview.billing;
    $('#billingKpis').innerHTML = [
      ['Revenue · all time', money(b.revenueTotal)], ['Revenue · 30 days', money(b.revenuePeriod)],
      ['Payments', num(b.purchases)], ['Average payment', money(b.averageOrder)],
      ['Refunded', `${num(b.refunded)} · ${money(b.refundedAmount)}`], ['By card (Stripe)', money(b.byProvider.stripe || 0)],
      ['By PayPal', money(b.byProvider.paypal || 0)], ['Unused credits', num(b.creditsOutstanding)],
    ].map(([l, v]) => `<div class="kpi"><div class="label">${esc(l)}</div><div class="value">${esc(v)}</div></div>`).join('');
    const qs = new URLSearchParams({ limit: '500' });
    if ($('#purchaseProvider').value) qs.set('provider', $('#purchaseProvider').value);
    if ($('#purchaseStatus').value) qs.set('status', $('#purchaseStatus').value);
    if ($('#purchaseSearch').value.trim()) qs.set('q', $('#purchaseSearch').value.trim());
    const rows = await api('/purchases?' + qs);
    const el = $('#purchasesTable');
    el.innerHTML = table([
      { label: 'Date', get: r => dateTime(r.created_at) },
      { label: 'Customer', key: 'email' },
      { label: 'Plan', get: r => PLAN_NAMES[r.plan] || r.plan },
      { label: 'Via', key: 'provider' },
      { label: 'Credits', key: 'credits', num: true },
      { label: 'Amount', get: r => money(r.amount_cents), num: true },
      { label: 'Status', html: statusPill },
      { label: 'Payment id', html: r => `<span class="muted small">${esc(r.provider_ref)}</span>` },
      { label: '', html: r => r.status !== 'refunded' && r.provider !== 'admin' ? `<button class="btn sm ghost" data-refund="${esc(r.id)}">Mark refunded</button>` : '' },
    ], rows, { onRow: true, empty: 'No payments yet.' });
    bindRows(el, rows, r => r.user_id && openUser(r.user_id));
    $$('[data-refund]', el).forEach(btn => btn.addEventListener('click', async () => {
      const remove = confirm('Mark this payment as refunded.\n\nOK = also take the credits back from the customer.\nCancel = keep their credits.\n\n(The money itself is refunded in the Stripe or PayPal dashboard.)');
      await patch('/purchases/' + btn.dataset.refund, { status: 'refunded', removeCredits: remove });
      toast('Marked refunded');
      overview = null;
      loaders.billing();
    }));
    const h = await api('/health');
    const c = h.config;
    $('#paySetup').innerHTML = checkRows([
      [c.stripe !== 'off', `Card payments (Stripe): ${c.stripe === 'live' ? 'LIVE, real charges' : c.stripe === 'test' ? 'test mode (no real charges)' : 'not set up'}`, 'Set STRIPE_SECRET_KEY on Render. Test keys start with sk_test_, live keys with sk_live_.'],
      [c.stripeWebhook, 'Stripe webhook (adds the credits after a card payment)', 'In Stripe: Developers → Webhooks → add endpoint ' + location.origin + '/api/webhooks/stripe with the events checkout.session.completed and charge.refunded. Put its signing secret in STRIPE_WEBHOOK_SECRET.'],
      [c.paypal !== 'off', `PayPal: ${c.paypal === 'live' ? 'LIVE, real charges' : c.paypal === 'sandbox' ? 'sandbox (test)' : 'not set up'}`, 'Set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET on Render, and PAYPAL_ENV=live when you go live.'],
    ]);
  };
  ['#purchaseProvider', '#purchaseStatus'].forEach(s => $(s).addEventListener('change', () => loaders.billing()));
  $('#purchaseSearch').addEventListener('input', debounce(() => loaders.billing()));

  // ───── usage ─────
  let usageTab = 'exports';
  loaders.usage = async () => {
    const q = $('#usageSearch').value.trim();
    const qs = new URLSearchParams({ limit: '500' });
    if (q) qs.set('q', q);
    $('#usageKind').hidden = usageTab !== 'events';
    if (usageTab === 'events' && $('#usageKind').value) qs.set('kind', $('#usageKind').value);
    $('#usageCsv').href = '/api/admin/csv/' + usageTab;
    const rows = await api('/' + usageTab + '?' + qs);
    const el = $('#usageTable');
    if (usageTab === 'exports') {
      el.innerHTML = table([
        { label: 'When', get: r => dateTime(r.created_at) }, { label: 'User', key: 'email' }, { label: 'Book', key: 'book_name' },
        { label: 'Format', get: r => String(r.format).toUpperCase() }, { label: 'Pages', key: 'pages', num: true }, { label: 'Words', key: 'words', num: true },
        { label: '', html: r => r.watermarked ? '<span class="pill warn">watermark</span>' : '<span class="pill good">clean</span>' },
      ], rows, { onRow: true, empty: 'No exports yet.' });
    } else if (usageTab === 'events') {
      el.innerHTML = table([
        { label: 'When', get: r => dateTime(r.created_at) }, { label: 'User', key: 'email' },
        { label: 'What', get: r => EVENT_NAMES[r.kind] || r.kind },
        { label: 'Details', get: r => r.detail && Object.keys(r.detail).length ? JSON.stringify(r.detail) : '' },
      ], rows, { onRow: true, empty: 'No activity yet.' });
    } else {
      el.innerHTML = table([
        { label: 'Unlocked', get: r => dateTime(r.created_at) }, { label: 'Book', key: 'book_name' },
        { label: 'Pages', key: 'pages', num: true }, { label: 'Words', key: 'words', num: true },
      ], rows, { onRow: true, empty: 'No books unlocked yet.' });
    }
    bindRows(el, rows, r => r.user_id && openUser(r.user_id));
  };
  $$('#usageTabs button').forEach(b => b.addEventListener('click', () => {
    usageTab = b.dataset.tab;
    $$('#usageTabs button').forEach(x => x.classList.toggle('active', x === b));
    loaders.usage();
  }));
  $('#usageSearch').addEventListener('input', debounce(() => loaders.usage()));
  $('#usageKind').addEventListener('change', () => loaders.usage());

  // ───── reviews ─────
  const REACTIONS = ['👍', '❤️', '🙏', '🎉', '⭐'];
  loaders.reviews = async () => {
    const st = $('#reviewStatus').value;
    const rows = await api('/reviews?limit=500' + (st ? '&status=' + st : ''));
    const el = $('#reviewsList');
    if (!rows.length) { el.innerHTML = `<div class="card empty">${st === 'pending' ? 'No reviews waiting. 🎉' : 'No reviews here.'}</div>`; return; }
    el.innerHTML = rows.map(r => `
      <div class="item" data-id="${esc(r.id)}">
        <div class="item-head"><span class="who" dir="auto">${esc(r.name)}</span><span class="muted" dir="auto">${esc(r.role || '')}</span>
          <span class="stars" aria-label="${esc(r.rating)} of 5">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
          <span class="pill ${r.status === 'approved' ? 'good' : r.status === 'pending' ? 'warn' : ''}">${r.status === 'approved' ? 'on the site' : esc(r.status)}</span>
          ${r.featured ? '<span class="pill good">pinned</span>' : ''}
          <span class="muted small" style="margin-inline-start:auto">${esc(r.email || 'no account')} · ${esc(dateTime(r.created_at))}</span></div>
        <div class="item-body" dir="auto">${esc(r.body)}</div>
        <div class="reactions" aria-label="React">${REACTIONS.map(x => `<button type="button" data-react="${x}" class="${r.admin_reaction === x ? 'on' : ''}" title="React with ${x} (shown on the site)">${x}</button>`).join('')}</div>
        <textarea rows="2" placeholder="Public reply, shown under the review on the site…" dir="auto">${esc(r.admin_reply || '')}</textarea>
        <div class="item-actions">
          ${r.status !== 'approved' ? '<button class="btn sm" data-act="approve">✓ Approve (show on site)</button>' : ''}
          ${r.status !== 'hidden' ? '<button class="btn sm ghost" data-act="hide">Hide</button>' : ''}
          <button class="btn sm ghost" data-act="feature">${r.featured ? 'Unpin' : '📌 Pin to top'}</button>
          <button class="btn sm ghost" data-act="reply">Save reply</button>
          <button class="btn sm danger" data-act="delete">Delete</button>
        </div>
      </div>`).join('');
    $$('.item', el).forEach(card => {
      const id = card.dataset.id, r = rows.find(x => x.id === id);
      $$('[data-react]', card).forEach(b => b.addEventListener('click', async () => {
        const val = r.admin_reaction === b.dataset.react ? '' : b.dataset.react;
        await patch('/reviews/' + id, { admin_reaction: val });
        toast(val ? 'Reaction added' : 'Reaction removed');
        loaders.reviews();
      }));
      $$('[data-act]', card).forEach(b => b.addEventListener('click', async () => {
        const a = b.dataset.act;
        if (a === 'approve') await patch('/reviews/' + id, { status: 'approved', admin_reply: $('textarea', card).value });
        if (a === 'hide') await patch('/reviews/' + id, { status: 'hidden' });
        if (a === 'feature') await patch('/reviews/' + id, { featured: !r.featured });
        if (a === 'reply') await patch('/reviews/' + id, { admin_reply: $('textarea', card).value });
        if (a === 'delete') { if (!confirm('Delete this review for good?')) return; await del('/reviews/' + id); }
        toast({ approve: 'Approved: it is on the site', hide: 'Hidden', feature: 'Saved', reply: 'Reply saved', delete: 'Deleted' }[a]);
        loaders.reviews();
        refreshBadges();
      }));
    });
  };
  $('#reviewStatus').addEventListener('change', () => loaders.reviews());

  // ───── messages ─────
  loaders.messages = async () => {
    const qs = new URLSearchParams({ limit: '500' });
    if ($('#messageStatus').value) qs.set('status', $('#messageStatus').value);
    if ($('#messageSource').value) qs.set('source', $('#messageSource').value);
    if ($('#messageSearch').value.trim()) qs.set('q', $('#messageSearch').value.trim());
    const rows = await api('/messages?' + qs);
    const el = $('#messagesList');
    if (!rows.length) { el.innerHTML = `<div class="card empty">${$('#messageStatus').value === 'new' ? 'Inbox zero. 🎉' : 'No messages here.'}</div>`; return; }
    el.innerHTML = rows.map(m => `
      <div class="item" data-id="${esc(m.id)}">
        <div class="item-head"><span class="who" dir="auto">${esc(m.name || m.email || 'Anonymous')}</span>
          ${m.topic ? `<span class="pill" dir="auto">${esc(m.topic)}</span>` : ''}
          <span class="pill">${m.source === 'app' ? 'from the app' : 'from the site'}</span>
          <span class="pill ${m.status === 'new' ? 'warn' : m.status === 'answered' ? 'good' : ''}">${esc(m.status)}</span>
          <span class="muted small" style="margin-inline-start:auto">${esc(m.email || 'no email')} · ${esc(dateTime(m.created_at))}</span></div>
        <div class="item-body" dir="auto">${esc(m.body)}</div>
        ${m.admin_reply ? `<div class="reply"><b>Your reply</b><div dir="auto">${esc(m.admin_reply)}</div></div>` : ''}
        <textarea rows="3" placeholder="Write a reply…" dir="auto"></textarea>
        <div class="item-actions">
          ${m.email ? '<button class="btn sm" data-act="email">✉️ Reply by email</button>' : '<span class="muted small">No email address: the reply can only be saved here.</span>'}
          <button class="btn sm ghost" data-act="answered">Mark answered</button>
          <button class="btn sm ghost" data-act="closed">Close</button>
          ${m.status !== 'new' ? '<button class="btn sm ghost" data-act="new">Mark new</button>' : ''}
          ${m.user_id ? '<button class="btn sm ghost" data-act="user">Open user</button>' : ''}
          <button class="btn sm danger" data-act="delete">Delete</button>
        </div>
      </div>`).join('');
    $$('.item', el).forEach(card => {
      const id = card.dataset.id, m = rows.find(x => x.id === id);
      $$('[data-act]', card).forEach(b => b.addEventListener('click', async () => {
        const a = b.dataset.act, reply = $('textarea', card).value.trim();
        if (a === 'email') {
          const subject = 'Re: ' + (m.topic || 'Tzurat HaDaf');
          const bodyTxt = (reply ? reply + '\n\n' : '') + '— — —\n' + m.body;
          location.href = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyTxt)}`;
          await patch('/messages/' + id, { status: 'answered', ...(reply ? { admin_reply: reply } : {}) });
        }
        if (a === 'answered' || a === 'closed' || a === 'new') await patch('/messages/' + id, { status: a, ...(reply ? { admin_reply: reply } : {}) });
        if (a === 'user') return openUser(m.user_id);
        if (a === 'delete') { if (!confirm('Delete this message for good?')) return; await del('/messages/' + id); }
        toast('Saved');
        loaders.messages();
        refreshBadges();
      }));
    });
  };
  ['#messageStatus', '#messageSource'].forEach(s => $(s).addEventListener('change', () => loaders.messages()));
  $('#messageSearch').addEventListener('input', debounce(() => loaders.messages()));

  // ───── problems ─────
  loaders.problems = async () => {
    const qs = new URLSearchParams({ limit: '2000' });
    if ($('#problemResolved').value) qs.set('resolved', $('#problemResolved').value);
    if ($('#problemSearch').value.trim()) qs.set('q', $('#problemSearch').value.trim());
    const rows = await api('/errors?' + qs);
    const groups = new Map();
    for (const e of rows) {
      const g = groups.get(e.message) || { message: e.message, items: [], users: new Set(), last: e.created_at, first: e.created_at, resolved: true };
      g.items.push(e);
      if (e.email) g.users.add(e.email);
      if (e.created_at > g.last) g.last = e.created_at;
      if (e.created_at < g.first) g.first = e.created_at;
      if (!e.resolved) g.resolved = false;
      groups.set(e.message, g);
    }
    const list = [...groups.values()].sort((a, b) => String(b.last).localeCompare(a.last));
    const el = $('#problemsList');
    if (!list.length) { el.innerHTML = `<div class="card empty">${$('#problemResolved').value === 'false' ? 'No open problems. ✓' : 'Nothing here.'}</div>`; return; }
    el.innerHTML = list.map((g, i) => {
      const src = /^App:/.test(g.message) ? 'app' : /^Site:/.test(g.message) ? 'site' : 'server';
      const e0 = g.items[0];
      return `<div class="item" data-g="${i}">
        <div class="item-head"><span class="pill ${g.resolved ? 'good' : 'bad'}">${g.resolved ? 'resolved' : 'open'}</span><span class="pill">${src}</span>
          <b>${esc(g.items.length)}×</b><span class="muted small">${esc(g.users.size)} people · first ${esc(ago(g.first))} · last ${esc(ago(g.last))}</span></div>
        <div class="item-body"><b dir="auto">${esc(g.message)}</b></div>
        <details><summary class="muted small">Details: page, browser, version, stack</summary>
          <div class="muted small">Page: ${esc(e0.url || '—')}<br>Version: ${esc(e0.app_version || '—')}<br>Browser: ${esc(e0.user_agent || '—')}<br>People: ${esc([...g.users].slice(0, 10).join(', ') || '—')}</div>
          ${e0.stack ? `<pre class="stack">${esc(e0.stack)}</pre>` : ''}
        </details>
        <div class="item-actions">
          ${g.resolved ? '' : '<button class="btn sm" data-act="resolve">✓ Mark resolved</button>'}
          ${g.resolved ? '<button class="btn sm ghost" data-act="reopen">Reopen</button>' : ''}
          <button class="btn sm danger" data-act="delete">Delete</button>
        </div></div>`;
    }).join('');
    $$('.item', el).forEach(card => {
      const g = list[Number(card.dataset.g)];
      $$('[data-act]', card).forEach(b => b.addEventListener('click', async () => {
        const a = b.dataset.act;
        if (a === 'resolve') await api('/errors/resolve-group', { message: g.message });
        if (a === 'reopen') for (const e of g.items) await patch('/errors/' + e.id, { resolved: false });
        if (a === 'delete') {
          if (!confirm(`Delete these ${g.items.length} report(s)?`)) return;
          for (const e of g.items) await del('/errors/' + e.id);
        }
        toast('Saved');
        loaders.problems();
        refreshBadges();
      }));
    });
  };
  $('#problemResolved').addEventListener('change', () => loaders.problems());
  $('#problemSearch').addEventListener('input', debounce(() => loaders.problems()));

  // ───── settings & health ─────
  function checkRows(items) {
    return items.map(([ok, title, how]) => `<div class="check"><span class="ico">${ok ? '✅' : '⚠️'}</span><div><b>${esc(title)}</b>${ok ? '' : `<div class="how">${esc(how)}</div>`}</div></div>`).join('');
  }
  loaders.settings = async () => {
    const h = await api('/health');
    const c = h.config;
    const up = h.uptimeSec;
    $('#health').innerHTML = checkRows([
      [h.database.ok, `Database: ${h.database.ok ? 'connected' : 'NOT reachable'} (${h.database.kind}, ${h.database.latencyMs} ms)`, 'Check the Supabase project is running and the SUPABASE_* keys on Render are right.'],
    ]) + `<table><tbody>
        <tr><td>Version</td><td class="num">${esc(h.version)}</td></tr>
        <tr><td>Site</td><td class="num">${esc(h.siteEnv === 'live' ? 'LIVE site' : 'test site')}</td></tr>
        <tr><td>Running for</td><td class="num">${esc(up > 86400 ? Math.floor(up / 86400) + ' days' : up > 3600 ? Math.floor(up / 3600) + ' hours' : Math.floor(up / 60) + ' minutes')}</td></tr>
        <tr><td>Memory</td><td class="num">${esc(h.memoryMb)} MB</td></tr>
        <tr><td>Server load (1 / 5 / 15 min)</td><td class="num">${esc(h.load.join(' / '))}</td></tr>
        <tr><td>Node.js</td><td class="num">${esc(h.node)}</td></tr>
      </tbody></table>`;
    $('#checklist').innerHTML = checkRows([
      [c.store === 'supabase', 'Accounts and data in Supabase', 'Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY on Render, and run server/supabase/schema.sql once in Supabase’s SQL editor. Until then accounts live in a temporary file that is wiped on every deploy.'],
      [!!c.siteUrl, 'SITE_URL is set' + (c.siteUrl ? ` (${c.siteUrl})` : ''), 'Set SITE_URL to the site’s address (for example https://tzurathadaf.com) so payment and email links come back to the right place.'],
      [c.adminEmails.length > 0, `Admin emails: ${c.adminEmails.join(', ') || 'none set'}`, 'Set ADMIN_EMAILS on Render (comma-separated). You can also make someone admin from their user page.'],
      [c.stripe !== 'off', `Stripe: ${c.stripe}`, 'Set STRIPE_SECRET_KEY.'],
      [c.stripeWebhook, 'Stripe webhook secret', 'Set STRIPE_WEBHOOK_SECRET (see Billing → Payment setup).'],
      [c.paypal !== 'off', `PayPal: ${c.paypal}`, 'Set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET (and PAYPAL_ENV=live for real payments).'],
      [c.gemini, 'Built-in AI key (optional)', 'Set GEMINI_API_KEY to let people use the AI assistant without their own key. Without it, people add their own keys in the app.'],
    ]);
    $('#plans').innerHTML = table([{ label: 'Plan', key: 'name' }, { label: 'Credits', key: 'credits', num: true }, { label: 'Price', get: r => money(r.amountCents), num: true }], h.plans);
    $('#csvLinks').innerHTML = [['profiles', 'Users'], ['purchases', 'Payments'], ['exports', 'Exports'], ['unlocks', 'Unlocked books'], ['events', 'Activity log'], ['reviews', 'Reviews'], ['messages', 'Messages'], ['errors', 'Problems']]
      .map(([t, l]) => `<a class="btn ghost" href="/api/admin/csv/${t}">⬇ ${esc(l)}</a>`).join('');
  };

  async function refreshBadges() {
    try { setBadges(overview = await api('/overview?days=' + $('#period').value)); } catch { /* ignore */ }
  }

  // ───── theme, logout, start ─────
  const setTheme = t => {
    document.documentElement.dataset.theme = t;
    $('#themeBtn').textContent = t === 'dark' ? '☀️ Light mode' : '🌙 Dark mode';
    try { localStorage.setItem('th-admin-theme', t); } catch { /* private mode */ }
  };
  let saved = 'light';
  try { saved = localStorage.getItem('th-admin-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch { /* */ }
  setTheme(saved);
  $('#themeBtn').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  $('#logoutBtn').addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    location.href = '/';
  });
  fetch('/api/config').then(r => r.json()).then(c => {
    const el = $('#envTag');
    el.textContent = c.siteEnv === 'live' ? 'LIVE SITE' : 'TEST SITE';
    el.className = 'env ' + (c.siteEnv === 'live' ? 'live' : 'test');
  }).catch(() => {});

  const start = (location.hash || '#overview').slice(1);
  go(TITLES[start] ? start : 'overview');
  if (start !== 'overview') refreshBadges();
  setInterval(() => { if (!document.hidden && $('#drawer').hidden && (view === 'overview')) load(); }, 60_000);
})();
