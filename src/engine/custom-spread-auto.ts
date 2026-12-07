/**
 * v0.10.44 — Auto layout for the custom spread studio.
 *
 * The studio's boxes say WHAT the book holds and roughly WHERE (a main text,
 * commentaries beside it or under it, footnotes). With auto layout on, the
 * book is not set by those exact rectangles: the arrangement is read from
 * them and the book goes to the trained page engine for that arrangement,
 * with all of its Hebrew typesetting rules —
 *
 *  - commentaries BESIDE the main text → Rav-Text (the Vilna page: the
 *    commentaries wrap the source, the knee, measured page planning, the
 *    columns balanced so every page is full, dibbur-hamatchil anchoring of
 *    each comment to its source on the same page);
 *  - a Chumash with commentaries → Mikraot Gedolot;
 *  - commentaries UNDER the main text → source on top, commentary below;
 *  - the main text alone → the book is classified (chassidic drush, halacha,
 *    responsa, siddur, Yiddish …) and gets that type's trained design.
 *
 * Each box's .docx keeps its stream: the main box's paragraphs become the
 * source, the first commentary box Rashi-tier, the second Tosafot-tier, any
 * further one a third commentary. Commentaries are linked to the source by
 * the same linkers the Word import uses (daf headings, Chumash pasuk
 * alignment, dibbur hamatchil).
 */
import type { CustomLayoutBox, ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';
import type { BookLayoutType, ContentRole, ContentUnit, RavTextLink } from '../types/typesetter';
import { isMainTextBox } from './custom-layout-engine';
import { type CustomSpreadLayout, sampleStreamUnits, spreadUnits, streamsInBookOrder } from './custom-spread';
import { applyRecipeToSettingsById, classifyForImport, type AutoLayoutImportInfo } from './auto-layout';
import { linkByDafHeadings, linkChumashCommentaries, looksLikeChumash } from './chumash-linker';
import { anchorLinksToRavTextLinks, linkCommentariesToSource, mergeLinkSets } from './commentary-linker';
import { DocxImporter } from './docx-importer';

export type SpreadArrangement = 'beside' | 'below' | 'main_only';

export interface AutoLayoutPlan {
  arrangement: SpreadArrangement;
  baseLayout: BookLayoutType;
  /** A trained recipe, when one fits (Talmud, Mikraot Gedolot, the classifier's pick). */
  recipeId?: string;
  units: ContentUnit[];
  links: RavTextLink[];
  /** The import classification (title page, the "laid out as" line). */
  info?: AutoLayoutImportInfo;
  labelHe: string;
  labelEn: string;
}

const COMMENT_ROLES: ContentRole[] = ['primary_comment', 'secondary_comment', 'tertiary_comment'];
const isComment = (r: ContentRole) => (COMMENT_ROLES as string[]).includes(r);

type R = { x: number; y: number; w: number; h: number };
const rectOf = (b: CustomLayoutBox): R => ({ x: b.xPct, y: b.yPct, w: b.widthPct, h: b.heightPct });

/**
 * Where the commentary boxes sit relative to the main box on the right page:
 * mostly beside it (they share its height) or mostly under it.
 */
export function detectArrangement(boxes: CustomLayoutBox[], streamsWithText: Set<string>): SpreadArrangement {
  const flows = boxes.filter(b => b.role !== 'header' && b.role !== 'footnote' && b.streamId && streamsWithText.has(b.streamId));
  const mains = flows.filter(isMainTextBox);
  const comments = flows.filter(b => !isMainTextBox(b));
  if (!mains.length || !comments.length) return 'main_only';
  const m = mains.map(rectOf).reduce((a, r) => ({
    x: Math.min(a.x, r.x),
    y: Math.min(a.y, r.y),
    w: Math.max(a.x + a.w, r.x + r.w) - Math.min(a.x, r.x),
    h: Math.max(a.y + a.h, r.y + r.h) - Math.min(a.y, r.y),
  }));
  let beside = 0;
  let below = 0;
  for (const c of comments.map(rectOf)) {
    const vOverlap = Math.max(0, Math.min(m.y + m.h, c.y + c.h) - Math.max(m.y, c.y));
    const hOverlap = Math.max(0, Math.min(m.x + m.w, c.x + c.w) - Math.max(m.x, c.x));
    if (c.y >= m.y + m.h - 2 || (hOverlap > c.w * 0.5 && vOverlap < c.h * 0.5)) below += c.w * c.h;
    else beside += c.w * c.h;
  }
  return beside >= below ? 'beside' : 'below';
}

/**
 * The streams' units with the roles the trained engines read: the main
 * stream's paragraphs are the source (`main_source`), commentary streams
 * take Rashi / Tosafot / third-commentary tiers in the order of their boxes.
 */
export function assignTrainedRoles(spread: CustomSpreadLayout, units: ContentUnit[], arrangement: SpreadArrangement): ContentUnit[] {
  const boxes = [...spread.rightPageBoxes, ...spread.leftPageBoxes];
  const mainStreams = new Set(boxes.filter(isMainTextBox).map(b => b.streamId).filter(Boolean) as string[]);
  // commentary streams in reading order of the right page: right to left
  const commentOrder = [...new Set(
    spread.rightPageBoxes
      .filter(b => !isMainTextBox(b) && b.role !== 'footnote' && b.role !== 'header' && b.streamId)
      .sort((a, b) => (a.tier === 'tosafot' ? 1 : 0) - (b.tier === 'tosafot' ? 1 : 0) || (b.xPct + b.widthPct) - (a.xPct + a.widthPct))
      .map(b => b.streamId!)
  )];
  const present = new Set(units.map(u => u.customStreamId).filter(Boolean) as string[]);
  const ordered = commentOrder.filter(id => present.has(id));
  const tierOf = new Map(ordered.map((id, i) => [id, COMMENT_ROLES[Math.min(i, 2)]]));
  return units.map(u => {
    const sid = u.customStreamId;
    if (!sid || u.role === 'footnote') return u;
    if (mainStreams.has(sid)) {
      if (arrangement !== 'main_only' && u.role === 'regular_paragraph') return { ...u, role: 'main_source' as ContentRole };
      return u;
    }
    const tier = tierOf.get(sid);
    if (tier && (isComment(u.role) || u.role === 'regular_paragraph' || u.role === 'dibbur_hamatchil')) {
      return { ...u, role: tier, textRuns: u.textRuns?.length ? u.textRuns : DocxImporter.buildRunsFromRawText(u.rawText, tier, u.dibburHamatchil) };
    }
    return u;
  });
}

/** Links every commentary unit to its place in the source (the Word import's linkers). */
export function linkStudioUnits(units: ContentUnit[], title = ''): RavTextLink[] {
  const commentaries = units.filter(u => isComment(u.role));
  if (!commentaries.length) return [];
  try {
    const byDaf = linkByDafHeadings(units);
    if (byDaf) return byDaf.links;
    if (looksLikeChumash(units, title)) return linkChumashCommentaries(units).links;
    const sources = units.filter(u => u.role === 'main_source' || u.role === 'chapter');
    if (!sources.length) return [];
    let links = DocxImporter.autoLinkCommentariesToSource(sources, commentaries);
    try {
      const anchorLinks = linkCommentariesToSource(sources, commentaries);
      links = mergeLinkSets(anchorLinksToRavTextLinks(anchorLinks, units, sources[0]), links);
      const byCommentary = new Map(anchorLinks.map(a => [a.commentaryUnitId, a]));
      for (const u of units) {
        const a = byCommentary.get(u.id);
        if (a && a.targetMainNodeId) u.anchorLink = a;
      }
    } catch {
      // the newer linker never breaks the book: the older links stand
    }
    return links;
  } catch {
    return [];
  }
}

/**
 * The trained setup for the spread: arrangement → engine (+ recipe), the
 * units with their roles, and the commentary links.
 * `sample` = the studio preview (each file's opening, sample text in empty boxes).
 */
export function autoLayoutPlan(spread: CustomSpreadLayout, opts: { sample?: boolean; title?: string } = {}): AutoLayoutPlan {
  const withFiles = new Set(spread.boxStreams.filter(s => s.docxFile && s.parsedContent.length).map(s => s.id));
  const hasFiles = withFiles.size > 0;
  // without any file, the boxes' sample text shows the arrangement
  const textStreams = hasFiles ? withFiles : new Set(streamsInBookOrder(spread).map(s => s.id));
  const raw = opts.sample || !hasFiles ? sampleStreamUnits(spread) : spreadUnits(spread);
  const units0 = raw.filter(u => !u.customStreamId || textStreams.has(u.customStreamId) || u.role === 'footnote');
  const arrangement = detectArrangement(spread.rightPageBoxes, textStreams);
  const units = assignTrainedRoles(spread, units0, arrangement);
  const title = opts.title ?? '';
  const links = arrangement === 'main_only' ? [] : linkStudioUnits(units, title);
  const info = classifyForImport(units, links, { fileName: title, hasFootnotes: units.some(u => u.role === 'footnote') });

  if (arrangement === 'main_only') {
    const d = info.decision;
    return {
      arrangement, baseLayout: d.layoutType, recipeId: d.recipeId, units, links, info,
      labelHe: `טקסט ראשי בלבד — ${d.lineHe}`,
      labelEn: `Main text only — ${d.lineEn}`,
    };
  }
  if (arrangement === 'below') {
    return {
      arrangement, baseLayout: 'source_top_commentary_bottom', units, links, info,
      labelHe: 'מקור למעלה ופירוש למטה — הכללים המאומנים, עמודים מלאים',
      labelEn: 'Source on top, commentary below — trained rules, full pages',
    };
  }
  if (looksLikeChumash(units, title)) {
    return {
      arrangement, baseLayout: 'mikraot_gedolot', recipeId: 'mikraot-gedolot', units, links, info,
      labelHe: 'מקראות גדולות — פסוק ומפרשים מסביב, עמודים מלאים',
      labelEn: 'Mikraot Gedolot — pasuk with commentaries around it, full pages',
    };
  }
  const talmud = !!linkByDafHeadings(units) || info.decision.recipeId === 'talmud-bavli' || info.decision.recipeId === 'vilna-shas';
  return {
    arrangement, baseLayout: 'rav_text', ...(talmud ? { recipeId: 'talmud-bavli' } : {}), units, links, info,
    labelHe: 'רב-טקסט (צורת הדף) — המפרשים עוטפים את המקור, ברך, עמודים מלאים',
    labelEn: 'Rav-Text (the Vilna page) — commentaries wrap the source, the knee, full pages',
  };
}

/** The trained design for a plan (the studio preview lays the sample out with it). */
export function autoPlanSettings(plan: AutoLayoutPlan): ProfessionalDesignSettings {
  const base = DesignSettingsEngine.createDefaultSettings({ layoutType: plan.baseLayout });
  return plan.recipeId ? applyRecipeToSettingsById(plan.recipeId, base) : base;
}
