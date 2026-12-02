// Full-tree chart: squares = men, circles = women, filled with the person's
// category colour, laid out top (Adam) to bottom (today) with dagre.
import { displayName, years, esc } from './model.js';

const NODE_W = 96, NODE_H = 46, R = 9;

export function renderChart(svg, fam, { onSelect, highlight = new Set(), selected } = {}) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 14, ranksep: 26, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const p of fam.people) g.setNode(p.id, { width: NODE_W, height: NODE_H });
  for (const f of fam.families) {
    const parents = [f.husband, f.wife].filter(id => id && fam.person(id));
    if (!parents.length) continue;
    g.setNode(f.id, { width: 2, height: 2, junction: true });
    for (const s of parents) g.setEdge(s, f.id);
    for (const c of f.children) if (fam.person(c)) g.setEdge(f.id, c);
  }
  dagre.layout(g);
  const { width, height } = g.graph();

  const parts = [];
  for (const e of g.edges()) {
    const pts = g.edge(e).points;
    const onPath = highlight.has(e.v) || highlight.has(e.w);
    const d = pts.map((pt, i) => (i ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1)).join('');
    parts.push(`<path class="edge${onPath ? ' hl' : ''}" d="${d}"/>`);
  }
  for (const f of fam.families) {
    const n = g.node(f.id); if (!n) continue;
    const onPath = f.children.some(c => highlight.has(c));
    parts.push(`<circle class="junction${onPath ? ' hl' : ''}" cx="${n.x}" cy="${n.y}" r="2.5"/>`);
  }
  for (const p of fam.people) {
    const n = g.node(p.id);
    const cat = fam.category(p.category);
    const fill = cat ? cat.color : 'var(--node-bg)';
    const cls = ['person', highlight.has(p.id) ? 'hl' : '', selected === p.id ? 'sel' : ''].join(' ');
    const shape = p.sex === 'F'
      ? `<circle cx="0" cy="-10" r="${R}" fill="${fill}"/>`
      : p.sex === 'M'
        ? `<rect x="${-R}" y="${-10 - R}" width="${R * 2}" height="${R * 2}" fill="${fill}"/>`
        : `<path d="M0 ${-10 - R - 2}L${R + 2} -10L0 ${-10 + R + 2}L${-R - 2} -10Z" fill="${fill}"/>`;
    const name = displayName(p);
    const yr = years(p);
    parts.push(`<g class="${cls}" data-id="${p.id}" transform="translate(${n.x},${n.y})">
      <title>${esc(name)}${p.nameEn && p.name ? ' — ' + esc(p.nameEn) : ''}${yr ? ' (' + esc(yr) + ')' : ''}</title>
      ${shape}
      <text y="12" class="nm">${esc(name.length > 18 ? name.slice(0, 17) + '…' : name)}</text>
      ${yr ? `<text y="23" class="yr">${esc(yr)}</text>` : ''}
    </g>`);
  }
  svg.innerHTML = `<g class="viewport">${parts.join('')}</g>`;
  svg.querySelectorAll('g.person').forEach(el =>
    el.addEventListener('click', ev => { ev.stopPropagation(); onSelect?.(el.dataset.id); }));
  return { width, height, nodePos: id => g.node(id) };
}

// Simple pan / zoom on an <svg> holding one <g class="viewport">.
export function panZoom(svg) {
  let s = 1, tx = 0, ty = 0;
  const vp = () => svg.querySelector('g.viewport');
  const apply = () => vp()?.setAttribute('transform', `translate(${tx},${ty}) scale(${s})`);
  const zoomAt = (k, cx, cy) => {
    const ns = Math.min(4, Math.max(0.05, s * k));
    tx = cx - (cx - tx) * (ns / s); ty = cy - (cy - ty) * (ns / s); s = ns; apply();
  };
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  const pointers = new Map(); let lastDist = 0;
  svg.addEventListener('pointerdown', e => { pointers.set(e.pointerId, e); svg.setPointerCapture?.(e.pointerId); });
  svg.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId); if (!prev) return;
    if (pointers.size === 1) { tx += e.clientX - prev.clientX; ty += e.clientY - prev.clientY; apply(); }
    pointers.set(e.pointerId, e);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const r = svg.getBoundingClientRect();
      if (lastDist) zoomAt(dist / lastDist, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top);
      lastDist = dist;
    }
  });
  const up = e => { pointers.delete(e.pointerId); if (pointers.size < 2) lastDist = 0; };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  return {
    zoom: k => { const r = svg.getBoundingClientRect(); zoomAt(k, r.width / 2, r.height / 2); },
    fit: (w, h) => {
      const r = svg.getBoundingClientRect();
      s = Math.min(r.width / w, r.height / h, 1) * 0.96; tx = (r.width - w * s) / 2; ty = (r.height - h * s) / 2; apply();
    },
    centerOn: (x, y, scale = 1) => {
      const r = svg.getBoundingClientRect();
      s = scale; tx = r.width / 2 - x * s; ty = r.height / 2 - y * s; apply();
    },
    reapply: apply,
  };
}
