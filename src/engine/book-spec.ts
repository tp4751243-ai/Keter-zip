/**
 * The book specification (v0.10.39): every setting of the user's
 * specification sheet (book-spec-sheet.ts, 250 rows with stable variable
 * names) plus Keter's own book-level settings, organised in the user's
 * sixteen categories — the order a custom sefer is set up in:
 *
 *   page layout · paragraph layout · spacing · margins · header · footer ·
 *   footnotes · hakdama · haskama · index · title page · inner title page ·
 *   back credits page · spine · page numbering · designs
 *
 * (plus "export and checks" for the output / preflight / import rows,
 * which are not part of the book's look).
 *
 * Every item is a string too: `page.width(170)`, `notes.restart(פרק)`,
 * `para.hangingIndent(18)` — parseFeatureString accepts any id here.
 *
 * Status of each item, stated honestly:
 *  - 'live'    the page engines read it (read / write wired to the settings);
 *  - 'builtin' the engines always do this (the value is recorded);
 *  - 'planned' saved with the book and shown, but no engine reads it yet.
 */
import type { ProfessionalDesignSettings, ParagraphStyleSettings, CharacterStyleSettings } from '../types/design-settings';
import type { ContentRole, HeaderFolioPosition } from '../types/typesetter';
import { DesignSettingsEngine as E } from './design-settings-engine';
import { SPEC_SHEET } from './book-spec-sheet';

export type SpecValue = string | number | boolean;

export type SpecCategoryId =
  | 'page_layout' | 'paragraph_layout' | 'spacing' | 'margins' | 'header' | 'footer' | 'footnotes'
  | 'hakdama' | 'haskama' | 'index' | 'title_page' | 'inner_title_page' | 'back_credits' | 'spine'
  | 'page_numbering' | 'designs' | 'export';

export interface SpecCategory {
  id: SpecCategoryId;
  he: string;
  en: string;
  descHe: string;
  descEn: string;
  /** Part of the custom-sefer setup (the export group is optional). */
  inWizard: boolean;
}

/** The user's sixteen categories, in the order the setup walks them. */
export const SPEC_CATEGORIES: ReadonlyArray<SpecCategory> = Object.freeze([
  { id: 'page_layout', he: 'פריסת עמוד', en: 'Page layout', descHe: 'גודל הדף, מנוע העימוד, טורים, זרמי טקסט וצורת הדף.', descEn: 'Page size, page engine, columns, text streams and the shape of the page.', inWizard: true },
  { id: 'paragraph_layout', he: 'פריסת פסקה', en: 'Paragraph layout', descHe: 'אותיות, יישור, הזחה וחלון, שבירת שורות, ניקוד, דיבור המתחיל.', descEn: 'Letters, alignment, indent and chalon, line breaking, nikud, dibbur hamatchil.', inWizard: true },
  { id: 'spacing', he: 'ריווח', en: 'Spacing', descHe: 'ריווח שורות, רווח בין פסקאות, בין מילים ובין אותיות, מילוי שורה.', descEn: 'Line spacing, space between paragraphs, words and letters, line fill-up.', inWizard: true },
  { id: 'margins', he: 'שוליים', en: 'Margins', descHe: 'שוליים, גלישה, הערות צד ועמודות צד.', descEn: 'Margins, bleed, side notes and side columns.', inWizard: true },
  { id: 'header', he: 'כותרת עליונה', en: 'Header', descHe: 'סוג הכותרת הרצה, תוכנה, מיקומה וכותרות הפרקים.', descEn: 'Running-head type, content, position, and chapter headings.', inWizard: true },
  { id: 'footer', he: 'כותרת תחתונה', en: 'Footer', descHe: 'שורת התחתית, מילת קישור ותוכן תחתון.', descEn: 'The foot line, catchword and foot content.', inWizard: true },
  { id: 'footnotes', he: 'הערות שוליים', en: 'Footnotes', descHe: 'הערות, סימני הפניה ועוגנים, מראי מקומות והגהות.', descEn: 'Notes, reference marks and anchors, cross-references and glosses.', inWizard: true },
  { id: 'hakdama', he: 'הקדמה', en: 'Hakdama (introduction)', descHe: 'עמודי ההקדמה וההקדשות.', descEn: 'The introduction and dedication pages.', inWizard: true },
  { id: 'haskama', he: 'הסכמות', en: 'Haskamos (approbations)', descHe: 'עמודי ההסכמות.', descEn: 'The approbation pages.', inWizard: true },
  { id: 'index', he: 'מפתחות ותוכן', en: 'Index and contents', descHe: 'תוכן העניינים, מפתחות ולוחות.', descEn: 'Table of contents, indexes and tables.', inWizard: true },
  { id: 'title_page', he: 'עמוד שער', en: 'Title page', descHe: 'השער הראשי של הספר.', descEn: 'The book\'s main title page.', inWizard: true },
  { id: 'inner_title_page', he: 'שער פנימי', en: 'Inner title page', descHe: 'שער פנימי לפני גוף הספר.', descEn: 'An inner title page before the body of the book.', inWizard: true },
  { id: 'back_credits', he: 'עמוד קרדיטים אחורי', en: 'Back credits page', descHe: 'פרטי הדפוס, זכויות ותודות בסוף הספר.', descEn: 'Printer, rights and thanks at the end of the book.', inWizard: true },
  { id: 'spine', he: 'שדרה', en: 'Spine', descHe: 'השדרה והכריכה המלאה להדפסה.', descEn: 'The spine and the wraparound print cover.', inWizard: true },
  { id: 'page_numbering', he: 'מספור עמודים', en: 'Page numbering', descHe: 'סוג המספור, דף ועמוד, מיקום ותחילת המספור.', descEn: 'Numbering style, daf and amud, position and where numbering starts.', inWizard: true },
  { id: 'designs', he: 'עיצובים', en: 'Designs', descHe: 'מסגרות, עיטורים, מפרידים ותיבת המילה הראשונה.', descEn: 'Frames, ornaments, separators and the first-word box.', inWizard: true },
  { id: 'export', he: 'ייצוא ובקרה', en: 'Export and checks', descHe: 'הגדרות PDF, בדיקות לפני הדפסה וייבוא.', descEn: 'PDF settings, preflight checks and import.', inWizard: false },
]);

export interface SpecChoice { value: string; he: string; en: string }

export interface SpecItem {
  id: string;
  category: SpecCategoryId;
  he: string;
  en: string;
  type: 'number' | 'boolean' | 'choice' | 'text' | 'font' | 'color';
  choices?: ReadonlyArray<SpecChoice>;
  unit?: 'mm' | 'pt' | '%' | 'em/1000' | 'lines' | 'pages' | 'words' | 'dpi';
  default?: SpecValue;
  status: 'live' | 'builtin' | 'planned';
  /** From the user's sheet (row number and its category), or Keter's own. */
  source: { sheetRow: number; sheetCategory: string; valuesHe: string; note?: string } | { keter: true };
  /** The user marked it (e.g. "זייער וויכטיג" — very important). */
  important?: boolean;
  read?: (s: ProfessionalDesignSettings) => SpecValue | undefined;
  write?: (s: ProfessionalDesignSettings, v: SpecValue) => ProfessionalDesignSettings;
}

// ── English names of the sheet's settings ───────────────────────────────────

const EN: Record<string, string> = {
  'page.width': 'Page width', 'page.height': 'Page height', 'page.orientation': 'Page orientation', 'margin.top': 'Top margin', 'margin.bottom': 'Bottom margin',
  'margin.inside': 'Inside margin', 'margin.outside': 'Outside margin', 'page.facing': 'Facing pages', 'page.bindingDirection': 'Binding direction', 'page.bleed': 'Bleed',
  'page.slug': 'Slug area', 'page.columns': 'Columns', 'page.gutter': 'Gap between columns', 'grid.baselineIncrement': 'Baseline grid increment', 'grid.baselineStart': 'Baseline grid start',
  'doc.units': 'Units', 'doc.startPage': 'First page number', 'doc.startSide': 'First page side',
  'char.fontFamily': 'Font', 'char.fontStyle': 'Font style', 'char.fontSize': 'Font size', 'char.leading': 'Line spacing', 'char.tracking': 'Letter spacing (tracking)', 'char.color': 'Colour',
  'char.underline': 'Underline', 'char.language': 'Language', 'char.ligatures': 'Ligatures', 'char.otFeatures': 'OpenType features', 'char.direction': 'Text direction',
  'marks.showNiqqud': 'Show nikud', 'marks.showTeamim': 'Show cantillation (taamim)', 'marks.niqqudColor': 'Nikud colour', 'marks.teamimColor': 'Taamim colour',
  'marks.extraLeading': 'Extra line spacing when there is nikud', 'marks.collisionAvoidance': 'Keep marks of adjacent lines apart', 'marks.meteg': 'Show meteg',
  'para.align': 'Alignment', 'para.lastLineAlign': 'Last line alignment', 'para.firstIndent': 'First-line indent', 'para.rightIndent': 'Right indent', 'para.leftIndent': 'Left indent',
  'para.hangingIndent': 'Hanging indent (chalon)', 'para.spaceBefore': 'Space before paragraph', 'para.spaceAfter': 'Space after paragraph', 'para.dropCapLines': 'Drop cap: lines',
  'para.dropCapChars': 'Drop cap: letters', 'para.direction': 'Paragraph direction', 'para.ruleAbove': 'Rule above the paragraph', 'para.ruleBelow': 'Rule below the paragraph',
  'para.shading': 'Paragraph shading', 'para.border': 'Paragraph frame', 'para.tabs': 'Tab stops', 'para.numbering': 'Numbering and bullets', 'para.nextStyle': 'Next paragraph style', 'para.basedOn': 'Based on style',
  'just.wordSpaceMin': 'Word spacing: minimum', 'just.wordSpaceDesired': 'Word spacing: desired', 'just.wordSpaceMax': 'Word spacing: maximum', 'just.letterSpaceMin': 'Letter spacing: minimum',
  'just.letterSpaceDesired': 'Letter spacing: desired', 'just.letterSpaceMax': 'Letter spacing: maximum', 'just.stretchLetters': 'Letters that may be stretched', 'just.maxStretch': 'Maximum stretch of a letter',
  'just.maxStretchPerLine': 'Stretched letters per line', 'just.stretchPosition': 'Where to stretch', 'just.priority': 'Order of justification methods', 'just.singleWord': 'Single-word line alignment',
  'just.composer': 'Line breaker (line by line / whole paragraph)', 'just.fitnessPenalty': 'Penalty for uneven line density',
  'break.afterMaqaf': 'Break after maqaf', 'break.afterSlash': 'Break after slash', 'break.noBreakDivineName': 'Never break inside a Divine Name', 'break.noBreakAbbrev': 'Never break inside an abbreviation',
  'break.noBreakNumber': 'Never break between a number and its word', 'break.noBreakList': 'Phrases that must not be split', 'break.minLastLine': 'Minimum last-line length',
  'break.noSingleWordLastLine': 'No single word on a last line', 'break.stackedWordsWarning': 'Warn on the same word starting lines',
  'page.orphans': 'Minimum orphan lines', 'page.widows': 'Minimum widow lines', 'para.keepWithNext': 'Keep with next paragraph', 'para.keepTogether': 'Keep all lines together', 'para.startOn': 'Paragraph starts on',
  'frame.verticalJustify': 'Vertical justification', 'frame.maxVerticalStretch': 'Maximum vertical stretch', 'para.alignToGrid': 'Snap to the baseline grid', 'frame.balanceLastPage': 'Balance the last page\'s columns',
  'section.insertBlank': 'Blank page before a new chapter',
  'notes.seriesCount': 'Number of note series', 'notes.seriesOrder': 'Order of the series', 'notes.numberFormat': 'Numbering of a series', 'notes.restart': 'Restart numbering', 'notes.refSize': 'Reference mark size',
  'notes.refRaise': 'Reference mark raise', 'notes.refFont': 'Reference mark font', 'notes.textFont': 'Note text font', 'notes.layout': 'Notes layout', 'notes.separator': 'Separator rule',
  'notes.spaceAbove': 'Space above the notes', 'notes.allowSplit': 'Split a note across pages', 'notes.minLinesBeforeSplit': 'Minimum lines before a split', 'notes.maxArea': 'Maximum area for notes',
  'sidenotes.side': 'Side', 'sidenotes.width': 'Side-note width', 'sidenotes.gap': 'Gap from the text', 'sidenotes.alignToAnchor': 'Align to the anchor line', 'sidenotes.collision': 'When side notes collide',
  'num.style': 'Numbering style', 'num.geresh': 'Geresh and gershayim', 'num.tetVav': 'Writing 15 and 16', 'num.thousands': 'Thousands', 'num.pagePosition': 'Page number position', 'num.pageFont': 'Page number font',
  'num.pageDecoration': 'Decoration around the page number', 'num.levelStyles': 'Numbering per level',
  'header.content': 'Running-head content', 'header.position': 'Running-head position', 'header.mirror': 'Different content on right and left pages', 'header.hideOnFirst': 'Hide on a chapter\'s first page',
  'header.hideOnBlank': 'Hide on a blank page', 'header.rule': 'Rule under the head', 'heading.levelStyles': 'Style per heading level', 'heading.newPageLevels': 'New page per heading level',
  'typo.quotes': 'Quotation marks', 'typo.geresh': 'Geresh', 'typo.maqaf': 'Maqaf', 'typo.autoReplace': 'Automatic replacements', 'typo.mirrorBrackets': 'Mirrored brackets', 'typo.fallbackFont': 'Fallback font for Latin and digits',
  'output.pdfStandard': 'PDF standard', 'output.resolution': 'Image resolution', 'output.compression': 'Image compression', 'output.fontEmbed': 'Font embedding', 'output.cropMarks': 'Crop marks',
  'output.bleedMarks': 'Bleed marks', 'output.registrationMarks': 'Registration marks', 'output.colorBars': 'Colour bars', 'output.pageRange': 'Page range', 'output.spreads': 'Pages or spreads',
  'output.imposition': 'Imposition', 'output.hyperlinks': 'Internal links', 'output.metadata': 'Metadata',
  'preflight.overset': 'Warn on overset text', 'preflight.justViolation': 'Warn when justification limits are exceeded', 'preflight.missingGlyphs': 'Warn on missing glyphs',
  'preflight.anchorDistance': 'Warn when a commentary is far from its anchor', 'preflight.highlightLoose': 'Highlight loose lines',
  'import.tagMap': 'Tag-to-style mapping', 'import.normalize': 'Unicode normalisation', 'import.cleanup': 'Clean-up rules', 'import.grep': 'GREP find and replace',
  'stream.name': 'Stream name', 'stream.type': 'Stream type', 'stream.priority': 'Priority', 'stream.position': 'Position', 'stream.columns': 'Columns', 'stream.runIn': 'Run-in paragraph',
  'stream.font': 'Font', 'stream.titleText': 'Stream title text', 'stream.titleMode': 'Stream title shown', 'stream.continuedMark': 'Continuation mark', 'stream.maxLag': 'Allowed lag behind the main text',
  'stream.minLines': 'Minimum lines on a page', 'stream.allowBeforeAnchor': 'May appear before its anchor', 'stream.featherMax': 'Vertical fill: maximum', 'stream.featherPriority': 'Vertical fill: priority',
  'stream.niqqudLevel': 'Nikud level of the stream',
  'layout.template': 'Page template', 'layout.mirrorSides': 'Swap sides between amud aleph and bet', 'layout.linesBeforeWrap': 'Lines before the main text wraps', 'layout.mainMinWidth': 'Minimum main-text width',
  'layout.commentaryMinWidth': 'Minimum commentary width', 'layout.hGap': 'Horizontal gap between streams', 'layout.vGap': 'Vertical gap between streams', 'layout.separator': 'Rule between streams',
  'layout.balanceBottom': 'Balance the page foot', 'layout.fillPolicy': 'How empty space is filled', 'layout.openingWordSize': 'Opening: first-word size', 'layout.openingFrame': 'Opening: frame or ornament',
  'layout.openingLines': 'Opening: height in lines', 'layout.commentaryOpening': 'Opening: enlarged word in the commentaries', 'layout.originalPageMark': 'Mark of the original page division',
  'layout.sideColumns': 'Side columns (Ein Mishpat, Masoret HaShas)', 'layout.bottomSectionsOrder': 'Order of the sections at the page foot',
  'anchor.markerType': 'Marker type per commentary', 'anchor.brackets': 'Brackets per commentary', 'anchor.size': 'Marker size', 'anchor.raise': 'Marker raise', 'anchor.font': 'Marker font',
  'anchor.position': 'Marker position', 'anchor.stackOrder': 'Order of markers on one word', 'anchor.stackGap': 'Gap between markers', 'anchor.restart': 'Restart marker numbering', 'anchor.inMargin': 'Marker in the margin instead of the text',
  'dh.font': 'Dibbur font', 'dh.size': 'Dibbur size', 'dh.weight': 'Dibbur weight', 'dh.endMark': 'Dibbur end mark', 'dh.spaceAfter': 'Space after the dibbur', 'dh.newLine': 'Each dibbur on a new line',
  'dh.maxWords': 'Maximum words before shortening', 'dh.separator': 'Separator between dibburim',
  'mix.baseStyle': 'Combined commentary: base-text style', 'mix.explanationStyle': 'Combined commentary: explanation style', 'mix.displayMode': 'Display mode',
  'gemara.niqqudLevel': 'Gemara nikud level', 'gemara.punctuation': 'Gemara punctuation', 'gemara.paragraphs': 'Gemara divided into paragraphs', 'gemara.paragraphGap': 'Space between Gemara paragraphs',
  'gemara.sideHeadings': 'Gemara side headings', 'gemara.abbrevMode': 'Opening abbreviations', 'gemara.abbrevExceptions': 'Abbreviations never opened',
  'code.simanHeader': 'Siman heading', 'code.seifNumPosition': 'Seif number position', 'code.seifNewLine': 'Each seif on a new line', 'code.seifCountHeader': '"Containing X seifim" heading',
  'code.commentaryOrder': 'Order of the nos\'ei kelim', 'code.sakFormat': 'Se\'if katan format', 'code.shaarHatziyunPosition': 'Sha\'ar HaTziyun position', 'code.rambamHeaders': 'Rambam halachot and chapter headings',
  'code.rambamCommentaryOrder': 'Order of the Rambam commentaries', 'code.mishnaNumPosition': 'Mishnah number position', 'code.bartenuraPosition': 'Bartenura position',
  'theader.shas': 'Shas head content', 'theader.perekName': 'Perek name in the head', 'theader.simanRange': 'Siman and seif range on the page', 'theader.chumash': 'Chumash head content',
  'theader.workVsBase': 'Name of the work vs. the book studied',
  'tnum.dafFormat': 'Daf and amud format', 'tnum.dafPosition': 'Daf mark position', 'tnum.dual': 'Dual numbering (original and internal)',
  'ref.format': 'Reference format', 'ref.position': 'Reference position', 'ref.font': 'Reference font and size', 'ref.lineNumbers': 'Line numbers in the margin',
  'hagah.mark': 'Gloss mark in the text', 'hagah.deletion': 'Deletion mark', 'hagah.addition': 'Addition mark', 'hagah.apparatusMode': 'Variant readings apparatus',
  'divine.display': 'Divine Names display', 'divine.perStream': 'Separate setting per stream', 'divine.noBreak': 'Never break a Divine Name across lines or pages',
  'special.haskamot': 'Haskamos layout', 'special.dedications': 'Dedications and donors', 'special.indexSources': 'Index of sources', 'special.indexTopics': 'Index of topics', 'special.indexNames': 'Index of names',
  'special.abbrevTable': 'Table of abbreviations', 'special.dafTable': 'Table of daf divisions', 'special.toc': 'Table of contents',
};

/** English for the sheet's value words. */
const EN_CHOICE: Record<string, string> = {
  'כן': 'yes', 'לא': 'no', 'לאורך': 'portrait', 'לרוחב': 'landscape', 'ימין לשמאל': 'right to left', 'שמאל לימין': 'left to right', 'מ״מ': 'mm', 'נקודות': 'points', 'צ׳יצרו': 'cicero',
  'זוגי': 'even', 'אי-זוגי': 'odd', 'רגיל': 'regular', 'מודגש': 'bold', 'נטוי': 'italic', 'עברית': 'Hebrew', 'ארמית': 'Aramaic', 'יידיש': 'Yiddish', 'לועזית': 'Latin script', 'RTL': 'RTL', 'LTR': 'LTR',
  'ימין': 'right', 'שמאל': 'left', 'מרכז': 'centre', 'מיושר': 'justified', 'סוף שורה': 'line end', 'מילה אחרונה': 'last word', 'כל מקום': 'anywhere', 'שורה אחר שורה': 'line by line', 'פסקה שלמה': 'whole paragraph',
  'עמודה הבאה': 'next column', 'עמוד הבא': 'next page', 'למעלה': 'top', 'מאוזן': 'balanced', 'אותיות': 'letters', 'ספרות': 'digits', 'כוכביות': 'asterisks', 'גימטריה': 'gematria',
  'עמוד': 'page', 'פרק': 'chapter', 'סימן': 'siman', 'ללא': 'none', 'עמודה': 'one column', '2': '2', '3': '3', 'פסקה רציפה': 'run-in paragraph', 'פנימי': 'inside', 'חיצוני': 'outside',
  'דחיפה למטה': 'push down', 'הקטנה': 'shrink', 'התראה': 'warn', 'ט״ו ט״ז': 'ט״ו ט״ז', 'י״ה י״ו': 'י״ה י״ו', 'ה׳תשפ״ז': 'with thousands (ה׳תשפ״ז)', 'תשפ״ז': 'without thousands (תשפ״ז)', 'למטה': 'bottom',
  'העלאת עיצוב': 'upload a design', 'בחירה מהממשק': 'choose in the app', 'מחולק ימין שמאל': 'split right / left', 'מחובר': 'joined', 'ועוד....': 'more', '״ (עברי)': '״ (Hebrew)', 'לועזי': 'Latin',
  '׳ (עברי)': '׳ (Hebrew)', 'עברי ־': 'Hebrew ־', 'אוטומטי': 'automatic', 'ידני': 'manual', 'PDF/X-1a': 'PDF/X-1a', 'PDF/X-4': 'PDF/X-4', 'PDF/A': 'PDF/A', 'מלאה': 'full', 'חלקית': 'subset',
  'עמודים': 'pages', 'כפולות': 'spreads', 'NFC': 'NFC', 'מותאם': 'custom', 'יסוד': 'base text', 'מפרש': 'commentary', 'נושא כלים': 'nos\'ei kelim', 'הגהה': 'gloss', 'מראה מקום': 'cross-reference',
  'עליון': 'top', 'תחתון': 'bottom', 'שוליים': 'margin', 'סוף הספר': 'end of the book', 'ועוד ועוד...': 'more', 'כל עמוד': 'every page', 'תחילת קטע': 'section start', 'טקסט': 'text', 'סמל': 'symbol',
  'מותר': 'allowed', 'אסור': 'not allowed', 'רווח פסקה': 'paragraph space', 'מרווח שורות': 'line spacing', 'מלא': 'full', 'חלקי': 'partial', 'וילנא': 'Vilna', 'מקראות גדולות': 'Mikraot Gedolot',
  'שו״ע': 'Shulchan Aruch', 'רמב״ם': 'Rambam', 'משניות': 'Mishnayot', 'זרם הבא': 'next stream', 'מתיחה': 'stretch', 'השארה ריקה': 'leave empty', 'מסגרת': 'frame', 'קישוט': 'ornament', 'בתוך הטקסט': 'in the text',
  'אות': 'letter', 'מספר': 'number', 'כוכבית': 'asterisk', 'עיגול': 'circle', 'סוגי מספור לכל מפרש': 'numbering per commentary', '( )': '( )', '[ ]': '[ ]', '< >': '< >', '{ }': '{ }',
  'לפני המילה': 'before the word', 'אחרי המילה': 'after the word', 'דף': 'daf', 'משנה': 'mishnah', 'נקודה': 'full stop', 'נקודתיים': 'colon', 'וכו׳': 'etc.', 'רווח': 'space', 'שורה ריקה': 'blank line',
  'גופן אחר': 'another font', 'גודל אחר': 'another size', 'נקי': 'clean', 'משולב': 'combined', 'השארה': 'leave', 'פתיחה מלאה': 'open fully', 'בסוגריים': 'in brackets', 'בשוליים': 'in the margin',
  'כותרת': 'heading', 'מתחת למשנה ברורה': 'under the Mishnah Berurah', 'סוף סימן': 'end of siman', 'מתחת לכל משנה': 'under each mishnah', 'סוף פרק': 'end of chapter', 'מסכת': 'masechta',
  'דף ועמוד': 'daf and amud', 'ספר': 'book', 'פרשה': 'parsha', 'פרק ופסוק': 'chapter and verse', 'ב ע״א': 'ב ע״א', 'ב. ב:': 'ב. ב:', 'דף ב עמוד א': 'דף ב עמוד א', 'ראש העמוד': 'page top',
  '(ברכות דף ב ע״א)': '(ברכות דף ב ע״א)', 'סוגריים בטקסט': 'brackets in the text', 'הערות': 'notes', 'כל 5': 'every 5', 'כל 10': 'every 10',
  'סוגריים מרובעים': 'square brackets', 'סוגריים עגולים': 'round brackets', 'אחר': 'other', 'לפי שורה': 'per line', 'לפי מילה': 'per word', 'ה׳': 'ה׳', 'ד׳': 'ד׳', 'ה״': 'ה״',
  'מה נכנס ומה לא': 'what goes in', 'סוגריים': 'brackets', 'יקוק': 'יקוק (substitute)', 'אלקים': 'אלקים (substitute)',
  'ברכות ב א': 'Berakhot 2a as ברכות ב א', 'ברכות ב.': 'Berakhot 2a as ברכות ב.',
};

// ── where each sheet row goes among the sixteen categories ────────────────────

const SHEET_CATEGORY: Record<string, SpecCategoryId> = {
  'מסמך ועמוד': 'page_layout', 'תו': 'paragraph_layout', 'ניקוד וטעמים': 'paragraph_layout', 'פסקה': 'paragraph_layout', 'יישור ומרווחים': 'spacing', 'שבירת שורות': 'paragraph_layout',
  'שבירת עמודים': 'page_layout', 'הערות שוליים': 'footnotes', 'הערות צד': 'margins', 'מספור וגימטריה': 'page_numbering', 'כותרות': 'header', 'טיפוגרפיה ופיסוק': 'paragraph_layout',
  'פלט': 'export', 'בקרה': 'export', 'קלט': 'export', 'זרמי טקסט': 'page_layout', 'צורת הדף': 'page_layout', 'ציונים ועוגנים': 'footnotes', 'דיבור המתחיל': 'paragraph_layout',
  'שילוב גופנים': 'paragraph_layout', 'ניקוד ופיסוק בגמרא': 'paragraph_layout', 'שו״ע רמב״ם ומשניות': 'paragraph_layout', 'כותרות רצות תורניות': 'header', 'מספור תורני': 'page_numbering',
  'מראי מקומות': 'footnotes', 'הגהות וחילופי נוסח': 'footnotes', 'שמות קודש': 'paragraph_layout', 'עמודים מיוחדים': 'index',
};
const CATEGORY_OVERRIDE: Record<string, SpecCategoryId> = {
  'margin.top': 'margins', 'margin.bottom': 'margins', 'margin.inside': 'margins', 'margin.outside': 'margins', 'page.bleed': 'margins', 'page.slug': 'margins',
  'doc.startPage': 'page_numbering', 'doc.startSide': 'page_numbering',
  'char.leading': 'spacing', 'char.tracking': 'spacing', 'marks.extraLeading': 'spacing', 'para.spaceBefore': 'spacing', 'para.spaceAfter': 'spacing', 'gemara.paragraphGap': 'spacing',
  'dh.spaceAfter': 'spacing', 'anchor.stackGap': 'spacing', 'layout.hGap': 'spacing', 'layout.vGap': 'spacing', 'stream.featherMax': 'spacing', 'stream.featherPriority': 'spacing',
  'para.ruleAbove': 'designs', 'para.ruleBelow': 'designs', 'para.shading': 'designs', 'para.border': 'designs', 'layout.separator': 'designs',
  'layout.openingWordSize': 'designs', 'layout.openingFrame': 'designs', 'layout.openingLines': 'designs', 'layout.commentaryOpening': 'designs', 'num.pageDecoration': 'designs',
  'layout.sideColumns': 'margins', 'code.simanHeader': 'header', 'code.rambamHeaders': 'header', 'special.haskamot': 'haskama', 'special.dedications': 'hakdama',
  'layout.bottomSectionsOrder': 'footnotes',
};

// ── reading and writing the settings ──────────────────────────────────────

const MM = 72 / 25.4;
const r1 = (n: number) => Math.round(n * 10) / 10;
/**
 * v0.10.83 — the style the paragraph and letter settings edit. The book
 * settings screen edits a style (the source, a commentary, the notes…):
 * readSpecFor / writeSpecFor set it around one read or write. Outside them
 * it is the main source, as before.
 */
let styleTarget: ContentRole = 'main_source';
const main = (s: ProfessionalDesignSettings) => E.resolveStyle(s, { role: styleTarget });
const setMainPara = (s: ProfessionalDesignSettings, p: Partial<ParagraphStyleSettings>) => E.updateRoleParagraphStyle(s, styleTarget, p, 'user');
const setMainChar = (s: ProfessionalDesignSettings, c: Partial<CharacterStyleSettings>) => E.updateRoleCharacterStyle(s, styleTarget, c, 'user');
const geo = (s: ProfessionalDesignSettings) => s.pageLayout.geometry;
const setGeo = (s: ProfessionalDesignSettings, g: Record<string, number>) => E.updateLayoutSettings(s, { geometry: g }, 'user');
const num = (v: SpecValue) => (typeof v === 'number' ? v : Number(v));
const bool = (v: SpecValue) => v === true || v === 'true' || v === 'כן';

type Binding = Pick<SpecItem, 'read' | 'write' | 'unit' | 'type' | 'choices' | 'default'> & { status?: SpecItem['status'] };
const ch = (pairs: Array<[string, string, string]>): SpecChoice[] => pairs.map(([value, he, en]) => ({ value, he, en }));
const ALIGN = ch([['right', 'ימין', 'right'], ['left', 'שמאל', 'left'], ['center', 'מרכז', 'centre'], ['justify', 'מיושר', 'justified']]);
const FOLIO_POS = ch([['top_outside', 'למעלה, בחוץ', 'top outside'], ['top_center', 'למעלה, באמצע', 'top centre'], ['top_inside', 'למעלה, בפנים', 'top inside'], ['bottom_center', 'למטה, באמצע', 'bottom centre'], ['bottom_outside', 'למטה, בחוץ', 'bottom outside'], ['hidden', 'מוסתר', 'hidden']]);

/** A setting the engines read straight from the book's saved spec values. */
const specOnly = (id: string, type: SpecItem['type']): Binding => ({
  type,
  status: 'live',
  read: s => s.bookSpec?.[id] as SpecValue | undefined,
  write: (s, v) => ({ ...s, bookSpec: { ...(s.bookSpec ?? {}), [id]: v } }),
});

const LIVE: Record<string, Binding> = {
  'page.width': { unit: 'mm', type: 'number', read: s => r1(geo(s).pageWidth / MM), write: (s, v) => setGeo(s, { pageWidth: num(v) * MM }) },
  'page.height': { unit: 'mm', type: 'number', read: s => r1(geo(s).pageHeight / MM), write: (s, v) => setGeo(s, { pageHeight: num(v) * MM }) },
  'page.orientation': { type: 'choice', choices: ch([['portrait', 'לאורך', 'portrait'], ['landscape', 'לרוחב', 'landscape']]), read: s => s.pageLayout.orientation, write: (s, v) => E.updatePageLayout(s, { orientation: String(v) as 'portrait' }, 'user').settings },
  'margin.top': { unit: 'mm', type: 'number', read: s => r1(geo(s).marginTop / MM), write: (s, v) => setGeo(s, { marginTop: num(v) * MM }) },
  'margin.bottom': { unit: 'mm', type: 'number', read: s => r1(geo(s).marginBottom / MM), write: (s, v) => setGeo(s, { marginBottom: num(v) * MM }) },
  'margin.inside': { unit: 'mm', type: 'number', read: s => r1(geo(s).marginInside / MM), write: (s, v) => setGeo(s, { marginInside: num(v) * MM }) },
  'margin.outside': { unit: 'mm', type: 'number', read: s => r1(geo(s).marginOutside / MM), write: (s, v) => setGeo(s, { marginOutside: num(v) * MM }) },
  'page.facing': { type: 'boolean', read: s => s.pageLayout.mirrorMargins, write: (s, v) => E.updatePageLayout(s, { mirrorMargins: bool(v) }, 'user').settings },
  'page.columns': { type: 'number', read: s => s.pageLayout.columnCount, write: (s, v) => E.updatePageLayout(s, { columnCount: Math.max(1, Math.min(3, Math.round(num(v)))) as 1 }, 'user').settings },
  'page.gutter': { unit: 'mm', type: 'number', read: s => r1(s.pageLayout.columnGutterPt / MM), write: (s, v) => E.updatePageLayout(s, { columnGutterPt: num(v) * MM }, 'user').settings },
  'char.fontFamily': { type: 'font', read: s => main(s).character.fontFamily, write: (s, v) => setMainChar(s, { fontFamily: String(v) }) },
  'char.fontStyle': { type: 'choice', choices: ch([['regular', 'רגיל', 'regular'], ['bold', 'מודגש', 'bold'], ['italic', 'נטוי', 'italic']]), read: s => (main(s).character.isBold ? 'bold' : main(s).character.isItalic ? 'italic' : 'regular'), write: (s, v) => setMainChar(s, { isBold: v === 'bold', isItalic: v === 'italic' }) },
  'char.fontSize': { unit: 'pt', type: 'number', read: s => main(s).character.fontSizePt, write: (s, v) => setMainChar(s, { fontSizePt: num(v) }) },
  'char.leading': { unit: 'pt', type: 'number', read: s => r1(main(s).paragraph.leadingPt), write: (s, v) => setMainPara(s, { leadingPt: num(v), lineSpacingRatio: Math.round((num(v) / Math.max(1, main(s).character.fontSizePt)) * 1000) / 1000 }) },
  'char.tracking': { unit: 'em/1000', type: 'number', read: s => Math.round((main(s).character.trackingEm ?? 0) * 1000), write: (s, v) => setMainChar(s, { trackingEm: num(v) / 1000 }) },
  'char.color': { type: 'color', read: s => main(s).character.textColor, write: (s, v) => setMainChar(s, { textColor: String(v) }) },
  'char.underline': { type: 'boolean', read: s => main(s).character.isUnderline, write: (s, v) => setMainChar(s, { isUnderline: bool(v) }) },
  'char.ligatures': { type: 'boolean', read: s => main(s).character.openTypeFeatures?.ligatures !== false, write: (s, v) => setMainChar(s, { openTypeFeatures: { ...(main(s).character.openTypeFeatures ?? {}), ligatures: bool(v) } as CharacterStyleSettings['openTypeFeatures'] }) },
  'char.direction': { type: 'choice', choices: ch([['rtl', 'RTL', 'RTL'], ['ltr', 'LTR', 'LTR']]), read: s => main(s).paragraph.direction, write: (s, v) => setMainPara(s, { direction: String(v) as 'rtl' }) },
  'para.direction': { type: 'choice', choices: ch([['rtl', 'RTL', 'RTL'], ['ltr', 'LTR', 'LTR']]), read: s => main(s).paragraph.direction, write: (s, v) => setMainPara(s, { direction: String(v) as 'rtl' }) },
  'para.align': { type: 'choice', choices: ALIGN, read: s => main(s).paragraph.alignment, write: (s, v) => setMainPara(s, { alignment: String(v) as 'justify' }) },
  'para.lastLineAlign': { type: 'choice', choices: ch([['right', 'ימין', 'right'], ['center', 'מרכז', 'centre'], ['justify', 'מיושר', 'justified']]), read: s => main(s).paragraph.lastLineAlignment, write: (s, v) => setMainPara(s, { lastLineAlignment: String(v) as 'right' }) },
  'para.firstIndent': { unit: 'pt', type: 'number', read: s => main(s).paragraph.firstLineIndentPt, write: (s, v) => setMainPara(s, num(v) > 0 ? { indentMode: 'first_line', firstLineIndentPt: num(v), hangingIndentPt: 0 } : { firstLineIndentPt: 0 }) },
  'para.rightIndent': { unit: 'pt', type: 'number', read: s => main(s).paragraph.rightIndentPt, write: (s, v) => setMainPara(s, { rightIndentPt: num(v) }) },
  'para.leftIndent': { unit: 'pt', type: 'number', read: s => main(s).paragraph.leftIndentPt, write: (s, v) => setMainPara(s, { leftIndentPt: num(v) }) },
  // the user's note on this row: "חלון" — the hanging indent IS the chalon
  'para.hangingIndent': { unit: 'pt', type: 'number', read: s => { const p = main(s).paragraph; return String(p.indentMode ?? '').startsWith('chalon') ? p.chalonIndentPt ?? 18 : p.hangingIndentPt; }, write: (s, v) => setMainPara(s, num(v) > 0 ? { indentMode: 'chalon_opening_word', chalonIndentPt: num(v), firstLineIndentPt: 0, hangingIndentPt: 0 } : { indentMode: 'none', chalonIndentPt: 0, hangingIndentPt: 0 }) },
  'para.spaceBefore': { unit: 'pt', type: 'number', read: s => main(s).paragraph.spaceBeforePt, write: (s, v) => setMainPara(s, { spaceBeforePt: num(v) }) },
  'para.spaceAfter': { unit: 'pt', type: 'number', read: s => main(s).paragraph.spaceAfterPt, write: (s, v) => setMainPara(s, { spaceAfterPt: num(v) }) },
  'para.tabs': { type: 'text', read: s => (main(s).paragraph.tabStopsPt ?? []).join(', '), write: (s, v) => setMainPara(s, { tabStopsPt: String(v).split(/[,\s]+/).map(Number).filter(n => Number.isFinite(n) && n > 0) }) },
  'just.wordSpaceMax': { unit: '%', type: 'number', read: s => Math.round((main(s).character.wordSpacingRatio ?? 1) * 100), write: (s, v) => setMainChar(s, { wordSpacingRatio: Math.max(1, num(v) / 100) }) },
  'just.composer': { type: 'choice', choices: ch([['greedy', 'שורה אחר שורה', 'line by line'], ['optimal', 'פסקה שלמה', 'whole paragraph']]), read: s => s.lineBreaking ?? 'optimal', write: (s, v) => ({ ...s, lineBreaking: v === 'greedy' ? 'greedy' : 'optimal' }) },
  'page.orphans': { unit: 'lines', type: 'number', read: s => main(s).paragraph.minOrphanLines, write: (s, v) => setMainPara(s, { minOrphanLines: num(v), preventOrphans: num(v) > 1 }) },
  'page.widows': { unit: 'lines', type: 'number', read: s => main(s).paragraph.minWidowLines, write: (s, v) => setMainPara(s, { minWidowLines: num(v), preventWidows: num(v) > 1 }) },
  'para.keepWithNext': { unit: 'lines', type: 'number', read: s => main(s).paragraph.keepWithNextLines, write: (s, v) => setMainPara(s, { keepWithNextLines: num(v), keepWithNext: num(v) > 0 }) },
  'para.keepTogether': { type: 'boolean', read: s => main(s).paragraph.keepLinesTogether, write: (s, v) => setMainPara(s, { keepLinesTogether: bool(v) }) },
  'frame.balanceLastPage': { type: 'boolean', read: s => s.columns?.balanceColumns, write: (s, v) => E.updateColumnSettings(s, { balanceColumns: bool(v) }, 'user') },
  'notes.textFont': { type: 'font', read: s => s.footnotes.fontFamily, write: (s, v) => E.updateFootnoteSettings(s, { fontFamily: String(v) }, 'user') },
  'notes.separator': { type: 'boolean', read: s => s.footnotes.showSeparatorRule, write: (s, v) => E.updateFootnoteSettings(s, { showSeparatorRule: bool(v), showSeparatorLine: bool(v) }, 'user') },
  'notes.spaceAbove': { unit: 'pt', type: 'number', read: s => s.footnotes.separatorSpacingAbovePt, write: (s, v) => E.updateFootnoteSettings(s, { separatorSpacingAbovePt: num(v) }, 'user') },
  // v0.10.59 (client item 37) — a real table of contents: Yes adds one to the
  // print PDF (Export uses this as its default; the depth is chosen there).
  // v0.10.89 (the user's notes on 0.10.85) — Yes now builds the book's own
  // contents pages, shown in the canvas after the title page (and its
  // back) and the front pages, before the body — not a second, export-only
  // TOC that the PDF put in front of the title page.
  'special.toc': {
    type: 'boolean',
    read: s => (s as { bookToc?: { enabled?: boolean } }).bookToc?.enabled ?? (s as { tocEnabled?: boolean }).tocEnabled ?? false,
    write: (s, v) => {
      const cur = (s as { bookToc?: Record<string, unknown> }).bookToc ?? {};
      return { ...E.cloneSettings(s), tocEnabled: bool(v), bookToc: { position: 'start', columns: 2, maxLevel: 2, ...cur, enabled: bool(v) }, version: s.version + 1, updatedAt: Date.now() } as ProfessionalDesignSettings;
    },
  },
  'notes.allowSplit': { type: 'boolean', read: s => s.footnotes.allowMultiPageContinuation, write: (s, v) => E.updateFootnoteSettings(s, { allowMultiPageContinuation: bool(v) }, 'user') },
  'num.style': { type: 'choice', choices: ch([['hebrew', 'אותיות', 'letters'], ['numbers', 'ספרות', 'digits']]), read: s => s.pageElements.pageNumberStyle, write: (s, v) => E.updatePageElementsSettings(s, { pageNumberStyle: v === 'numbers' ? 'numbers' : 'hebrew' }, 'user') },
  'num.geresh': { type: 'boolean', read: s => s.pageElements.folioNumbering?.gershayim ?? false, write: (s, v) => E.updatePageElementsSettings(s, { folioNumbering: { ...(s.pageElements.folioNumbering ?? {}), gershayim: bool(v) } as never }, 'user') },
  'num.pagePosition': { type: 'choice', choices: FOLIO_POS, read: s => s.pageElements.folioNumberPosition, write: (s, v) => E.updatePageElementsSettings(s, { folioNumberPosition: String(v) as HeaderFolioPosition }, 'user') },
  'header.rule': { type: 'boolean', read: s => s.pageElements.showTopHeaderLine, write: (s, v) => E.updatePageElementsSettings(s, { showTopHeaderLine: bool(v) }, 'user') },
  'header.position': { type: 'choice', choices: ch([['split', 'מחולק ימין שמאל', 'split right / left'], ['joined', 'מחובר', 'joined']]), read: s => (s.pageElements.splitTitleHeader ? 'split' : 'joined'), write: (s, v) => E.updatePageElementsSettings(s, { splitTitleHeader: v === 'split' }, 'user') },
  'theader.perekName': { type: 'boolean', read: s => s.pageElements.runningHeader?.showChapterTitle, write: (s, v) => E.updatePageElementsSettings(s, { runningHeader: { ...s.pageElements.runningHeader!, showChapterTitle: bool(v) } }, 'user') },
  'theader.shas': { type: 'boolean', read: s => s.pageElements.runningHeader?.useStructuredVilnaHeader, write: (s, v) => E.updatePageElementsSettings(s, { runningHeader: { ...s.pageElements.runningHeader!, useStructuredVilnaHeader: bool(v) } }, 'user') },
  'stream.continuedMark': { type: 'choice', choices: ch([['traditional_hebrew', 'טקסט', 'text'], ['minimal', 'סמל', 'symbol'], ['hidden', 'ללא', 'none']]), read: s => s.ravText?.continuationMarkerStyle, write: (s, v) => E.updateRavTextSettings(s, { continuationMarkerStyle: String(v) as 'hidden' }, 'user') },
  'layout.linesBeforeWrap': { unit: 'lines', type: 'number', read: s => s.ravText?.upperCollarLines, write: (s, v) => E.updateRavTextSettings(s, { upperCollarLines: num(v) }, 'user') },
  'layout.mainMinWidth': { unit: 'pt', type: 'number', read: s => s.ravText?.minSourceWidthPt, write: (s, v) => E.updateRavTextSettings(s, { minSourceWidthPt: num(v) }, 'user') },
  'layout.commentaryMinWidth': { unit: 'pt', type: 'number', read: s => s.ravText?.minCommentaryWidthPt, write: (s, v) => E.updateRavTextSettings(s, { minCommentaryWidthPt: num(v) }, 'user') },
  'layout.hGap': { unit: 'pt', type: 'number', read: s => s.ravText?.gutterWidthPt, write: (s, v) => E.updateRavTextSettings(s, { gutterWidthPt: num(v) }, 'user') },
  'layout.openingFrame': { type: 'choice', choices: ch([['none', 'ללא', 'none'], ['frame', 'מסגרת', 'frame'], ['ornament', 'קישוט', 'ornament']]), read: s => (!s.ravText?.openingDecoration?.enabled ? 'none' : ['simple_frame', 'stepped_frame', 'patterned_rect'].includes(s.ravText.openingDecoration.styleId) ? 'frame' : 'ornament'), write: (s, v) => E.updateRavTextSettings(s, { openingDecoration: { ...s.ravText.openingDecoration, enabled: v !== 'none', ...(v === 'frame' ? { styleId: 'simple_frame' } : v === 'ornament' ? { styleId: 'swirl_scroll' } : {}) } as never }, 'user') },
  'layout.sideColumns': { type: 'boolean', read: s => s.ravText?.marginalColumns?.enabled, write: (s, v) => E.updateRavTextSettings(s, { marginalColumns: { enabled: bool(v) } }, 'user') },
  'dh.weight': { type: 'choice', choices: ch([['regular', 'רגיל', 'regular'], ['bold', 'מודגש', 'bold']]), read: s => (s.ravText?.dibburHamatchilBold ? 'bold' : 'regular'), write: (s, v) => E.updateRavTextSettings(s, { dibburHamatchilBold: v === 'bold' }, 'user') },
  'dh.size': { unit: '%', type: 'number', read: s => s.ravText?.dibburScalePercent, write: (s, v) => E.updateRavTextSettings(s, { dibburScalePercent: num(v) }, 'user') },
  'tnum.dafFormat': { type: 'choice', choices: ch([['amud_hebrew', 'ב ע״א', 'ב ע״א'], ['dots', 'ב. ב:', 'ב. ב: (dots)'], ['gematria', 'אותיות', 'letters'], ['numbers', 'ספרות', 'digits']]), read: s => s.pageElements.folioNumbering?.dafFormat, write: (s, v) => E.updatePageElementsSettings(s, { folioNumbering: { ...(s.pageElements.folioNumbering ?? {}), dafFormat: String(v) } as never }, 'user') },
  // v0.10.49 — rules from the user's sample HTML; the engines read them from bookSpec.
  'page.bleed': { ...specOnly('page.bleed', 'number'), unit: 'mm' },
  'divine.display': specOnly('divine.display', 'choice'),
  'divine.noBreak': specOnly('divine.noBreak', 'boolean'),
  'notes.numberFormat': specOnly('notes.numberFormat', 'choice'),
  'notes.restart': specOnly('notes.restart', 'choice'),
  'anchor.brackets': specOnly('anchor.brackets', 'choice'),
  'notes.layout': specOnly('notes.layout', 'choice'),
  'notes.maxArea': { ...specOnly('notes.maxArea', 'number'), unit: '%' },
  'hagah.mark': { ...specOnly('hagah.mark', 'choice'), choices: ch([['ללא', 'ללא', 'none'], ['סוגריים מרובעים', '[ ] מרובעים', '[ ] square'], ['עיגול', '( ) עגולים', '( ) round'], ['מסולסלים', '{ } מסולסלים', '{ } curly'], ['כוכבית', 'כוכבית *', 'asterisk *']]) },
  'dh.font': specOnly('dh.font', 'font'),
  // v0.10.66 — wired: typography and line-break rules (typesetter-core textRulesFor)
  'typo.quotes': { ...specOnly('typo.quotes', 'choice'), choices: ch([['hebrew', '״ (עברי)', '״ (Hebrew)'], ['latin', '" (לועזי)', '" (Latin)']]) },
  'typo.geresh': { ...specOnly('typo.geresh', 'choice'), choices: ch([['hebrew', '׳ (עברי)', '׳ (Hebrew)'], ['latin', "' (לועזי)", "' (Latin)"]]) },
  'typo.maqaf': { ...specOnly('typo.maqaf', 'choice'), choices: ch([['hebrew', '־ (עברי)', '־ (Hebrew)'], ['latin', '- (לועזי)', '- (Latin)']]) },
  'typo.autoReplace': specOnly('typo.autoReplace', 'text'),
  'break.noBreakNumber': specOnly('break.noBreakNumber', 'boolean'),
  'break.noBreakAbbrev': specOnly('break.noBreakAbbrev', 'boolean'),
  'break.noBreakList': specOnly('break.noBreakList', 'text'),
  'break.noSingleWordLastLine': specOnly('break.noSingleWordLastLine', 'boolean'),
  // how far word spaces may shrink (typesetter-core lineToolShrink) and how much letters may widen (glyphMaxPct)
  'just.wordSpaceMin': { ...specOnly('just.wordSpaceMin', 'number'), unit: '%' },
  'just.maxStretch': { ...specOnly('just.maxStretch', 'number'), unit: '%' },
  'typo.fallbackFont': { type: 'font', status: 'live', read: s => s.bookSpec?.['typo.fallbackFont'] as string | undefined, write: (s, v) => ({ ...s, bookSpec: { ...(s.bookSpec ?? {}), 'typo.fallbackFont': String(v) } }) },
};

// ── Keter's own book-level settings, for the categories the sheet does not fill ──

const K = (id: string, category: SpecCategoryId, he: string, en: string, b: Binding & { status?: SpecItem['status'] }): SpecItem =>
  ({ id, category, he, en, ...b, type: b.type ?? 'text', status: b.status ?? (b.read ? 'live' : 'planned'), source: { keter: true } } as SpecItem);
const rh = (s: ProfessionalDesignSettings) => s.pageElements.runningHeader!;
const tp = (s: ProfessionalDesignSettings) => s.titlePage;
const setTp = (s: ProfessionalDesignSettings, patch: Record<string, unknown>) =>
  E.sanitizeAndEnforceHardRules({ ...E.cloneSettings(s), titlePage: { ...s.titlePage, ...patch } } as ProfessionalDesignSettings).settings;
const wrap = (s: ProfessionalDesignSettings) => s.titlePage?.wraparoundCover;

const KETER_ITEMS: SpecItem[] = [
  // page layout
  K('page.engine', 'page_layout', 'מנוע העימוד', 'Page engine', { type: 'choice', choices: ch([['rav_text', 'צורת הדף (וילנא)', 'Tzuras HaDaf (Vilna)'], ['mikraot_gedolot', 'מקראות גדולות', 'Mikraot Gedolot'], ['source_top_commentary_bottom', 'מקור עליון + מפרשים', 'Upper source + commentaries'], ['two_column', 'שני טורים', 'Two columns'], ['single_column', 'טור אחד', 'One column'], ['yiddish_sefer', 'יידיש', 'Yiddish'], ['custom_layout', 'תיבות מותאמות', 'Custom boxes']]), read: s => s.layout.layoutType, write: (s, v) => E.updateLayoutSettings(s, { layoutType: String(v) as 'single_column' }, 'user') }),
  K('page.headingsInColumn', 'page_layout', 'כותרות בתוך הטור', 'Headings inside the column', { type: 'boolean', read: s => s.columns?.headingsInColumn ?? false, write: (s, v) => E.updateColumnSettings(s, { headingsInColumn: bool(v) }, 'user') }),
  // paragraph layout
  K('para.openingWords', 'paragraph_layout', 'מילות פתיחה מודגשות', 'Bold opening words', { type: 'number', unit: 'words', read: s => main(s).paragraph.openingWordsBold ?? 0, write: (s, v) => setMainPara(s, { openingWordsBold: num(v) }) }),
  K('para.openingWordsScale', 'paragraph_layout', 'הגדלת מילות הפתיחה', 'Opening words enlarged', { type: 'number', unit: '%', read: s => Math.round((main(s).paragraph.openingWordsScale ?? 1) * 100), write: (s, v) => setMainPara(s, { openingWordsScale: num(v) / 100 }) }),
  // v0.10.59 (client item 35a) — the chalon's width in WORDS, for the whole
  // book: line 2 starts under word N+1 of line 1. 0 = no chalon. Every role
  // gets the same count; the main text switches to the opening-word chalon.
  K('para.chalonWords', 'paragraph_layout', 'רוחב החלון (במילים)', 'Chalon width (words)', { type: 'number', unit: 'words', read: s => { const p = main(s).paragraph; return String(p.indentMode ?? '').startsWith('chalon') ? (p.chalonWordCount ?? p.openingWordsBold ?? 1) : 0; }, write: (s, v) => {
    const n = Math.max(0, Math.min(8, Math.round(num(v))));
    let next = s;
    for (const role of Object.keys(s.roleStyles) as ContentRole[]) {
      const para = E.resolveStyle(next, { role }).paragraph;
      if (role === styleTarget) {
        next = E.updateRoleParagraphStyle(next, role, n > 0 ? { indentMode: 'chalon_opening_word', chalonWordCount: n, firstLineIndentPt: 0, hangingIndentPt: 0 } : { indentMode: 'none' }, 'user');
      } else if (n > 0 && String(para.indentMode ?? '').startsWith('chalon')) {
        next = E.updateRoleParagraphStyle(next, role, { chalonWordCount: n }, 'user');
      }
    }
    return next;
  } }),
  K('para.chalonLines', 'paragraph_layout', 'שורות בחלון', 'Lines in the chalon', { type: 'number', unit: 'lines', read: s => main(s).paragraph.chalonLineCount ?? 1, write: (s, v) => setMainPara(s, num(v) > 1 ? { indentMode: 'chalon_window', chalonLineCount: num(v) } : { indentMode: 'chalon_opening_word' }) }),
  // header
  K('header.on', 'header', 'כותרת עליונה פעילה', 'Running head on', { type: 'boolean', read: s => s.pageElements.showRunningHeader, write: (s, v) => E.updatePageElementsSettings(s, { showRunningHeader: bool(v) }, 'user') }),
  K('header.type', 'header', 'סוג הכותרת', 'Header type', { type: 'choice', choices: ch([['book', 'שם הספר', 'book title'], ['chapter', 'שם הפרק / הפרשה', 'chapter / parsha'], ['split', 'שם הספר מחולק, הנושא באמצע', 'split title, topic centred'], ['vilna', 'כותרת וילנא', 'Vilna head']]), read: s => (rh(s)?.useStructuredVilnaHeader ? 'vilna' : s.pageElements.splitTitleHeader ? 'split' : rh(s)?.showChapterTitle ? 'chapter' : 'book'), write: (s, v) => E.updatePageElementsSettings(s, { splitTitleHeader: v === 'split', runningHeader: { ...rh(s), useStructuredVilnaHeader: v === 'vilna', showChapterTitle: v === 'chapter' || v === 'split', showBookTitle: v !== 'chapter' } }, 'user') }),
  K('header.font', 'header', 'גופן הכותרת', 'Head font', { type: 'font', read: s => rh(s)?.fontFamily, write: (s, v) => E.updatePageElementsSettings(s, { runningHeader: { ...rh(s), fontFamily: String(v) } }, 'user') }),
  K('header.size', 'header', 'גודל הכותרת ביחס לגוף', 'Head size vs. body', { type: 'number', unit: '%', read: s => Math.round((s.pageElements.headerScale ?? 1.3) * 100), write: (s, v) => E.updatePageElementsSettings(s, { headerScale: num(v) / 100 }, 'user') }),
  K('header.centerText', 'header', 'טקסט קבוע באמצע', 'Fixed centre text', { type: 'text', read: s => rh(s)?.centerText ?? '', write: (s, v) => E.updatePageElementsSettings(s, { runningHeader: { ...rh(s), centerText: String(v) } }, 'user') }),
  // footer
  K('footer.on', 'footer', 'כותרת תחתונה פעילה', 'Running foot on', { type: 'boolean', read: s => s.pageLayout.showRunningFooter, write: (s, v) => E.updatePageLayout(s, { showRunningFooter: bool(v) }, 'user').settings }),
  K('sa.columnGap', 'footnotes', 'רווח בין מפרש למפרש (זה לצד זה)', 'Space between commentaries side by side', { type: 'number', unit: 'pt', read: s => (s.pageElements as { saColumnGapPt?: number }).saColumnGapPt ?? 10, write: (s, v) => E.updatePageElementsSettings(s, { saColumnGapPt: Math.max(2, Math.min(40, num(v))) }, 'user') }),
  K('sa.bandGap', 'footnotes', 'רווח בין מפרש למפרש (זה מעל זה)', 'Space between commentaries one above the other', { type: 'number', unit: 'pt', read: s => (s.pageElements as { saBandGapPt?: number }).saBandGapPt ?? 6, write: (s, v) => E.updatePageElementsSettings(s, { saBandGapPt: Math.max(0, Math.min(40, num(v))) }, 'user') }),
  K('page.strictWidows', 'footer', 'איסור מוחלט על שורות יתומות ואלמנות', 'Never a widow or an orphan line', { type: 'boolean', read: s => s.pageElements.strictWidowsOrphans === true, write: (s, v) => E.updatePageElementsSettings(s, { strictWidowsOrphans: bool(v) }, 'user') }),
  K('footer.catchword', 'footer', 'מילת קישור (השומר) בתחתית', 'Catchword at the foot', { type: 'boolean', read: s => s.pageElements.catchword ?? false, write: (s, v) => E.updatePageElementsSettings(s, { catchword: bool(v) }, 'user') }),
  K('footer.bandHeight', 'footer', 'גובה רצועת התחתית', 'Foot band height', { type: 'number', unit: 'pt', read: s => s.pageLayout.footerBandHeightPt, write: (s, v) => E.updatePageLayout(s, { footerBandHeightPt: num(v) }, 'user').settings }),
  K('footer.text', 'footer', 'טקסט בתחתית', 'Foot text', { type: 'text' }),
  K('footer.rule', 'footer', 'קו מעל התחתית', 'Rule above the foot', { type: 'boolean', default: false }),
  // footnotes
  K('notes.size', 'footnotes', 'גודל ההערות', 'Footnote size', { type: 'number', unit: 'pt', read: s => s.footnotes.fontSizePt, write: (s, v) => E.updateFootnoteSettings(s, { fontSizePt: num(v) }, 'user') }),
  K('notes.placement', 'footnotes', 'מיקום ההערות', 'Footnote placement', { type: 'choice', choices: ch([['bottom_of_page', 'תחתית העמוד', 'page foot'], ['below_text', 'מתחת לטקסט', 'under the text']]), read: s => s.footnotes.placement, write: (s, v) => E.updateFootnoteSettings(s, { placement: String(v) as 'below_text' }, 'user') }),
  K('notes.separatorLength', 'footnotes', 'אורך קו ההפרדה (אחוז מרוחב הטור)', 'Separator rule length (% of the column)', { type: 'number', unit: '%', read: s => Math.round((s.footnotes.separatorWidthRatio ?? 0.32) * 100), write: (s, v) => E.updateFootnoteSettings(s, { separatorWidthRatio: Math.max(0.05, Math.min(1, num(v) / 100)) }, 'user') }),
  // v0.10.49 — from the user's sample HTML
  K('gemara.keyPhrasesBold', 'paragraph_layout', 'ביטויי מפתח בגמרא במודגש (תנו רבנן, אמר רבא, מתני׳, גמ׳)', 'Gemara key phrases in bold (תנו רבנן, אמר רבא, מתני׳, גמ׳)', specOnly('gemara.keyPhrasesBold', 'boolean')),
  K('dh.underline', 'paragraph_layout', 'קו תחתון לדיבור המתחיל', 'Underline the dibbur hamatchil', specOnly('dh.underline', 'boolean')),
  K('hagah.scale', 'footnotes', 'גודל ההגהה ביחס לטקסט', 'Hagah size vs. the text', { ...specOnly('hagah.scale', 'number'), unit: '%', default: 85 }),
  K('output.textBlack', 'export', 'טקסט שחור 100% K עם הדפסת־על (overprint)', 'Text in 100% K black with overprint', specOnly('output.textBlack', 'boolean')),
  K('preflight.notesArea', 'export', 'אזהרה כשאזור ההערות גדול מהמותר', 'Warn when the notes area is over its maximum', { type: 'boolean', default: true, status: 'builtin' }),
  K('preflight.lonelyLine', 'export', 'אזהרה על שורה בודדת בתחתית טור', 'Warn on a lone line at the foot of a column', { type: 'boolean', default: true, status: 'builtin' }),
  // hakdama
  K('hakdama.ownPages', 'hakdama', 'ההקדמה בעמודים משלה', 'The hakdama on its own pages', { type: 'boolean', default: true, status: 'builtin' }),
  K('hakdama.fullWidth', 'hakdama', 'ההקדמה בטור אחד ברוחב מלא', 'The hakdama in one full-width column', { type: 'boolean', default: true, status: 'builtin' }),
  K('hakdama.title', 'hakdama', 'הכותרת בראש ההקדמה', 'Heading over the hakdama', { type: 'text', default: 'הקדמה' }),
  K('hakdama.noFolio', 'hakdama', 'בלי מספר עמוד בהקדמה; המספור מתחיל אחריה', 'No page number in the hakdama; numbering starts after it', { type: 'boolean', read: s => s.pageElements.folioNumbering?.excludeFrontMatter ?? true, write: (s, v) => E.updatePageElementsSettings(s, { folioNumbering: { ...(s.pageElements.folioNumbering ?? {}), excludeFrontMatter: bool(v) } as never }, 'user') }),
  K('hakdama.fontSize', 'hakdama', 'גודל האות בהקדמה', 'Hakdama font size', { type: 'number', unit: 'pt' }),
  // haskama
  K('haskama.pagePerHaskama', 'haskama', 'כל הסכמה בעמוד משלה', 'Each haskama on its own page', { type: 'boolean', default: true, status: 'builtin' }),
  K('haskama.fitOnePage', 'haskama', 'הסכמה מכווצת כדי להיכנס לעמוד אחד', 'A haskama shrinks to fit one page', { type: 'boolean', default: true, status: 'builtin' }),
  K('haskama.minScale', 'haskama', 'הקטנה מרבית של הסכמה', 'Smallest a haskama may shrink to', { type: 'number', unit: '%', default: 60, status: 'builtin' }),
  K('haskama.title', 'haskama', 'הכותרת בראש ההסכמות', 'Heading over the haskamos', { type: 'text', default: 'הסכמות' }),
  // index — the sheet's special.* rows land here
  K('index.position', 'index', 'מקום המפתחות', 'Where the indexes go', { type: 'choice', choices: ch([['end', 'סוף הספר', 'end of the book'], ['start', 'תחילת הספר', 'start of the book']]), default: 'end' }),
  // title page
  K('title.on', 'title_page', 'עמוד שער פעיל', 'Title page on', { type: 'boolean', read: s => tp(s)?.enabled ?? false, write: (s, v) => setTp(s, { enabled: bool(v) }) }),
  K('title.text', 'title_page', 'שם הספר בשער', 'Title on the title page', { type: 'text', read: s => tp(s)?.title?.text ?? '', write: (s, v) => setTp(s, { title: { ...tp(s).title, text: String(v) } }) }),
  K('title.subtitle', 'title_page', 'כותרת משנה', 'Subtitle', { type: 'text', read: s => tp(s)?.subtitle?.text ?? '', write: (s, v) => setTp(s, { subtitle: { ...tp(s).subtitle, text: String(v) } }) }),
  K('title.author', 'title_page', 'המחבר', 'Author', { type: 'text', read: s => tp(s)?.author?.text ?? '', write: (s, v) => setTp(s, { author: { ...tp(s).author, text: String(v) } }) }),
  K('title.publisher', 'title_page', 'הוצאה', 'Publisher', { type: 'text', read: s => tp(s)?.publisher?.text ?? '', write: (s, v) => setTp(s, { publisher: { ...tp(s).publisher, text: String(v) } }) }),
  K('title.year', 'title_page', 'שנה', 'Year', { type: 'text', read: s => tp(s)?.year?.text ?? '', write: (s, v) => setTp(s, { year: { ...tp(s).year, text: String(v) } }) }),
  K('title.border', 'title_page', 'מסגרת השער', 'Title-page border', { type: 'choice', choices: ch([['none', 'ללא', 'none'], ['double', 'כפולה', 'double'], ['ornate', 'מעוטרת', 'ornate'], ['swirl_scroll', 'סלסולים ונקודות', 'swirl scrolls'], ['filigree_corners', 'פינות פיליגרן', 'filigree corners'], ['lace_band', 'רצועת תחרה', 'lace band'], ['oval_cartouche', 'קרטוש אליפטי', 'oval cartouche']]), read: s => (tp(s)?.border?.enabled ? tp(s).border.styleId : 'none'), write: (s, v) => setTp(s, { border: { ...tp(s).border, enabled: v !== 'none', ...(v !== 'none' ? { styleId: String(v) } : {}) } }) }),
  // inner title page
  K('innerTitle.on', 'inner_title_page', 'שער פנימי', 'Inner title page', { type: 'boolean', default: false }),
  K('innerTitle.text', 'inner_title_page', 'טקסט השער הפנימי', 'Inner title text', { type: 'text' }),
  K('innerTitle.border', 'inner_title_page', 'מסגרת השער הפנימי', 'Inner title border', { type: 'choice', choices: ch([['none', 'ללא', 'none'], ['same', 'כמו השער הראשי', 'same as the title page'], ['scroll_corners', 'פינות מסולסלות', 'curled corners']]), default: 'none' }),
  // back credits
  K('credits.on', 'back_credits', 'עמוד קרדיטים בסוף הספר', 'Credits page at the end', { type: 'boolean', default: false }),
  K('credits.printer', 'back_credits', 'הדפוס', 'Printer', { type: 'text' }),
  K('credits.rights', 'back_credits', 'זכויות יוצרים', 'Copyright', { type: 'text' }),
  K('credits.thanks', 'back_credits', 'תודות', 'Thanks', { type: 'text' }),
  K('credits.contact', 'back_credits', 'להשגת הספר / יצירת קשר', 'Where to get the book / contact', { type: 'text' }),
  // spine
  K('spine.cover', 'spine', 'כריכה מלאה להדפסה', 'Wraparound print cover', { type: 'boolean', read: s => tp(s)?.coverMode === 'print_wraparound_cover', write: (s, v) => setTp(s, { coverMode: bool(v) ? 'print_wraparound_cover' : 'interior_title_page' }) }),
  K('spine.width', 'spine', 'רוחב השדרה', 'Spine width', { type: 'number', unit: 'mm', read: s => wrap(s)?.spineWidthMm, write: (s, v) => setTp(s, { wraparoundCover: { ...wrap(s), spineWidthMm: num(v) } }) }),
  K('spine.text', 'spine', 'טקסט השדרה', 'Spine text', { type: 'text', read: s => wrap(s)?.spineText ?? '', write: (s, v) => setTp(s, { wraparoundCover: { ...wrap(s), spineText: String(v) } }) }),
  K('spine.caliper', 'spine', 'עובי נייר לדף (לחישוב השדרה)', 'Paper thickness per leaf (spine)', { type: 'number', unit: 'mm', read: s => wrap(s)?.caliperMm, write: (s, v) => setTp(s, { wraparoundCover: { ...wrap(s), caliperMm: num(v) } }) }),
  K('spine.backText', 'spine', 'טקסט הכריכה האחורית', 'Back cover text', { type: 'text', read: s => wrap(s)?.backCoverText ?? '', write: (s, v) => setTp(s, { wraparoundCover: { ...wrap(s), backCoverText: String(v) } }) }),
  // page numbering
  K('num.on', 'page_numbering', 'מספרי עמודים פעילים', 'Page numbers on', { type: 'boolean', read: s => s.pageElements.showFolioNumber, write: (s, v) => E.updatePageElementsSettings(s, { showFolioNumber: bool(v) }, 'user') }),
  K('num.dafPrefix', 'page_numbering', 'קידומת "דף"', 'Daf prefix', { type: 'boolean', read: s => s.pageElements.showDafPrefix, write: (s, v) => E.updatePageElementsSettings(s, { showDafPrefix: bool(v) }, 'user') }),
  K('num.startDaf', 'page_numbering', 'הדף הראשון', 'First daf', { type: 'number', read: s => s.pageElements.folioNumbering?.startDaf, write: (s, v) => E.updatePageElementsSettings(s, { folioNumbering: { ...(s.pageElements.folioNumbering ?? {}), startDaf: num(v) } as never }, 'user') }),
  // designs
  K('design.firstWordFrame', 'designs', 'מסגרת המילה הראשונה', 'First-word frame', { type: 'choice', choices: ch([['simple_frame', 'פשוטה', 'simple'], ['double_ornate', 'כפולה מעוטרת', 'double ornate'], ['swirl_scroll', 'סלסולים ונקודות', 'swirl scrolls'], ['filigree_corners', 'פינות פיליגרן', 'filigree corners'], ['lace_band', 'רצועת תחרה', 'lace band'], ['oval_cartouche', 'קרטוש אליפטי', 'oval cartouche'], ['scroll_corners', 'פינות מסולסלות', 'curled corners']]), read: s => s.ravText?.openingDecoration?.styleId, write: (s, v) => E.updateRavTextSettings(s, { openingDecoration: { ...s.ravText.openingDecoration, styleId: String(v) } as never }, 'user') }),
  K('design.columnRule', 'designs', 'קו בין הטורים', 'Rule between columns', { type: 'boolean', read: s => (s.columns as { columnRule?: boolean }).columnRule ?? false, write: (s, v) => E.updateColumnSettings(s, { columnRule: bool(v) } as never, 'user') }),
  K('design.paragraphSeparator', 'designs', 'מפריד בין פסקאות', 'Separator between paragraphs', { type: 'choice', choices: ch([['none', 'ללא', 'none'], ['thin_rule', 'קו דק', 'thin rule'], ['centered_diamond', 'מעוין', 'diamond'], ['double_rule', 'קו כפול', 'double rule'], ['scrolled_divider', 'מסולסל', 'scroll']]), read: s => s.ravText?.paragraphSeparator?.styleId, write: (s, v) => E.updateRavTextSettings(s, { paragraphSeparator: { ...s.ravText.paragraphSeparator, styleId: String(v) } as never }, 'user') }),
];

// ── building the items ────────────────────────────────────────────────────

function inferType(valuesHe: string): Pick<SpecItem, 'type' | 'unit' | 'choices'> {
  const v = valuesHe.trim();
  if (/^כן \/ לא/.test(v)) return { type: 'boolean' };
  if (/שם גופן|בחירת גופן/.test(v) && !/גודל/.test(v)) return { type: 'font' };
  if (/שם גופן \/ גודל/.test(v)) return { type: 'text' };
  if (/דוגמית צבע/.test(v)) return { type: 'color' };
  if (/^DPI$/.test(v)) return { type: 'number', unit: 'dpi' };
  if (/^(מספר|אחוז)/.test(v)) {
    const unit = /מ״מ/.test(v) ? 'mm' : /נק׳/.test(v) ? 'pt' : /אלפיות em/.test(v) ? 'em/1000' : /אחוז/.test(v) ? '%' : /שורות/.test(v) ? 'lines' : /עמודים/.test(v) ? 'pages' : undefined;
    return { type: 'number', ...(unit ? { unit } : {}) };
  }
  if (/^(טקסט|טווח|רשימה|טבלה|תבנית|סגנון|שם סגנון|סוג \/|עובי|צבע \/|רוחב \/|מיקום \/|גופן \/|מסגרת \/|כותרת \/|משתנים)/.test(v)) return { type: 'text' };
  const parts = v.split(/\s*[\/,]\s*(?![^()]*\))/).map(x => x.trim()).filter(Boolean);
  if (parts.length >= 2) return { type: 'choice', choices: parts.map(p => ({ value: p, he: p, en: EN_CHOICE[p] ?? p })) };
  return { type: 'text' };
}

const IMPORTANT = /זייער וויכטיג|חשוב/;

function buildItems(): SpecItem[] {
  const out: SpecItem[] = [];
  for (const [row, sheetCategory, he, valuesHe, id, note] of SPEC_SHEET) {
    const category = CATEGORY_OVERRIDE[id] ?? SHEET_CATEGORY[sheetCategory] ?? 'page_layout';
    const live = LIVE[id];
    const inferred = inferType(valuesHe);
    out.push({
      id, category, he, en: EN[id] ?? id,
      ...inferred,
      ...(live ? { type: live.type ?? inferred.type, ...(live.unit ? { unit: live.unit } : {}), ...(live.choices ? { choices: live.choices } : {}), read: live.read, write: live.write } : {}),
      status: live ? live.status ?? 'live' : 'planned',
      source: { sheetRow: row, sheetCategory, valuesHe, ...(note ? { note } : {}) },
      ...(note && IMPORTANT.test(note) ? { important: true } : {}),
    } as SpecItem);
  }
  return [...out, ...KETER_ITEMS];
}

export const SPEC_ITEMS: ReadonlyArray<SpecItem> = Object.freeze(buildItems());
const BY_ID = new Map(SPEC_ITEMS.map(i => [i.id, i]));
export const getSpecItem = (id: string): SpecItem | undefined => BY_ID.get(id);
export const specItemsIn = (c: SpecCategoryId) => SPEC_ITEMS.filter(i => i.category === c);

/** The item's value in this book: the live setting, the saved value, or its default. */
export function readSpec(s: ProfessionalDesignSettings, id: string): SpecValue | undefined {
  const it = BY_ID.get(id);
  if (!it) return undefined;
  if (it.read) {
    try { const v = it.read(s); if (v !== undefined && v !== null) return v; } catch { /* fall through */ }
  }
  return s.bookSpec?.[id] ?? it.default;
}

/** Set one item on the book: the live setting when the engines read it, else the saved value. */
export function writeSpec(s: ProfessionalDesignSettings, id: string, value: SpecValue): ProfessionalDesignSettings {
  const it = BY_ID.get(id);
  if (!it) throw new Error(`unknown setting "${id}"`);
  let v: SpecValue = value;
  if (it.type === 'number') {
    v = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(v)) throw new Error(`"${id}" must be a number`);
  } else if (it.type === 'boolean') v = value === true || value === 'true' || value === 'כן';
  else if (it.type === 'choice' && it.choices && !it.choices.some(c => c.value === String(value))) {
    throw new Error(`"${id}" must be one of ${it.choices.map(c => c.value).join(' / ')}`);
  }
  const next = it.write ? it.write(s, v) : s;
  // the value is also recorded with the book (so it travels as a string)
  return { ...next, bookSpec: { ...(next.bookSpec ?? {}), [id]: v } };
}

/** v0.10.83 — one read with the paragraph / letter settings on this style. */
export function readSpecFor(s: ProfessionalDesignSettings, id: string, role: ContentRole): SpecValue | undefined {
  const prev = styleTarget;
  styleTarget = role;
  try {
    const it = BY_ID.get(id);
    if (role !== 'main_source' && it?.read) {
      try { const v = it.read(s); if (v !== undefined && v !== null) return v; } catch { /* default */ }
      return it.default;
    }
    return readSpec(s, id);
  } finally {
    styleTarget = prev;
  }
}

/**
 * v0.10.83 — one write on this style. A style other than the main source
 * is not recorded in the book's specification (that list is the main
 * text's), only in the style itself.
 */
export function writeSpecFor(s: ProfessionalDesignSettings, id: string, value: SpecValue, role: ContentRole): ProfessionalDesignSettings {
  const prev = styleTarget;
  styleTarget = role;
  try {
    const next = writeSpec(s, id, value);
    if (role === 'main_source') return next;
    const it = BY_ID.get(id);
    if (!it?.write) return next;
    const spec = { ...(next.bookSpec ?? {}) };
    if (s.bookSpec && id in s.bookSpec) spec[id] = s.bookSpec[id];
    else delete spec[id];
    return { ...next, bookSpec: spec };
  } finally {
    styleTarget = prev;
  }
}

/** Apply many items in category order (page first, designs last). */
export function applySpecValues(s: ProfessionalDesignSettings, values: Record<string, SpecValue>): { settings: ProfessionalDesignSettings; errors: string[] } {
  let next = s;
  const errors: string[] = [];
  const order = (id: string) => SPEC_CATEGORIES.findIndex(c => c.id === BY_ID.get(id)?.category);
  for (const id of Object.keys(values).sort((a, b) => order(a) - order(b))) {
    try { next = writeSpec(next, id, values[id]); } catch (e) { errors.push(e instanceof Error ? e.message : String(e)); }
  }
  return { settings: next, errors };
}

/** The book's specification as strings: `page.width(170)`, `notes.restart(פרק)`. */
export function specStrings(s: ProfessionalDesignSettings, onlySet = true): string[] {
  const out: string[] = [];
  for (const it of SPEC_ITEMS) {
    if (onlySet && !(s.bookSpec && it.id in s.bookSpec)) continue;
    const v = readSpec(s, it.id);
    if (v === undefined || v === '') continue;
    out.push(`${it.id}(${typeof v === 'string' && /[,()]/.test(v) ? `"${v}"` : v})`);
  }
  return out;
}

/** The value's label in a language (choices), for display. */
export function specValueLabel(it: SpecItem, v: SpecValue | undefined, lang: 'he' | 'en'): string {
  if (v === undefined) return '';
  if (it.type === 'boolean') return v ? (lang === 'he' ? 'כן' : 'yes') : (lang === 'he' ? 'לא' : 'no');
  const c = it.choices?.find(x => x.value === String(v));
  return c ? (lang === 'he' ? c.he : c.en) : String(v);
}
