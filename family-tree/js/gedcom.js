// Minimal GEDCOM (.ged) reader: individuals (name, sex, birth/death date and
// place, notes) and families (husband, wife, children). Every genealogy
// program (MyHeritage, Ancestry, Geni, Gramps, FamilySearch, Legacy, ...)
// can export this format.
export function parseGedcom(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const recs = []; let rec = null; const stack = [];
  for (const raw of lines) {
    const m = raw.match(/^\s*(\d+)\s+(@[^@]+@\s+)?(\S+)(?:\s(.*))?$/);
    if (!m) continue;
    const level = +m[1], xref = m[2]?.trim(), tag = m[3], value = m[4] ?? '';
    const node = { tag, value, xref, kids: [] };
    if (level === 0) { rec = node; recs.push(rec); stack.length = 0; stack[0] = node; continue; }
    const parent = stack[level - 1]; if (!parent) continue;
    if (tag === 'CONC') { parent.value += value; continue; }
    if (tag === 'CONT') { parent.value += '\n' + value; continue; }
    parent.kids.push(node); stack[level] = node; stack.length = level + 1;
  }
  const sub = (n, tag) => n.kids.find(k => k.tag === tag);
  const val = (n, ...path) => { for (const t of path) { n = n && sub(n, t); } return n?.value?.trim() || undefined; };

  const idMap = new Map(); const people = []; const families = [];
  let pi = 0, fi = 0;
  for (const r of recs) if (r.tag === 'INDI') idMap.set(r.xref, 'g' + (++pi));
  for (const r of recs) {
    if (r.tag !== 'INDI') continue;
    const names = r.kids.filter(k => k.tag === 'NAME').map(k => k.value.replace(/\//g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const isHeb = s => /[֐-׿]/.test(s);
    const p = { id: idMap.get(r.xref), name: names.find(isHeb) || names[0] || '', sex: ({ M: 'M', F: 'F' })[val(r, 'SEX')] || 'U' };
    const en = names.find(s => !isHeb(s)); if (en && en !== p.name) p.nameEn = en;
    const b = val(r, 'BIRT', 'DATE'), d = val(r, 'DEAT', 'DATE'), pl = val(r, 'BIRT', 'PLAC');
    if (b) p.birth = b; if (d) p.death = d; if (pl) p.place = pl;
    const notes = r.kids.filter(k => k.tag === 'NOTE' && !k.value.startsWith('@')).map(k => k.value).join('\n');
    if (notes) p.notes = notes;
    people.push(p);
  }
  for (const r of recs) {
    if (r.tag !== 'FAM') continue;
    families.push({
      id: 'gf' + (++fi),
      husband: idMap.get(val(r, 'HUSB')) ?? null,
      wife: idMap.get(val(r, 'WIFE')) ?? null,
      children: r.kids.filter(k => k.tag === 'CHIL').map(k => idMap.get(k.value.trim())).filter(Boolean),
    });
  }
  return { people, families };
}
