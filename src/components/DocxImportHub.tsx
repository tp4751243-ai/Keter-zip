import { ImportReviewPanel } from './ImportReviewPanel';
import { applyImportReview, type ImportCleanup } from '../engine/import-review';
import React, { useEffect, useRef, useState } from 'react';
import { DocxImporter, flagUncertainMatches, describeConfidence, type DocxImportResult } from '../engine/docx-importer';
import { classifyForImport, type AutoLayoutImportInfo } from '../engine/auto-layout';
import { linkByDafHeadings, linkChumashCommentaries, looksLikeChumash } from '../engine/chumash-linker';
import { isShulchanAruchBook } from '../engine/shulchan-aruch';
import { trackEvent } from '../web/account';
import { searchOnlineLibrary, fetchOnlineBookAsDocx, type OnlineBookHit, type OnlineLibrary } from '../engine/online-library';
import { analyzeImportedDocx, formatPreviewCounts, type DocxPreviewStats } from '../engine/docx-semantics';
// v0.9.8 Phase 3 — CommentaryLinkerEngine: the new fuzzy dibbur linker
// runs over the old linker's output and the merge keeps the
// higher-confidence link per commentary; the LinkingReport surfaces in
// the EXISTING review queue below (no second review UI).
import {
  linkCommentariesToSource,
  anchorLinksToRavTextLinks,
  mergeLinkSets,
  buildLinkingReport,
  formatLinkingReportSummary, linkReasonCounts, LINK_REASON_LABELS,
} from '../engine/commentary-linker';
// v0.9.8 Phase 1 — Sefer Wizard Step 2/3: archetype slot matrix.
// v0.9.9 — the pending-archetype seam is gone: the parent passes the
// chosen setup to App explicitly, so the hub saves nothing at import.
import {
  getArchetypeById,
  wizardStep2Title,
  wizardSlotLabel,
  wizardSlotHint,
  type SeferArchetypeId,
  type WizardSlot,
} from '../engine/sefer-wizard';
import { ContentRole, ContentUnit, RavTextLink, type LinkingReport } from '../types/typesetter';
import { FileUp, BookOpen, Scroll, CheckCircle, X, Sparkles, ShieldCheck, Files, Link2, Trash2, Plus, Loader2, ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.9.7 — ONE shared DOCX import hub, rendered in TWO places: inline
 * in the Home screen's DOCX card, and inside DocxImportModal.
 *
 * The v0.9.2 lesson applies: the old inline importer was removed
 * because it was a SECOND copy (its own layout decision, its own
 * staging) that drifted from the modal. The user now explicitly wants
 * the hub VISIBLE on the start screen — so it comes back, but as this
 * one shared component, not as a second copy: one file-list + role
 * tagging + process flow + review queues, one import engine
 * (DocxImporter + classifyForImport), no second layout decision.
 * Both entry points call the same onImportUnits with the same units,
 * links and auto-layout decision.
 *
 * v0.9.8 Uniformity Audit — the hub has ONE tone now (theme vars):
 * the modal used to be a hardcoded dark (stone-900) card with a
 * `variant="dark"` tone, while the inline Home card used theme vars.
 * All dialogs now share the theme surface, so the modal hub uses the
 * same light tone; the dark tone map is removed, not left dead.
 */

export type DocxImportHubVariant = 'light';

interface DocxImportHubProps {
  onImportUnits: (units: ContentUnit[], title: string, links?: RavTextLink[], autoLayout?: AutoLayoutImportInfo) => void;
  /** Modal only: closes the dialog after a completed import. Inline Home has no dialog to close. */
  onClose?: () => void;
  variant: DocxImportHubVariant;
  /** testid prefix, so the inline hub and the modal hub can be told apart. */
  testIdPrefix: string;
  /**
   * v0.9.8 Phase 1 — wizard Step 2: the archetype whose slot matrix
   * this hub renders. When set, the generic dropzone + file list are
   * replaced by one dropzone per slot (role preset by the slot) and
   * per-file preview stats; when unset the hub behaves exactly as in
   * v0.9.7.
   */
  archetypeId?: SeferArchetypeId | null;
  /**
   * v0.9.9 — explicit per-layout slot matrix from the parent (Home
   * passes slotMatrixForStartOption for the picked start card). Wins
   * over the archetype's own slots: Yiddish / Siddur / two-column /
   * source-top cards map to the generic 'classic' archetype, whose
   * slots would be wrong for them. When absent, the archetype's slots
   * are used exactly as before (modal hub passes neither).
   */
  slotsOverride?: WizardSlot[];
  /**
   * v0.9.8 Phase 1 — wizard Step 3: label for the import button
   * ("Generate & Open Typesetting Studio"). Defaults to the v0.9.7 import label.
   */
  generateLabel?: string;
  /** v0.10.39 — when set, laying out is blocked (shown as the reason): a custom sefer whose setup is not confirmed yet. */
  blockedReason?: string;
  /** Hide the legacy one-click sample document grid (used by the streamlined Home 2-step wizard). */
  hideSamples?: boolean;
  /**
   * v0.10.83 — the new-book screen: every file gets a name (the title of
   * its column or block on the page, e.g. "טורי זהב") and a level (top
   * source, commentary 1/2/3, verse, footnotes), guessed from the file name.
   */
  nameFiles?: boolean;
  /** Optional explicit book title entered in the wizard; overrides filename-derived title on import. */
  projectTitleOverride?: string;
  /** Optional quiet fallback action when no files are uploaded yet in wizard mode. */
  onStartEmptyInArchetype?: () => void;
  /** Optional override for the quiet-fallback link label (Home passes the sample
      label when its starter mode is 'sample', so the link never lies). */
  startEmptyLabel?: string;
  /** Notifies parent when staged file count changes. */
  onFileCountChange?: (count: number) => void;
  /** Optional hook executed right before parsing/importing files so parent can persist explicit layout/recipe/custom boxes. */
  onBeforeImport?: () => void;
}

interface UploadedFileEntry {
  /** Stable id (previews + cached parses are keyed by it). */
  id: string;
  file: File;
  name: string;
  role: ContentRole;
  /** v0.10.83 — the file's name in the book (column / block title). */
  title: string;
  sizeKb: number;
  /** Wizard slot this file was dropped into (slot mode only). */
  slotKey?: string;
}

/**
 * v0.9.7 — the role a file can be tagged with. These are the engine's
 * REAL roles (ContentRole), not a second taxonomy:
 * - main_source: the central text (Gemara / Chumash / Mishnah).
 * - verse: a verse / Targum file. Targum Onkelos has no separate engine
 *   role; it maps to 'verse' — the classifier's 'verse-targum' role
 *   pattern (verse present + Onkelos author) recognises it, and the
 *   verse tier flows as the top text in Mikraot Gedolot. Recorded in
 *   MANIFEST.md; never silently relabelled.
 * - primary_comment: first commentary (Rashi — inner flank).
 * - secondary_comment: second commentary (Tosafot — outer flank).
 * - tertiary_comment: third commentary (Ein Mishpat / Masoret HaShas /
 *   a third mefaresh — flows in the tertiary band below the knee).
 * - footnote: footnote band.
 * A generic "Meforshim" option is deliberately NOT offered: it has no
 * engine meaning, and the three commentary tiers already cover it.
 */
export const DOCX_HUB_ROLE_OPTIONS: ReadonlyArray<{ role: ContentRole; labelHe: string; labelEn: string }> =
  Object.freeze([
    { role: 'main_source', labelHe: 'מקור עליון (גמרא / חומש / שולחן ערוך)', labelEn: 'Top source (Gemara / Chumash / Shulchan Aruch)' },
    // v0.10.94 — named by where they stand on the page, with examples (the
    // user's note: "מפרש 2 / מפרש 3" was confusing, and the Taz is the
    // second mefaresh, the Gra the third)
    { role: 'primary_comment', labelHe: 'פירוש ראשי — לצד הטקסט (רש״י / מגן אברהם)', labelEn: 'Main commentary — beside the text (Rashi / Magen Avraham)' },
    { role: 'secondary_comment', labelHe: 'פירוש שני — בצד השני (תוספות / ט״ז / ש״ך)', labelEn: 'Second commentary — on the other side (Tosafot / Taz / Shach)' },
    { role: 'tertiary_comment', labelHe: 'פירוש קטן — בשוליים (עין משפט / באר הגולה / ביאור הגר״א)', labelEn: 'Small commentary — in the margins (Ein Mishpat / Be\'er HaGolah / Biur HaGra)' },
    { role: 'verse', labelHe: 'פסוק / תרגום (תרגום אונקלוס)', labelEn: 'Verse / Targum (Targum Onkelos)' },
    { role: 'footnote', labelHe: 'הערות שוליים', labelEn: 'Footnotes' },
  ]);

/** v0.10.83 — a file's name in the book, from its file name ("טורי_זהב.docx" → "טורי זהב"). */
export function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.docx$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * v0.10.83 — the level a file gets from its name: the names a Shulchan
 * Aruch's mefarshim are sold under (the same levels as the Shulchan Aruch
 * card's slots), then the importer's guess. `sure` is false when nothing in
 * the name says it (then the file takes the next free level).
 */
export function levelFromFileName(fileName: string): { role: ContentRole; sure: boolean } {
  const n = fileName.toLowerCase().replace(/[-_]+/g, ' ');
  if (/מגן אברהם|מג"א|מג״א/.test(n)) return { role: 'primary_comment', sure: true };
  if (/טורי זהב|ט"ז|ט״ז|^טז\b|שפתי כהן|ש"ך|ש״ך/.test(n)) return { role: 'secondary_comment', sure: true };
  if (/גר"א|גר״א|גרא|הגר|באר הגולה/.test(n)) return { role: 'tertiary_comment', sure: true };
  if (/שולחן ערוך|שלחן ערוך|שו"ע|שו״ע|מחבר/.test(n)) return { role: 'main_source', sure: true };
  const role = DocxImporter.autoDetectRole(fileName, '');
  const sure = role !== 'main_source' || /גמרא|מקור|משנה|chumash|gemara/.test(n);
  return { role, sure };
}

/**
 * v0.9.7 — body roles the user's per-file tag may retag. The user's tag
 * WINS for body units: previously the retag only fired when the importer
 * had classified a unit as main_source, so a file tagged
 * tertiary_comment kept its importer-guessed primary_comment units.
 * Structural roles are never retagged: footnotes (from
 * word/footnotes.xml), headings/chapters/titles keep their structure.
 */
export const DOCX_HUB_RETAGGABLE_ROLES: ReadonlyArray<ContentRole> = Object.freeze([
  'main_source',
  'verse',
  'primary_comment',
  'secondary_comment',
  'tertiary_comment',
  'regular_paragraph',
]);

const TONE: Record<
  DocxImportHubVariant,
  {
    panel: string;
    text: string;
    strong: string;
    muted: string;
    faint: string;
    input: string;
    dropIdle: string;
    rowHover: string;
    ghostBtn: string;
    warnTitle: string;
    warnBox: string;
    sampleBtn: string;
    sampleTitle: string;
    sampleSub: string;
    statusText: string;
    footer: string;
  }
> = {
  light: {
    panel: 'bg-[var(--ui-surface-subtle)] border-[var(--ui-border)]',
    text: 'text-[var(--ui-text-primary)]',
    strong: 'text-[var(--ui-text-primary)]',
    muted: 'text-[var(--ui-text-secondary)]',
    faint: 'text-[var(--ui-text-muted)]',
    input: 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-primary)]',
    dropIdle: 'border-[var(--ui-border-strong)] hover:border-[var(--ui-accent)] bg-[var(--ui-surface-subtle)]/60',
    rowHover: 'hover:bg-[var(--ui-surface-hover)]',
    ghostBtn:
      'bg-[var(--ui-surface-subtle)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]',
    warnTitle: 'text-amber-700',
    warnBox: 'bg-[var(--ui-surface-subtle)] border-[var(--ui-accent)]/40',
    sampleBtn: 'bg-[var(--ui-surface-subtle)] border-[var(--ui-border)] hover:border-[var(--ui-accent)]',
    sampleTitle: 'text-[var(--ui-text-primary)]',
    sampleSub: 'text-[var(--ui-text-secondary)]',
    statusText: 'text-[var(--ui-text-secondary)]',
    footer: 'pt-3 border-t border-[var(--ui-border)] flex items-center justify-between gap-2 flex-wrap text-xs',
  },
};

export const DocxImportHub: React.FC<DocxImportHubProps> = ({
  onImportUnits,
  onClose,
  variant,
  testIdPrefix,
  archetypeId,
  slotsOverride,
  generateLabel,
  blockedReason,
  hideSamples = false,
  nameFiles = false,
  projectTitleOverride,
  onStartEmptyInArchetype,
  startEmptyLabel,
  onFileCountChange,
  onBeforeImport,
}) => {
  const { t, tf, lang, dir } = useLanguage();
  const tone = TONE[variant];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // v0.9.8 Phase 1 — wizard slots + per-file preview stats. The
  // preview parse result is cached so the real import reuses it instead
  // of parsing the same file twice.
  const archetype = getArchetypeById(archetypeId ?? undefined);
  const idCounterRef = useRef(0);
  const parsedCacheRef = useRef(new Map<string, DocxImportResult>());
  const [extraSlots, setExtraSlots] = useState<WizardSlot[]>([]);
  // v0.10.85 (the user's document, item 29) — books from Sefaria / Otzaria
  const [libSource, setLibSource] = useState<OnlineLibrary>('otzaria');
  const [libQuery, setLibQuery] = useState('');
  const [libHits, setLibHits] = useState<OnlineBookHit[] | null>(null);
  const [libBusy, setLibBusy] = useState<string | null>(null);
  const [libError, setLibError] = useState<string | null>(null);
  const runLibrarySearch = async () => {
    if (!libQuery.trim()) return;
    setLibBusy('search');
    setLibError(null);
    try {
      setLibHits(await searchOnlineLibrary(libSource, libQuery));
    } catch (e) {
      setLibError(`${t('החיפוש נכשל')}: ${String((e as Error)?.message ?? e)}`);
      setLibHits(null);
    } finally {
      setLibBusy(null);
    }
  };
  const addLibraryBook = async (hit: OnlineBookHit) => {
    setLibBusy(hit.id);
    setLibError(null);
    try {
      const file = await fetchOnlineBookAsDocx(hit);
      trackEvent('import_online', { library: hit.library, title: hit.title });
      // in the slot wizard the book goes into the first empty slot
      const free = slots.find(sl => !filesList.some(e => e.slotKey === sl.key));
      if (slots.length > 0) handleFilesAdded([file], free?.key ?? slots[slots.length - 1].key);
      else handleFilesAdded([file]);
    } catch (e) {
      setLibError(`${t('הורדת הספר נכשלה')}: ${String((e as Error)?.message ?? e)}`);
    } finally {
      setLibBusy(null);
    }
  };
  const [filePreviews, setFilePreviews] = useState<Record<string, DocxPreviewStats>>({});
  // v0.9.9 — the slot matrix is the override when given, else the
  // archetype's own slots (unchanged behaviour for the modal hub).
  const baseSlots: WizardSlot[] = slotsOverride ?? archetype?.slots ?? [];
  const slots: WizardSlot[] = baseSlots.length > 0 ? [...baseSlots, ...extraSlots] : [];

  const [filesList, setFilesList] = useState<UploadedFileEntry[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [autoDiscoverLinks, setAutoDiscoverLinks] = useState(true);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // When the slot matrix changes (a different start card, including a
  // change between two cards that share one archetype, e.g. Yiddish ->
  // Siddur, both 'classic'), drop the extra slots and any file staged
  // into a slot that no longer exists.
  const prevSlotsKeyRef = useRef<string>(slotsOverride ? slotsOverride.map(s => s.key).join('|') : (archetypeId ?? ''));
  useEffect(() => {
    const key = slotsOverride ? slotsOverride.map(s => s.key).join('|') : (archetypeId ?? '');
    if (prevSlotsKeyRef.current !== key) {
      prevSlotsKeyRef.current = key;
      setExtraSlots([]);
      setDragOverSlotKey(null);
      const validKeys = new Set<string>(baseSlots.map(s => s.key));
      setFilesList(prev => prev.filter(f => !f.slotKey || validKeys.has(f.slotKey)));
    }
    // baseSlots is derived from slotsOverride/archetypeId (the deps).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archetypeId, slotsOverride]);

  useEffect(() => {
    onFileCountChange?.(filesList.length);
  }, [filesList.length, onFileCountChange]);

  const resetAfterImport = () => {
    setFilesList([]);
    setReviewLinks(null);
    setReviewSources([]);
    setLinkingReport(null);
    setPendingImport(null);
    setReviewActions({});
    setReviewReassign({});
    setImportWarnings(null);
    setImportReview(null);
    setImportStatus(null);
    setErrorMessage(null);
    // v0.9.8 Phase 1 — wizard state resets with the import.
    setExtraSlots([]);
    setFilePreviews({});
    parsedCacheRef.current.clear();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // v0.3.0 — review queue for uncertain dibur-hamatchil matches.
  // Uncertain links are NEVER applied silently: when any link scores
  // below the confidence threshold, the import is held here until the
  // user accepts, reassigns, or drops each one (or takes confident only).
  const [reviewLinks, setReviewLinks] = useState<RavTextLink[] | null>(null);
  const [reviewSources, setReviewSources] = useState<ContentUnit[]>([]);
  // v0.9.8 Phase 3 — LinkingReport for the run behind the review queue
  // (shown as one summary line above the uncertain links; cleared on reset).
  const [linkingReport, setLinkingReport] = useState<LinkingReport | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    units: ContentUnit[];
    title: string;
    confidentLinks: RavTextLink[];
    /** v0.9.0 Part C — auto-layout decision, carried through the review/warning holds. */
    autoLayout?: AutoLayoutImportInfo;
  } | null>(null);
  const [reviewActions, setReviewActions] = useState<
    Record<string, 'accepted' | 'reassigned' | 'dropped'>
  >({});
  const [reviewReassign, setReviewReassign] = useState<Record<string, string>>({});
  // T12 — the review list is drawn 50 rows at a time, and each "reassign"
  // menu lists only the sources around the suggested one (a whole book
  // made it 1,800 rows × 1,700 options and froze the window).
  const [reviewVisible, setReviewVisible] = useState(50);
  const reviewSourceIndex = React.useMemo(() => new Map(reviewSources.map((s, i) => [s.id, i])), [reviewSources]);

  // v0.8.0 Part E — import warnings review (e.g. images dropped from the
  // DOCX). Warnings are NEVER swallowed: the import is held here until
  // the user reads them and explicitly continues.
  const [importWarnings, setImportWarnings] = useState<string[] | null>(null);
  // v0.10.64 — the import review step (held until the user continues)
  const [importReview, setImportReview] = useState<{ units: ContentUnit[]; title: string; links: RavTextLink[]; warnings: string[] } | null>(null);

  /**
   * v0.8.0 Part E — shared tail of the import: uncertain dibur links go
   * to the review queue, everything else imports immediately. Used both
   * straight from handleProcessImport and after the warnings review.
   *
   * v0.9.0 Part C — auto-layout is computed here (deterministic, offline)
   * for every import and travels with the units through the review holds,
   * so the layout decision is never lost when the import is held.
   */
  const proceedWithLinks = (
    allUnits: ContentUnit[],
    primaryTitle: string,
    discoveredLinks: RavTextLink[]
  ) => {
    const autoLayout = classifyForImport(allUnits, discoveredLinks, {
      fileName: primaryTitle,
      hasFootnotes: allUnits.some(u => u.role === 'footnote'),
    });
    const uncertain = flagUncertainMatches(discoveredLinks);
    if (uncertain.length > 0) {
      const confident = discoveredLinks.filter(l => !uncertain.includes(l));
      setPendingImport({ units: allUnits, title: primaryTitle, confidentLinks: confident, autoLayout });
      setReviewLinks(uncertain);
      setReviewVisible(50);
      setReviewSources(
        allUnits.filter(u => u.role === 'main_source' || u.role === 'chapter')
      );
      setReviewActions({});
      setReviewReassign({});
      setImportStatus(t('נמצאו קישורים לא ודאיים — יש לסקור אותם לפני היבוא.'));
      return;
    }
    onImportUnits(allUnits, primaryTitle, discoveredLinks, autoLayout);
    resetAfterImport();
    onClose?.();
  };

  const continueAfterWarnings = () => {
    if (!pendingImport) return;
    const { units, title, confidentLinks } = pendingImport;
    setImportWarnings(null);
    setPendingImport(null);
    proceedWithLinks(units, title, confidentLinks);
  };

  /**
   * v0.9.8 Phase 1 — per-file preview: parse the file once (cached) and
   * show word count + detected Perek/Daf/Pasuk markers + dibbur count
   * BEFORE "Generate Sefer Layout" is clicked. Best-effort: a preview
   * failure shows nothing and the real import surfaces the error.
   */
  const parsePreviewForEntry = async (entry: UploadedFileEntry) => {
    try {
      const buffer = await entry.file.arrayBuffer();
      const res = await DocxImporter.importDocx(buffer, entry.name);
      parsedCacheRef.current.set(entry.id, res);
      setFilePreviews(prev => ({ ...prev, [entry.id]: analyzeImportedDocx(res.units) }));
    } catch {
      // No preview; the import step will report the failure.
    }
  };

  const handleFilesAdded = (files: FileList | File[], slotKey?: string) => {
    const slot = slotKey ? slots.find(s => s.key === slotKey) : undefined;
    const newEntries: UploadedFileEntry[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.name.toLowerCase().endsWith('.docx')) continue;

      // v0.9.8 Phase 1 — a file dropped into a wizard slot takes the
      // slot's role instantly (no guessing); otherwise the v0.9.7
      // filename auto-detect applies.
      let detectedRole: ContentRole;
      if (slot) {
        detectedRole = slot.role;
      } else {
        // v0.10.83 — a name that says nothing takes the next free level
        // (the first file the top source, then commentary 1, 2, 3)
        const lv = levelFromFileName(file.name);
        detectedRole = lv.role;
        if (!lv.sure) {
          const taken = new Set([...filesList, ...newEntries].map(e => e.role));
          detectedRole =
            (['main_source', 'primary_comment', 'secondary_comment', 'tertiary_comment'] as ContentRole[]).find(r => !taken.has(r)) ??
            'tertiary_comment';
        }
      }
      newEntries.push({
        id: `hub-${++idCounterRef.current}`,
        file,
        name: file.name,
        title: slot?.fileTitleHe ?? titleFromFileName(file.name),
        role: detectedRole,
        sizeKb: Math.round(file.size / 1024),
        slotKey,
      });
    }
    if (newEntries.length === 0) return;

    // One file per wizard slot: dropping into an occupied slot replaces it.
    const replaced = slotKey ? filesList.filter(e => e.slotKey === slotKey) : [];
    for (const old of replaced) {
      parsedCacheRef.current.delete(old.id);
      setFilePreviews(prev => {
        const next = { ...prev };
        delete next[old.id];
        return next;
      });
    }

    const toAdd = slotKey ? newEntries.slice(0, 1) : newEntries;
    setFilesList(prev => {
      if (!slotKey) return [...prev, ...newEntries];
      return [...prev.filter(e => e.slotKey !== slotKey), ...toAdd];
    });
    for (const entry of toAdd) void parsePreviewForEntry(entry);
  };

  const handleRemoveFile = (index: number) => {
    setFilesList(prev => {
      const removed = prev[index];
      if (removed) {
        parsedCacheRef.current.delete(removed.id);
        setFilePreviews(p => {
          const next = { ...p };
          delete next[removed.id];
          return next;
        });
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleTitleChange = (index: number, title: string) => {
    setFilesList(prev => prev.map((item, i) => (i === index ? { ...item, title } : item)));
  };

  const handleRoleChange = (index: number, newRole: ContentRole) => {
    setFilesList(prev =>
      prev.map((item, i) => (i === index ? { ...item, role: newRole } : item))
    );
  };

  const handleProcessImport = async () => {
    if (filesList.length === 0) return;

    // v0.9.9 — the parent's onBeforeImport hook runs here (kept for
    // compatibility; Home no longer passes one — the chosen setup
    // travels to App as an explicit argument instead). The old
    // savePendingArchetype fallback is deleted with the seam.
    if (onBeforeImport) {
      onBeforeImport();
    }

    try {
      setIsProcessing(true);
      setImportStatus(t("קורא ומנתח קבצי DOCX..."));

      const allUnits: ContentUnit[] = [];
      let totalOrder = 0;
      const cleanOverride = projectTitleOverride?.trim();
      let primaryTitle = cleanOverride || filesList[0]?.name.replace(/\.docx$/i, '') || t("ספר קודש");
      const allWarnings: string[] = [];

      for (let i = 0; i < filesList.length; i++) {
        const item = filesList[i];
        setImportStatus(tf('מחלץ טקסט מתוך {name}...', { name: item.name }));
        // v0.9.8 Phase 1 — reuse the preview parse when it is cached
        // (same file, same bytes); otherwise parse now.
        const cached = parsedCacheRef.current.get(item.id);
        const res = cached ?? await DocxImporter.importDocx(await item.file.arrayBuffer(), item.name);
        // v0.8.0 Part E: keep every validation warning (dropped images
        // included) for the warnings review step below.
        for (const w of res.validation.warnings) {
          if (!allWarnings.includes(w)) allWarnings.push(w);
        }

        if (!cleanOverride && i === 0 && res.metadata.title) {
          primaryTitle = res.metadata.title;
        }

        // v0.9.7 — the user's per-file tag WINS for body units. The old
        // condition only retagged units the importer had called
        // main_source, so a file tagged tertiary_comment kept its
        // importer-guessed primary_comment units, and a file tagged
        // 'verse' kept its main_source units. Structural roles
        // (footnote / heading / chapter / title) are never retagged.
        for (const u of res.units) {
          totalOrder++;
          u.order = totalOrder;
          u.importFileIndex = i;
          if (item.role !== 'main_source' && DOCX_HUB_RETAGGABLE_ROLES.includes(u.role)) {
            u.role = item.role;
            if (!u.textRuns || !u.textRuns.some(r => r.isBold || r.isDibbur)) {
              u.textRuns = DocxImporter.buildRunsFromRawText(u.rawText, u.role, u.dibburHamatchil);
            }
          }
          allUnits.push(u);
        }
        // v0.10.80 — a file dropped in a named mefaresh slot (Taz, Magen
        // Avraham…) is titled by the slot when it has no title line
        // v0.10.83 — on the new-book screen, the name the user gave the
        // file (a commentary's column title)
        const slotTitle = item.slotKey
          ? slots.find(s => s.key === item.slotKey)?.fileTitleHe
          : nameFiles && filesList.length > 1 && item.role !== 'main_source' && item.role !== 'footnote' && item.title.trim()
            ? item.title.trim()
            : undefined;
        const fileUnits = allUnits.filter(u => u.importFileIndex === i);
        const firstHead = fileUnits.find(u => u.role === 'heading' || u.role === 'chapter' || u.role === 'main_title' || u.role === 'siman');
        const ownTitle = !!firstHead && fileUnits.indexOf(firstHead) <= 1 &&
          !/^\s*(סימן|סעיף|סי'|הלכות)\s/.test(firstHead.rawText) && firstHead.rawText.trim().split(/\s+/).length <= 5;
        if (slotTitle && fileUnits.length > 0 && !ownTitle) {
          const first = fileUnits[0];
          allUnits.splice(allUnits.indexOf(first), 0, {
            ...first,
            id: `${first.id}-slot-title`,
            order: first.order - 0.5,
            role: 'heading',
            rawText: slotTitle,
            textRuns: undefined,
            hierarchyLevel: 1,
            styleName: 'Heading 1',
          } as ContentUnit);
        }
      }

      // Separate source and commentary units for link discovery.
      // v0.9.7 — tertiary_comment joins the linking: a third mefaresh
      // gets dibbur-hamatchil links to the source like Rashi/Tosafot.
      let discoveredLinks: RavTextLink[] = [];
      // Layout training T12 — a Chumash links every mefaresh to its pasuk
      // by chapter + monotone alignment (99% on a whole Bereishit, in half
      // a second). The Gemara linkers placed 6% correctly there and took
      // 9 s, then sent ~1,800 links to review.
      const chumashBook = archetypeId === 'chumash' || looksLikeChumash(allUnits, primaryTitle);
      // Layout training T13 — files that mark every amud ("דף ב.") are
      // linked amud by amud (a whole tractate in about a second).
      // (tried first, whatever card is selected: only files that carry daf
      // headings qualify, so a Chumash is never linked this way)
      // v0.10.80 — a Shulchan Aruch places each comment itself (by siman,
      // "סעיף" heads and dibbur hamatchil). The Gemara linkers took two
      // minutes on the user's Orach Chaim with the window frozen, and
      // tied hundreds of notes to the wrong se'if.
      const saBook = archetypeId === 'halacha' || isShulchanAruchBook(allUnits);
      const byDaf = autoDiscoverLinks && filesList.length > 1 && !saBook ? linkByDafHeadings(allUnits) : null;
      if (saBook) {
        setLinkingReport(null);
      } else if (byDaf) {
        setImportStatus(t("מזהה קישורים אוטומטיים בין המפרשים לגמרא לפי דיבור המתחיל..."));
        discoveredLinks = byDaf.links;
        setLinkingReport(null);
      } else if (autoDiscoverLinks && filesList.length > 1 && chumashBook) {
        setImportStatus(t("מזהה קישורים אוטומטיים בין המפרשים לגמרא לפי דיבור המתחיל..."));
        // let the status paint before the work starts
        await new Promise(r => setTimeout(r, 0));
        discoveredLinks = linkChumashCommentaries(allUnits).links;
        setLinkingReport(null);
      } else if (autoDiscoverLinks && filesList.length > 1) {
        setImportStatus(t("מזהה קישורים אוטומטיים בין המפרשים לגמרא לפי דיבור המתחיל..."));
        const sources = allUnits.filter(u => u.role === 'main_source' || u.role === 'chapter');
        const commentaries = allUnits.filter(
          u => u.role === 'primary_comment' || u.role === 'secondary_comment' || u.role === 'tertiary_comment'
        );

        discoveredLinks = DocxImporter.autoLinkCommentariesToSource(sources, commentaries);
        // v0.9.8 Phase 3 — run the new CommentaryLinkerEngine over the
        // same units and keep the higher-confidence link per commentary.
        // The new engine consumes the Phase 2 DibburNodes (explicit ד"ה
        // / bold lead / delimiter / source match) and resolves them with
        // a monotonic sliding word window + fuzzy matching; the old
        // linker stays the fallback for anything it leaves unmatched.
        // AnchorLinks are stamped onto the commentary units so the
        // paginator can drive same-page gravity from them.
        try {
          const anchorLinks = linkCommentariesToSource(sources, commentaries);
          const firstSource = sources[0];
          const newRavLinks = anchorLinksToRavTextLinks(anchorLinks, allUnits, firstSource);
          discoveredLinks = mergeLinkSets(newRavLinks, discoveredLinks);
          const anchorByCommentary = new Map(anchorLinks.map(a => [a.commentaryUnitId, a]));
          for (const u of allUnits) {
            const a = anchorByCommentary.get(u.id);
            if (a && a.targetMainNodeId) u.anchorLink = a;
          }
          setLinkingReport(buildLinkingReport(anchorLinks));
        } catch {
          // The new engine must never break an import: on any failure
          // the old linker's output stands as before.
          setLinkingReport(null);
        }
      }

      // v0.3.0 — uncertain matches are NEVER applied silently. If any link
      // scored below the confidence threshold, hold the import in the review
      // queue and let the user accept / reassign / drop each one.
      // v0.8.0 Part E — warnings first: a dropped image (or any other
      // validation warning) holds the import in the warnings review until
      // the user explicitly continues; only then does the link review run.
      // v0.10.64 — the review step: styles → types, cleanup (then the
      // warnings and link reviews below, unchanged)
      setImportReview({ units: allUnits, title: primaryTitle, links: discoveredLinks, warnings: allWarnings });
      setImportStatus(null);
      return;
    } catch (err: any) {
      setErrorMessage(t("שגיאה ביבוא קבצי DOCX: ") + (err.message || t("קובץ שגוי")));
    } finally {
      setIsProcessing(false);
    }
  };

  /** v0.10.64 — after the review step: the held import goes on as before. */
  const continueAfterReview = (styleRoles: Record<string, ContentRole>, cleanup: ImportCleanup) => {
    if (!importReview) return;
    const { title: primaryTitle, warnings: allWarnings } = importReview;
    const allUnits = applyImportReview(importReview.units, styleRoles, cleanup);
    const kept = new Set(allUnits.map(u => u.id));
    const discoveredLinks = importReview.links.filter(l => kept.has(l.commentaryUnitId) && kept.has(l.sourceUnitId));
    setImportReview(null);
    try {
      if (allWarnings.length > 0) {
        setPendingImport({
          units: allUnits,
          title: primaryTitle,
          confidentLinks: discoveredLinks,
          autoLayout: classifyForImport(allUnits, discoveredLinks, {
            fileName: primaryTitle,
            hasFootnotes: allUnits.some(u => u.role === 'footnote'),
          }),
        });
        setImportWarnings(allWarnings);
        setImportStatus(t('היבוא מוכן, אך יש אזהרות — יש לסקור אותן לפני ההמשך.'));
        return;
      }

      proceedWithLinks(allUnits, primaryTitle, discoveredLinks);
    } catch (err: any) {
      setErrorMessage(t("שגיאה ביבוא קבצי DOCX: ") + (err.message || t("קובץ שגוי")));
    }
  };

  /**
   * v0.3.0 — completes an import held in the review queue.
   * - 'confident-only': imports the units + only the confident links;
   *   every uncertain link is dropped, nothing is guessed.
   * - 'reviewed': imports the confident links plus each uncertain link
   *   the user explicitly accepted or reassigned (reassigned links are
   *   user-locked). Undecided or dropped links are never imported.
   */
  const finalizeReviewedImport = (mode: 'reviewed' | 'confident-only') => {
    if (!pendingImport || !reviewLinks) return;
    const finalLinks: RavTextLink[] = [...pendingImport.confidentLinks];
    if (mode === 'reviewed') {
      for (const link of reviewLinks) {
        const action = reviewActions[link.linkId];
        if (action === 'accepted') {
          finalLinks.push({ ...link, isUserLocked: true });
        } else if (action === 'reassigned') {
          const newSrc = reviewSources.find(s => s.id === reviewReassign[link.linkId]);
          if (newSrc) {
            finalLinks.push({
              ...link,
              linkId: `link-${link.commentaryUnitId}-${newSrc.id}`,
              sourceUnitId: newSrc.id,
              sourceSnippet: newSrc.rawText.substring(0, 60),
              isUserLocked: true,
            });
          }
        }
        // 'dropped' and undecided links are never imported.
      }
    }
    onImportUnits(pendingImport.units, pendingImport.title, finalLinks, pendingImport.autoLayout);
    resetAfterImport();
    onClose?.();
  };

  const handleSelectSample = (type: 'berakhot' | 'bereishit' | 'mussar' | 'shulchan_aruch') => {
    // v0.9.0 Part C — samples go through the same auto-layout as a real
    // import, so a sample opens already laid out in its own recipe.
    const sample = (units: ContentUnit[], title: string) => {
      onImportUnits(units, title, [], classifyForImport(units, [], { fileName: title }));
      onClose?.();
    };
    if (type === 'berakhot') {
      sample(DocxImporter.getSampleBerakhot(), t("מסכת ברכות — דף ב ע״א"));
    } else if (type === 'bereishit') {
      sample(DocxImporter.getSampleBereishit(), t("חומש בראשית — פרשת בראשית"));
    } else if (type === 'shulchan_aruch') {
      sample(DocxImporter.getSampleShulchanAruchTwoColumn(), t("שולחן ערוך — אורח חיים סימן א׳"));
    } else {
      sample(DocxImporter.getSampleMussarSingleColumn(), t("מסילת ישרים — פרק ראשון"));
    }
  };

  return (
    <div data-testid={testIdPrefix} className="space-y-4 text-xs">
      {errorMessage && (
        <div className="p-3 rounded-lg bg-rose-950/80 border border-rose-700 text-rose-200 flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="text-rose-400 hover:text-rose-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Step 2: Archetype-tailored multi-slot .docx upload matrix */}
      {archetype && (
        <div className="space-y-4" data-testid={`${testIdPrefix}-wizard-slots`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {slots.map(slot => {
              const assigned = filesList.find(e => e.slotKey === slot.key);
              const preview = assigned ? filePreviews[assigned.id] : undefined;
              const isHovered = dragOverSlotKey === slot.key;
              return (
                <div
                  key={slot.key}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                    assigned
                      ? 'bg-[var(--ui-surface)] border-[var(--ui-selected-border)]'
                      : 'bg-[var(--ui-surface-subtle)] border-[var(--ui-border)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[var(--ui-text-primary)] truncate">
                        {wizardSlotLabel(slot, lang)}
                      </div>
                      <div className="text-[11px] text-[var(--ui-text-secondary)] truncate mt-0.5">
                        {wizardSlotHint(slot, lang)}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium flex items-center gap-1 shrink-0 whitespace-nowrap ${
                        assigned
                          ? preview
                            ? 'text-[var(--ui-success)]'
                            : 'text-[var(--ui-accent)]'
                          : slot.required
                            ? 'text-[var(--ui-warning)]'
                            : 'text-[var(--ui-text-muted)]'
                      }`}
                    >
                      {assigned ? (
                        preview ? (
                          <>
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>{t("מוכן")}</span>
                          </>
                        ) : (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{t("מנתח...")}</span>
                          </>
                        )
                      ) : slot.required ? (
                        <span>{t("חובה")}</span>
                      ) : (
                        <span>{t("אופציונלי")}</span>
                      )}
                    </span>
                  </div>

                  {assigned ? (
                    <div className="rounded-lg bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <BookOpen className="w-3.5 h-3.5 text-[var(--ui-accent)] shrink-0" />
                          <span className="truncate font-semibold text-xs text-[var(--ui-text-primary)]">
                            {assigned.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(filesList.indexOf(assigned))}
                          className="p-1 rounded hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)] transition-colors shrink-0"
                          title={t("הסר קובץ")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div
                        className="text-[11px] text-[var(--ui-text-secondary)] tabular-nums leading-relaxed"
                        data-testid={`${testIdPrefix}-preview-${slot.key}`}
                      >
                        {preview
                          ? formatPreviewCounts(preview, t, lang)
                          : t("מנתח את הקובץ…")}
                      </div>
                      <div className="text-[10px] text-[var(--ui-text-muted)] font-mono tabular-nums">
                        {assigned.sizeKb} KB
                      </div>
                    </div>
                  ) : (
                    <label
                      data-testid={`${testIdPrefix}-slot-${slot.key}`}
                      onDragOver={e => {
                        e.preventDefault();
                        setDragOverSlotKey(slot.key);
                      }}
                      onDragLeave={() => setDragOverSlotKey(prev => (prev === slot.key ? null : prev))}
                      onDrop={e => {
                        e.preventDefault();
                        setDragOverSlotKey(null);
                        if (e.dataTransfer.files) handleFilesAdded(e.dataTransfer.files, slot.key);
                      }}
                      className={`border border-dashed rounded-lg px-3 py-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                        isHovered
                          ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)]'
                          : 'border-[var(--ui-border-strong)] hover:border-[var(--ui-accent)] bg-[var(--ui-surface)]'
                      }`}
                    >
                      <input
                        type="file"
                        accept=".docx"
                        className="hidden"
                        onChange={e => {
                          if (e.target.files) handleFilesAdded(e.target.files, slot.key);
                          e.target.value = '';
                        }}
                      />
                      <FileUp className="w-4 h-4 text-[var(--ui-accent)] mb-1.5" />
                      <span className="text-[var(--ui-text-secondary)] text-[11px] font-medium">
                        {t("גרור לכאן או לחץ לבחירת קובץ")}
                      </span>
                      <span className="text-[10px] text-[var(--ui-text-muted)] font-mono mt-0.5">
                        .docx
                      </span>
                    </label>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
            <button
              type="button"
              onClick={() =>
                setExtraSlots(prev => [
                  ...prev,
                  { ...archetype.additionalSlot, key: `additional-mefaresh-${prev.length + 1}` },
                ])
              }
              data-testid={`${testIdPrefix}-add-mefaresh`}
              className={`px-3 py-1.5 rounded-lg border ${tone.ghostBtn} flex items-center gap-1.5 font-medium text-xs transition-colors`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("הוסף מפרש נוסף")}</span>
            </button>

            {filesList.length > 1 && (
              <label className={`flex items-center gap-2 cursor-pointer ${tone.text}`}>
                <input
                  type="checkbox"
                  checked={autoDiscoverLinks}
                  onChange={e => setAutoDiscoverLinks(e.target.checked)}
                  className="accent-[var(--ui-accent)] rounded"
                />
                <Link2 className="w-3.5 h-3.5 text-[var(--ui-accent)]" />
                <span>{t("מצא וקשר אוטומטית דיבורי המתחיל בין המפרשים לגמרא")}</span>
              </label>
            )}
          </div>
        </div>
      )}

      {/* File Upload Drop Area (generic mode — hidden in wizard slot mode) */}
      {!archetype && (
      <label
        data-testid={`${testIdPrefix}-dropzone`}
        onDragOver={e => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={e => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files) handleFilesAdded(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all ${
          dragActive
            ? 'border-amber-500 bg-amber-950/20'
            : tone.dropIdle
        }`}
      >
        <input
          type="file"
          multiple
          accept=".docx"
          ref={fileInputRef}
          data-testid={`${testIdPrefix}-file-input`}
          className="hidden"
          onChange={e => {
            if (e.target.files) handleFilesAdded(e.target.files);
          }}
        />
        <Files className="w-8 h-8 text-amber-400/90 mb-2" />
        <span className={`font-semibold ${tone.strong} text-sm mb-1`}>
          {t("בחר או גרור לכאן קובץ אחד או מספר קובצי DOCX")}
        </span>
        <span className={`${tone.muted} text-[11px]`}>
          {t("(לדוגמה: גמרא.docx, רשי.docx, תוספות.docx — המערכת תסווג ותחבר ביניהם)")}
        </span>
        <span className={`${tone.muted} text-[11px] mt-1`}>
          {t("תפקיד הקובץ אומר לתוכנה מה הטקסט הזה בספר: המקור הראשי, פירוש ראשון, פירוש שני או הערת שוליים.")}
        </span>
      </label>
      )}

      {/* v0.10.85 — pull a book from Sefaria or Otzaria (becomes a file in the list) */}
      <details data-testid={`${testIdPrefix}-online-library`} className={`rounded-xl border border-[var(--ui-border,#d6d0c4)] p-3 ${tone.text}`}>
        <summary className="cursor-pointer select-none text-sm font-semibold">{t('ייבוא ספר מספריא או מאוצריא')}</summary>
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {(['otzaria', 'sefaria'] as OnlineLibrary[]).map(src => (
              <label key={src} className="flex cursor-pointer items-center gap-1">
                <input
                  type="radio"
                  name={`${testIdPrefix}-lib-source`}
                  data-testid={`${testIdPrefix}-lib-${src}`}
                  checked={libSource === src}
                  onChange={() => {
                    setLibSource(src);
                    setLibHits(null);
                  }}
                />
                {src === 'otzaria' ? t('אוצריא') : t('ספריא')}
              </label>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={e => {
              e.preventDefault();
              void runLibrarySearch();
            }}
          >
            <input
              dir="rtl"
              data-testid={`${testIdPrefix}-lib-query`}
              value={libQuery}
              onChange={e => setLibQuery(e.target.value)}
              placeholder={t('שם הספר, למשל: ברטנורא על משנה ברכות')}
              className="min-w-0 flex-1 rounded-md border border-[var(--ui-border,#d6d0c4)] bg-white px-2 py-1 text-sm text-black"
            />
            <button type="submit" data-testid={`${testIdPrefix}-lib-search`} disabled={libBusy !== null} className="rounded-md bg-amber-700 px-3 py-1 text-sm font-bold text-white disabled:opacity-50">
              {libBusy === 'search' ? <Loader2 className="h-4 w-4 animate-spin" /> : t('חיפוש')}
            </button>
          </form>
          {libError && <div className="text-xs text-red-700">{libError}</div>}
          {libHits && libHits.length === 0 && <div className={`text-xs ${tone.muted}`}>{t('לא נמצאו ספרים בשם הזה')}</div>}
          {libHits && libHits.length > 0 && (
            <ul data-testid={`${testIdPrefix}-lib-results`} className="max-h-56 space-y-1 overflow-y-auto text-sm">
              {libHits.map(hit => (
                <li key={hit.id} className="flex items-center justify-between gap-2 rounded px-1 py-0.5 hover:bg-black/5">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{hit.title}</span>
                    {hit.category && <span className={`block truncate text-[11px] ${tone.muted}`}>{hit.category}</span>}
                  </span>
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-lib-add`}
                    disabled={libBusy !== null}
                    onClick={() => void addLibraryBook(hit)}
                    className="shrink-0 rounded border border-amber-700 px-2 py-0.5 text-xs font-bold text-amber-800 disabled:opacity-50"
                  >
                    {libBusy === hit.id ? <Loader2 className="h-3 w-3 animate-spin" /> : t('הוספה לספר')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={`text-[11px] ${tone.muted}`}>{t('הספר יורד ונוסף לרשימת הקבצים כמו קובץ וורד: בחרו את תפקידו (מקור או מפרש) והמשיכו כרגיל.')}</div>
        </div>
      </details>

      {/* Uploaded Files Table (generic mode — slot files render inside their slots) */}
      {!archetype && filesList.length > 0 && (
        <div className="space-y-2">
          <span className={`font-semibold ${tone.text} block`}>
            {t("קבצים שהועלו (")}{filesList.length}):
          </span>
          <div className={`${tone.panel} rounded-lg border overflow-hidden divide-y divide-[var(--ui-border)]`}>
            {filesList.map((entry, idx) => (
              <div key={idx} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex flex-col min-w-0 flex-1">
                  {nameFiles && (
                    <input
                      type="text"
                      value={entry.title}
                      onChange={e => handleTitleChange(idx, e.target.value)}
                      placeholder={t('שם (למשל: טורי זהב)')}
                      aria-label={t('שם הקובץ בספר')}
                      data-testid={`${testIdPrefix}-title-${idx}`}
                      className={`${tone.input} border rounded px-2 py-1 text-sm font-semibold mb-1 w-full max-w-xs focus:outline-none focus:border-[var(--ui-accent)]`}
                    />
                  )}
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className={`truncate ${nameFiles ? tone.muted : `font-medium ${tone.strong}`}`}>{entry.name}</span>
                    <span className={`text-[10px] ${tone.faint} font-mono`}>({entry.sizeKb} KB)</span>
                  </div>
                  {/* v0.9.8 Phase 1 — per-file preview stats (same counts as the wizard slots). */}
                  {filePreviews[entry.id] && (
                    <span
                      className={`text-[11px] ${tone.muted} mt-0.5`}
                      data-testid={`${testIdPrefix}-preview-${entry.id}`}
                    >
                      {formatPreviewCounts(filePreviews[entry.id], t, lang)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className={`${tone.muted} text-[11px]`}>{nameFiles ? t('רמה:') : t("תפקיד הקובץ:")}</span>
                  <select
                    value={entry.role}
                    data-testid={`${testIdPrefix}-role-${idx}`}
                    onChange={e => handleRoleChange(idx, e.target.value as ContentRole)}
                    className={`${tone.input} border rounded px-2 py-1 text-xs focus:outline-none focus:border-amber-500`}
                  >
                    {DOCX_HUB_ROLE_OPTIONS.map(opt => (
                      <option key={opt.role} value={opt.role}>{lang === 'en' ? opt.labelEn : opt.labelHe}</option>
                    ))}
                  </select>

                  <button
                    onClick={() => handleRemoveFile(idx)}
                    className={`p-1 rounded ${tone.rowHover} ${tone.muted} hover:text-rose-400`}
                    title={t("הסר קובץ")}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Auto Link Checkbox */}
          {filesList.length > 1 && (
            <label className={`flex items-center gap-2 cursor-pointer pt-1 ${tone.text}`}>
              <input
                type="checkbox"
                checked={autoDiscoverLinks}
                onChange={e => setAutoDiscoverLinks(e.target.checked)}
                className="accent-amber-500 rounded"
              />
              <Link2 className="w-4 h-4 text-amber-400" />
              <span>{t("מצא וקשר אוטומטית דיבורי המתחיל בין המפרשים לגמרא")}</span>
            </label>
          )}
        </div>
      )}

      {importReview && (
        <ImportReviewPanel units={importReview.units} onConfirm={continueAfterReview} testIdPrefix={`${testIdPrefix}-review`} />
      )}

      {/* v0.8.0 Part E — import warnings review (dropped images, …).
          The import is held here until the user explicitly continues. */}
      {importWarnings && (
        <div className="space-y-2">
          <span className={`font-semibold ${tone.warnTitle} block`}>
            {t("אזהרות יבוא — יש לסקור לפני ההמשך (")}{importWarnings.length}):
          </span>
          <p className={`${tone.muted} text-[11px]`}>
            {t("חלק מהתוכן בקובץ לא יובא. שום דבר לא הושמט בשקט — הרשימה כאן, והיבוא יימשך רק אחרי אישור.")}
          </p>
          <ul className={`${tone.warnBox} border rounded-lg p-3 space-y-1.5 list-disc list-inside`}>
            {importWarnings.map((w, idx) => (
              <li key={idx} className={`${tone.text} leading-relaxed`}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* v0.3.0 — Review queue for uncertain dibur-hamatchil matches */}
      {reviewLinks && (
        <div className="space-y-2">
          <span className={`font-semibold ${tone.warnTitle} block`}>
            {t("סקירת קישורים לא ודאיים (")}{reviewLinks.length}):
          </span>
          {/* v0.9.8 Phase 3 — LinkingReport summary for this run (one
              line, both languages via formatLinkingReportSummary). */}
          {linkingReport && (
            <p className={`${tone.muted} text-[11px]`} data-testid={`${testIdPrefix}-linking-report`}>
              {t("דו״ח קישור דיבורי המתחיל")}: {formatLinkingReportSummary(linkingReport, t, lang)}
            </p>
          )}
          {linkingReport && linkReasonCounts(linkingReport.links).length > 0 && (
            <ul className={`${tone.muted} text-[11px] list-disc ps-4`} data-testid={`${testIdPrefix}-linking-reasons`}>
              {linkReasonCounts(linkingReport.links).map(r => (
                <li key={r.reason}>
                  {t(LINK_REASON_LABELS[r.reason])}: {r.count}
                </li>
              ))}
            </ul>
          )}
          <p className={`${tone.muted} text-[11px]`}>
            {t("קישורים אלו לא יוחלו אוטומטית. יש לאשר, להקצות למקור אחר, או לוותר על כל אחד מהם — קישור שלא הוכרע לא ייובא.")}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() =>
                setReviewActions(prev => {
                  const next = { ...prev };
                  for (const l of reviewLinks) if (!next[l.linkId]) next[l.linkId] = 'accepted';
                  return next;
                })
              }
              className={`px-3 py-1.5 rounded-md text-[11px] font-semibold ${tone.ghostBtn} border`}
            >
              {t("אישור כל ההצעות שלא הוכרעו")} ({reviewLinks.filter(l => !reviewActions[l.linkId]).length})
            </button>
          </div>
          {reviewLinks.slice(0, reviewVisible).map(link => {
            const conf = link.matchConfidence ?? describeConfidence(link.confidenceScore);
            const action = reviewActions[link.linkId];
            const reassignedId = reviewReassign[link.linkId] ?? '';
            return (
              <div
                key={link.linkId}
                className={`${tone.warnBox} border rounded-lg p-3 space-y-2`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-medium ${tone.text} truncate`}>
                    {t("ד״ה")} {link.dibburHamatchil}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950 border border-amber-700 text-amber-300 shrink-0">
                    {Math.round(conf.score * 100)}% · {lang === 'en' ? (conf.reasonEn ?? conf.reasonHe) : conf.reasonHe}
                  </span>
                </div>
                <p className={`${tone.muted} leading-relaxed`}>
                  <span className={tone.text}>{link.commentarySnippet}</span>
                  {' → '}
                  <span className={tone.text}>{link.sourceSnippet}</span>
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() =>
                      setReviewActions(prev => ({ ...prev, [link.linkId]: 'accepted' }))
                    }
                    className={`px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      action === 'accepted'
                        ? 'bg-emerald-700 text-white'
                        : `${tone.ghostBtn} border`
                    }`}
                  >
                    {t("אישור")}
                  </button>
                  <select
                    value={reassignedId}
                    onChange={e => {
                      const val = e.target.value;
                      setReviewReassign(prev => ({ ...prev, [link.linkId]: val }));
                      setReviewActions(prev => ({
                        ...prev,
                        [link.linkId]: val ? 'reassigned' : 'accepted',
                      }));
                    }}
                    className={`${tone.input} border rounded px-2 py-1.5 text-[11px] focus:outline-none focus:border-amber-500 max-w-[220px]`}
                    title={t("הקצאה למקור אחר")}
                  >
                    <option value="">{t("הקצה למקור אחר…")}</option>
                    {(() => {
                      const at = reviewSourceIndex.get(link.sourceUnitId) ?? 0;
                      const from = Math.max(0, at - 12);
                      const near = reviewSources.slice(from, from + 25);
                      const chosen = reassignedId ? reviewSources.find(x => x.id === reassignedId) : undefined;
                      return chosen && !near.includes(chosen) ? [chosen, ...near] : near;
                    })().map(s => (
                      <option key={s.id} value={s.id}>
                        {(s.rawText || '').substring(0, 45)}
                        {(s.rawText || '').length > 45 ? '…' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() =>
                      setReviewActions(prev => ({ ...prev, [link.linkId]: 'dropped' }))
                    }
                    className={`px-3 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                      action === 'dropped'
                        ? 'bg-rose-800 text-white'
                        : `${tone.ghostBtn} border`
                    }`}
                  >
                    {t("ויתור")}
                  </button>
                  {action && (
                    <span className={`text-[10px] ${tone.faint}`}>
                      {action === 'accepted'
                        ? t("יאושר")
                        : action === 'reassigned'
                          ? t("יוקצה מחדש")
                          : t("לא ייובא")}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {reviewLinks.length > reviewVisible && (
            <button
              onClick={() => setReviewVisible(v => v + 50)}
              className={`px-3 py-1.5 rounded-md text-[11px] ${tone.ghostBtn} border`}
            >
              {t("הצגת 50 נוספים")} ({reviewLinks.length - reviewVisible})
            </button>
          )}
        </div>
      )}

      {/* Quick Holy-Book Samples (hidden in the streamlined 2-step Home wizard) */}
      {!hideSamples && (
        <div>
          <span className={`${tone.muted} font-medium block mb-2`}>
            {t("או טען מסמך לדוגמה בלחיצה אחת:")}
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleSelectSample('berakhot')}
              data-testid={`${testIdPrefix}-sample-berakhot`}
              className={`p-2.5 rounded-lg border flex items-center gap-2 text-start transition-colors ${tone.sampleBtn}`}
            >
              <Scroll className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <span className={`font-semibold block ${tone.sampleTitle}`}>{t("ש״ס ברכות — דף ב׳ ע״א")}</span>
                <span className={`text-[10px] ${tone.sampleSub}`}>{t("גמרא, רש״י, תוספות וברכיים")}</span>
              </div>
            </button>

            <button
              onClick={() => handleSelectSample('bereishit')}
              data-testid={`${testIdPrefix}-sample-bereishit`}
              className={`p-2.5 rounded-lg border flex items-center gap-2 text-start transition-colors ${tone.sampleBtn}`}
            >
              <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <span className={`font-semibold block ${tone.sampleTitle}`}>{t("חומש בראשית — פרק א׳")}</span>
                <span className={`text-[10px] ${tone.sampleSub}`}>{t("מקראות גדולות עם טעמי מקרא")}</span>
              </div>
            </button>

            <button
              onClick={() => handleSelectSample('mussar')}
              data-testid={`${testIdPrefix}-sample-mussar`}
              className={`p-2.5 rounded-lg border flex items-center gap-2 text-start transition-colors ${tone.sampleBtn}`}
            >
              <Scroll className="w-4 h-4 text-blue-400 shrink-0" />
              <div>
                <span className={`font-semibold block ${tone.sampleTitle}`}>{t("מסילת ישרים — פרק א׳")}</span>
                <span className={`text-[10px] ${tone.sampleSub}`}>{t("טקסט רץ מלא והערות שוליים")}</span>
              </div>
            </button>

            <button
              onClick={() => handleSelectSample('shulchan_aruch')}
              data-testid={`${testIdPrefix}-sample-shulchan-aruch`}
              className={`p-2.5 rounded-lg border flex items-center gap-2 text-start transition-colors ${tone.sampleBtn}`}
            >
              <BookOpen className="w-4 h-4 text-purple-400 shrink-0" />
              <div>
                <span className={`font-semibold block ${tone.sampleTitle}`}>{t("שולחן ערוך — סימן א׳")}</span>
                <span className={`text-[10px] ${tone.sampleSub}`}>{t("עימוד שני טורים מסורתי")}</span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Footer / Primary Action */}
      <div className="pt-4 border-t border-[var(--ui-border)] flex items-center justify-between gap-3 flex-wrap text-xs">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <span className={tone.statusText}>
            {blockedReason ||
              importStatus ||
              (archetype && filesList.length === 0
                ? t("העלו לפחות את קובץ הטקסט הראשי כדי ליצור ולפתוח את אולפן העימוד.")
                : t("המסמכים ייובאו תוך שימור מלא של טעמים, ניקוד וחלוקת פסקאות."))}
          </span>
          {onStartEmptyInArchetype && archetype && filesList.length === 0 && !importWarnings && !reviewLinks && !blockedReason && (
            <button
              type="button"
              onClick={onStartEmptyInArchetype}
              data-testid={`${testIdPrefix}-start-empty`}
              className="text-[var(--ui-accent)] hover:underline font-medium whitespace-nowrap"
            >
              {startEmptyLabel ?? t("או פתח מסמך ריק בתבנית זו")}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${tone.ghostBtn}`}
            >
              {t("ביטול")}
            </button>
          )}
          {importReview ? null : importWarnings ? (
            <button
              type="button"
              onClick={continueAfterWarnings}
              data-testid={`${testIdPrefix}-continue-warnings`}
              className="px-5 py-2.5 bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] rounded-lg font-semibold flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{t("הבנתי — המשך בייבוא")}</span>
            </button>
          ) : reviewLinks ? (
            <>
              <button
                type="button"
                onClick={() => finalizeReviewedImport('confident-only')}
                data-testid={`${testIdPrefix}-confident-only`}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${tone.ghostBtn} border whitespace-nowrap`}
              >
                {t("קבל רק את הבטוחים")}
              </button>
              <button
                type="button"
                onClick={() => finalizeReviewedImport('reviewed')}
                data-testid={`${testIdPrefix}-apply-review`}
                className="px-5 py-2.5 bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] rounded-lg font-semibold flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap"
              >
                <CheckCircle className="w-4 h-4" />
                <span>{t("החל סקירה וייבא")}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleProcessImport}
              disabled={filesList.length === 0 || isProcessing || !!blockedReason}
              title={blockedReason}
              data-testid={`${testIdPrefix}-import`}
              className="px-6 py-2.5 bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--ui-accent-fg)] rounded-lg font-semibold flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : dir === 'rtl' ? (
                <ArrowLeft className="w-4 h-4" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              <span>
                {isProcessing
                  ? t("מעבד...")
                  : (generateLabel ??
                    tf('ייבא {count} {files} ועמד ספר', {
                      count: filesList.length,
                      files: filesList.length === 1 ? t('קובץ') : t('קבצים'),
                    }))}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
