/**
 * Keter's "brain": everything the software knows how to do, in one
 * machine-readable catalog, named in English AND Hebrew.
 *
 * The user (2026-12-01): "I want to work on the brain of the software —
 * how it thinks, what features and capabilities it has and knows — so I
 * can train it further. Every single feature, every string that exists:
 * two lists, one in English terminology and one in Hebrew terminology;
 * scan every sefer type and every preset."
 *
 * - Sections built from the code's own registries (sefer types, trained
 *   designs, feature strings, page sizes, frames, title-page templates)
 *   are generated, so they can never drift.
 * - Every design setting (its path in the settings) has an English and a
 *   Hebrew name; scripts/training/capability-catalog-test.ts fails when a
 *   setting exists in the code but not here — a new trained feature must
 *   be named here before it ships.
 * - docs/KETER-CAPABILITIES-EN.md and docs/KETER-CAPABILITIES-HE.md are
 *   written from this file (scripts/capability-catalog.ts).
 */
import { FEATURES, formatFeatureString } from './feature-strings';
import { SEFER_PROFILES, DEFAULT_PROFILE } from './sefer-profiles';
import { getHistoricalLayoutLibrary } from './historical-layouts';
import { START_BOOK_OPTIONS } from './layout-presets';
import { SEFER_TYPE_LABELS } from './sefer-type';
import { ORNAMENT_FRAME_STYLES } from './ornament-frames';
import { TITLE_PAGE_BORDER_STYLES, TITLE_PAGE_TEMPLATE_BORDER_STYLES } from './title-page-borders';
import { SPEC_CATEGORIES, specItemsIn } from './book-spec';

export interface CatalogEntry {
  /** The setting path, option value, registry id or capability id. */
  key: string;
  en: string;
  he: string;
  /** One line on what it does (optional). */
  descEn?: string;
  descHe?: string;
  /** The feature string that sets it, when there is one. */
  feature?: string;
}

export interface CatalogSection {
  id: string;
  titleEn: string;
  titleHe: string;
  introEn?: string;
  introHe?: string;
  /** 'setting': entries are paths in the design settings (covered by the test). */
  kind: 'registry' | 'setting' | 'values' | 'capability';
  entries: CatalogEntry[];
}

const e = (key: string, en: string, he: string, descEn?: string, descHe?: string, feature?: string): CatalogEntry => ({
  key, en, he, ...(descEn ? { descEn } : {}), ...(descHe ? { descHe } : {}), ...(feature ? { feature } : {}),
});

// ── 1. what the software can lay out ─────────────────────────────────────

const seferTypes = (): CatalogSection => ({
  id: 'sefer-types', kind: 'registry',
  titleEn: 'Sefer types (the start screen)', titleHe: 'סוגי ספרים (מסך הפתיחה)',
  introEn: 'The ten book types offered when a book is started or its layout is changed.',
  introHe: 'עשרת סוגי הספרים שמוצעים בפתיחת ספר ובהחלפת מתכונת.',
  entries: START_BOOK_OPTIONS.map(o => e(`start:${o.id}`, o.labelEn, o.labelHe, o.subLabelEn, o.subLabelHe)),
});

const seferTypeRules = (): CatalogSection => ({
  id: 'sefer-type-rules', kind: 'registry',
  titleEn: 'Sefer-type rule families', titleHe: 'משפחות כללים לפי סוג ספר',
  introEn: 'Each book has one sefer type; it switches on that type\'s rules and off every other type\'s (string: sefer-type(…)).',
  introHe: 'לכל ספר סוג אחד; הוא מפעיל את כללי הסוג ומכבה את כללי שאר הסוגים (מחרוזת: sefer-type(…)).',
  entries: Object.entries(SEFER_TYPE_LABELS).map(([k, v]) => e(`sefer-type:${k}`, v.en, v.he, undefined, undefined, `sefer-type(${k})`)),
});

const trainedDesigns = (): CatalogSection => ({
  id: 'trained-designs', kind: 'registry',
  titleEn: 'Trained designs (presets / recipes)', titleHe: 'עיצובים מאומנים (תבניות)',
  introEn: 'Every ready design, with the feature strings it is made of.',
  introHe: 'כל עיצוב מוכן, עם מחרוזות התכונה שהוא בנוי מהן.',
  entries: getHistoricalLayoutLibrary().map(r => {
    const strings = SEFER_PROFILES[r.id] ?? DEFAULT_PROFILE;
    return e(`recipe:${r.id}`, r.nameEn, r.nameHe, `${r.descriptionEn} — strings: ${strings.join(', ')}`, `${r.descriptionHe} — מחרוזות: ${strings.join(', ')}`);
  }),
});

const engines: CatalogSection = {
  id: 'engines', kind: 'values',
  titleEn: 'Page engines', titleHe: 'מנועי עימוד',
  introEn: 'How a page is built (string: engine(…)).', introHe: 'איך הדף נבנה (מחרוזת: engine(…)).',
  entries: [
    e('rav_text', 'Vilna Tzuras HaDaf (multi-text with knees)', 'צורת הדף של וילנא (רב-טקסט עם ברכיים)', 'Gemara centred, Rashi inside and Tosafot outside, stepped knees, one amud a page, mirrored per amud.', 'גמרא באמצע, רש״י בפנים ותוספות בחוץ, ברכיים מדורגות, עמוד אחד בכל דף, מראה לפי עמוד.', 'engine(rav_text)'),
    e('mikraot_gedolot', 'Mikraot Gedolot', 'מקראות גדולות', 'Pasuk and Onkelos on top, titled commentary bands below.', 'פסוק ואונקלוס למעלה, רצועות מפרשים עם כותרת מתחת.', 'engine(mikraot_gedolot)'),
    e('source_top_commentary_bottom', 'Upper source + commentaries', 'מקור עליון + מפרשים', 'Source on top, commentary below a divider (Mishnah Berurah, Rambam).', 'מקור למעלה, מפרש מתחת לקו מפריד (משנה ברורה, רמב״ם).', 'engine(source_top_commentary_bottom)'),
    e('two_column', 'Two balanced columns (prose columns)', 'שני טורים מאוזנים', 'Two columns, headings in or across the columns, front matter on full-width pages.', 'שני טורים, כותרות בתוך הטור או על פני הטורים, הקדמות בעמודים ברוחב מלא.', 'engine(two_column)'),
    e('single_column', 'Running text, one column', 'טקסט רץ בטור אחד', 'One justified column with footnotes at the foot.', 'טור מיושר אחד והערות בתחתית.', 'engine(single_column)'),
    e('yiddish_sefer', 'Yiddish sefer (facing columns)', 'ספר יידיש (טורים מקבילים)', 'Hebrew source facing Yiddish translation and commentary.', 'מקור עברי מול תרגום ופירוש ביידיש.', 'engine(yiddish_sefer)'),
    e('custom_layout', 'Custom boxes', 'תיבות מותאמות', 'Boxes the user draws; text flows box to box.', 'תיבות שהמשתמש מצייר; הטקסט זורם מתיבה לתיבה.', 'engine(custom_layout)'),
  ],
};

const contentRoles: CatalogSection = {
  id: 'roles', kind: 'values',
  titleEn: 'Paragraph types (content roles)', titleHe: 'סוגי פסקאות (תפקידי תוכן)',
  introEn: 'What each paragraph is; every style, rule and engine works by role.', introHe: 'מה כל פסקה היא; כל סגנון, כלל ומנוע פועלים לפי התפקיד.',
  entries: [
    e('book', 'Book', 'ספר'), e('main_title', 'Main title', 'כותרת ראשית'), e('subtitle', 'Subtitle', 'כותרת משנה'),
    e('introduction', 'Introduction (hakdama)', 'הקדמה'), e('chapter', 'Chapter / perek / parsha title', 'כותרת פרק / פרשה'),
    e('siman', 'Siman', 'סימן'), e('seif', 'Seif', 'סעיף'), e('heading', 'Heading', 'כותרת'), e('subheading', 'Subheading', 'כותרת משנית'),
    e('main_source', 'Main text (Gemara / source / body)', 'טקסט ראשי (גמרא / מקור / גוף הספר)'), e('verse', 'Verse (pasuk)', 'פסוק'),
    e('regular_paragraph', 'Regular paragraph', 'פסקה רגילה'), e('bold_special', 'Emphasised paragraph', 'פסקה מודגשת'),
    e('primary_comment', 'First commentary (Rashi)', 'מפרש ראשון (רש״י)'), e('secondary_comment', 'Second commentary (Tosafot)', 'מפרש שני (תוספות)'),
    e('tertiary_comment', 'Further commentaries (margins)', 'מפרשים נוספים (שוליים)'), e('dibbur_hamatchil', 'Dibbur hamatchil', 'דיבור המתחיל'),
    e('footnote', 'Footnote', 'הערת שוליים'), e('side_note', 'Side note', 'הערת צד'), e('cross_reference', 'Cross-reference (mareh makom)', 'מראה מקום'),
    e('ornament', 'Ornament', 'עיטור'), e('continuation', 'Continuation marker', 'סימן המשך'), e('page_element', 'Page element (head / folio)', 'רכיב עמוד (כותרת / מספר)'),
    e('table', 'Table', 'טבלה'), e('image', 'Image', 'תמונה'), e('chart', 'Chart', 'תרשים'), e('caption', 'Caption', 'כיתוב'), e('list_item', 'List item', 'פריט ברשימה'),
    // style-only roles
    e('header_running', 'Running head (style)', 'כותרת רצה (סגנון)'), e('folio_number', 'Page number (style)', 'מספר עמוד (סגנון)'),
    e('halakha', 'Halacha (style)', 'הלכה (סגנון)'), e('quote', 'Quotation (style)', 'ציטוט (סגנון)'), e('body', 'Body text (style)', 'גוף הטקסט (סגנון)'),
  ],
};

const featureStrings = (): CatalogSection => ({
  id: 'feature-strings', kind: 'registry',
  titleEn: 'Feature strings (reusable on any book)', titleHe: 'מחרוזות תכונה (לשימוש בכל ספר)',
  introEn: 'Every rule as a short string; trained sefer types are lists of these.', introHe: 'כל כלל כמחרוזת קצרה; סוגי הספרים המאומנים הם רשימות שלהן.',
  entries: FEATURES.filter(f => !f.internal).map(f =>
    e(`feature:${f.id}`, f.labelEn, f.labelHe, f.params.map(p => `${p.key}${p.default !== undefined ? `=${p.default}` : ''}`).join(', ') || undefined, f.descriptionHe,
      f.params.length ? `${f.id}(${f.params.map(p => `${p.key}=${p.default ?? '…'}`).join(', ')})` : formatFeatureString(f.id))),
});

// ── 2. every setting ─────────────────────────────────────────────────────

const R = 'roleStyles.<role>';
const letters: CatalogSection = {
  id: 'letters', kind: 'setting', titleEn: 'Letters (per paragraph type)', titleHe: 'אותיות (לכל סוג פסקה)',
  entries: [
    e(`${R}.character.fontFamily`, 'Font', 'גופן', undefined, undefined, 'body-font(family=…)'),
    e(`${R}.character.fontSizePt`, 'Font size', 'גודל אות', undefined, undefined, 'body-font(size=…)'),
    e(`${R}.character.fontWeight`, 'Weight', 'עובי אות'), e(`${R}.character.fontStyle`, 'Font style (normal / italic)', 'סגנון אות (רגיל / נטוי)'),
    e(`${R}.character.isBold`, 'Bold', 'מודגש'), e(`${R}.character.isItalic`, 'Italic', 'נטוי'), e(`${R}.character.isUnderline`, 'Underline', 'קו תחתון'),
    e(`${R}.character.textColor`, 'Text colour', 'צבע טקסט'),
    e(`${R}.character.trackingEm`, 'Letter spacing (tracking)', 'ריווח אותיות', undefined, undefined, 'tracking(em=…)'),
    e(`${R}.character.wordSpacingRatio`, 'Word spacing / line fill-up by word spaces (kashya)', 'ריווח מילים / מילוי שורה ברווחים (כשיא)', undefined, undefined, 'kashya(ratio=…)'),
    e(`${R}.character.horizontalScalePercent`, 'Horizontal letter scale', 'רוחב אותיות'), e(`${R}.character.baselineShiftPt`, 'Baseline shift', 'הזזת קו בסיס'),
    e(`${R}.character.scriptPosition`, 'Superscript / subscript', 'כתב עילי / תחתי'),
    e(`${R}.character.openTypeFeatures.kerning`, 'Kerning', 'קירוב זוגות אותיות'), e(`${R}.character.openTypeFeatures.ligatures`, 'Ligatures', 'צירופי אותיות'),
    e(`${R}.character.openTypeFeatures.contextualAlternates`, 'Contextual alternates', 'צורות חלופיות לפי הקשר'),
    e(`${R}.character.openTypeFeatures.markPositioning`, 'Vowel / cantillation placement', 'מיקום ניקוד וטעמים'),
    e(`${R}.character.openTypeFeatures.markToMark`, 'Stacked marks (mark-to-mark)', 'סימנים זה על זה'),
    e(`${R}.character.openTypeFeatures.hebrewTypographyMode`, 'Hebrew typography mode', 'מצב טיפוגרפיה עברית'),
    e(`${R}.displayNameEn`, 'Style name (English)', 'שם הסגנון (אנגלית)'), e(`${R}.displayNameHe`, 'Style name (Hebrew)', 'שם הסגנון (עברית)'),
    e(`${R}.role`, 'Paragraph type of the style', 'סוג הפסקה של הסגנון'), e(`${R}.seferTypeWeight`, 'Weight set by the sefer type', 'עובי שנקבע לפי סוג הספר'),
  ],
};

const paragraph: CatalogSection = {
  id: 'paragraph', kind: 'setting', titleEn: 'Paragraph (per paragraph type)', titleHe: 'פסקה (לכל סוג פסקה)',
  entries: [
    e(`${R}.paragraph.alignment`, 'Alignment (justify / right / centre / left)', 'יישור (מלא / ימין / מרכז / שמאל)', undefined, undefined, 'justify'),
    e(`${R}.paragraph.lastLineAlignment`, 'Last line alignment (centre the last line)', 'יישור שורה אחרונה (מרכוז שורה אחרונה)', undefined, undefined, 'last-line(align=center)'),
    e(`${R}.paragraph.justifyNonFinalLines`, 'Line fill-up (justify every line but the last)', 'מילוי שורות (יישור כל שורה מלבד האחרונה)'),
    e(`${R}.paragraph.direction`, 'Direction (RTL / LTR)', 'כיוון (ימין לשמאל / שמאל לימין)'),
    e(`${R}.paragraph.leadingMode`, 'Line spacing mode', 'סוג ריווח שורות'), e(`${R}.paragraph.leadingPt`, 'Line spacing (pt)', 'ריווח שורות (נק׳)', undefined, undefined, 'leading(pt=…)'),
    e(`${R}.paragraph.lineSpacingRatio`, 'Line spacing (ratio)', 'ריווח שורות (יחס)'),
    e(`${R}.paragraph.spaceBeforePt`, 'Space before the paragraph', 'רווח לפני פסקה', undefined, undefined, 'paragraph-space(before=…)'),
    e(`${R}.paragraph.spaceAfterPt`, 'Space after the paragraph (a blank line)', 'רווח אחרי פסקה (שורה ריקה)', undefined, undefined, 'paragraph-space(after=…)'),
    e(`${R}.paragraph.firstLineIndentPt`, 'First-line indent', 'הזחת שורה ראשונה', undefined, undefined, 'first-line-indent(pt=…)'),
    e(`${R}.paragraph.hangingIndentPt`, 'Second-line (hanging) indent', 'הזחה תלויה (מהשורה השנייה)', undefined, undefined, 'hanging-indent(pt=…)'),
    e(`${R}.paragraph.rightIndentPt`, 'Right indent', 'הזחה מימין'), e(`${R}.paragraph.leftIndentPt`, 'Left indent', 'הזחה משמאל'),
    e(`${R}.paragraph.indentMode`, 'Indent mode (none / first line / hanging / chalon)', 'סוג הזחה (ללא / שורה ראשונה / תלויה / חלון)', undefined, undefined, 'chalon(mode=…)'),
    e(`${R}.paragraph.chalonIndentPt`, 'Chalon (window) indent', 'הזחת חלון', undefined, undefined, 'chalon(pt=…)'),
    e(`${R}.paragraph.chalonLineCount`, 'Chalon lines', 'מספר שורות בחלון', undefined, undefined, 'chalon(mode=window, lines=…)'),
    e(`${R}.paragraph.tabStopsPt`, 'Tab stops', 'עצירות טאב'),
    e(`${R}.paragraph.openingWordsBold`, 'Bold opening words', 'מילות פתיחה מודגשות', undefined, undefined, 'opening-words(count=…)'),
    e(`${R}.paragraph.openingWordsFontFamily`, 'Opening words font', 'גופן מילות הפתיחה', undefined, undefined, 'opening-words(font=…)'),
    e(`${R}.paragraph.openingWordsScale`, 'Opening words enlarged', 'הגדלת מילות הפתיחה', undefined, undefined, 'opening-words(scale=…)'),
    e(`${R}.paragraph.plaque`, 'Design around the heading (rounded plaque / grey tab / frame)', 'עיצוב סביב הכותרת (לוח מעוגל / לשונית אפורה / מסגרת)', undefined, undefined, 'heading-plaque(role=…, style=…)'),
    e(`${R}.paragraph.plaqueFrameStyle`, 'Frame around the heading', 'סוג המסגרת סביב הכותרת', undefined, undefined, 'heading-plaque(style=frame, frame=…)'),
    e(`${R}.paragraph.hyphenation`, 'Word breaking (none / maqaf)', 'שבירת מילים (ללא / מקף)'),
    e(`${R}.paragraph.keepWithNext`, 'Keep with next paragraph', 'שמור עם הפסקה הבאה'), e(`${R}.paragraph.keepWithNextLines`, 'Lines kept with next', 'שורות שנשמרות עם הבאה'),
    e(`${R}.paragraph.keepLinesTogether`, 'Keep the paragraph together', 'שמור את הפסקה יחד'), e(`${R}.paragraph.minFollowingLines`, 'Minimum lines after a heading', 'מינימום שורות אחרי כותרת'),
    e(`${R}.paragraph.minOrphanLines`, 'Minimum lines at a page foot (orphans)', 'מינימום שורות בתחתית עמוד (יתומות)'),
    e(`${R}.paragraph.minWidowLines`, 'Minimum lines at a page top (widows)', 'מינימום שורות בראש עמוד (אלמנות)'),
    e(`${R}.paragraph.minFinalLineWords`, 'Minimum words on a last line', 'מינימום מילים בשורה אחרונה'),
    e(`${R}.paragraph.preventWidows`, 'Prevent widows', 'מנע שורות אלמנות'), e(`${R}.paragraph.preventOrphans`, 'Prevent orphans', 'מנע שורות יתומות'),
    e(`${R}.paragraph.startOnNewPage`, 'Start on a new page', 'התחל בעמוד חדש'),
  ],
};

const blockSpacing: CatalogSection = {
  id: 'block-spacing', kind: 'setting', titleEn: 'Text block spacing', titleHe: 'ריווח גוש הטקסט',
  entries: [
    e('blockSpacing.marginTopPt', 'Block top margin', 'שוליים עליונים לגוש'), e('blockSpacing.marginBottomPt', 'Block bottom margin', 'שוליים תחתונים לגוש'),
    e('blockSpacing.marginRightPt', 'Block right margin', 'שוליים ימניים לגוש'), e('blockSpacing.marginLeftPt', 'Block left margin', 'שוליים שמאליים לגוש'),
    e('blockSpacing.spaceBeforePt', 'Space before the block', 'רווח לפני הגוש'), e('blockSpacing.spaceAfterPt', 'Space after the block', 'רווח אחרי הגוש'),
    e('blockSpacing.autoCentered', 'Centre the text frame on the page', 'מרכוז מסגרת הטקסט בעמוד'),
  ],
};

const page: CatalogSection = {
  id: 'page', kind: 'setting', titleEn: 'Page and margins', titleHe: 'עמוד ושוליים',
  entries: [
    e('pageLayout.layoutType', 'Page engine', 'מנוע העימוד', undefined, undefined, 'engine(…)'), e('layoutType', 'Page engine (book)', 'מנוע העימוד (ספר)'),
    e('pageLayout.seferType', 'Sefer type', 'סוג הספר', undefined, undefined, 'sefer-type(…)'),
    e('pageLayout.pageSizePreset', 'Page size preset', 'גודל דף מוכן'), e('pageLayout.orientation', 'Orientation', 'כיוון הדף'),
    e('pageLayout.pageWidthPt', 'Page width', 'רוחב הדף', undefined, undefined, 'page-size(width=…)'), e('pageLayout.pageHeightPt', 'Page height', 'גובה הדף', undefined, undefined, 'page-size(height=…)'),
    e('pageLayout.marginTopPt', 'Top margin', 'שוליים עליונים', undefined, undefined, 'margins(top=…)'), e('pageLayout.marginBottomPt', 'Bottom margin', 'שוליים תחתונים', undefined, undefined, 'margins(bottom=…)'),
    e('pageLayout.marginInsidePt', 'Inside (gutter) margin', 'שוליים פנימיים', undefined, undefined, 'margins(inside=…)'), e('pageLayout.marginOutsidePt', 'Outside margin', 'שוליים חיצוניים', undefined, undefined, 'margins(outside=…)'),
    e('pageLayout.mirrorMargins', 'Mirrored margins (right / left pages)', 'שוליים במראה (עמוד ימני / שמאלי)'),
    e('pageLayout.lineFill.enabled', 'Line fill: a short last line on a page, when the text goes on, is spread to the end of the line', 'מילוי שורה: שורה קצרה בסוף עמוד, כשהטקסט ממשיך, נפרסת עד סוף השורה', undefined, undefined, 'line-fill(on)'),
    e('pageLayout.lineFill.minFillPercent', 'Line fill: only when the line is at least this full (%)', 'מילוי שורה: רק אם השורה מלאה לפחות (%)', undefined, undefined, 'line-fill(min=…)'),
    e('pageLayout.geometry.pageWidth', 'Page width (geometry)', 'רוחב הדף (גאומטריה)'), e('pageLayout.geometry.pageHeight', 'Page height (geometry)', 'גובה הדף (גאומטריה)'),
    e('pageLayout.geometry.marginTop', 'Top margin (geometry)', 'שוליים עליונים (גאומטריה)'), e('pageLayout.geometry.marginBottom', 'Bottom margin (geometry)', 'שוליים תחתונים (גאומטריה)'),
    e('pageLayout.geometry.marginInside', 'Inside margin (geometry)', 'שוליים פנימיים (גאומטריה)'), e('pageLayout.geometry.marginOutside', 'Outside margin (geometry)', 'שוליים חיצוניים (גאומטריה)'),
    e('pageLayout.geometry.isVerso', 'Left-hand (verso) page', 'עמוד שמאלי'),
    e('pageLayout.columnCount', 'Columns', 'מספר טורים', undefined, undefined, 'columns(count=…)'), e('pageLayout.columnGutterPt', 'Gap between columns (gutter)', 'מרווח בין טורים', undefined, undefined, 'columns(gap=…)'),
    e('pageLayout.headerBandHeightPt', 'Head band height', 'גובה רצועת הכותרת'), e('pageLayout.footerBandHeightPt', 'Foot band height', 'גובה רצועת התחתית'),
    e('pageLayout.pageNumberPosition', 'Page number position', 'מיקום מספר העמוד'), e('pageLayout.showRunningHeader', 'Show the running head', 'הצג כותרת עליונה'),
    e('pageLayout.showRunningFooter', 'Show the running foot', 'הצג כותרת תחתונה'), e('pageLayout.runningHeaderFontSizePt', 'Running head size', 'גודל הכותרת העליונה'),
    e('pageLayout.tiers', 'Text tiers (widths, sizes, sides of each stream)', 'שכבות טקסט (רוחב, גודל וצד לכל זרם)'),
  ],
};

const columns: CatalogSection = {
  id: 'columns', kind: 'setting', titleEn: 'Columns', titleHe: 'טורים',
  entries: [
    e('columns.columnCount', 'Column count', 'מספר טורים', undefined, undefined, 'columns(count=…)'), e('columns.columnGapPt', 'Column gap', 'מרווח בין טורים', undefined, undefined, 'columns(gap=…)'),
    e('columns.minColumnWidthPt', 'Minimum column width', 'רוחב טור מינימלי'), e('columns.balanceColumns', 'Balance the columns', 'איזון גובה הטורים'),
    e('columns.headingsInColumn', 'Headings inside the column', 'כותרות בתוך הטור', undefined, undefined, 'headings-in-column'),
    e('columns.columnRule', 'Rule between the columns', 'קו בין הטורים', undefined, undefined, 'column-rule'),
  ],
};

const headFoot: CatalogSection = {
  id: 'head-foot', kind: 'setting', titleEn: 'Header types, running head, page numbers', titleHe: 'סוגי כותרות, כותרת רצה, מספרי עמודים',
  entries: [
    e('pageElements.showRunningHeader', 'Running head on', 'כותרת עליונה פעילה', undefined, undefined, 'running-head'),
    e('pageElements.runningHeader.useStructuredVilnaHeader', 'Header type: Vilna head (perek, perek number, masechta)', 'סוג כותרת: כותרת וילנא (פרק, מספר פרק, מסכת)', undefined, undefined, 'vilna-running-head'),
    e('pageElements.splitTitleHeader', 'Header type: split title head (title over the columns, topic centred)', 'סוג כותרת: שם הספר מחולק מעל הטורים, הנושא באמצע', undefined, undefined, 'split-title-head'),
    e('pageElements.headerScale', 'Head size relative to the body', 'גודל הכותרת ביחס לגוף', undefined, undefined, 'split-title-head(scale=…)'),
    e('pageElements.headBand', 'Grey band behind the running head', 'רצועה אפורה מאחורי הכותרת העליונה', undefined, undefined, 'head-band'),
    e('pageElements.headTopicScale', 'Split head: the perek / parsha size relative to the book name', 'כותרת מחולקת: גודל הפרק / הפרשה ביחס לשם הספר', undefined, undefined, 'split-title-head(topic=…)'),
    e('pageElements.headRule', 'Rule under the running head (plain, or with a small diamond in the middle)', 'קו מתחת לכותרת העליונה (פשוט, או עם מעוין קטן באמצע)', undefined, undefined, 'head-rule'),
    e('pageElements.mishnahLShape', 'Mishnah page: Bartenura in an L around the Mishnah (a column beside it, then full width under it)', 'עמוד משנה: ברטנורא בצורת ר׳ סביב המשנה (טור לצידה, ואחר כך ברוחב מלא מתחתיה)'),
    e('bookToc.enabled', 'Table of contents laid out as pages of the book (added automatically)', 'תוכן העניינים כעמודים בתוך הספר (נוסף אוטומטית)', undefined, undefined, 'book-toc'),
    e('bookToc.position', 'Table of contents in the book: at the start or at the end', 'תוכן העניינים בספר: בתחילתו או בסופו', undefined, undefined, 'book-toc(position=…)'),
    e('bookToc.columns', 'Table of contents in the book: one or two columns', 'תוכן העניינים בספר: טור אחד או שניים', undefined, undefined, 'book-toc(columns=…)'),
    e('bookToc.maxLevel', 'Table of contents in the book: heading levels listed', 'תוכן העניינים בספר: רמות הכותרות', undefined, undefined, 'book-toc(levels=…)'),
    e('pageElements.chapterInHead', 'The perek / section beside the book name in the head', 'שם הפרק ליד שם הספר בכותרת', undefined, undefined, 'running-head(chapter=true)'),
    e('pageElements.sectionDivider.ornamentId', 'Ornament between sections', 'עיטור בין פרקים', undefined, undefined, 'section-divider(ornament=…)'),
    e('pageElements.sectionDivider.widthPt', 'Width of the ornament between sections', 'רוחב העיטור בין פרקים', undefined, undefined, 'section-divider(width=…)'),
    e('pageElements.runningHeader.showBookTitle', 'Header type: book title', 'סוג כותרת: שם הספר'), e('pageElements.runningHeader.showChapterTitle', 'Header type: chapter / parsha title', 'סוג כותרת: שם הפרק / הפרשה'),
    e('pageElements.runningHeader.showPageNumber', 'Page number in the head', 'מספר עמוד בכותרת'),
    e('pageElements.runningHeader.rightText', 'Head text, right', 'טקסט כותרת מימין'), e('pageElements.runningHeader.centerText', 'Head text, centre (fixed)', 'טקסט כותרת באמצע (קבוע)'),
    e('pageElements.runningHeader.leftText', 'Head text, left', 'טקסט כותרת משמאל'),
    e('pageElements.runningHeader.rightPageText', 'Head text on right-hand pages', 'טקסט כותרת בעמוד ימני'), e('pageElements.runningHeader.leftPageText', 'Head text on left-hand pages', 'טקסט כותרת בעמוד שמאלי'),
    e('pageElements.runningHeader.alignment', 'Head alignment', 'יישור הכותרת'), e('pageElements.runningHeader.fontFamily', 'Head font', 'גופן הכותרת', undefined, undefined, 'running-head(font=…)'),
    e('pageElements.runningHeader.fontSizePt', 'Head size', 'גודל הכותרת'), e('pageElements.runningHeader.masechetName', 'Masechta name in the head', 'שם המסכת בכותרת'),
    e('pageElements.runningHeader.perekNumberText', 'Perek number in the head', 'מספר הפרק בכותרת'), e('pageElements.runningHeader.perekTitleText', 'Perek name in the head', 'שם הפרק בכותרת'),
    e('pageElements.runningHeader.vilnaHeaderFontSizePt', 'Vilna head size', 'גודל כותרת וילנא'),
    e('pageElements.runningHeaderOverrides', 'Per-page head overrides', 'כותרת שונה לעמוד מסוים'), e('pageElements.runningHeaderPosition', 'Head position', 'מיקום הכותרת'),
    e('pageElements.runningHeaderFontSizePt', 'Running head size (page)', 'גודל הכותרת הרצה (עמוד)'),
    e('pageElements.showTopHeaderLine', 'Line under the head', 'קו מתחת לכותרת'), e('pageElements.showHeaderDividerRule', 'Divider rule in the head', 'קו מפריד בכותרת'),
    e('pageElements.showCommentaryLabels', 'Commentary name labels', 'שמות המפרשים מעל הטורים'), e('pageElements.showDecorativeFrame', 'Decorative page frame', 'מסגרת עיטור לעמוד'),
    e('pageElements.catchword', 'Catchword at the page foot', 'מילת קישור (השומר) בתחתית', undefined, undefined, 'catchword'),
    e('pageElements.twoColumnSeferVersion', 'Version of the trained two-column design (bookkeeping)', 'גרסת העיצוב הדו-טורי המאומן (פנימי)'),
    e('pageElements.showFolioNumber', 'Page numbers on', 'מספרי עמודים פעילים', undefined, undefined, 'folio'),
    e('pageElements.pageNumberStyle', 'Page number style (Hebrew letters / numbers)', 'סוג מספור (אותיות / ספרות)', undefined, undefined, 'folio(style=…)'),
    e('pageElements.showDafPrefix', 'Daf prefix (דף)', 'קידומת "דף"', undefined, undefined, 'folio(style=daf-amud)'),
    e('pageElements.folioNumberPosition', 'Page number position', 'מיקום מספר העמוד', undefined, undefined, 'folio(position=…)'),
    e('pageElements.folioNumbering.dafFormat', 'Daf / amud format', 'תבנית דף ועמוד'), e('pageElements.folioNumbering.startDaf', 'First daf', 'הדף הראשון'),
    e('pageElements.folioNumbering.startAmud', 'First amud', 'העמוד הראשון (א / ב)'), e('pageElements.folioNumbering.excludeFrontMatter', 'Numbering starts after the front matter', 'המספור מתחיל אחרי ההקדמות'),
    e('pageElements.folioNumbering.gershayim', 'Gershayim in Hebrew numbers', 'גרשיים במספרים עבריים'),
  ],
};

const gemara: CatalogSection = {
  id: 'gemara-page', kind: 'setting', titleEn: 'Rav-text page (Gemara and commentaries)', titleHe: 'עמוד רב-טקסט (גמרא ומפרשים)',
  entries: [
    e('ravText.sourceFontFamily', 'Gemara font', 'גופן הגמרא'), e('ravText.sourceFontSizePt', 'Gemara size', 'גודל הגמרא'), e('ravText.sourceLineSpacingRatio', 'Gemara line spacing', 'ריווח שורות הגמרא'),
    e('ravText.rashiFontFamily', 'Rashi font', 'גופן רש״י'), e('ravText.rashiFontSizePt', 'Rashi size', 'גודל רש״י'),
    e('ravText.tosafotFontFamily', 'Tosafot font', 'גופן תוספות'), e('ravText.tosafotFontSizePt', 'Tosafot size', 'גודל תוספות'),
    e('ravText.commentaryLineSpacingRatio', 'Commentary line spacing', 'ריווח שורות המפרשים'), e('ravText.commentaryToSourceScaleRatio', 'Commentary to Gemara size ratio', 'יחס גודל מפרשים לגמרא'),
    e('ravText.gutterWidthPt', 'Gutter between streams', 'מרווח בין הזרמים'),
    e('ravText.rashiWidthRatio', 'Rashi column share', 'חלק טור רש״י'), e('ravText.tosafotWidthRatio', 'Tosafot column share', 'חלק טור תוספות'),
    e('ravText.minSourceWidthPt', 'Minimum Gemara width', 'רוחב מינימלי לגמרא'), e('ravText.minCommentaryWidthPt', 'Minimum commentary width', 'רוחב מינימלי למפרש'),
    e('ravText.sourceExpansionBehavior', 'How the Gemara widens (contour / balanced / fixed)', 'איך הגמרא מתרחבת (קו מתאר / מאוזן / קבוע)'),
    e('ravText.upperCollarLines', 'Commentary lines above the Gemara (upper collar)', 'שורות מפרש מעל הגמרא (צווארון עליון)'),
    e('ravText.upperCollarInwardStepPt', 'Upper collar inward step', 'צעד פנימה בצווארון'),
    e('ravText.kneeMode', 'Knee mode (auto / manual)', 'מצב ברך (אוטומטי / ידני)'), e('ravText.kneeJunctionPercent', 'Knee junction height', 'גובה מפגש הברך'),
    e('ravText.lowerSourceWidthPercent', 'Gemara width below the knee', 'רוחב הגמרא מתחת לברך'), e('ravText.kneeStepDirection', 'Knee step direction', 'כיוון מדרגת הברך'),
    e('ravText.kneeSettings.mode', 'Knee: mode', 'ברך: מצב'), e('ravText.kneeSettings.upperKneeLines', 'Knee: upper lines', 'ברך: שורות עליונות'),
    e('ravText.kneeSettings.upperKneeInwardStep', 'Knee: inward step', 'ברך: צעד פנימה'), e('ravText.kneeSettings.junctionPercent', 'Knee: junction', 'ברך: נקודת מפגש'),
    e('ravText.kneeSettings.lowerWidthPercent', 'Knee: lower width', 'ברך: רוחב תחתון'), e('ravText.kneeSettings.stepDirection', 'Knee: step direction', 'ברך: כיוון מדרגה'),
    e('ravText.kneeSettings.gutterWidth', 'Knee: gutter', 'ברך: מרווח'),
    e('ravText.dibburHamatchilBold', 'Bold dibbur hamatchil', 'דיבור המתחיל מודגש', undefined, undefined, 'dibbur-bold'), e('ravText.dibburBold', 'Bold dibbur (alias)', 'דיבור מודגש (כינוי)'),
    e('ravText.dibburHamatchilFontSizeDeltaPt', 'Dibbur size difference', 'הפרש גודל הדיבור'), e('ravText.dibburScalePercent', 'Dibbur scale', 'קנה מידה לדיבור'),
    e('ravText.openingDecoration.enabled', 'First-word box on', 'תיבת מילה ראשונה פעילה', undefined, undefined, 'opening-frame'),
    e('ravText.openingDecoration.styleId', 'First-word box frame style', 'סגנון מסגרת המילה הראשונה', undefined, undefined, 'opening-frame(style=…)'),
    e('ravText.openingDecoration.wordCount', 'Words in the box', 'מילים בתיבה'), e('ravText.openingDecoration.paddingPt', 'Box padding', 'ריפוד התיבה'),
    e('ravText.openingDecoration.frameWidthPct', 'Box width', 'רוחב התיבה'), e('ravText.openingDecoration.customWordText', 'Box text (own words)', 'טקסט התיבה (מילים משלך)'),
    e('ravText.openingDecoration.thicknessPt', 'Frame thickness', 'עובי המסגרת'), e('ravText.openingDecoration.scope', 'Where: masechta start / every perek', 'מתי: תחילת מסכת / כל פרק', undefined, undefined, 'opening-frame(scope=…)'),
    e('ravText.michtavEnabled', 'Michtav strip', 'רצועת מכתב'), e('ravText.michtavText', 'Michtav text', 'טקסט המכתב'),
    e('ravText.transitionMarker.enabled', 'גמ׳ marker between Mishnah and Gemara', 'סימן גמ׳ בין משנה לגמרא'), e('ravText.transitionMarker.markerText', 'Marker text', 'טקסט הסימן'),
    e('ravText.transitionMarker.requireVerifiedBoundary', 'Only on a verified boundary', 'רק בגבול מאומת'), e('ravText.transitionMarker.highlightAmbiguousInQa', 'Flag doubtful boundaries in QA', 'סימון גבולות מסופקים בבדיקה'),
    e('ravText.transitionMarker.style', 'Marker style (text / boxed)', 'סגנון הסימן (טקסט / במסגרת)'), e('ravText.transitionMarker.sizePt', 'Marker size', 'גודל הסימן'),
    e('ravText.transitionMarker.position', 'Marker position', 'מיקום הסימן'),
    e('ravText.commentarySeparator.styleId', 'Separator between commentaries', 'מפריד בין מפרשים'), e('ravText.commentarySeparator.widthRatio', 'Commentary separator width', 'רוחב המפריד'),
    e('ravText.commentarySeparator.thicknessPt', 'Commentary separator thickness', 'עובי המפריד'),
    e('ravText.paragraphSeparator.styleId', 'Separator between paragraphs', 'מפריד בין פסקאות'), e('ravText.paragraphSeparator.widthRatio', 'Paragraph separator width', 'רוחב מפריד הפסקאות'),
    e('ravText.paragraphSeparator.thicknessPt', 'Paragraph separator thickness', 'עובי מפריד הפסקאות'),
    e('ravText.marginalColumns', 'Side columns (Ein Mishpat, Masoret HaShas)', 'טורי צד (עין משפט, מסורת הש״ס)'),
    e('ravText.peripheralStreams', 'Margin commentaries (Ein Mishpat, Torah Or, Gilyon HaShas …)', 'מפרשי שוליים (עין משפט, תורה אור, גליון הש״ס …)'),
    e('ravText.preferSamePageSourceCommentary', 'Keep commentary on its Gemara\'s page', 'מפרש באותו עמוד כמו הגמרא שלו'),
    e('ravText.continuationMarkerStyle', 'Continuation marker style', 'סגנון סימן ההמשך'), e('ravText.pagePlanner', 'Page planner (measured / legacy)', 'מתכנן העמוד (מדוד / ישן)'),
  ],
};

const footnotes: CatalogSection = {
  id: 'footnotes', kind: 'setting', titleEn: 'Footnotes', titleHe: 'הערות שוליים',
  entries: [
    e('footnotes.fontFamily', 'Footnote font', 'גופן ההערות'), e('footnotes.fontSizePt', 'Footnote size', 'גודל ההערות'),
    e('footnotes.lineSpacingPt', 'Footnote line spacing', 'ריווח שורות ההערות'), e('footnotes.leadingPt', 'Footnote leading', 'מרחק שורות ההערות'),
    e('footnotes.paragraphSpacingPt', 'Space between footnotes', 'רווח בין הערות'), e('footnotes.indentPt', 'Footnote indent', 'הזחת ההערות'),
    e('footnotes.placement', 'Placement (page foot / under the text)', 'מיקום (תחתית העמוד / מתחת לטקסט)'),
    e('footnotes.showSeparatorRule', 'Separator rule above the notes', 'קו מפריד מעל ההערות'), e('footnotes.showSeparatorLine', 'Separator line (alias)', 'קו מפריד (כינוי)'),
    e('footnotes.separatorWidthRatio', 'Separator width', 'רוחב הקו המפריד'), e('footnotes.separatorSpacingAbovePt', 'Space above the separator', 'רווח מעל הקו'),
    e('footnotes.separatorSpacingBelowPt', 'Space below the separator', 'רווח מתחת לקו'),
    e('footnotes.justifyMultiLineFootnotes', 'Justify long footnotes', 'יישור הערות ארוכות'), e('footnotes.justifyMultiLineNonFinal', 'Justify all but the last line', 'יישור כל שורה מלבד האחרונה'),
    e('footnotes.allowMultiPageContinuation', 'A note may continue on the next page', 'הערה יכולה להמשיך בעמוד הבא'),
  ],
};

const custom: CatalogSection = {
  id: 'custom-layout', kind: 'setting', titleEn: 'Custom layout (drawn boxes)', titleHe: 'פריסה מותאמת (תיבות מצוירות)',
  entries: [
    e('pageLayout.customLayout', 'Custom layout design', 'עיצוב פריסה מותאמת'), e('pageLayout.customLayout.enabled', 'Custom layout on', 'פריסה מותאמת פעילה'),
    e('pageLayout.customLayout.baseLayout', 'Fallback engine under the boxes', 'מנוע גיבוי מתחת לתיבות'), e('pageLayout.customLayout.boxes', 'The boxes (role, tier, place, size, shape, rotation, cut-outs)', 'התיבות (תפקיד, שכבה, מיקום, גודל, צורה, סיבוב, חורים)'),
    e('pageLayout.customLayout.gridSizePt', 'Snap grid', 'רשת הצמדה'), e('pageLayout.customLayout.activeTemplateId', 'The design it came from', 'העיצוב שממנו נוצרה'),
    e('pageLayout.customLayout.pageOverrides', 'Different boxes on a page', 'תיבות שונות לעמוד מסוים'),
    e('pageLayout.customLayout.leftPageBoxes', 'The left page\'s own boxes (עמוד ב׳, the spread)', 'התיבות של עמוד שמאל (עמוד ב׳, הכפולה)'),
    e('pageLayout.customLayout.mirrorMode', 'Sync Spread: both pages mirror each other', 'סנכרון כפולה: שני העמודים משתקפים'),
    e('pageLayout.customLayout.streams', 'Named text streams and the .docx of each', 'זרמי הטקסט בשמם והקובץ של כל אחד'),
    e('pageLayout.customLayout.ravText', 'Rav-Text wrap and its gutter', 'גלישת רב-טקסט והמרווח שלה'),
  ],
};

const titlePage: CatalogSection = {
  id: 'title-page', kind: 'setting', titleEn: 'Title page and cover', titleHe: 'עמוד שער וכריכה',
  entries: [
    e('titlePage.enabled', 'Title page on', 'עמוד שער פעיל'), e('titlePage.templateId', 'Title-page template', 'תבנית עמוד שער'), e('titlePage.templateMetadata', 'Template details', 'פרטי התבנית'),
    e('titlePage.coverMode', 'Interior title page / wraparound print cover', 'עמוד שער פנימי / כריכה מלאה להדפסה'),
    e('titlePage.<field>.text', 'Field text (title, subtitle, author, translator, publisher, volume, year)', 'טקסט השדה (כותרת, משנה, מחבר, מתרגם, הוצאה, כרך, שנה)'),
    e('titlePage.<field>.fontFamily', 'Field font', 'גופן השדה'), e('titlePage.<field>.fontSizePt', 'Field size', 'גודל השדה'), e('titlePage.<field>.alignment', 'Field alignment', 'יישור השדה'),
    e('titlePage.<field>.spaceAbovePt', 'Space above the field', 'רווח מעל השדה'), e('titlePage.<field>.spaceBelowPt', 'Space below the field', 'רווח מתחת לשדה'),
    e('titlePage.<field>.lineHeight', 'Field line height', 'גובה שורה בשדה'), e('titlePage.<field>.xOffsetPt', 'Field moved sideways', 'הזזת השדה לצד'), e('titlePage.<field>.yOffsetPt', 'Field moved up / down', 'הזזת השדה למעלה / למטה'),
    e('titlePage.extraLines', 'Extra lines', 'שורות נוספות'),
    e('titlePage.border.enabled', 'Border on', 'מסגרת פעילה'), e('titlePage.border.styleId', 'Border style', 'סגנון המסגרת'), e('titlePage.border.thicknessPt', 'Border thickness', 'עובי המסגרת'),
    e('titlePage.border.insetMm', 'Border distance from the edge', 'מרחק המסגרת מהקצה'), e('titlePage.border.scalePct', 'Border scale', 'גודל המסגרת'),
    e('titlePage.border.paddingMm', 'Border inner padding', 'ריפוד פנימי'), e('titlePage.border.offsetXMm', 'Border moved sideways', 'הזזת המסגרת לצד'), e('titlePage.border.offsetYMm', 'Border moved up / down', 'הזזת המסגרת למעלה / למטה'),
    e('titlePage.customBorderImage', 'Own border image', 'תמונת מסגרת משלך'),
    e('titlePage.wraparoundCover.spineWidthMm', 'Spine width', 'רוחב השדרה'), e('titlePage.wraparoundCover.caliperMm', 'Paper thickness per leaf', 'עובי נייר לדף'),
    e('titlePage.wraparoundCover.coverBoardMm', 'Board allowance', 'תוספת קרטון'), e('titlePage.wraparoundCover.signatureMultiple', 'Signature size', 'גודל קונטרס'),
    e('titlePage.wraparoundCover.interiorPageCount', 'Interior pages (for the spine)', 'מספר עמודי הפנים (לשדרה)'), e('titlePage.wraparoundCover.bleedMm', 'Bleed', 'גלישה'),
    e('titlePage.wraparoundCover.backCoverText', 'Back cover text', 'טקסט הכריכה האחורית'), e('titlePage.wraparoundCover.backCoverSubtitle', 'Back cover subtitle', 'כותרת משנה בכריכה האחורית'),
    e('titlePage.wraparoundCover.spineText', 'Spine text', 'טקסט השדרה'),
  ],
};

// ── 3. option values ─────────────────────────────────────────────────────

const values = (id: string, titleEn: string, titleHe: string, rows: Array<[string, string, string]>): CatalogSection =>
  ({ id, kind: 'values', titleEn, titleHe, entries: rows.map(([k, en, he]) => e(k, en, he)) });

const optionValues = (): CatalogSection[] => [
  values('indent-modes', 'Indent types (chalon)', 'סוגי הזחה (חלון)', [
    ['none', 'No indent', 'ללא הזחה'], ['first_line', 'First line', 'שורה ראשונה'], ['hanging', 'Hanging (from the second line)', 'תלויה (מהשורה השנייה)'],
    ['chalon_second_line', 'Chalon: the second line', 'חלון: השורה השנייה'], ['chalon_window', 'Chalon: a number of lines', 'חלון: מספר שורות'], ['chalon_all', 'Chalon: every line after the first', 'חלון: כל השורות אחרי הראשונה'], ['chalon_opening_word', 'Chalon: line 2 starts under the second word (the window is the opening word)', 'חלון: השורה השנייה מתחילה מתחת למילה השנייה (החלון ברוחב מילת הפתיחה)'],
  ]),
  values('alignments', 'Alignments and last line', 'יישורים ושורה אחרונה', [
    ['justify', 'Justified (full line)', 'מלא'], ['right', 'Right', 'ימין'], ['center', 'Centre', 'מרכז'], ['left', 'Left', 'שמאל'],
    ['last:center', 'Centred last line', 'שורה אחרונה ממורכזת'], ['last:justify', 'Full last line', 'שורה אחרונה מלאה'],
    ['rtl', 'Right to left', 'מימין לשמאל'], ['ltr', 'Left to right', 'משמאל לימין'], ['auto', 'Automatic direction', 'כיוון אוטומטי'],
    ['leading:auto', 'Line spacing: automatic', 'ריווח: אוטומטי'], ['leading:fixed', 'Line spacing: fixed', 'ריווח: קבוע'], ['leading:proportional', 'Line spacing: proportional', 'ריווח: יחסי'],
    ['hyphen:none', 'No word breaking', 'בלי שבירת מילים'], ['hyphen:hebrew_maqaf', 'Break at maqaf', 'שבירה במקף'], ['hyphen:standard', 'Standard breaking', 'שבירה רגילה'],
  ]),
  values('folio-positions', 'Page-number and head positions', 'מיקומי מספר העמוד והכותרת', [
    ['top_outside', 'Top, outside corner', 'למעלה, פינה חיצונית'], ['top_center', 'Top, centre', 'למעלה, באמצע'], ['top_inside', 'Top, inside', 'למעלה, פנימי'],
    ['bottom_center', 'Bottom, centre', 'למטה, באמצע'], ['bottom_outside', 'Bottom, outside', 'למטה, חיצוני'], ['hidden', 'Hidden', 'מוסתר'],
  ]),
  values('daf-formats', 'Daf / amud numbering', 'מספור דף ועמוד', [
    ['dots', 'ב. / ב: (dots)', 'ב. / ב: (נקודות)'], ['amud_hebrew', 'ב ע״א / ב ע״ב', 'ב ע״א / ב ע״ב'], ['gematria', 'Hebrew letters (א, ב, ג)', 'אותיות (א, ב, ג)'], ['numbers', 'Numbers', 'ספרות'],
  ]),
  values('separators', 'Separators', 'מפרידים', [
    ['none', 'None', 'ללא'], ['colon', 'Colon', 'נקודתיים'], ['colon_dot', 'Colon and dot', 'נקודתיים ונקודה'], ['thin_rule', 'Thin rule', 'קו דק'],
    ['centered_diamond', 'Centred diamond', 'מעוין במרכז'], ['double_rule', 'Double rule', 'קו כפול'], ['scrolled_divider', 'Scroll divider', 'מפריד מסולסל'],
  ]),
  values('margin-commentaries', 'Margin commentaries', 'מפרשי שוליים', [
    ['ein_mishpat', 'Ein Mishpat', 'עין משפט'], ['ner_mitzvah', 'Ner Mitzvah', 'נר מצוה'], ['masoret_hashas', 'Masoret HaShas', 'מסורת הש״ס'], ['torah_or', 'Torah Or', 'תורה אור'],
    ['gilyon_hashas', 'Gilyon HaShas', 'גליון הש״ס'], ['hagahot_habach', 'Hagahot HaBach', 'הגהות הב״ח'], ['rabbeinu_chananel', 'Rabbeinu Chananel', 'רבינו חננאל'], ['ran', 'Ran', 'ר״ן'], ['maharsha', 'Maharsha', 'מהרש״א'],
  ]),
  values('page-zones', 'Zones of a Gemara page', 'אזורים בדף גמרא', [
    ['upper_collar', 'Upper collar (commentary above the Gemara)', 'צווארון עליון (מפרש מעל הגמרא)'], ['flanking_source', 'Beside the Gemara', 'לצד הגמרא'],
    ['single_side_wrap', 'Wrap on one side', 'עטיפה מצד אחד'], ['stepped_knee', 'Stepped knee', 'ברך מדורגת'],
    ['lower_split_commentary', 'Commentary split below', 'מפרש מפוצל למטה'], ['lower_full_span', 'Commentary across the foot', 'מפרש לרוחב התחתית'],
  ]),
  values('page-sizes', 'Page sizes', 'גדלי דף', [
    ['royal_holy_book', 'Royal sefer', 'ספר קודש מלכותי'], ['vilna_folio', 'Vilna folio', 'פוליו וילנא'], ['crown_quarto', 'Crown quarto', 'קוורטו כתר'], ['a4', 'A4', 'A4'], ['b5', 'B5', 'B5'],
    ['pocket', 'Pocket', 'כיס'], ['small_a5', 'A5', 'A5'], ['regular_17x24', '17 × 24 cm', '17 × 24 ס״מ'], ['wide_17x25', '17 × 25 cm', '17 × 25 ס״מ'], ['booklet_a4', 'A4 booklet', 'חוברת A4'],
    ['gemara_24x34', 'Gemara 24 × 34 cm', 'גמרא 24 × 34 ס״מ'], ['trim_6x9', '6 × 9 in', '6 × 9 אינץ׳'], ['trim_7x10', '7 × 10 in', '7 × 10 אינץ׳'], ['trim_letter', 'US Letter', 'לטר אמריקאי'], ['custom', 'Custom size', 'גודל מותאם'],
  ]),
  values('box-kinds', 'Custom boxes: roles, tiers and shapes', 'תיבות מותאמות: תפקידים, שכבות וצורות', [
    ['box:main_text', 'Main text box', 'תיבת טקסט ראשי'], ['box:commentary', 'Commentary box', 'תיבת מפרש'], ['box:header', 'Head box', 'תיבת כותרת'], ['box:footnote', 'Footnote box', 'תיבת הערות'], ['box:side_note', 'Side-note box', 'תיבת הערת צד'],
    ['tier:main_drush', 'Drush text', 'טקסט דרוש'], ['tier:rashi', 'Rashi', 'רש״י'], ['tier:tosafot', 'Tosafot', 'תוספות'], ['tier:side_gloss', 'Side gloss', 'הגהת צד'], ['tier:bottom_note', 'Bottom note', 'הערה תחתונה'],
    ['tier:marginal_citation', 'Margin citation', 'מראה מקום בשוליים'], ['tier:footer', 'Foot', 'תחתית'],
    ['shape:rectangle', 'Rectangle', 'מלבן'], ['shape:ellipse', 'Ellipse', 'אליפסה'], ['shape:l_shape', 'L shape', 'צורת ר'], ['shape:t_shape', 'T shape', 'צורת T'], ['shape:inverted_t', 'Inverted T', 'T הפוך'], ['shape:cross', 'Cross', 'צלב'], ['shape:custom', 'Own polygon', 'מצולע משלך'],
  ]),
  values('style-scopes', 'Where a change applies', 'היכן שינוי חל', [
    ['global', 'Every book', 'כל הספרים'], ['document', 'This book', 'הספר הזה'], ['role', 'One paragraph type', 'סוג פסקה אחד'], ['local_selection', 'The selection', 'הבחירה'],
    ['local_unit', 'One paragraph', 'פסקה אחת'], ['local_word', 'One word', 'מילה אחת'],
    ['GLOBAL_STYLE', 'Built-in style', 'סגנון מובנה'], ['PROJECT_STYLE', 'Book style', 'סגנון הספר'], ['LOCAL_OVERRIDE', 'Local change', 'שינוי מקומי'],
    ['book_default', 'Default layer', 'שכבת ברירת מחדל'], ['user_preset', 'User preset layer', 'שכבת תבנית משתמש'], ['project', 'Project layer', 'שכבת פרויקט'], ['local_override', 'Local layer', 'שכבה מקומית'],
  ]),
  values('yiddish-kinds', 'Yiddish paragraph kinds', 'סוגי פסקאות ביידיש', [
    ['tzenerene', 'Tz\'enah Ur\'enah', 'צאינה וראינה'], ['chassidic_commentary', 'Chassidic commentary', 'פירוש חסידי'], ['translation', 'Translation', 'תרגום'],
    ['biur', 'Biur', 'ביאור'], ['hebrew_source', 'Hebrew source', 'מקור עברי'], ['yiddish_text', 'Yiddish text', 'טקסט ביידיש'],
  ]),
  values('ornament-places', 'Ornament places', 'מקומות לעיטור', [
    ['chapter_opening', 'Chapter opening', 'פתיחת פרק'], ['topic_ending', 'Topic end', 'סוף עניין'], ['section_beginning', 'Section start', 'תחילת חלק'], ['header', 'Head', 'כותרת'], ['footer', 'Foot', 'תחתית'],
  ]),
  values('units', 'Units', 'יחידות מידה', [['pt', 'Points', 'נקודות'], ['mm', 'Millimetres', 'מילימטרים'], ['in', 'Inches', 'אינצ׳ים']]),
];

const frames = (): CatalogSection[] => [
  {
    id: 'first-word-frames', kind: 'registry', titleEn: 'First-word box frames', titleHe: 'מסגרות לתיבת המילה הראשונה',
    entries: [
      e('simple_frame', 'Simple frame', 'מסגרת פשוטה'), e('double_ornate', 'Double ornate frame', 'מסגרת כפולה מעוטרת'), e('crown_panel', 'Crown panel', 'לוחית כתר'),
      e('chumash_cartouche', 'Rounded cartouche', 'קרטוש מעוגל'), e('patterned_rect', 'Patterned frame (ticks)', 'מסגרת מדוגמת (קווים)'), e('stepped_frame', 'Stepped frame', 'מסגרת מדורגת'),
      e('corner_ornament', 'Corner ornaments', 'מסגרת עם עיטורי פינות'),
      ...ORNAMENT_FRAME_STYLES.map(s => e(s.id, s.nameEn, s.nameHe, s.descriptionEn, s.descriptionHe, `opening-frame(style=${s.id})`)),
    ],
  },
  {
    id: 'title-borders', kind: 'registry', titleEn: 'Title-page borders', titleHe: 'מסגרות לעמוד השער',
    entries: [...TITLE_PAGE_BORDER_STYLES, ...TITLE_PAGE_TEMPLATE_BORDER_STYLES].map(s => e(s.id, s.nameEn, s.nameHe, s.descriptionEn, s.descriptionHe)),
  },
  values('title-templates', 'Title-page templates', 'תבניות עמוד שער', [
    ['ornate_floral_double', 'Ornate floral double-frame', 'מסגרת פרחונית כפולה מעוטרת'], ['wide_pattern_band', 'Wide patterned band', 'רצועה רחבה בדוגמה'],
    ['baroque_scroll', 'Baroque scroll frame', 'מסגרת סלסולים בארוקית'], ['minimal_stepped', 'Minimal stepped-line frame', 'מסגרת מדורגת מינימלית'],
    ['frameless_minimal', 'Frameless minimal', 'ללא מסגרת — מינימלי'], ['bold_geometric_ring', 'Bold geometric ring-band (English)', 'רצועת טבעות גיאומטרית (אנגלית)'],
    ['bilingual_knot', 'Bilingual double-rule with knot corners', 'קו כפול דו־לשוני עם קשרי פינה'], ['thin_double_minimal', 'Thin double-rule minimal (English)', 'קו כפול דק מינימלי (אנגלית)'],
    ['orn-tp-foot-emblem', 'Ornament: foot emblem', 'עיטור: סמל תחתון'], ['orn-tp-top-medallion', 'Ornament: top medallion', 'עיטור: מדליון עליון'],
    ['orn-tp-leaf-divider', 'Ornament: leaf divider', 'עיטור: מפריד עלים'], ['orn-tp-ring-divider', 'Ornament: ring divider', 'עיטור: מפריד טבעות'],
  ]),
];

// ── 4. what the software knows how to do (rules with no single setting) ──

const capabilities: CatalogSection = {
  id: 'capabilities', kind: 'capability', titleEn: 'Built-in typesetting knowledge', titleHe: 'ידע עימוד מובנה',
  introEn: 'Rules the engines apply by themselves (trained from prints and the user\'s corrections).',
  introHe: 'כללים שהמנועים מפעילים בעצמם (אומנו מדפוסים ישנים ומתיקוני המשתמש).',
  entries: [
    e('cap:amud-per-page', 'One amud per page from דף headings', 'עמוד אחד בכל דף לפי כותרות "דף"', 'Each daf heading starts a new page; ב. / ב: folios.', 'כל כותרת דף פותחת עמוד חדש; מספור ב. / ב:.'),
    e('cap:knee-solver', 'Dynamic knee solver', 'פותר ברכיים דינמי', 'The Gemara widens below the commentaries in steps; Rashi inside, Tosafot outside, mirrored per amud.', 'הגמרא מתרחבת מתחת למפרשים במדרגות; רש״י בפנים, תוספות בחוץ, במראה לפי עמוד.'),
    e('cap:vilna-proportions', 'Vilna proportions from the print', 'פרופורציות וילנא מהדפוס', 'Measured column shares, sizes and line pitch of the Vilna Shas.', 'חלוקת טורים, גדלים וריווח שנמדדו בש״ס וילנא.', 'vilna-proportions'),
    e('cap:opening-frame', 'Framed first word of a masechta', 'המילה הראשונה של המסכת במסגרת', 'The word leaves the running text and sits in a frame at the top of the Gemara column.', 'המילה יוצאת מהטקסט הרץ ויושבת במסגרת בראש טור הגמרא.', 'opening-frame'),
    e('cap:knuth-plass', 'Best line breaks (whole paragraph)', 'שבירת שורות מיטבית (פסקה שלמה)', 'Line breaks chosen for the whole paragraph, not line by line.', 'שבירת השורות נבחרת לכל הפסקה ולא שורה אחר שורה.'),
    e('cap:kashya', 'Line fill-up by word spaces (kashya) or letter stretching', 'מילוי שורה ברווחי מילים (כשיא) או במתיחת אותיות', 'Full lines without hyphens, the classical Hebrew way.', 'שורות מלאות בלי מקפים, כמו בספר הקלאסי.', 'kashya'),
    e('cap:teamim', 'Clearance for vowels and cantillation', 'מרווח לניקוד ולטעמים', 'Lines with taamim get room above and below.', 'שורות עם טעמים מקבלות מקום מעל ומתחת.'),
    e('cap:bidi', 'Mixed Hebrew / Latin lines', 'שורות מעורבות עברית ולועזית', 'Each run in its own direction inside an RTL line.', 'כל קטע בכיוון שלו בתוך שורה מימין לשמאל.'),
    e('cap:front-matter', 'Front matter on its own full-width pages', 'הקדמות והסכמות בעמודים נפרדים ברוחב מלא', 'Hakdama / haskamot in one column on their own pages; each haskama fitted to one page.', 'הקדמה והסכמות בטור אחד בעמודים משלהן; כל הסכמה מכווצת לעמוד אחד.'),
    e('cap:numbering-after-front', 'Page numbers start after the front matter', 'המספור מתחיל אחרי ההקדמות', undefined, undefined),
    e('cap:topic-head', 'Topic in the head (parsha / Yom Tov)', 'הנושא בכותרת (פרשה / יום טוב)', 'The latest parsha or section heading goes in the centre of the head; never the book title twice.', 'הפרשה או הכותרת האחרונה במרכז הכותרת; לעולם לא שם הספר פעמיים.'),
    e('cap:heading-never-ends-column', 'A heading never ends a column or page', 'כותרת לעולם לא בסוף טור או עמוד', 'Headings keep with the text after them.', 'כותרת נשמרת עם הטקסט שאחריה.'),
    e('cap:widow-orphan', 'Widow and orphan balancing', 'איזון שורות אלמנות ויתומות', 'Single lines are moved so no page starts or ends with one; a move is made only if the line fits as it is.', 'שורות בודדות מועברות כך שאף עמוד לא פותח או נגמר בהן; העברה רק אם השורה נכנסת כמות שהיא.'),
    e('cap:column-balance', 'Balanced columns', 'טורים מאוזנים', 'The last page\'s columns end level.', 'טורי העמוד האחרון מסתיימים באותו גובה.'),
    e('cap:catchword', 'Catchword (the next page\'s first word)', 'מילת קישור (המילה הראשונה בעמוד הבא)', undefined, undefined, 'catchword'),
    e('cap:sefer-type-isolation', 'Each sefer type keeps only its own rules', 'כל סוג ספר שומר רק את כלליו', 'A Chumash never keeps Gemara rules; a new type starts from a clean design.', 'חומש לעולם לא שומר כללי גמרא; סוג חדש מתחיל מעיצוב נקי.'),
    e('cap:import-classifier', 'Recognising the sefer type of a Word file', 'זיהוי סוג הספר מקובץ וורד', 'Gemara, Chumash, Mishnah, halacha, Siddur, Chassidus, Mussar, Yiddish — and the trained design for it.', 'גמרא, חומש, משנה, הלכה, סידור, חסידות, מוסר, יידיש — והעיצוב המאומן לו.'),
    e('cap:brace-tags', 'Word style tags ({9..9}, {2..2}, {key: value})', 'תגיות סגנון בוורד ({9..9}, {2..2}, {key: value})', 'Tagged text in Word is read as headings, commentaries and settings.', 'טקסט מתויג בוורד נקרא ככותרות, מפרשים והגדרות.'),
    e('cap:role-detection', 'Paragraph-type detection (dibbur, siman, heading, Rashi …)', 'זיהוי סוג פסקה (דיבור, סימן, כותרת, רש״י …)'),
    e('cap:title-page-detection', 'Title page found in the Word file', 'זיהוי עמוד השער מקובץ הוורד'),
    e('cap:hebrew-folios', 'Hebrew page numbers (gematria, daf and amud)', 'מספור עברי (גימטריה, דף ועמוד)'),
    e('cap:ornament-frames', 'Ornament frames drawn as vectors', 'מסגרות עיטור כקווים וקטוריים', 'The same drawing in the editor and the PDF.', 'אותו ציור בעורך וב-PDF.'),
    e('cap:feature-strings', 'Feature strings', 'מחרוזות תכונה', 'Every rule as a reusable string; a book\'s strings are read, added, removed, typed, copied from a sefer type, and saved in templates.', 'כל כלל כמחרוזת לשימוש חוזר; קריאה, הוספה, הסרה, הקלדה, העתקה מסוג ספר ושמירה בתבניות.'),
    e('cap:background-layout', 'Layout in the background (no freezing)', 'עימוד ברקע (בלי קפיאה)'),
    e('cap:export-pdf', 'PDF export (book, range, print-ready)', 'ייצוא PDF (ספר, טווח, מוכן לדפוס)'),
    e('cap:export-idml', 'InDesign (IDML) export', 'ייצוא לאינדיזיין (IDML)'),
    e('cap:export-word', 'Word export (right-to-left rules)', 'ייצוא לוורד (כללי ימין לשמאל)'),
    e('cap:keter-file', 'Project file (.keter) and templates (.keter-template.json)', 'קובץ פרויקט (.keter) ותבניות (.keter-template.json)'),
    e('cap:wraparound', 'Wraparound cover with computed spine', 'כריכה מלאה עם שדרה מחושבת'),
    e('cap:qa', 'Checks: overlaps, Shas QA, proofreading, fix list', 'בדיקות: חפיפות, בדיקת ש״ס, הגהה, רשימת תיקונים'),
    e('cap:editing', 'Editing on the page, story editor, search and replace, undo / redo, autosave', 'עריכה על הדף, עורך טקסט, חיפוש והחלפה, ביטול / חזרה, שמירה אוטומטית'),
    e('cap:ai', 'AI assistant (layout commands in words)', 'עוזר AI (פקודות עימוד במילים)'),
  ],
};

/**
 * The book specification (book-spec.ts): the user's settings sheet and
 * Keter's own book settings, one section per category of the custom-sefer
 * setup — each a string: `id(value)`.
 */
const bookSpecSections = (): CatalogSection[] => SPEC_CATEGORIES.map((c, i) => ({
  id: `spec-${c.id}`, kind: 'registry' as const,
  titleEn: `Book specification ${c.inWizard ? `${i + 1}` : '·'} — ${c.en}`, titleHe: `מפרט הספר ${c.inWizard ? `${i + 1}` : '·'} — ${c.he}`,
  introEn: c.descEn, introHe: c.descHe,
  entries: specItemsIn(c.id).map(it => {
    const st = it.status === 'live' ? ['used by the layout', 'משפיע על העימוד'] : it.status === 'builtin' ? ['the engine always does this', 'כך המנוע עושה תמיד'] : ['saved with the book, not used in the layout yet', 'נשמר עם הספר, עוד לא משפיע על העימוד'];
    const vals = it.choices ? it.choices.map(x => [x.en, x.he]) : null;
    const src = 'sheetRow' in it.source ? `sheet row ${it.source.sheetRow}` : 'Keter';
    const srcHe = 'sheetRow' in it.source ? `שורה ${it.source.sheetRow} בגיליון` : 'כתר';
    return e(`spec:${it.id}`, it.en, it.he,
      `${st[0]}${vals ? ` · ${vals.map(v => v[0]).join(' / ')}` : it.unit ? ` · ${it.unit}` : ''} · ${src}`,
      `${st[1]}${vals ? ` · ${vals.map(v => v[1]).join(' / ')}` : ''} · ${srcHe}`,
      `${it.id}(…)`);
  }),
}));

/** The whole catalog, in reading order. */
export function capabilityCatalog(): CatalogSection[] {
  return [
    seferTypes(), seferTypeRules(), trainedDesigns(), engines, contentRoles, featureStrings(),
    page, letters, paragraph, blockSpacing, columns, headFoot, gemara, footnotes, custom, titlePage,
    ...optionValues(), ...frames(), ...bookSpecSections(), capabilities,
  ];
}
