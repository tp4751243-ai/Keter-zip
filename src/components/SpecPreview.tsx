import React, { useEffect, useMemo, useState } from 'react';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { ContentUnit, PageTypesetResult, BookLayoutType } from '../types/typesetter';
import { textBlockLeft, textBlockRight } from '../types/typesetter';
import { PaginationEngine } from '../engine/pagination-engine';
import { DocxImporter } from '../engine/docx-importer';
import { buildTitlePageResult } from '../engine/toc-engine';
import { getSpecItem, readSpec, type SpecCategoryId } from '../engine/book-spec';
import { specExplanation } from '../engine/book-spec-explain';
import { PageCanvas } from './PageCanvas';
import { useLanguage, translateUiString } from '../i18n/LanguageContext';

/**
 * v0.10.40 — the live sample page of the custom-sefer setup: the real
 * engine lays out a sample text with the settings as they are now, and the
 * page shown fits the step (the title page, a hakdama page, a page with
 * footnotes, a body page). The part of the page the setting changes is
 * highlighted. Pages no engine draws yet (inner title, credits, spine,
 * index) are drawn as a sketch from their values.
 */

const unit = (id: string, role: ContentUnit['role'], rawText: string, level = 2): ContentUnit =>
  ({ id, role, rawText, styleName: role, order: 0, hierarchyLevel: level } as ContentUnit);

/** Front matter the sample book opens with (a haskama and a hakdama). */
const FRONT: ContentUnit[] = [
  unit('pv-hs-h', 'heading', 'הסכמות'),
  unit('pv-hs-1', 'main_source', 'הסכמת הרב הגאון: ראיתי את הספר היקר הזה, ודבריו נאים ומתוקנים, ומצוה לסייע בהוצאתו לאור. ובאתי על החתום לכבוד התורה ולומדיה, ויהי רצון שיפוצו מעיינותיו חוצה.'),
  unit('pv-hk-h', 'heading', 'הקדמה'),
  unit('pv-hk-1', 'main_source', 'בעזרת השם יתברך אנו מגישים בזה לפני הלומדים דברים אחדים, אשר נאמרו בשבתות ובמועדים, ובאנו לסדר את הדברים כפי שנשמעו, בלי להוסיף ובלי לגרוע, כדי שיהיו לתועלת למעיינים.'),
];

function sampleUnits(layout: BookLayoutType, withFront: boolean, customBase?: BookLayoutType): ContentUnit[] {
  let body: ContentUnit[];
  // a custom layout's boxes are laid out over its base engine's page
  if (layout === 'custom_layout' && customBase && customBase !== 'custom_layout') layout = customBase;
  switch (layout) {
    case 'rav_text': body = DocxImporter.getSampleBerakhot(); break;
    case 'mikraot_gedolot': body = DocxImporter.getSampleBereishit(); break;
    case 'source_top_commentary_bottom': body = DocxImporter.getSampleMishnahBerurahTopBottom(); break;
    case 'two_column': {
      const all = DocxImporter.getSampleChassidicTwoColumn();
      // its own sample opens with a hakdama: keep it only for the front-matter steps
      const bodyStart = all.findIndex((u, i) => i > 0 && (u.role === 'heading' || u.role === 'chapter') && !/הקדמה/.test(u.rawText));
      return (withFront ? all : all.slice(Math.max(0, bodyStart))).map((u, i) => ({ ...u, order: i }));
    }
    case 'yiddish_sefer': body = DocxImporter.getSampleYiddishSefer(); break;
    default: body = [...DocxImporter.getSampleMussarSingleColumn(), unit('pv-latin', 'main_source', 'וכתב בספר Mesillat Yesharim (1740) בפרק 1 על חובת האדם.')];
  }
  return [...(withFront ? FRONT : []), ...body].map((u, i) => ({ ...u, order: i }));
}

type Rect = { x: number; y: number; w: number; h: number };

/** Which part of the page a setting changes. */
function areaFor(id: string | undefined, category: SpecCategoryId): 'margins' | 'header' | 'footer' | 'folio' | 'notes' | 'block' | 'columns' | 'opening' | 'page' {
  const k = id ?? '';
  if (/^margin\.|^page\.(bleed|slug)|^sidenotes\.|^layout\.sideColumns/.test(k)) return 'margins';
  if (/^page\.(width|height|orientation|facing|bindingDirection)/.test(k)) return 'page';
  if (/^(header|theader|heading)\.|^code\.(simanHeader|rambamHeaders)/.test(k)) return 'header';
  if (/^footer\./.test(k)) return 'footer';
  if (/^(num|tnum)\.|^doc\.start/.test(k)) return 'folio';
  if (/^(notes|anchor|ref|hagah)\./.test(k)) return 'notes';
  if (/^(page\.(columns|gutter|headingsInColumn)|design\.columnRule|frame\.balanceLastPage)/.test(k)) return 'columns';
  if (/^(layout\.opening|design\.firstWordFrame|layout\.commentaryOpening)/.test(k)) return 'opening';
  switch (category) {
    case 'margins': return 'margins';
    case 'header': return 'header';
    case 'footer': return 'footer';
    case 'page_numbering': return 'folio';
    case 'footnotes': return 'notes';
    case 'title_page': return 'page';
    default: return 'block';
  }
}

export const SpecPreview: React.FC<{
  settings: ProfessionalDesignSettings;
  category: SpecCategoryId;
  focusId?: string;
  title?: string;
  /** Width of the page on screen, px. */
  width?: number;
}> = ({ settings: liveSettings, category, focusId, title = 'ספר לדוגמה', width = 300 }) => {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  // redraw shortly after the last change (typing a number does not lay the
  // sample out on every keystroke)
  const [settings, setSettings] = useState(liveSettings);
  useEffect(() => {
    const t = setTimeout(() => setSettings(liveSettings), 250);
    return () => clearTimeout(t);
  }, [liveSettings]);
  const layoutType = settings.layout.layoutType as BookLayoutType;
  const withFront = category === 'hakdama' || category === 'haskama';
  const customBase = settings.layout.customLayout?.baseLayout as BookLayoutType | undefined;
  const units = useMemo(() => sampleUnits(layoutType, withFront, customBase), [layoutType, withFront, customBase]);

  const pages = useMemo<PageTypesetResult[]>(() => {
    try {
      return PaginationEngine.paginateDocument({ title, layoutType, units, geometry: settings.pageLayout.geometry, designSettings: settings }).pages;
    } catch {
      return [];
    }
  }, [settings, units, layoutType, title]);

  const special = category === 'inner_title_page' || category === 'back_credits' || category === 'spine' || category === 'index';
  const page = useMemo<PageTypesetResult | undefined>(() => {
    if (special) return undefined;
    if (category === 'title_page') {
      const withTitle = { ...settings, titlePage: { ...settings.titlePage, enabled: true } } as ProfessionalDesignSettings;
      return buildTitlePageResult(settings.pageLayout.geometry, layoutType, withTitle, title);
    }
    const body = pages.filter(p => !p.isTitlePage && !p.isBackOfTitle);
    const has = (p: PageTypesetResult, re: RegExp) => p.sourceLines.some(l => re.test(l.words.map(w => w.text).join(' ')));
    if (category === 'hakdama') return body.find(p => has(p, /הקדמה/)) ?? body[0];
    if (category === 'haskama') return body.find(p => has(p, /הסכמ/)) ?? body[0];
    if (category === 'footnotes') return body.find(p => (p.footnoteLines?.length ?? 0) > 0) ?? body.find(p => !p.isFrontMatter) ?? body[0];
    return body.find(p => !p.isFrontMatter && p.sourceLines.length > 4) ?? body.find(p => !p.isFrontMatter) ?? body[0];
  }, [pages, category, special, settings, layoutType, title]);

  const item = focusId ? getSpecItem(focusId) : undefined;
  const note = item
    ? item.status === 'planned'
      ? (he ? 'ההגדרה נשמרה עם הספר; העימוד עוד לא מצייר אותה.' : 'Saved with the book; the layout does not draw it yet.')
      : item.status === 'builtin'
        ? (he ? 'כך המנוע עושה תמיד.' : 'The engine always does this.')
        : ''
    : '';

  return (
    <div className="space-y-2" data-testid="spec-preview">
      <div className="text-[11px] font-semibold text-[var(--ui-text-secondary)]">{he ? 'תצוגה חיה — כך זה ייראה' : 'Live preview — how it will look'}</div>
      {special ? (
        <SpecialSketch category={category} settings={settings} width={width} />
      ) : page ? (
        <PagePreview page={page} width={width} area={areaFor(focusId, category)} />
      ) : (
        <div className="text-[11px] text-[var(--ui-text-muted)]">{he ? 'אין עמוד לתצוגה בהגדרות האלה.' : 'No page to preview with these settings.'}</div>
      )}
      {item && (
        <div className="rounded-md bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] p-2 text-[11px] leading-snug" data-testid="spec-preview-focus">
          <div className="font-semibold text-[var(--ui-text-primary)]">{he ? item.he : item.en}</div>
          <div className="text-[var(--ui-text-secondary)]">{specExplanation(item.id, he ? 'he' : 'en')}</div>
          {note && <div className="text-[var(--ui-text-muted)] mt-0.5">{note}</div>}
          <code className="block mt-1 text-[10px] text-[var(--ui-text-muted)]" dir="ltr">{`${item.id}(${readSpec(settings, item.id) ?? '…'})`}</code>
        </div>
      )}
    </div>
  );
};

/** The real page, small, read-only, with the area the setting changes highlighted. */
const PagePreview: React.FC<{ page: PageTypesetResult; width: number; area: ReturnType<typeof areaFor> }> = ({ page, width, area }) => {
  const g = page.geometry;
  const zoom = width / (g.pageWidth * 1.25);
  const scale = zoom * 1.25;
  const W = Math.round(g.pageWidth * scale);
  const H = Math.round(g.pageHeight * scale);
  const left = textBlockLeft(g);
  const right = textBlockRight(g);
  const block: Rect = { x: left, y: g.marginTop, w: right - left, h: g.pageHeight - g.marginTop - g.marginBottom };
  const rects: Rect[] = [];
  switch (area) {
    case 'margins':
      rects.push({ x: 0, y: 0, w: g.pageWidth, h: g.marginTop }, { x: 0, y: g.pageHeight - g.marginBottom, w: g.pageWidth, h: g.marginBottom },
        { x: 0, y: g.marginTop, w: left, h: block.h }, { x: right, y: g.marginTop, w: g.pageWidth - right, h: block.h });
      break;
    case 'header': rects.push({ x: left, y: Math.max(0, g.marginTop * 0.25), w: block.w, h: g.marginTop * 0.75 }); break;
    case 'footer': rects.push({ x: left, y: g.pageHeight - g.marginBottom, w: block.w, h: g.marginBottom * 0.8 }); break;
    case 'folio':
      rects.push({ x: left, y: Math.max(0, g.marginTop * 0.25), w: block.w, h: g.marginTop * 0.75 }, { x: left, y: g.pageHeight - g.marginBottom, w: block.w, h: g.marginBottom * 0.8 });
      break;
    case 'notes': {
      const fn = page.footnoteLines ?? [];
      if (fn.length) {
        const top = Math.min(...fn.map(l => l.yBaseline - l.ascent));
        const bottom = Math.max(...fn.map(l => l.yBaseline + l.descent));
        rects.push({ x: left, y: g.marginTop + top - 4, w: block.w, h: bottom - top + 8 });
      } else rects.push({ x: left, y: g.marginTop + block.h * 0.78, w: block.w, h: block.h * 0.22 });
      break;
    }
    case 'opening': {
      const b = page.openingWordBox;
      rects.push(b ? { x: left + b.xLeft - 3, y: g.marginTop + b.yTop - 3, w: b.xRight - b.xLeft + 6, h: b.yBottom - b.yTop + 6 } : block);
      break;
    }
    case 'page': rects.push({ x: 0, y: 0, w: g.pageWidth, h: g.pageHeight }); break;
    default: rects.push(block);
  }
  return (
    <div className="relative mx-auto overflow-hidden rounded-sm shadow" style={{ width: W, height: H }} data-testid="spec-preview-page">
      <div className="absolute flex flex-col pointer-events-none" style={{ left: -48, top: -48, width: W + 96, height: H + 96 }} aria-hidden="true">
        <PageCanvas
          typesetResult={page}
          zoom={zoom}
          showBaselines={false}
          showAnchors={false}
          showKneeGuide={false}
          hoveredLinkId={null}
          onHoverLink={() => {}}
        />
      </div>
      {rects.map((r, i) => (
        <div
          key={i}
          data-testid="spec-preview-highlight"
          className="absolute pointer-events-none rounded-[2px] transition-all duration-300"
          style={{ left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale, background: 'rgba(217, 119, 6, 0.14)', outline: '1.5px dashed rgba(217, 119, 6, 0.8)' }}
        />
      ))}
    </div>
  );
};

/** A sketch of the pages no engine draws yet, from their values. */
const SpecialSketch: React.FC<{ category: SpecCategoryId; settings: ProfessionalDesignSettings; width: number }> = ({ category, settings, width }) => {
  const { lang } = useLanguage();
  const g = settings.pageLayout.geometry;
  const W = width;
  const H = Math.round((W * g.pageHeight) / g.pageWidth);
  const v = (id: string) => readSpec(settings, id);
  const text = (x: number, y: number, s: string, size = 11, weight = 400) => (
    <text x={x} y={y} fontSize={size} fontWeight={weight} textAnchor="middle" direction="rtl" fontFamily='"Frank Ruhl Libre", serif' fill="#1E1B18">{s}</text>
  );
  let body: React.ReactNode;
  if (category === 'inner_title_page') {
    const on = v('innerTitle.on') === true;
    const border = String(v('innerTitle.border') ?? 'none');
    body = (
      <>
        {border !== 'none' && <rect x={W * 0.08} y={H * 0.06} width={W * 0.84} height={H * 0.88} fill="none" stroke="#1E1B18" strokeWidth={border === 'same' ? 2 : 1} strokeDasharray={border === 'scroll_corners' ? '1 0' : undefined} rx={border === 'scroll_corners' ? 6 : 0} />}
        {text(W / 2, H * 0.42, on ? String(v('innerTitle.text') || 'חלק ראשון') : '—', 18, 700)}
        {!on && text(W / 2, H * 0.52, translateUiString('השער הפנימי כבוי', lang), 10)}
      </>
    );
  } else if (category === 'back_credits') {
    const on = v('credits.on') === true;
    const rows = ['credits.printer', 'credits.rights', 'credits.thanks', 'credits.contact'].map(id => String(v(id) ?? '')).filter(Boolean);
    body = on ? (
      <>
        {text(W / 2, H * 0.62, 'נדפס ב', 9)}
        {rows.map((r, i) => text(W / 2, H * 0.68 + i * 16, r, 10))}
        {rows.length === 0 && text(W / 2, H * 0.7, 'דפוס · זכויות · תודות', 10)}
      </>
    ) : text(W / 2, H / 2, translateUiString('עמוד הקרדיטים כבוי', lang), 10);
  } else if (category === 'index') {
    const parts = [['special.toc', 'תוכן העניינים'], ['special.indexSources', 'מפתח מקורות'], ['special.indexTopics', 'מפתח עניינים'], ['special.indexNames', 'מפתח שמות'], ['special.abbrevTable', 'ראשי תיבות'], ['special.dafTable', 'לוח דפים']].filter(([id]) => v(id) === true);
    body = parts.length ? (
      <>
        {text(W / 2, H * 0.12, parts[0][1], 14, 700)}
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}>
            <rect x={W * 0.22} y={H * 0.2 + i * 18} width={W * 0.45} height={2.5} fill="#cfc8bb" />
            <line x1={W * 0.12} x2={W * 0.2} y1={H * 0.2 + i * 18 + 1.5} y2={H * 0.2 + i * 18 + 1.5} stroke="#bbb" strokeDasharray="1 2" />
            {text(W * 0.09, H * 0.2 + i * 18 + 4, String.fromCharCode(0x05d0 + i), 9)}
          </g>
        ))}
        {parts.length > 1 && text(W / 2, H * 0.9, `ועוד: ${parts.slice(1).map(p => p[1]).join(', ')}`, 9)}
        {text(W / 2, H * 0.96, String(v('index.position')) === 'start' ? 'בתחילת הספר' : 'בסוף הספר', 8)}
      </>
    ) : text(W / 2, H / 2, translateUiString('לא נבחרו מפתחות', lang), 10);
  } else {
    // spine: back · spine · front
    const spineMm = Number(v('spine.width') ?? 20) || 20;
    const sw = Math.max(10, Math.min(W * 0.3, (spineMm / ((g.pageWidth / 72) * 25.4)) * (W * 0.42)));
    const pw = (W - sw) / 2;
    const h = H * 0.7;
    body = (
      <g transform={`translate(0, ${H * 0.12})`}>
        <rect x={0} y={0} width={pw} height={h} fill="#f4efe6" stroke="#1E1B18" />
        <rect x={pw} y={0} width={sw} height={h} fill="#e7dfcf" stroke="#1E1B18" />
        <rect x={pw + sw} y={0} width={pw} height={h} fill="#f4efe6" stroke="#1E1B18" />
        <text x={pw + sw / 2} y={h / 2} fontSize={Math.min(11, sw * 0.6)} fontWeight={700} textAnchor="middle" fontFamily='"Frank Ruhl Libre", serif' transform={`rotate(90 ${pw + sw / 2} ${h / 2})`}>{String(v('spine.text') || 'שם הספר')}</text>
        {text(pw / 2, h * 0.4, String(v('spine.backText') || 'כריכה אחורית'), 9)}
        {text(pw + sw + pw / 2, h * 0.4, 'כריכה קדמית', 10, 700)}
        {text(W / 2, h + 18, lang === 'en' ? `Spine ${spineMm} mm${v('spine.cover') === true ? ' · full cover on' : ''}` : `שדרה ${spineMm} מ״מ${v('spine.cover') === true ? ' · כריכה מלאה פעילה' : ''}`, 9)}
      </g>
    );
  }
  return (
    <svg width={W} height={H} className="mx-auto block rounded-sm shadow bg-[#FCFAF5]" data-testid="spec-preview-sketch">
      {body}
    </svg>
  );
};
