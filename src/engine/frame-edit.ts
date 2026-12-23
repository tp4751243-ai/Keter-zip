/**
 * v0.10.89 (the user's notes on 0.10.85, item 1: "I asked to be able to edit
 * inside the text box itself, and you still give every paragraph its own
 * box… look at how DesignCraft did it") — editing a whole text frame.
 *
 * The on-page editor now opens over the whole frame (the column, or the
 * page's text block) with every paragraph in it, as one editable text: the
 * caret moves freely between paragraphs, Enter starts a new paragraph,
 * Backspace at a paragraph's start joins it to the one before, a selection
 * can run over several paragraphs. When the edit ends the frame's
 * paragraphs come back here, in the order they now stand, and the book is
 * changed in ONE step (one undo, one layout):
 *  - a paragraph whose text changed gets its new text (only the words that
 *    were on this page: words of the same paragraph on other pages stay);
 *  - a paragraph split by Enter becomes several paragraphs of its type;
 *  - a paragraph joined into the one before (or deleted) loses the words
 *    that were on this page, and is removed when nothing of it is left.
 */
import type { ContentUnit, RavTextLink } from '../types/typesetter';
import { ProjectPersistenceEngine } from './project-persistence';

/** one paragraph of the frame as it was on the page */
export interface FrameParagraph {
  unitId: string;
  /** the paragraph's words on this page: [start, end) of its whole text */
  start: number;
  end: number;
  /** the text that was on the page */
  text: string;
}

/** a paragraph block of the editor when the edit ended (its unit, if any) */
export interface FrameBlock {
  unitId?: string | null;
  text: string;
  /** paragraphs joined into this block with Backspace / Delete at their edge:
   *  the WHOLE paragraph joins (also its words in the next column) */
  joined?: string[];
}

const words = (s: string) => s.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

/**
 * Which new paragraphs each of the frame's paragraphs became. A block
 * with no paragraph of its own (one Enter made, or a copy of the paragraph
 * above it — the browser copies the paragraph's mark on Enter) belongs to
 * the paragraph before it; text typed before the first paragraph goes to
 * the first.
 */
export function groupFrameBlocks(frame: FrameParagraph[], blocks: FrameBlock[]): Map<string, string[]> {
  return groupWithJoins(frame, blocks).parts;
}

function groupWithJoins(frame: FrameParagraph[], blocks: FrameBlock[]): { parts: Map<string, string[]>; joinedInto: Map<string, string> } {
  const parts = new Map<string, string[]>(frame.map(p => [p.unitId, []]));
  const joinedInto = new Map<string, string>();
  const seen = new Set<string>();
  let cur: string | undefined;
  const pending: string[] = [];
  const pendingJoins: string[] = [];
  for (const b of blocks) {
    const own = b.unitId && parts.has(b.unitId) && !seen.has(b.unitId) ? b.unitId : undefined;
    if (own) {
      seen.add(own);
      cur = own;
      parts.get(own)!.push(...pending.splice(0), b.text);
      for (const j of pendingJoins.splice(0)) joinedInto.set(j, own);
    } else if (cur) parts.get(cur)!.push(b.text);
    else pending.push(b.text);
    for (const j of b.joined ?? []) {
      if (!parts.has(j)) continue;
      if (cur) joinedInto.set(j, cur);
      else pendingJoins.push(j);
    }
  }
  if (pending.length && frame.length) parts.get(frame[0].unitId)!.unshift(...pending);
  // a paragraph that still has a block of its own was not joined
  for (const j of [...joinedInto.keys()]) if (seen.has(j)) joinedInto.delete(j);
  return { parts: new Map([...parts].map(([k, v]) => [k, v.filter(t => words(t).length > 0)])), joinedInto };
}

/** Apply the frame's edit to the book. `changed` is false when nothing changed. */
export function applyFrameEdit(
  units: ContentUnit[],
  links: RavTextLink[],
  frame: FrameParagraph[],
  blocks: FrameBlock[]
): { units: ContentUnit[]; links: RavTextLink[]; changed: boolean; lastUnitId?: string } {
  const { parts: groups, joinedInto } = groupWithJoins(frame, blocks);
  // Joins first, through the book's own paragraph merge (every word keeps
  // its footnote mark and its formatting): the paragraph that took the
  // join then covers both paragraphs' words in this frame.
  let out = units;
  let outLinks = links;
  let changed = false;
  frame = frame.map(p => ({ ...p }));
  for (const p of [...frame]) {
    const into = joinedInto.get(p.unitId);
    if (!into || p.start !== 0) continue;
    const q = frame.find(f => f.unitId === into);
    let qi = out.findIndex(u => u.id === into);
    let pi = out.findIndex(u => u.id === p.unitId);
    if (!q || qi < 0 || pi <= qi || out[qi].role !== out[pi].role) continue;
    // only notes (footnote paragraphs, stored after the text they belong
    // to) may stand between the two: the joined paragraph moves up to the
    // one that takes it
    if (out.slice(qi + 1, pi).some(u => u.role !== 'footnote')) continue;
    const qUnit = out[qi];
    const qLen = words(qUnit.rawText).length;
    // (the page may count a paragraph's words a little differently from
    // its stored text — a mark or a dash standing alone — so the join is
    // trusted: the two paragraphs stood one after the other in the frame)
    const qChars = qUnit.rawText.trim().length + 1;
    if (pi !== qi + 1) {
      const moved = out[pi];
      out = [...out.slice(0, pi), ...out.slice(pi + 1)];
      out = [...out.slice(0, qi + 1), moved, ...out.slice(qi + 1)];
      pi = qi + 1;
    }
    const m = ProjectPersistenceEngine.mergeContentUnitWithPrevious(out, p.unitId);
    if (!m.mergedIntoId) continue;
    // its notes now belong to the paragraph that took it, at the same words
    out = m.units.map(u =>
      u.footnoteAnchorUnitId === p.unitId || u.parentId === p.unitId
        ? {
            ...u,
            footnoteAnchorUnitId: u.footnoteAnchorUnitId === p.unitId ? into : u.footnoteAnchorUnitId,
            parentId: u.parentId === p.unitId ? into : u.parentId,
            footnoteAnchorWordIndex:
              u.footnoteAnchorUnitId === p.unitId && typeof u.footnoteAnchorWordIndex === 'number' ? u.footnoteAnchorWordIndex + qLen : u.footnoteAnchorWordIndex,
            footnoteAnchorCharOffset:
              u.footnoteAnchorUnitId === p.unitId && typeof u.footnoteAnchorCharOffset === 'number' ? u.footnoteAnchorCharOffset + qChars : u.footnoteAnchorCharOffset,
          }
        : u
    );
    qi = out.findIndex(u => u.id === into);
    outLinks = outLinks.map(l => (l.sourceUnitId === p.unitId ? { ...l, sourceUnitId: into } : l));
    q.end = qLen + p.end;
    q.text = `${q.text} ${p.text}`;
    frame = frame.filter(f => f !== p);
    joinedInto.delete(p.unitId);
    changed = true;
  }
  // a join the merge could not take (another paragraph type): the joined
  // paragraph's words after this frame go on in the paragraph that took it
  const tails = new Map<string, string[]>();
  for (const p of frame) {
    const into = joinedInto.get(p.unitId);
    if (!into) continue;
    const u = out.find(x => x.id === p.unitId);
    if (!u) continue;
    const rest = words(u.rawText).slice(Math.max(0, p.end));
    if (rest.length) tails.set(into, [...(tails.get(into) ?? []), ...rest]);
  }
  let lastUnitId: string | undefined;
  for (const p of frame) {
    const target = out.find(u => u.id === p.unitId);
    if (!target) continue;
    const orig = words(target.rawText);
    const start = Math.max(0, Math.min(orig.length, p.start));
    const end = Math.max(start, Math.min(orig.length, p.end));
    const before = orig.slice(0, start);
    const after = orig.slice(end);
    const newParts = (groups.get(p.unitId) ?? []).map(words);
    const tail = tails.get(p.unitId) ?? [];
    if (tail.length && newParts.length) newParts[newParts.length - 1] = [...newParts[newParts.length - 1], ...tail];
    if (joinedInto.has(p.unitId)) {
      // joined whole into the paragraph before: what stood before this frame
      // (nothing, unless it began on an earlier page) is all that is left
      changed = true;
      if (before.length === 0) {
        out = out.filter(u => u.id !== p.unitId).map((x, i) => (x.order === i ? x : { ...x, order: i }));
        outLinks = outLinks.filter(l => l.sourceUnitId !== p.unitId && l.commentaryUnitId !== p.unitId);
      } else {
        const r = ProjectPersistenceEngine.updateContentUnitText(out, outLinks, p.unitId, before.join(' '));
        out = r.units;
        outLinks = r.links;
      }
      continue;
    }
    const same = newParts.length === 1 && newParts[0].join(' ') === orig.slice(start, end).join(' ');
    if (same) {
      lastUnitId = p.unitId;
      continue;
    }
    changed = true;
    if (newParts.length === 0) {
      // joined into the paragraph before, or deleted: its words on this page go
      const rest = [...before, ...after];
      if (rest.length === 0) {
        out = out.filter(u => u.id !== p.unitId).map((x, i) => (x.order === i ? x : { ...x, order: i }));
        outLinks = outLinks.filter(l => l.sourceUnitId !== p.unitId && l.commentaryUnitId !== p.unitId);
      } else {
        const r = ProjectPersistenceEngine.updateContentUnitText(out, outLinks, p.unitId, rest.join(' '));
        out = r.units;
        outLinks = r.links;
      }
      continue;
    }
    newParts[0] = [...before, ...newParts[0]];
    newParts[newParts.length - 1] = [...newParts[newParts.length - 1], ...after];
    const r = ProjectPersistenceEngine.updateContentUnitText(out, outLinks, p.unitId, newParts.flat().join(' '));
    out = r.units;
    outLinks = r.links;
    let cur = p.unitId;
    for (let i = 0; i < newParts.length - 1; i++) {
      const s = ProjectPersistenceEngine.splitContentUnit(out, cur, newParts[i].length);
      if (!s.newUnitId) break;
      out = s.units;
      cur = s.newUnitId;
    }
    lastUnitId = cur;
  }
  return { units: out, links: outLinks, changed, lastUnitId };
}
