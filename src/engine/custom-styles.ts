/**
 * v0.10.94 — the user's notes on 0.10.92, item 6:
 *
 *   "There must be a way to create new paragraph and character styles: in
 *    this text there were no styles in Word, the user formatted it by hand,
 *    so the program did not recognise it. 1. Add a way to create a new
 *    style. 2. When the program sees text in the Word file formatted
 *    differently, it asks the user whether to create a new style for all the
 *    paragraphs / characters formatted that way."
 *
 * A custom style is stored on the book (`designSettings.customStyles`). The
 * paragraphs that carry it get a local override made from it (tagged with
 * the style's id), so the page engines need nothing new; changing the style
 * rewrites every one of its overrides.
 *
 * `detectManualFormatting` finds the paragraphs of an imported Word file
 * that were formatted by hand (all of the paragraph bold, a size of its own,
 * italic, a font of its own) while their Word style is the plain one, and
 * groups them by look: each group is one question to the user.
 */
import type { ContentRole, ContentUnit, TextRun } from '../types/typesetter';
import type {
  CharacterStyleSettings,
  CustomStyleDefinition,
  LocalFormattingOverride,
  ParagraphStyleSettings,
  ProfessionalDesignSettings,
} from '../types/design-settings';

const overrideId = (styleId: string, unitId: string) => `cs:${styleId}:${unitId}`;

export function customStylesOf(ds: ProfessionalDesignSettings | undefined): CustomStyleDefinition[] {
  return ds?.customStyles ?? [];
}

/** the custom style a paragraph carries, if any */
export function customStyleOfUnit(ds: ProfessionalDesignSettings | undefined, unitId: string): CustomStyleDefinition | undefined {
  const o = (ds?.localOverrides ?? []).find(x => x.unitId === unitId && x.customStyleId && !x.wordRange);
  return o ? customStylesOf(ds).find(s => s.id === o.customStyleId) : undefined;
}

export function unitsWithCustomStyle(ds: ProfessionalDesignSettings | undefined, styleId: string): string[] {
  return [...new Set((ds?.localOverrides ?? []).filter(x => x.customStyleId === styleId).map(x => x.unitId))];
}

function overrideFor(style: CustomStyleDefinition, unitId: string): LocalFormattingOverride {
  const character: Partial<CharacterStyleSettings> = { ...style.character };
  if (character.isBold !== undefined && character.fontWeight === undefined) character.fontWeight = character.isBold ? 700 : 400;
  if (character.isItalic !== undefined && character.fontStyle === undefined) character.fontStyle = character.isItalic ? 'italic' : 'normal';
  return {
    id: overrideId(style.id, unitId),
    unitId,
    characterOverrides: character,
    paragraphOverrides: style.kind === 'paragraph' ? { ...style.paragraph } : undefined,
    customStyleId: style.id,
    createdAt: Date.now(),
    sourceActor: 'user',
  };
}

function newId(ds: ProfessionalDesignSettings): string {
  const taken = new Set(customStylesOf(ds).map(s => s.id));
  let n = taken.size + 1;
  while (taken.has(`style${n}`)) n++;
  return `style${n}`;
}

/** a new style (no paragraph carries it yet) */
export function createCustomStyle(
  ds: ProfessionalDesignSettings,
  def: Omit<CustomStyleDefinition, 'id'> & { id?: string },
): { settings: ProfessionalDesignSettings; style: CustomStyleDefinition } {
  const name = def.name.trim() || 'סגנון חדש';
  const style: CustomStyleDefinition = { ...def, id: def.id ?? newId(ds), name, character: { ...def.character }, paragraph: { ...def.paragraph } };
  return { settings: { ...ds, customStyles: [...customStylesOf(ds).filter(s => s.id !== style.id), style] }, style };
}

/** the style goes on these paragraphs (another custom style they had comes off) */
export function assignCustomStyle(ds: ProfessionalDesignSettings, styleId: string, unitIds: string[]): ProfessionalDesignSettings {
  const style = customStylesOf(ds).find(s => s.id === styleId);
  if (!style) return ds;
  const ids = new Set(unitIds);
  const kept = (ds.localOverrides ?? []).filter(o => !(ids.has(o.unitId) && o.customStyleId && !o.wordRange));
  return { ...ds, localOverrides: [...kept, ...unitIds.map(u => overrideFor(style, u))] };
}

/** the paragraphs go back to their book style */
export function clearCustomStyle(ds: ProfessionalDesignSettings, unitIds: string[]): ProfessionalDesignSettings {
  const ids = new Set(unitIds);
  return { ...ds, localOverrides: (ds.localOverrides ?? []).filter(o => !(ids.has(o.unitId) && o.customStyleId)) };
}

/** a change to the style reaches every paragraph that carries it */
export function updateCustomStyle(
  ds: ProfessionalDesignSettings,
  styleId: string,
  patch: Partial<Pick<CustomStyleDefinition, 'name' | 'character' | 'paragraph' | 'basedOn'>>,
): ProfessionalDesignSettings {
  const old = customStylesOf(ds).find(s => s.id === styleId);
  if (!old) return ds;
  const style: CustomStyleDefinition = {
    ...old,
    ...patch,
    character: patch.character ? { ...old.character, ...patch.character } : old.character,
    paragraph: patch.paragraph ? { ...old.paragraph, ...patch.paragraph } : old.paragraph,
  };
  const users = unitsWithCustomStyle(ds, styleId);
  const kept = (ds.localOverrides ?? []).filter(o => o.customStyleId !== styleId);
  return {
    ...ds,
    customStyles: customStylesOf(ds).map(s => (s.id === styleId ? style : s)),
    localOverrides: [...kept, ...users.map(u => overrideFor(style, u))],
  };
}

export function deleteCustomStyle(ds: ProfessionalDesignSettings, styleId: string): ProfessionalDesignSettings {
  return {
    ...ds,
    customStyles: customStylesOf(ds).filter(s => s.id !== styleId),
    localOverrides: (ds.localOverrides ?? []).filter(o => o.customStyleId !== styleId),
  };
}

// ───────────────────────────── text formatted by hand in Word

export interface ManualFormattingGroup {
  key: string;
  /** what the paragraphs look like, in words ("bold, 16pt") */
  labelHe: string;
  labelEn: string;
  unitIds: string[];
  sample: string;
  character: Partial<CharacterStyleSettings>;
  paragraph: Partial<ParagraphStyleSettings>;
  /** the paragraphs look like titles (short, bold or larger): offered as headings */
  looksLikeHeading: boolean;
  role: ContentRole;
}

const PLAIN_STYLE = /^(normal|רגיל|default|body ?text|גוף טקסט|standard|plain text|)$/i;
const BODY_ROLES = new Set<ContentRole>(['main_source', 'primary_comment', 'secondary_comment', 'tertiary_comment', 'heading', 'subheading', 'chapter']);

interface Look { bold: boolean; italic: boolean; size?: number; font?: string; align?: string }

function paragraphLook(u: ContentUnit): Look | null {
  const runs = (u.textRuns ?? []).filter((r: TextRun) => r.text.trim() && r.footnoteMarker === undefined);
  const wd = u.wordDirect;
  if (!runs.length && !wd) return null;
  const all = <T,>(f: (r: TextRun) => T) => { const v = new Set(runs.map(f)); return v.size === 1 ? [...v][0] : undefined; };
  return {
    bold: (runs.length > 0 && runs.every(r => r.isBold)) || !!wd?.bold,
    italic: runs.length > 0 && runs.every(r => r.isItalic),
    size: all(r => r.fontSizePt) ?? wd?.sizePt,
    font: all(r => r.fontFamily) ?? wd?.font,
    align: wd?.align === 'both' || wd?.align === 'distribute' ? 'justify' : wd?.align,
  };
}

const mostCommon = <T,>(pairs: Array<[T | undefined, number]>): T | undefined => {
  const m = new Map<T, number>();
  for (const [k, w] of pairs) if (k !== undefined) m.set(k, (m.get(k) ?? 0) + w);
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/**
 * Paragraphs whose Word style is the plain one but whose whole text was
 * formatted by hand in a way that stands out from the book's body text
 * (bold, italic, a size, a font or an alignment of its own). Short
 * paragraphs (titles) and long ones are separate groups.
 * `minCount`: a look shared by fewer paragraphs is not asked about.
 */
export function detectManualFormatting(units: ContentUnit[], minCount = 2): ManualFormattingGroup[] {
  const cand = units.filter(u => BODY_ROLES.has(u.role) && PLAIN_STYLE.test((u.styleName ?? '').trim()) && ((u.textRuns?.length ?? 0) > 0 || u.wordDirect));
  if (cand.length < 3) return [];
  const looks = new Map<string, Look | null>(cand.map(u => [u.id, paragraphLook(u)]));
  const w = (u: ContentUnit) => u.rawText.length || 1;
  // the body text: what most of the book's letters are set in
  const bodySize = mostCommon(cand.map(u => [looks.get(u.id)?.size, w(u)]));
  const bodyFont = mostCommon(cand.map(u => [looks.get(u.id)?.font, w(u)]));
  const bodyAlign = mostCommon(cand.map(u => [looks.get(u.id)?.align ?? 'justify', w(u)])) ?? 'justify';

  const groups = new Map<string, ManualFormattingGroup>();
  for (const u of cand) {
    const lk = looks.get(u.id);
    if (!lk) continue;
    const ownSize = !!lk.size && !!bodySize && Math.abs(lk.size - bodySize) >= 1;
    const ownFont = !!lk.font && !!bodyFont && lk.font !== bodyFont;
    const ownAlign = !!lk.align && lk.align !== bodyAlign && (lk.align === 'center' || lk.align === 'left' || lk.align === 'right');
    if (!lk.bold && !lk.italic && !ownSize && !ownFont && !ownAlign) continue;
    const words = u.rawText.trim().split(/\s+/).filter(Boolean).length;
    const short = words <= 12;
    const key = `${lk.bold ? 'b' : ''}${lk.italic ? 'i' : ''}|${ownSize ? lk.size : ''}|${ownFont ? lk.font : ''}|${ownAlign ? lk.align : ''}|${short ? 's' : 'l'}`;
    let g = groups.get(key);
    if (!g) {
      const he: string[] = [];
      const en: string[] = [];
      if (lk.bold) { he.push('מודגש'); en.push('bold'); }
      if (lk.italic) { he.push('נטוי'); en.push('italic'); }
      if (ownSize) { he.push(`${lk.size}pt`); en.push(`${lk.size}pt`); }
      if (ownFont) { he.push(`גופן ${lk.font}`); en.push(`font ${lk.font}`); }
      if (ownAlign) { he.push(lk.align === 'center' ? 'ממורכז' : 'מיושר לצד'); en.push(lk.align === 'center' ? 'centred' : 'aligned to a side'); }
      he.push(short ? 'שורה קצרה' : 'פסקאות');
      en.push(short ? 'short lines' : 'paragraphs');
      const character: Partial<CharacterStyleSettings> = {};
      if (lk.bold) character.isBold = true;
      if (lk.italic) character.isItalic = true;
      if (ownSize && bodySize) character.fontSizePt = lk.size;
      // (a Word font the computer may not have is not copied: the style
      // keeps the book's font, the look is named in the label)
      const paragraph: Partial<ParagraphStyleSettings> = {};
      if (ownAlign) paragraph.alignment = lk.align as ParagraphStyleSettings['alignment'];
      g = { key, labelHe: he.join(', '), labelEn: en.join(', '), unitIds: [], sample: u.rawText.slice(0, 80), character, paragraph, looksLikeHeading: false, role: u.role };
      groups.set(key, g);
    }
    g.unitIds.push(u.id);
  }
  const out: ManualFormattingGroup[] = [];
  for (const g of groups.values()) {
    if (g.unitIds.length < minCount) continue;
    g.looksLikeHeading = g.key.endsWith('|s') && (!!g.character.isBold || !!g.character.fontSizePt || g.paragraph.alignment === 'center' || /\|[^|]+\|[^|]*\|s$/.test(g.key));
    out.push(g);
  }
  return out.sort((a, b) => b.unitIds.length - a.unitIds.length);
}

/**
 * The user said yes to a group: a new style for all its paragraphs. With
 * `asHeading`, the paragraphs also become headings (the program did not
 * recognise them because Word had no heading style on them).
 */
export function acceptManualFormatting(
  ds: ProfessionalDesignSettings,
  units: ContentUnit[],
  group: ManualFormattingGroup,
  name: string,
  asHeading: boolean,
): { settings: ProfessionalDesignSettings; units: ContentUnit[]; style: CustomStyleDefinition } {
  const basedOn: ContentRole = asHeading ? 'heading' : group.role;
  const { settings, style } = createCustomStyle(ds, { name, kind: 'paragraph', basedOn, character: group.character, paragraph: group.paragraph });
  const ids = new Set(group.unitIds);
  const nextUnits = asHeading
    ? units.map(u => (ids.has(u.id) && u.role !== 'heading' && u.role !== 'chapter' ? { ...u, role: 'heading' as ContentRole, hierarchyLevel: Math.max(1, Math.min(u.hierarchyLevel ?? 2, 3)) } : u))
    : units;
  return { settings: assignCustomStyle(settings, style.id, group.unitIds), units: nextUnits, style };
}
