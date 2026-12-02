import { Family, displayName, years, esc } from './model.js';
import { renderChart, panZoom } from './chart.js';

const $ = s => document.querySelector(s);
const res = await fetch('data/family.json', { cache: 'no-cache' });
const fam = new Family(await res.json());
const S = fam.settings;

document.title = S.title || 'Family Tree';
$('#title').textContent = S.title || 'Family Tree';
$('#subtitle').textContent = S.subtitle || '';

// Legend: shapes + category colours + highlighted line
$('#legend').innerHTML = `
  <div><span class="sw"></span>Man</div>
  <div><span class="sw c"></span>Woman</div>
  ${S.categories.map(c => `<div><span class="sw" style="background:${esc(c.color)}"></span><span dir="auto">${esc(c.label)}</span></div>`).join('')}
  <div><span class="sw line"></span>My line to ${esc(displayName(fam.person(S.rootId)))}</div>`;

const myLine = new Set(fam.lineage(S.meId, S.rootId) ?? []);
const svg = $('#chart');
const pz = panZoom(svg);
let layout;

function draw(selected) {
  layout = renderChart(svg, fam, { highlight: myLine, selected, onSelect: id => go(id) });
  pz.reapply();
}

function personPanel(id) {
  const p = fam.person(id);
  if (!p) { $('#panel').innerHTML = '<p>Click anyone in the tree to see their details.</p>'; return; }
  const chip = x => x ? `<span class="chip" data-go="${x.id}" dir="auto">${esc(displayName(x))}</span>` : '';
  const cat = fam.category(p.category);
  const gen = fam.generation(p.id);
  const parents = fam.parents(id);
  const marriages = fam.familiesOf(id).map(f => {
    const sp = fam.spouseIn_(f, id);
    const kids = f.children.map(c => fam.person(c)).filter(Boolean);
    return `<div style="margin-bottom:10px">
      <div class="meta">${sp ? 'With ' + chip(sp) : 'Spouse unknown'}</div>
      ${kids.length ? `<div class="chips" style="margin-top:6px">${kids.map(chip).join('')}</div>` : ''}
    </div>`;
  }).join('');
  const path = fam.lineage(id, S.rootId);
  $('#panel').innerHTML = `
    ${p.photo ? `<img class="photo" src="${esc(p.photo)}" alt="">` : ''}
    <h2 dir="auto">${esc(displayName(p))}</h2>
    ${p.nameEn && p.name ? `<div class="meta">${esc(p.nameEn)}</div>` : ''}
    <div class="meta">${[p.sex === 'M' ? 'Man' : p.sex === 'F' ? 'Woman' : '', years(p), p.place].filter(Boolean).map(esc).join(' · ')}</div>
    ${cat ? `<div class="row" style="margin-top:6px"><span class="sw ${p.sex === 'F' ? 'c' : ''}" style="background:${esc(cat.color)}"></span><span dir="auto">${esc(cat.label)}</span></div>` : ''}
    ${gen ? `<div class="meta">Generation ${gen} from ${esc(displayName(fam.person(S.rootId)))}</div>` : ''}
    ${p.notes ? `<h3>Notes</h3><div class="notes" dir="auto">${esc(p.notes)}</div>` : ''}
    <h3>Parents</h3>${parents.length ? `<div class="chips">${parents.map(chip).join('')}</div>` : '<div class="meta">Not recorded</div>'}
    ${fam.siblings(id).length ? `<h3>Siblings</h3><div class="chips">${fam.siblings(id).map(chip).join('')}</div>` : ''}
    <h3>Spouses &amp; children</h3>${marriages || '<div class="meta">None recorded</div>'}
    ${path && path.length > 1 ? `<h3>Line back to ${esc(displayName(fam.person(S.rootId)))}</h3>
      <ol class="lineage">${path.map((x, i) => `<li data-go="${x}"><span class="n">${path.length - i}</span><span dir="auto">${esc(displayName(fam.person(x)))}</span></li>`).join('')}</ol>` : ''}
  `;
  $('#panel').querySelectorAll('[data-go]').forEach(el => el.addEventListener('click', () => go(el.dataset.go)));
}

function go(id) { location.hash = '#/p/' + id; }

function route() {
  const id = location.hash.match(/^#\/p\/(.+)$/)?.[1];
  const sel = id && fam.person(id) ? id : S.meId;
  draw(sel);
  personPanel(sel);
  const n = layout.nodePos(sel);
  if (n) pz.centerOn(n.x, n.y, 1);
}
window.addEventListener('hashchange', route);

// search
const q = $('#q'), results = $('#results');
q.addEventListener('input', () => {
  const hits = fam.search(q.value);
  results.hidden = !hits.length;
  results.innerHTML = hits.map(p => `<button data-id="${p.id}"><span dir="auto">${esc(displayName(p))}</span>
    <span class="meta">${esc([p.nameEn !== p.name ? p.nameEn : '', years(p)].filter(Boolean).join(' · '))}</span></button>`).join('');
  results.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    go(b.dataset.id); results.hidden = true; q.value = '';
  }));
});
document.addEventListener('click', e => { if (!e.target.closest('.search')) results.hidden = true; });

$('#zin').onclick = () => pz.zoom(1.3);
$('#zout').onclick = () => pz.zoom(1 / 1.3);
$('#zfit').onclick = () => pz.fit(layout.width, layout.height);
$('#zme').onclick = () => go(S.meId);

if (matchMedia('(max-width: 760px)').matches) document.querySelector('details.legend').open = false;
route();
