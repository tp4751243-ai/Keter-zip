import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DocxImporter } from './docx-importer';
import { PaginationEngine } from './pagination-engine';
import { HISTORICAL_LAYOUTS } from './historical-layouts';
import { applyRecipeToSettingsById } from './auto-layout';
import { DesignSettingsEngine } from './design-settings-engine';
import { SpatialExclusionEngine } from './spatial-exclusion';
import { wholeBookBalancingPass } from './book-balancing';
import { applyBreakInstructions, createBreakInstruction } from './break-instructions';
import type { BookLayoutType, BookTypesetDocument, ContentUnit, TypesetLine } from '../types/typesetter';

interface PageViolation {
  pageNumber: number;
  kind: string;
  detail: string;
}

const STREAM_KEYS = [
  'sourceLines',
  'rashiLines',
  'tosafotLines',
  'column2Lines',
  'footnoteLines',
  'sideNoteLines',
  'marginLines',
  'tertiaryLines',
] as const;

function auditBook(doc: BookTypesetDocument, label: string): PageViolation[] {
  const violations: PageViolation[] = [];
  for (const page of doc.pages) {
    if (page.isTitlePage || page.isBackOfTitle) continue;
    const cw = page.geometry.pageWidth - page.geometry.marginInside - page.geometry.marginOutside;
    const ch = page.geometry.pageHeight - page.geometry.marginTop - page.geometry.marginBottom;

    for (const key of STREAM_KEYS) {
      const lines = (page[key] ?? []) as TypesetLine[];
      if (lines.length === 0) continue;
      const seen = new Set<number>();
      for (const l of lines) {
        if (typeof l.lineIndex !== 'number') {
          violations.push({
            pageNumber: page.pageNumber,
            kind: 'missing_line_index',
            detail: `${label} p${page.pageNumber} ${key}: missing numeric lineIndex`,
          });
        } else if (seen.has(l.lineIndex)) {
          violations.push({
            pageNumber: page.pageNumber,
            kind: 'duplicate_line_index',
            detail: `${label} p${page.pageNumber} ${key}: duplicate lineIndex ${l.lineIndex}`,
          });
          break;
        } else {
          seen.add(l.lineIndex);
        }

        const yTop = l.yTop ?? l.yBaseline - l.ascent;
        const yBot = l.yBottom ?? l.yBaseline + l.descent;
        if (yTop < -0.5) {
          violations.push({
            pageNumber: page.pageNumber,
            kind: 'negative_y_top',
            detail: `${label} p${page.pageNumber} ${key} line ${l.lineIndex} yTop=${yTop.toFixed(2)} < 0`,
          });
        }
        if (yBot > ch + 0.5) {
          violations.push({
            pageNumber: page.pageNumber,
            kind: 'overflow_bottom',
            detail: `${label} p${page.pageNumber} ${key} line ${l.lineIndex} yBottom=${yBot.toFixed(2)} > contentHeight=${ch.toFixed(2)}`,
          });
        }
      }
    }

    const collisions = SpatialExclusionEngine.auditPageCollisions(
      page.sourceLines ?? [],
      page.rashiLines ?? [],
      page.tosafotLines ?? [],
      page.footnoteLines ?? [],
      page.column2Lines ?? [],
      cw
    );
    if (collisions.length > 0) {
      violations.push({
        pageNumber: page.pageNumber,
        kind: 'spatial_collision',
        detail: `${label} p${page.pageNumber}: ${collisions.length} collision(s), first=${collisions[0].regionA.id} vs ${collisions[0].regionB.id} (${collisions[0].overlapAreaPt2.toFixed(1)}pt²)`,
      });
    }

    for (const key of STREAM_KEYS) {
      const lines = (page[key] ?? []) as TypesetLine[];
      for (let i = 0; i < lines.length; i++) {
        const a = lines[i];
        const ax0 = a.xLeft ?? a.xStart ?? 0;
        const ax1 = a.xRight ?? (ax0 + Math.max(20, a.targetWidth || cw));
        const ay0 = a.yTop ?? a.yBaseline - a.ascent;
        const ay1 = a.yBottom ?? a.yBaseline + a.descent;
        for (let j = i + 1; j < lines.length; j++) {
          const b = lines[j];
          const bx0 = b.xLeft ?? b.xStart ?? 0;
          const bx1 = b.xRight ?? (bx0 + Math.max(20, b.targetWidth || cw));
          const by0 = b.yTop ?? b.yBaseline - b.ascent;
          const by1 = b.yBottom ?? b.yBaseline + b.descent;
          const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0);
          const oy = Math.min(ay1, by1) - Math.max(ay0, by0);
          if (ox > 1.0 && oy > 1.0) {
            violations.push({
              pageNumber: page.pageNumber,
              kind: 'same_stream_overlap',
              detail: `${label} p${page.pageNumber} ${key}: lines ${i} & ${j} overlap (${ox.toFixed(1)}x${oy.toFixed(1)}pt)`,
            });
            break;
          }
        }
      }
    }

    const vh = page.vilnaHeader;
    if (vh && vh.items.length >= 2) {
      for (let i = 0; i < vh.items.length; i++) {
        for (let j = i + 1; j < vh.items.length; j++) {
          const a = vh.items[i];
          const b = vh.items[j];
          const ox = Math.min(a.xRight, b.xRight) - Math.max(a.xLeft, b.xLeft);
          if (Math.abs(a.yBaseline - b.yBaseline) < a.fontSizePt && ox > 0.5) {
            violations.push({
              pageNumber: page.pageNumber,
              kind: 'header_overlap',
              detail: `${label} p${page.pageNumber}: header '${a.kind}' [${a.xLeft.toFixed(1)}..${a.xRight.toFixed(1)}] overlaps '${b.kind}' [${b.xLeft.toFixed(1)}..${b.xRight.toFixed(1)}]`,
            });
          }
        }
      }
    }
  }
  return violations;
}

function multiplyUnits(units: ContentUnit[], copies: number): ContentUnit[] {
  const out: ContentUnit[] = [];
  for (let c = 0; c < copies; c++) {
    for (const u of units) {
      out.push({
        ...u,
        id: c === 0 ? u.id : `${u.id}__c${c}`,
        order: u.order + c * 10000,
      });
    }
  }
  return out;
}

const SAMPLE_CASES: Array<{ name: string; build: () => { units: ContentUnit[]; links: any[]; layout: BookLayoutType; title: string } }> = [
  { name: 'berakhot-rav', build: () => ({ units: DocxImporter.getSampleBerakhot(), links: [], layout: 'rav_text', title: 'מסכת ברכות' }) },
  { name: 'bereishit-mikraot', build: () => ({ units: DocxImporter.getSampleBereishit(), links: [], layout: 'mikraot_gedolot', title: 'בראשית' }) },
  { name: 'mussar-single', build: () => ({ units: DocxImporter.getSampleMussarSingleColumn(), links: [], layout: 'single_column', title: 'מסילת ישרים' }) },
  { name: 'shulchan-aruch-two-col', build: () => ({ units: DocxImporter.getSampleShulchanAruchTwoColumn(), links: [], layout: 'two_column', title: 'שולחן ערוך' }) },
  { name: 'mishnayot-two-col', build: () => ({ units: DocxImporter.getSampleMishnayot(), links: [], layout: 'two_column', title: 'משניות ברכות' }) },
  { name: 'siddur-single', build: () => ({ units: DocxImporter.getSampleSiddur(), links: [], layout: 'single_column', title: 'סדר תפילה' }) },
  { name: 'chassidic-two-col', build: () => ({ units: DocxImporter.getSampleChassidicTwoColumn(), links: [], layout: 'two_column', title: 'קדושת לוי' }) },
  { name: 'mishnah-berurah-top-bot', build: () => ({ units: DocxImporter.getSampleMishnahBerurahTopBottom(), links: [], layout: 'source_top_commentary_bottom', title: 'משנה ברורה' }) },
  { name: 'yiddish-sefer', build: () => ({ units: DocxImporter.getSampleYiddishSefer(), links: [], layout: 'yiddish_sefer', title: 'צאינה וראינה' }) },
];

test('All sample books (1x and multi-page 6x) paginate cleanly without overlaps or overflows', () => {
  const allViolations: PageViolation[] = [];
  for (const sc of SAMPLE_CASES) {
    const sample = sc.build();
    for (const mult of [1, 6]) {
      const designSettings = DesignSettingsEngine.createDefaultSettings({ layoutType: sample.layout });
      const doc = PaginationEngine.paginateDocument({
        title: sample.title,
        layoutType: sample.layout,
        units: mult === 1 ? sample.units : multiplyUnits(sample.units, mult),
        links: sample.links,
        designSettings,
        geometry: designSettings.layout.geometry,
      });
      allViolations.push(...auditBook(doc, `${sc.name}(${mult}x)`));
    }
  }
  assert.deepEqual(allViolations, [], `Violations (${allViolations.length}):\n${allViolations.slice(0, 30).map(v => v.detail).join('\n')}`);
});

test('Single-column with dense footnotes never collides or overflows bottom', () => {
  const base = DocxImporter.getSampleMussarSingleColumn();
  const extraFootnotes: ContentUnit[] = Array.from({ length: 12 }, (_, i) => ({
    id: `extra-fn-${i}`,
    role: 'footnote',
    rawText: `${i + 3}. עיין בהקדמת הרמח"ל למסילת ישרים ובדברי המפרשים על עניין התענוג האמיתי והדרך להגיע אל שלמות העבודה בעולם הזה ובעולם הבא.`,
    styleName: 'Footnote',
    order: 100 + i,
    hierarchyLevel: 4,
    footnoteNumber: i + 3,
  }));
  const units = [...multiplyUnits(base, 5), ...extraFootnotes];
  const designSettings = DesignSettingsEngine.createDefaultSettings({ layoutType: 'single_column' });
  const doc = PaginationEngine.paginateDocument({
    title: 'שו"ת והערות',
    layoutType: 'single_column',
    units,
    links: [],
    designSettings,
    geometry: designSettings.layout.geometry,
  });
  const v = auditBook(doc, 'single-dense-footnotes');
  assert.deepEqual(v, [], `Violations (${v.length}):\n${v.slice(0, 25).map(x => x.detail).join('\n')}`);
});

test('All historical layouts paginate cleanly without overlaps or overflows', () => {
  const allViolations: PageViolation[] = [];
  const berakhot = DocxImporter.getSampleBerakhot();
  const units = multiplyUnits(berakhot, 3);
  for (const recipe of HISTORICAL_LAYOUTS) {
    const baseSettings = DesignSettingsEngine.createDefaultSettings({ layoutType: recipe.baseLayout });
    const designSettings = applyRecipeToSettingsById(recipe.metadata.id, baseSettings);
    const doc = PaginationEngine.paginateDocument({
      title: recipe.metadata.nameHe ?? recipe.metadata.name,
      layoutType: designSettings.layout.layoutType,
      units,
      links: [],
      designSettings,
      geometry: designSettings.layout.geometry,
    });
    allViolations.push(...auditBook(doc, `recipe:${recipe.metadata.id}`));
  }
  assert.deepEqual(allViolations, [], `Violations (${allViolations.length}):\n${allViolations.slice(0, 30).map(v => v.detail).join('\n')}`);
});

test('Post-passes (balancing + break instructions) never introduce overlaps or duplicate lineIndex', () => {
  for (const layoutType of ['single_column', 'two_column'] as const) {
    const base = layoutType === 'single_column'
      ? DocxImporter.getSampleMussarSingleColumn()
      : DocxImporter.getSampleShulchanAruchTwoColumn();
    const units = multiplyUnits(base, 6);
    const designSettings = DesignSettingsEngine.createDefaultSettings({ layoutType });
    const raw = PaginationEngine.paginateDocument({
      title: 'בדיקה',
      layoutType,
      units,
      links: [],
      designSettings,
      geometry: designSettings.layout.geometry,
    });
    const balanced = wholeBookBalancingPass(raw.pages);
    const firstUnit = raw.pages[0]?.sourceLines[0]?.unitId;
    const brk = firstUnit ? [createBreakInstruction(firstUnit, 'oneLineLess')] : [];
    const broken = applyBreakInstructions(balanced.pages, brk, units);
    const v = auditBook({ ...raw, pages: broken.pages, totalPages: broken.pages.length }, `post-pass:${layoutType}`);
    assert.deepEqual(v, [], `Violations (${layoutType}):\n${v.map(x => x.detail).join('\n')}`);
  }
});

