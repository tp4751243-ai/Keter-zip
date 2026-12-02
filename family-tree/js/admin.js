import { Family, displayName, years, esc } from './model.js';
import { parseGedcom } from './gedcom.js';
import { GITHUB } from '../config.js';

const $ = s => document.querySelector(s);
const API = `https://api.github.com/repos/${GITHUB.owner}/${GITHUB.repo}`;
let token = sessionStorage.getItem('ft_token') || safeLocal('get');
let fam, sha, current, dirty = false;

function safeLocal(op, v) {
  try {
    if (op === 'get') return localStorage.getItem('ft_token');
    if (op === 'set') localStorage.setItem('ft_token', v);
    if (op === 'del') localStorage.removeItem('ft_token');
  } catch { return null; }
}
function gh(path, opts = {}) {
  return fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', Accept: 'application/vnd.github+json', ...opts.headers },
  });
}
const status = (el, msg, err) => { el.textContent = msg; el.classList.toggle('err', !!err); };
function setDirty(v) { dirty = v; $('#dirty').innerHTML = v ? '<span class="dirty">Unsaved changes</span>' : ''; }
window.addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

$('#repoName').textContent = `${GITHUB.owner}/${GITHUB.repo}`;

async function login() {
  status($('#loginStatus'), 'Checking…');
  const r = await gh('');
  if (!r.ok) { status($('#loginStatus'), r.status === 401 ? 'That token was not accepted.' : `GitHub answered ${r.status}.`, true); return false; }
  const repo = await r.json();
  if (!repo.permissions?.push) { status($('#loginStatus'), 'This token can read but not write to the repository.', true); return false; }
  sessionStorage.setItem('ft_token', token);
  if ($('#remember').checked) safeLocal('set', token);
  $('#login').hidden = true; $('#editor').hidden = false; $('#logout').hidden = false;
  await load();
  return true;
}

async function load() {
  status($('#saveStatus'), 'Loading…');
  const q = `/contents/${GITHUB.path}?ref=${encodeURIComponent(GITHUB.branch)}`;
  const [meta, raw] = await Promise.all([gh(q), gh(q, { headers: { Accept: 'application/vnd.github.raw+json' } })]);
  if (!meta.ok || !raw.ok) { status($('#saveStatus'), `Could not load the data file (${meta.status}).`, true); return; }
  sha = (await meta.json()).sha;
  fam = new Family(JSON.parse(await raw.text()));
  current = fam.settings.meId || fam.people[0]?.id;
  setDirty(false);
  status($('#saveStatus'), `Loaded ${fam.people.length} people.`);
  renderAll();
}

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function save() {
  status($('#saveStatus'), 'Saving…');
  const body = { message: `Family tree: update (${fam.people.length} people)`, content: toBase64(JSON.stringify(fam.data, null, 1) + '\n'), sha, branch: GITHUB.branch };
  const r = await gh(`/contents/${GITHUB.path}`, { method: 'PUT', body: JSON.stringify(body) });
  if (r.status === 409) { status($('#saveStatus'), 'Someone else saved in the meantime. Download a backup, reload, and re-apply your changes.', true); return; }
  if (!r.ok) { status($('#saveStatus'), `Save failed (${r.status}): ${(await r.json()).message ?? ''}`, true); return; }
  sha = (await r.json()).content.sha;
  setDirty(false);
  status($('#saveStatus'), 'Saved. The public site updates in a minute or two.');
}

// ---------- rendering ----------
function renderAll() { renderList(); renderPerson(); renderSettings(); }

function renderList() {
  const f = $('#filter').value.trim().toLowerCase();
  const list = fam.people.filter(p => !f || (p.name ?? '').toLowerCase().includes(f) || (p.nameEn ?? '').toLowerCase().includes(f));
  $('#plist').innerHTML = list.slice(0, 500).map(p => {
    const c = fam.category(p.category);
    return `<button data-id="${p.id}" class="${p.id === current ? 'on' : ''}">
      <span class="sw ${p.sex === 'F' ? 'c' : ''}" style="${c ? 'background:' + esc(c.color) : ''}"></span>
      <span dir="auto">${esc(displayName(p))}</span> <span class="meta">${esc(years(p))}</span></button>`;
  }).join('') + (list.length > 500 ? `<div class="meta" style="padding:8px">…${list.length - 500} more, refine the search</div>` : '');
  $('#plist').querySelectorAll('button').forEach(b => b.onclick = () => { current = b.dataset.id; renderList(); renderPerson(); });
}

const FIELDS = [
  ['name', 'Name (Hebrew)'], ['nameEn', 'Name (English)'], ['birth', 'Born (year/date)'], ['death', 'Died (year/date)'],
  ['place', 'Place'], ['photo', 'Photo URL'],
];

function personForm(p, prefix = '') {
  return `<div class="grid2">
    ${FIELDS.map(([k, l]) => `<label>${l}<input data-f="${prefix}${k}" value="${esc(p[k])}" dir="auto"></label>`).join('')}
    <label>Sex / shape<select data-f="${prefix}sex">
      ${[['M', 'Man (square)'], ['F', 'Woman (circle)'], ['U', 'Unknown (diamond)']].map(([v, l]) => `<option value="${v}" ${p.sex === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select></label>
    <label>Colour code<select data-f="${prefix}category"><option value="">None (white)</option>
      ${fam.settings.categories.map(c => `<option value="${esc(c.id)}" ${p.category === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
    </select></label>
    <label class="full">Notes<textarea data-f="${prefix}notes" rows="3" dir="auto">${esc(p.notes)}</textarea></label>
  </div>`;
}

function renderPerson() {
  const p = fam.person(current);
  const card = $('#personCard');
  if (!p) { card.innerHTML = '<p>Select a person.</p>'; return; }
  const link = x => `<a href="#" data-go="${x.id}" dir="auto">${esc(displayName(x))}</a>`;
  const parents = fam.parents(p.id);
  const fams = fam.familiesOf(p.id);
  card.innerHTML = `
    <div class="row"><h2 style="margin:0" dir="auto">${esc(displayName(p))}</h2><span class="meta">${p.id}</span>
      <div class="grow" style="flex:1"></div><a href="index.html#/p/${p.id}" target="_blank">See on site ↗</a></div>
    <p class="meta">Parents: ${parents.length ? parents.map(link).join(', ') : 'none'}
      ${fams.length ? ' · Spouses: ' + fams.map(f => fam.spouseIn_(f, p.id)).filter(Boolean).map(link).join(', ') : ''}
      ${fams.some(f => f.children.length) ? ' · Children: ' + fams.flatMap(f => f.children).map(c => fam.person(c)).filter(Boolean).map(link).join(', ') : ''}</p>
    ${personForm(p)}
    <h3>Add a relative</h3>
    <div class="row">
      <select id="relType" style="width:auto">
        <option value="child">Child</option><option value="spouse">Spouse</option>
        <option value="father">Father</option><option value="mother">Mother</option>
      </select>
      <select id="relOther" style="width:auto"></select>
      <input id="relName" placeholder="Name" dir="auto" style="width:200px">
      <select id="relSex" style="width:auto"><option value="M">Man</option><option value="F">Woman</option></select>
      <button class="primary" id="relAdd">Add</button>
    </div>
    <h3>Connect existing people</h3>
    <div class="row">
      <span class="meta">Make</span>
      <input id="linkFind" placeholder="Search person…" dir="auto" style="width:200px" list="linkList">
      <datalist id="linkList"></datalist>
      <select id="linkAs" style="width:auto"><option value="spouse">a spouse of</option><option value="child">a child of</option><option value="parent">a parent of</option></select>
      <span class="meta">this person</span>
      <button id="linkBtn">Connect</button>
    </div>
    <h3>Site</h3>
    <div class="row">
      <button id="setMe">Mark as “me” (end of highlighted line)</button>
      <button id="setRoot">Mark as top of the tree</button>
      <button class="danger" id="del">Delete this person</button>
    </div>
    <p class="status" id="personStatus"></p>`;

  card.querySelectorAll('[data-go]').forEach(a => a.onclick = e => { e.preventDefault(); current = a.dataset.go; renderList(); renderPerson(); });
  card.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('input', () => {
    const v = inp.value.trim(); if (v) p[inp.dataset.f] = v; else delete p[inp.dataset.f];
    setDirty(true); if (['name', 'nameEn', 'birth', 'death', 'category', 'sex'].includes(inp.dataset.f)) renderList();
  }));

  const relType = $('#relType'), relOther = $('#relOther'), relSex = $('#relSex');
  const syncRel = () => {
    const t = relType.value;
    relOther.hidden = t !== 'child';
    relOther.innerHTML = fams.map(f => fam.spouseIn_(f, p.id)).filter(Boolean)
      .map(s => `<option value="${s.id}">with ${esc(displayName(s))}</option>`).join('') + '<option value="">other parent unknown</option>';
    if (t === 'father') relSex.value = 'M'; if (t === 'mother') relSex.value = 'F';
    if (t === 'spouse') relSex.value = p.sex === 'F' ? 'M' : 'F';
    relSex.disabled = t === 'father' || t === 'mother';
  };
  relType.onchange = syncRel; syncRel();
  $('#relAdd').onclick = () => {
    const name = $('#relName').value.trim();
    if (!name) { status($('#personStatus'), 'Type a name first.', true); return; }
    const fields = { name, sex: relSex.value };
    try {
      let np;
      if (relType.value === 'child') np = fam.addChild(p.id, relOther.value || null, fields);
      if (relType.value === 'spouse') np = fam.addSpouse(p.id, fields);
      if (relType.value === 'father' || relType.value === 'mother') np = fam.addParent(p.id, fields);
      setDirty(true); current = np.id; renderList(); renderPerson();
      status($('#personStatus'), `Added. You are now editing ${np.name}.`);
    } catch (e) { status($('#personStatus'), e.message, true); }
  };

  $('#linkList').innerHTML = fam.people.slice(0, 3000).map(x => `<option value="${esc(displayName(x))} [${x.id}]">`).join('');
  $('#linkBtn').onclick = () => {
    const id = $('#linkFind').value.match(/\[([^\]]+)\]$/)?.[1];
    const other = fam.person(id);
    if (!other || other.id === p.id) { status($('#personStatus'), 'Pick a person from the suggestions.', true); return; }
    try { connect(p, other, $('#linkAs').value); setDirty(true); renderPerson(); status($('#personStatus'), 'Connected.'); }
    catch (e) { status($('#personStatus'), e.message, true); }
  };

  $('#setMe').onclick = () => { fam.settings.meId = p.id; setDirty(true); renderSettings(); status($('#personStatus'), 'Marked as “me”.'); };
  $('#setRoot').onclick = () => { fam.settings.rootId = p.id; setDirty(true); renderSettings(); status($('#personStatus'), 'Marked as top of the tree.'); };
  $('#del').onclick = () => {
    if (!confirm(`Delete ${displayName(p)}? Their relationships are removed too.`)) return;
    fam.removePerson(p.id); setDirty(true); current = fam.people[0]?.id; renderAll();
  };
}

function connect(p, other, as) {
  if (as === 'spouse') {
    const [h, w] = p.sex === 'F' ? [other.id, p.id] : [p.id, other.id];
    if (fam.families.some(f => f.husband === h && f.wife === w)) throw new Error('Already married in the tree.');
    const half = fam.familiesOf(p.id).find(f => !(f.husband && f.wife) && f.children.length);
    if (half) { if (!half.husband) half.husband = h; else half.wife = w; fam.reindex(); } else fam.addFamily(h, w);
  } else if (as === 'child') { // other is a child of p
    if (fam.parentFamily(other.id)) {
      const f = fam.parentFamily(other.id); const slot = p.sex === 'F' ? 'wife' : 'husband';
      if (f[slot]) throw new Error(`${displayName(other)} already has a ${slot === 'wife' ? 'mother' : 'father'}.`);
      f[slot] = p.id; fam.reindex();
    } else {
      const f = fam.familiesOf(p.id).find(f => !(f.husband && f.wife)) ?? fam.addFamily(p.sex === 'F' ? null : p.id, p.sex === 'F' ? p.id : null);
      f.children.push(other.id); fam.reindex();
    }
  } else connect(other, p, 'child'); // other is a parent of p
}

function renderSettings() {
  const S = fam.settings;
  const opt = id => fam.people.map(x => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${esc(displayName(x))}</option>`).join('');
  $('#settings').innerHTML = `
    <label>Site title<input data-s="title" value="${esc(S.title)}" dir="auto"></label>
    <label>Subtitle<input data-s="subtitle" value="${esc(S.subtitle)}" dir="auto"></label>
    <label>Top of the tree<select data-s="rootId">${opt(S.rootId)}</select></label>
    <label>“Me” (highlighted line ends here)<select data-s="meId">${opt(S.meId)}</select></label>`;
  $('#settings').querySelectorAll('[data-s]').forEach(i => i.addEventListener('change', () => { S[i.dataset.s] = i.value; setDirty(true); }));
  $('#cats').innerHTML = S.categories.map((c, i) => `<div class="row" style="margin:6px 0">
      <input type="color" data-c="${i}" data-k="color" value="${esc(c.color)}" style="width:48px;padding:2px">
      <input data-c="${i}" data-k="label" value="${esc(c.label)}" dir="auto" style="flex:1">
      <span class="meta">${fam.people.filter(p => p.category === c.id).length} people</span>
      <button class="danger" data-delcat="${i}">Remove</button></div>`).join('');
  $('#cats').querySelectorAll('[data-c]').forEach(i => i.addEventListener('input', () => { S.categories[i.dataset.c][i.dataset.k] = i.value; setDirty(true); }));
  $('#cats').querySelectorAll('[data-delcat]').forEach(b => b.onclick = () => {
    const c = S.categories[b.dataset.delcat];
    if (!confirm(`Remove colour “${c.label}”? People with it become white.`)) return;
    fam.people.forEach(p => { if (p.category === c.id) delete p.category; });
    S.categories.splice(b.dataset.delcat, 1); setDirty(true); renderAll();
  });
}

// ---------- wiring ----------
$('#loginBtn').onclick = () => { token = $('#token').value.trim(); if (token) login(); };
$('#token').addEventListener('keydown', e => { if (e.key === 'Enter') $('#loginBtn').click(); });
$('#logout').onclick = () => { if (dirty && !confirm('Discard unsaved changes?')) return; sessionStorage.removeItem('ft_token'); safeLocal('del'); dirty = false; location.reload(); };
$('#save').onclick = save;
$('#reload').onclick = () => { if (!dirty || confirm('Discard all unsaved changes?')) load(); };
$('#filter').addEventListener('input', renderList);
$('#newPerson').onclick = () => { const p = fam.addPerson({ name: 'New person', sex: 'M' }); current = p.id; setDirty(true); renderList(); renderPerson(); };
$('#addCat').onclick = () => {
  let i = fam.settings.categories.length + 1; while (fam.category('c' + i)) i++;
  fam.settings.categories.push({ id: 'c' + i, label: 'New colour', color: '#3a9d5d' }); setDirty(true); renderSettings();
};
$('#exportJson').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(fam.data, null, 1)], { type: 'application/json' }));
  a.download = 'family-tree-backup.json'; a.click();
};
$('#json').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { fam = new Family(JSON.parse(await f.text())); current = fam.settings.meId || fam.people[0]?.id; setDirty(true); renderAll(); status($('#saveStatus'), `Restored ${fam.people.length} people from the file. Save to publish.`); }
  catch (err) { status($('#saveStatus'), 'That file is not a valid backup: ' + err.message, true); }
  e.target.value = '';
};
$('#ged').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const { people, families } = parseGedcom(await f.text());
  e.target.value = '';
  if (!people.length) { status($('#saveStatus'), 'No people found in that file.', true); return; }
  const replace = confirm(`Found ${people.length} people and ${families.length} families.\n\nOK = REPLACE the current tree with this file\nCancel = ADD them alongside the current tree (connect them yourself afterwards)`);
  if (replace) {
    fam.data.people = people; fam.data.families = families;
    fam.settings.rootId = people[0].id; fam.settings.meId = people[people.length - 1].id;
  } else {
    // prefix ids so they never clash with existing ones
    const tag = 'i' + Date.now().toString(36) + '_';
    const re = id => id && tag + id;
    fam.data.people.push(...people.map(p => ({ ...p, id: re(p.id) })));
    fam.data.families.push(...families.map(f => ({ ...f, id: re(f.id), husband: re(f.husband), wife: re(f.wife), children: f.children.map(re) })));
  }
  fam.reindex(); setDirty(true); current = fam.people[0]?.id; renderAll();
  status($('#saveStatus'), `Imported ${people.length} people. Check “Top of the tree” and “Me” under Site settings, then Save.`);
};

if (token) { $('#token').value = token; login().then(ok => { if (!ok) $('#login').hidden = false; }); }
