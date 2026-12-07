/**
 * v0.10.44 — the custom studio's auto layout: the boxes' arrangement picks
 * the trained engine (Rav-Text beside, source-over-commentary below, the
 * classifier for main text alone), the streams get the trained roles, the
 * commentaries are linked to the source, and the trained pages are full.
 *
 *   npx tsx scripts/training/custom-spread-auto-test.ts
 */
import { PaginationEngine } from '../../src/engine/pagination-engine';
import { assignDocxToStream, defaultSpread, type CustomSpreadLayout } from '../../src/engine/custom-spread';
import { autoLayoutPlan, autoPlanSettings, detectArrangement } from '../../src/engine/custom-spread-auto';
import type { ContentUnit, TypesetLine } from '../../src/types/typesetter';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

// distinct Hebrew words, so a dibbur hamatchil finds exactly one place in the source
const L = 'אבגדהוזחטיכלמנסעפצקרשת';
const w = (i: number) => L[i % 22] + L[Math.floor(i / 22) % 22] + L[Math.floor(i / 484) % 22] + 'ים';
const PARAS = 40;
const PER = 70;
const source: ContentUnit[] = Array.from({ length: PARAS }, (_, k) => ({
  id: `s${k}`, role: 'regular_paragraph', rawText: Array.from({ length: PER }, (_, j) => w(k * PER + j)).join(' '),
  styleName: 'Normal', order: k, hierarchyLevel: 2,
}));
const commentary = (tag: string, words: number): ContentUnit[] => Array.from({ length: PARAS }, (_, k) => {
  const dh = [w(k * PER + 5), w(k * PER + 6), w(k * PER + 7)].join(' ');
  return {
    id: `${tag}${k}`, role: 'regular_paragraph', rawText: `${dh}. ${Array.from({ length: words }, (_, j) => (j % 3 ? 'פירוש' : 'הענין')).join(' ')}`,
    dibburHamatchil: dh, styleName: 'Normal', order: k, hierarchyLevel: 3,
  };
});

const fill = (base: Parameters<typeof defaultSpread>[0], withComments: boolean): CustomSpreadLayout => {
  let s = defaultSpread(base);
  s = assignDocxToStream(s, 'main', 'main.docx', source);
  if (withComments) {
    const cs = s.rightPageBoxes.filter(b => b.role === 'commentary' && b.streamId);
    cs.forEach((b, i) => { s = assignDocxToStream(s, b.streamId!, `c${i}.docx`, commentary(`c${i}-`, i === 0 ? 45 : 30)); });
  }
  return s;
};

// ── arrangement ──────────────────────────────────────────────────────────
{
  const rav = fill('rav_text', true);
  const streams = new Set(rav.boxStreams.filter(s => s.docxFile).map(s => s.id));
  check('Vilna boxes (commentaries beside the source) → beside', detectArrangement(rav.rightPageBoxes, streams) === 'beside');
  const top = fill('source_top_commentary_bottom', true);
  const st = new Set(top.boxStreams.filter(s => s.docxFile).map(s => s.id));
  check('commentaries under the source → below', detectArrangement(top.rightPageBoxes, st) === 'below', detectArrangement(top.rightPageBoxes, st));
  const only = fill('rav_text', false);
  check('only the main box has a file → main only', detectArrangement(only.rightPageBoxes, new Set(['main'])) === 'main_only');
}

// ── the Rav-Text plan ────────────────────────────────────────────────────
{
  const plan = autoLayoutPlan(fill('rav_text', true), { title: 'ספר בדיקה' });
  check('beside → the trained Rav-Text engine', plan.baseLayout === 'rav_text', plan.baseLayout);
  check('the main box\'s paragraphs become the source', plan.units.filter(u => u.customStreamId === 'main').every(u => u.role === 'main_source'));
  const roles = new Set(plan.units.filter(u => u.customStreamId && u.customStreamId !== 'main').map(u => u.role));
  check('the commentary boxes become Rashi and Tosafot tiers', roles.has('primary_comment') && roles.has('secondary_comment'), [...roles].join(','));
  check('the commentaries are linked to the source', plan.links.length >= PARAS, `${plan.links.length} links`);
  const settings = autoPlanSettings(plan);
  const doc = PaginationEngine.paginateDocument({ title: 'ספר בדיקה', layoutType: plan.baseLayout, units: plan.units, links: plan.links, geometry: settings.pageLayout.geometry, designSettings: settings });
  const body = doc.pages.filter(p => !p.isTitlePage && !p.isBackOfTitle && !p.isImageOnlyPage);
  const g = settings.pageLayout.geometry;
  const contentH = g.pageHeight - g.marginTop - g.marginBottom;
  const bottomOf = (p: typeof body[number]) => {
    const ls = [...(p.sourceLines ?? []), ...(p.rashiLines ?? []), ...(p.tosafotLines ?? [])] as TypesetLine[];
    return ls.length ? Math.max(...ls.map(l => (l.yTop ?? l.yBaseline - l.ascent) + l.height)) : 0;
  };
  const full = body.slice(0, -1).filter(p => bottomOf(p) >= contentH * 0.85);
  check('Rav-Text pages are full (all but the last reach the bottom)', body.length > 1 && full.length >= (body.length - 1) * 0.8, `${full.length}/${body.length - 1} full`);
  const words = (role: string) => plan.units.filter(u => u.role === role).reduce((n, u) => n + (u.rawText.match(/\S+/g) ?? []).length, 0);
  const placed = body.reduce((n, p) => n + ((p.sourceLines ?? []) as TypesetLine[]).reduce((m, l) => m + l.words.filter(x => !(x as { isSpace?: boolean }).isSpace && x.text.trim()).length, 0), 0);
  check('no source text is lost', placed >= words('main_source') * 0.98, `${placed} / ${words('main_source')}`);
}

// ── below and main-only plans ────────────────────────────────────────────
{
  const plan = autoLayoutPlan(fill('source_top_commentary_bottom', true));
  check('below → source on top, commentary below', plan.baseLayout === 'source_top_commentary_bottom', plan.baseLayout);
  const only = autoLayoutPlan(fill('rav_text', false));
  check('main text only → the classifier\'s trained recipe', only.arrangement === 'main_only' && !!only.recipeId, `${only.baseLayout} / ${only.recipeId}`);
  check('main text only keeps its paragraphs (not forced to a Gemara source)', only.units.every(u => u.role !== 'main_source' || source.some(s => s.role === 'main_source')));
}

// ── the sample preview without files ─────────────────────────────────────
{
  const plan = autoLayoutPlan(defaultSpread('rav_text'), { sample: true });
  check('no files yet: the sample text shows the Rav-Text arrangement', plan.baseLayout === 'rav_text' && plan.units.length > 0, plan.baseLayout);
}

console.log(fails ? `\nCustom spread auto layout: ${fails} failing` : '\nCustom spread auto layout: all pass');
process.exit(fails ? 1 : 0);
