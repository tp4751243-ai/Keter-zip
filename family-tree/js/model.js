// Family data model shared by the public viewer and the admin page.
// data = { settings, people: [{id,name,nameEn,sex,birth,death,place,notes,category,photo}],
//          families: [{id, husband, wife, children: []}] }

export class Family {
  constructor(data) {
    this.data = data;
    this.data.settings ??= {};
    this.data.settings.categories ??= [];
    this.data.people ??= [];
    this.data.families ??= [];
    this.reindex();
  }

  reindex() {
    this.byId = new Map(this.data.people.map(p => [p.id, p]));
    this.famById = new Map(this.data.families.map(f => [f.id, f]));
    this.childOf = new Map();   // personId -> family where they are a child
    this.spouseIn = new Map();  // personId -> [families where they are a parent]
    for (const f of this.data.families) {
      for (const c of f.children ?? []) this.childOf.set(c, f);
      for (const s of [f.husband, f.wife]) if (s) {
        if (!this.spouseIn.has(s)) this.spouseIn.set(s, []);
        this.spouseIn.get(s).push(f);
      }
    }
  }

  get settings() { return this.data.settings; }
  get people() { return this.data.people; }
  get families() { return this.data.families; }
  person(id) { return this.byId.get(id); }
  category(id) { return this.settings.categories.find(c => c.id === id); }

  parents(id) {
    const f = this.childOf.get(id);
    return f ? [f.husband, f.wife].filter(Boolean).map(x => this.person(x)).filter(Boolean) : [];
  }
  parentFamily(id) { return this.childOf.get(id); }
  familiesOf(id) { return this.spouseIn.get(id) ?? []; }
  spouseIn_(f, id) { return this.person(f.husband === id ? f.wife : f.husband); }
  siblings(id) {
    const f = this.childOf.get(id);
    return f ? f.children.filter(c => c !== id).map(c => this.person(c)).filter(Boolean) : [];
  }

  // Shortest chain of ancestors from `fromId` up to `toId` (both included), or null.
  lineage(fromId, toId) {
    if (!this.byId.has(fromId) || !this.byId.has(toId)) return null;
    const prev = new Map([[fromId, null]]);
    const q = [fromId];
    while (q.length) {
      const cur = q.shift();
      if (cur === toId) {
        const path = [];
        for (let x = cur; x; x = prev.get(x)) path.push(x);
        return path.reverse(); // from -> ... -> to
      }
      for (const p of this.parents(cur)) if (!prev.has(p.id)) { prev.set(p.id, cur); q.push(p.id); }
    }
    return null;
  }

  generation(id, rootId = this.settings.rootId) {
    const path = this.lineage(id, rootId);
    return path ? path.length : null;
  }

  search(q, limit = 30) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    return this.people.filter(p =>
      (p.name ?? '').toLowerCase().includes(q) || (p.nameEn ?? '').toLowerCase().includes(q)
    ).slice(0, limit);
  }

  // ---- editing ----
  newId(prefix, existing) {
    let i = existing.size + 1;
    while (existing.has(prefix + i)) i++;
    return prefix + i;
  }
  addPerson(fields) {
    const p = { id: this.newId('p', this.byId), name: '', sex: 'U', ...fields };
    this.people.push(p); this.reindex(); return p;
  }
  addFamily(husband, wife, children = []) {
    const f = { id: this.newId('f', this.famById), husband: husband || null, wife: wife || null, children };
    this.families.push(f); this.reindex(); return f;
  }
  addChild(parentId, otherParentId, fields) {
    const parent = this.person(parentId);
    let fam = this.familiesOf(parentId).find(f =>
      (f.husband === parentId ? f.wife : f.husband) === (otherParentId || null));
    if (!fam) {
      const male = parent.sex !== 'F';
      fam = this.addFamily(male ? parentId : otherParentId, male ? otherParentId : parentId);
    }
    const child = this.addPerson(fields);
    fam.children.push(child.id); this.reindex(); return child;
  }
  addParent(childId, fields) {
    const slot = fields.sex === 'F' ? 'wife' : 'husband';
    const fam = this.childOf.get(childId);
    if (fam && fam[slot]) throw new Error('This person already has a ' + (slot === 'wife' ? 'mother' : 'father') + '.');
    const p = this.addPerson(fields);
    if (fam) fam[slot] = p.id;
    else this.addFamily(slot === 'husband' ? p.id : null, slot === 'wife' ? p.id : null, [childId]);
    this.reindex(); return p;
  }
  addSpouse(id, fields) {
    const me = this.person(id);
    const s = this.addPerson(fields);
    const empty = this.familiesOf(id).find(f => !(f.husband && f.wife));
    if (empty) { if (me.sex === 'F') empty.husband = s.id; else empty.wife = s.id; }
    else this.addFamily(me.sex === 'F' ? s.id : id, me.sex === 'F' ? id : s.id);
    this.reindex(); return s;
  }
  removePerson(id) {
    this.data.people = this.people.filter(p => p.id !== id);
    for (const f of this.families) {
      if (f.husband === id) f.husband = null;
      if (f.wife === id) f.wife = null;
      f.children = f.children.filter(c => c !== id);
    }
    this.data.families = this.families.filter(f => (f.husband || f.wife) && (f.children.length || (f.husband && f.wife)));
    this.reindex();
  }
}

export function displayName(p) {
  if (!p) return '?';
  return p.name || p.nameEn || '(no name)';
}
export function years(p) {
  if (!p) return '';
  const b = p.birth ?? '', d = p.death ?? '';
  return b || d ? `${b}${d ? ' – ' + d : b ? ' –' : ''}` : '';
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
