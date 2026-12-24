/**
 * Keter Project Persistence, Version History, Undo/Redo & Commercial Licensing Engine
 * - Autosaves current state to localStorage with last-known-good backup and restores on startup
 * - Validates and serializes native .keter.json editable project files (round-trip safe)
 * - Tracks unsaved changes (dirty state) and protects against accidental data loss
 * - Application-wide Undo/Redo History Manager preserving units, links, designSettings, rules, and page state
 */

import { desktopBridge, blobToBase64, base64ToBytes } from './desktop-bridge';
import {
  BookLayoutType,
  ContentRole,
  ContentUnit,
  KneeCustomSettings,
  LicenseStatus,
  OrnamentAsset,
  OrnamentUserRule,
  PageGeometry,
  ProjectSnapshot,
  RavTextLink,
  TextRun,
} from '../types/typesetter';
import {
  LocalRuleOverride,
  TypesettingRulesConfig,
  TypesettingRulesEngine,
  UserTypesettingRule,
} from './typesetting-rules-engine';
import { CustomLayoutDesign, ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';
import { DocxImporter } from './docx-importer';
import type { AnchoredBreakInstruction } from './break-instructions';
import type { PageLock } from './page-locks';
import JSZip from 'jszip';

const AUTOSAVE_KEY = 'keter_autosave_state_v2';
const AUTOSAVE_BACKUP_KEY = 'keter_autosave_last_known_good_v2';
const HISTORY_KEY = 'keter_version_history_v2';
const PRINT_VERSIONS_KEY = 'keter_print_versions_v1';
/** Max frozen print versions kept in localStorage (oldest dropped first). */
const MAX_PRINT_VERSIONS = 20;

/**
 * v0.3.0 — a frozen print version: a labelled, immutable snapshot of the
 * whole project taken at the moment the user freezes it for printing.
 * The snapshot is a deep copy: later edits never change it, so the PDF
 * exporter can render from a frozen snapshot even after the live project
 * has moved on (see the wiring snippet in the v0.3.0 report — the
 * exporter itself is intentionally untouched here).
 */
export interface PrintVersion {
  id: string;
  label: string;
  createdAt: number;
  snapshot: ProjectSnapshot;
}
const RECENT_PROJECTS_KEY = 'keter_recent_projects_v1';
const RECENT_THUMBS_KEY = 'keter.recentThumbs.v1';
const LICENSE_KEY = 'keter_commercial_license_v1';

export interface RecentProjectItem {
  projectId: string;
  documentTitle: string;
  fileName: string;
  layoutType: BookLayoutType;
  totalUnits: number;
  updatedAt: number;
  /** v0.10.64 — kept in IndexedDB (see getRecentSnapshot) when absent */
  snapshot?: ProjectSnapshot;
}

/** v0.10.64 — recent books' full snapshots live in IndexedDB (localStorage
 * is too small next to the autosave copies of a real book). */
const RECENT_DB = 'keter-recent-books';
function openRecentDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(RECENT_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('snapshots');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function recentDbDo<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try {
    const db = await openRecentDb();
    return await new Promise<T | null>(resolve => {
      const tx = db.transaction('snapshots', mode);
      const req = fn(tx.objectStore('snapshots'));
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// v0.10.86 — big-book autosave in IndexedDB
// ---------------------------------------------------------------------------
const LARGE_AUTOSAVE_POINTER_KEY = 'keter_autosave_idb_v1';
const LARGE_AUTOSAVE_DB = 'keter-autosave';
const LARGE_CHUNK = 1500;
/** books above about 3.5 MB of JSON go to IndexedDB (localStorage holds ~5 MB) */
const LARGE_LIMIT_CHARS = 3_500_000;

function approxUnitsChars(snap: ProjectSnapshot): number {
  const units = snap.units ?? [];
  const step = Math.max(1, Math.floor(units.length / 200));
  let chars = 0;
  let n = 0;
  for (let i = 0; i < units.length; i += step) {
    chars += JSON.stringify(units[i]).length;
    n++;
  }
  return (chars / Math.max(1, n)) * units.length;
}

function isLargeSnapshot(snap: ProjectSnapshot): boolean {
  const units = snap.units ?? [];
  if (units.length < 400) return false;
  // estimate from a sample instead of serialising the whole book
  const step = Math.max(1, Math.floor(units.length / 200));
  let chars = 0;
  let n = 0;
  for (let i = 0; i < units.length; i += step) {
    chars += JSON.stringify(units[i]).length;
    n++;
  }
  return (chars / Math.max(1, n)) * units.length > LARGE_LIMIT_CHARS;
}

function largeAutosavePointer(): { timestamp: number; documentTitle: string } | null {
  try {
    const raw = localStorage.getItem(LARGE_AUTOSAVE_POINTER_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && typeof p.timestamp === 'number' ? { timestamp: p.timestamp, documentTitle: String(p.documentTitle ?? '') } : null;
  } catch {
    return null;
  }
}

function openLargeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(LARGE_AUTOSAVE_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('parts');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** the paragraph slices last written, to skip the ones that did not change */
let lastLargeChunks: unknown[][] = [];
let lastLargeLinks: unknown = null;
let largeSaveChain: Promise<void> = Promise.resolve();

function saveLargeAutosave(snap: ProjectSnapshot): Promise<void> {
  // one write at a time, in order
  largeSaveChain = largeSaveChain.then(() => writeLargeAutosave(snap)).catch(() => undefined);
  return largeSaveChain;
}

async function writeLargeAutosave(snap: ProjectSnapshot): Promise<void> {
  const units = snap.units ?? [];
  const chunks: unknown[][] = [];
  for (let i = 0; i < units.length; i += LARGE_CHUNK) chunks.push(units.slice(i, i + LARGE_CHUNK));
  const { units: _u, links, ...meta } = snap;
  void _u;
  const db = await openLargeDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('parts', 'readwrite');
    const st = tx.objectStore('parts');
    let wrote = 0;
    chunks.forEach((c, i) => {
      const prev = lastLargeChunks[i];
      const same = prev && prev.length === c.length && c.every((u, k) => u === prev[k]);
      if (!same) {
        st.put(c, `u:${i}`);
        wrote++;
      }
    });
    if (links !== lastLargeLinks) st.put(links ?? [], 'links');
    st.put({ ...meta, chunkCount: chunks.length }, 'meta');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    void wrote;
  });
  db.close();
  lastLargeChunks = chunks;
  lastLargeLinks = links;
  try {
    // keep the previous small autosave as the backup; the newest is here
    const prev = localStorage.getItem(AUTOSAVE_KEY);
    if (prev) {
      localStorage.setItem(AUTOSAVE_BACKUP_KEY, prev);
      localStorage.removeItem(AUTOSAVE_KEY);
    }
    localStorage.setItem(
      LARGE_AUTOSAVE_POINTER_KEY,
      JSON.stringify({ timestamp: snap.timestamp ?? Date.now(), documentTitle: snap.documentTitle })
    );
  } catch {
    /* the pointer is tiny; nothing to drop */
  }
}

async function loadLargeAutosave(): Promise<ProjectSnapshot | null> {
  try {
    const db = await openLargeDb();
    const get = (key: string) =>
      new Promise<unknown>(resolve => {
        const req = db.transaction('parts', 'readonly').objectStore('parts').get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      });
    const meta = (await get('meta')) as (Omit<ProjectSnapshot, 'units'> & { chunkCount: number }) | null;
    if (!meta) {
      db.close();
      return null;
    }
    const units: unknown[] = [];
    const chunks: unknown[][] = [];
    for (let i = 0; i < meta.chunkCount; i++) {
      const c = (await get(`u:${i}`)) as unknown[] | null;
      if (!c) {
        db.close();
        return null;
      }
      chunks.push(c);
      units.push(...c);
    }
    const links = (await get('links')) as ProjectSnapshot['links'];
    db.close();
    const { chunkCount: _n, ...rest } = meta;
    void _n;
    return { ...(rest as Omit<ProjectSnapshot, 'units'>), units: units as ProjectSnapshot['units'], links: links ?? [] } as ProjectSnapshot;
  } catch {
    return null;
  }
}

const VALID_LAYOUT_TYPES: ReadonlySet<BookLayoutType> = new Set<BookLayoutType>([
  'rav_text',
  'single_column',
  'two_column',
  'source_top_commentary_bottom',
  'mikraot_gedolot',
  // v0.5.0 Part C — Module 3: user-drawn text boxes over a base layout.
  'custom_layout',
]);

const VALID_CONTENT_ROLES: ReadonlySet<ContentRole> = new Set<ContentRole>([
  'book',
  'main_title',
  'subtitle',
  'introduction',
  'chapter',
  'siman',
  'seif',
  'heading',
  'subheading',
  'main_source',
  'verse',
  'regular_paragraph',
  'bold_special',
  'primary_comment',
  'secondary_comment',
  'tertiary_comment',
  'dibbur_hamatchil',
  'footnote',
  'side_note',
  'cross_reference',
  'ornament',
  'continuation',
  'page_element',
  'table',
  'image',
  'chart',
  'caption',
  'list_item',
]);

export interface UndoRedoSnapshotState {
  documentTitle: string;
  layoutType: BookLayoutType;
  geometry: PageGeometry;
  contentUnits: ContentUnit[];
  explicitLinks?: RavTextLink[];
  kneeSettings: KneeCustomSettings;
  sourceFontSize: number;
  commentaryFontSize: number;
  selectedFont: string;
  selectedRashiFont: string;
  selectedTosafotFont: string;
  enableOrnaments: boolean;
  currentPageIndex: number;
  selectedOrnaments?: OrnamentAsset[];
  ornamentRules?: OrnamentUserRule[];
  projectRules?: UserTypesettingRule[];
  localOverrides?: LocalRuleOverride[];
  designSettings?: ProfessionalDesignSettings;
  /**
   * v0.6.0 (Part B) — anchored manual page-break instructions. Part of the
   * snapshot state so splits are undoable, autosaved and stored in the
   * .keter file (previously they lived only in App `useState` and were
   * lost on reload — and never reached exports).
   */
  breakInstructions?: AnchoredBreakInstruction[];
  /** v0.10.66 — locked pages and "reflow from here" (page-locks.ts) */
  pageLocks?: PageLock[];
  projectMetadata?: {
    projectId: string;
    createdAt: number;
    updatedAt: number;
    lastSavedAt?: number;
    appVersion: string;
  };
}

export interface UndoRedoHistoryEntry {
  id: string;
  timestamp: number;
  operationKey: string;
  label: string;
  state: UndoRedoSnapshotState;
}

export interface ProjectValidationResult {
  valid: boolean;
  snapshot?: ProjectSnapshot;
  errors: string[];
  warnings: string[];
}

/**
 * Application-Wide Undo / Redo History Manager (Stage 4 & Stage 15)
 * - Tracks complete document, formatting, layout, RavTextLink, knee, rules, and page state.
 * - Coalesces rapid continuous edits with the same `operationKey` within `coalesceWindowMs`
 *   so keystrokes or slider drags form a single logical undo step instead of flooding history.
 * - Invalidates the Redo branch whenever a new edit is recorded after Undo.
 * - Integrates with `ProjectPersistenceEngine.saveAutosave` for continuous persistence.
 */
export class UndoRedoHistoryManager {
  private undoStack: UndoRedoHistoryEntry[] = [];
  private redoStack: UndoRedoHistoryEntry[] = [];
  private currentState: UndoRedoSnapshotState;
  private savedBaselineState: UndoRedoSnapshotState;
  private currentOperationKey: string = 'init';
  private currentTimestamp: number = Date.now();
  private readonly maxDepth: number;
  private readonly coalesceWindowMs: number;

  constructor(
    initialState: UndoRedoSnapshotState,
    maxDepth: number = 500,
    coalesceWindowMs: number = 900
  ) {
    this.currentState = UndoRedoHistoryManager.cloneState(initialState);
    this.savedBaselineState = UndoRedoHistoryManager.cloneState(initialState);
    this.maxDepth = maxDepth;
    this.coalesceWindowMs = coalesceWindowMs;
  }

  public static cloneState(state: UndoRedoSnapshotState): UndoRedoSnapshotState {
    return JSON.parse(JSON.stringify(state)) as UndoRedoSnapshotState;
  }

  public static statesAreEqual(a: UndoRedoSnapshotState, b: UndoRedoSnapshotState): boolean {
    const normalize = (s: UndoRedoSnapshotState) => ({
      documentTitle: s.documentTitle,
      layoutType: s.layoutType,
      geometry: s.geometry,
      contentUnits: s.contentUnits,
      explicitLinks: s.explicitLinks ?? [],
      kneeSettings: s.kneeSettings,
      sourceFontSize: s.sourceFontSize,
      commentaryFontSize: s.commentaryFontSize,
      selectedFont: s.selectedFont,
      selectedRashiFont: s.selectedRashiFont,
      selectedTosafotFont: s.selectedTosafotFont,
      enableOrnaments: s.enableOrnaments,
      selectedOrnaments: s.selectedOrnaments ?? [],
      ornamentRules: s.ornamentRules ?? [],
      projectRules: s.projectRules ?? [],
      localOverrides: s.localOverrides ?? [],
      // v0.6.0 (Part B): a split changes the dirty state too.
      breakInstructions: s.breakInstructions ?? [],
      pageLocks: (s.pageLocks ?? []).map(l => l.id),
      designSettings: s.designSettings
        ? {
            layoutType: s.designSettings.layoutType,
            pageLayout: s.designSettings.pageLayout,
            columns: s.designSettings.columns,
            pageElements: s.designSettings.pageElements,
            ravText: s.designSettings.ravText,
            footnotes: s.designSettings.footnotes,
            projectRoleStyles: s.designSettings.projectRoleStyles,
            localOverrides: s.designSettings.localOverrides,
            localUnitOverrides: s.designSettings.localUnitOverrides,
            localWordOverrides: s.designSettings.localWordOverrides,
            customStyles: s.designSettings.customStyles,
          }
        : null,
    });
    return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
  }

  public static toProjectSnapshot(
    state: UndoRedoSnapshotState,
    label: string = 'שמירה אוטומטית',
    clone: boolean = true
  ): ProjectSnapshot {
    const now = Date.now();
    // v0.10.86 — the autosave writes the snapshot straight out: no copies
    const cp = <T,>(v: T): T => (clone ? (cp((v)) as T) : v);
    return {
      id: state.projectMetadata?.projectId || `snap-${now}`,
      label,
      timestamp: now,
      documentTitle: state.documentTitle,
      layoutType: state.layoutType,
      geometry: cp((state.geometry)),
      units: cp((state.contentUnits)),
      links: state.explicitLinks ? cp((state.explicitLinks)) : [],
      kneeSettings: cp((state.kneeSettings)),
      sourceFontSize: state.sourceFontSize,
      commentaryFontSize: state.commentaryFontSize,
      selectedFont: state.selectedFont,
      selectedRashiFont: state.selectedRashiFont,
      selectedTosafotFont: state.selectedTosafotFont,
      enableOrnaments: state.enableOrnaments,
      currentPageIndex: state.currentPageIndex,
      selectedOrnaments: state.selectedOrnaments
        ? cp((state.selectedOrnaments))
        : [],
      ornamentRules: state.ornamentRules
        ? cp((state.ornamentRules))
        : [],
      projectRules: state.projectRules ? cp((state.projectRules)) : [],
      localOverrides: state.localOverrides ? cp((state.localOverrides)) : [],
      // v0.6.0 (Part B): manual page breaks survive save / reload / export.
      breakInstructions: state.breakInstructions
        ? cp((state.breakInstructions))
        : [],
      pageLocks: state.pageLocks?.length ? cp((state.pageLocks)) : undefined,
      designSettings: state.designSettings
        ? cp((state.designSettings))
        : undefined,
      projectMetadata: {
        projectId:
          state.projectMetadata?.projectId ||
          state.designSettings?.projectId ||
          `project-${now}`,
        createdAt: state.projectMetadata?.createdAt || now,
        updatedAt: now,
        lastSavedAt: state.projectMetadata?.lastSavedAt,
        appVersion: '2.5.0-stage15',
      },
    };
  }

  public static fromProjectSnapshot(snapshot: ProjectSnapshot): UndoRedoSnapshotState {
    const restoredDesign = ProjectPersistenceEngine.buildDesignSettingsFromSnapshot(snapshot);
    const geometry: PageGeometry =
      snapshot.geometry ||
      restoredDesign.pageLayout?.geometry || {
        pageWidth: 482.0,
        pageHeight: 680.0,
        marginTop: 48.0,
        marginBottom: 48.0,
        marginInside: 46.0,
        marginOutside: 42.0,
        isVerso: false,
      };

    return {
      documentTitle: snapshot.documentTitle,
      layoutType: snapshot.layoutType,
      geometry: JSON.parse(JSON.stringify(geometry)),
      contentUnits: JSON.parse(JSON.stringify(snapshot.units)),
      explicitLinks: Array.isArray(snapshot.links)
        ? JSON.parse(JSON.stringify(snapshot.links))
        : [],
      kneeSettings: snapshot.kneeSettings
        ? JSON.parse(JSON.stringify(snapshot.kneeSettings))
        : {
            mode: 'auto',
            upperKneeLines: 4,
            junctionPercent: 50,
            lowerWidthPercent: 72,
            stepDirection: 'auto',
            gutterWidth: 12,
          },
      sourceFontSize:
        snapshot.sourceFontSize ??
        restoredDesign.roleStyles?.main_source?.character?.fontSizePt ??
        14.5,
      commentaryFontSize:
        snapshot.commentaryFontSize ??
        restoredDesign.roleStyles?.primary_comment?.character?.fontSizePt ??
        10.5,
      selectedFont:
        snapshot.selectedFont ||
        restoredDesign.roleStyles?.main_source?.character?.fontFamily ||
        'Frank Ruhl Libre',
      selectedRashiFont:
        snapshot.selectedRashiFont ||
        restoredDesign.roleStyles?.primary_comment?.character?.fontFamily ||
        'Noto Rashi Hebrew',
      selectedTosafotFont:
        snapshot.selectedTosafotFont ||
        restoredDesign.roleStyles?.secondary_comment?.character?.fontFamily ||
        'Frank Ruhl Libre',
      enableOrnaments: snapshot.enableOrnaments ?? true,
      currentPageIndex: snapshot.currentPageIndex ?? 0,
      selectedOrnaments: Array.isArray(snapshot.selectedOrnaments)
        ? JSON.parse(JSON.stringify(snapshot.selectedOrnaments))
        : [],
      ornamentRules: Array.isArray(snapshot.ornamentRules)
        ? JSON.parse(JSON.stringify(snapshot.ornamentRules))
        : [],
      projectRules: Array.isArray(snapshot.projectRules)
        ? JSON.parse(JSON.stringify(snapshot.projectRules))
        : [],
      localOverrides: Array.isArray(snapshot.localOverrides)
        ? JSON.parse(JSON.stringify(snapshot.localOverrides))
        : [],
      // v0.6.0 (Part B): restore manual page breaks (missing = none, so
      // projects saved before v0.6.0 load unchanged).
      breakInstructions: Array.isArray(snapshot.breakInstructions)
        ? JSON.parse(JSON.stringify(snapshot.breakInstructions))
        : [],
      pageLocks: Array.isArray(snapshot.pageLocks) ? JSON.parse(JSON.stringify(snapshot.pageLocks)) : [],
      designSettings: restoredDesign,
      projectMetadata: snapshot.projectMetadata
        ? JSON.parse(JSON.stringify(snapshot.projectMetadata))
        : {
            projectId: snapshot.id || `project-${snapshot.timestamp || Date.now()}`,
            createdAt: snapshot.timestamp || Date.now(),
            updatedAt: snapshot.timestamp || Date.now(),
            appVersion: '2.5.0-stage15',
          },
    };
  }

  /**
   * T14 (performance) — the live objects last recorded, per state field.
   * A field whose live object is the same as last time is unchanged
   * (React state is replaced, never mutated in place), so its private
   * copy is reused and it is not compared again. Before, every change
   * compared and deep-copied the WHOLE book (thousands of paragraphs) —
   * hundreds of ms per click on a big book.
   */
  private lastLive: Partial<Record<keyof UndoRedoSnapshotState, unknown>> = {};

  private static fieldJson(key: keyof UndoRedoSnapshotState, v: unknown): string {
    if (key === 'designSettings' && v) {
      const d = v as NonNullable<UndoRedoSnapshotState['designSettings']>;
      return JSON.stringify({
        layoutType: d.layoutType,
        pageLayout: d.pageLayout,
        columns: d.columns,
        pageElements: d.pageElements,
        ravText: d.ravText,
        footnotes: d.footnotes,
        projectRoleStyles: d.projectRoleStyles,
        localOverrides: d.localOverrides,
        localUnitOverrides: d.localUnitOverrides,
        localWordOverrides: d.localWordOverrides,
        customStyles: d.customStyles,
      });
    }
    return JSON.stringify(v ?? null);
  }

  /**
   * v0.10.86 (freeze fix) — the book's paragraphs and links are kept as a
   * shallow copy of the array: each paragraph object is replaced, never
   * changed in place, so sharing them is safe. Deep-copying and comparing
   * them as JSON cost about a second per change on a 38,000-paragraph book.
   */
  private static readonly SHALLOW_FIELDS: ReadonlySet<string> = new Set(['contentUnits', 'explicitLinks']);

  private static privateCopy(key: keyof UndoRedoSnapshotState, v: unknown): unknown {
    if (v === undefined) return undefined;
    if (UndoRedoHistoryManager.SHALLOW_FIELDS.has(key) && Array.isArray(v)) return v.slice();
    return JSON.parse(JSON.stringify(v));
  }

  private static fieldDiffers(key: keyof UndoRedoSnapshotState, a: unknown, b: unknown): boolean {
    if (UndoRedoHistoryManager.SHALLOW_FIELDS.has(key) && Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return true;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
      return false;
    }
    return UndoRedoHistoryManager.fieldJson(key, a) !== UndoRedoHistoryManager.fieldJson(key, b);
  }

  /** The fields whose live object changed since the last recorded state. */
  private changedFields(next: UndoRedoSnapshotState): Array<keyof UndoRedoSnapshotState> {
    return (Object.keys(next) as Array<keyof UndoRedoSnapshotState>).filter(
      k => k !== 'currentPageIndex' && !(k in this.lastLive && this.lastLive[k] === next[k])
    );
  }

  /** A private copy of `next`, sharing the copies of unchanged fields. */
  private sharedClone(next: UndoRedoSnapshotState, changed: Array<keyof UndoRedoSnapshotState>): UndoRedoSnapshotState {
    const out = { ...this.currentState, currentPageIndex: next.currentPageIndex } as UndoRedoSnapshotState;
    const w = out as unknown as Record<string, unknown>;
    for (const k of changed) {
      const v = next[k];
      w[k] = UndoRedoHistoryManager.privateCopy(k, v);
    }
    for (const k of Object.keys(next) as Array<keyof UndoRedoSnapshotState>) this.lastLive[k] = next[k];
    return out;
  }

  public recordChange(
    nextState: UndoRedoSnapshotState,
    label: string,
    operationKey: string = 'edit',
    allowCoalesce: boolean = true,
    now: number = Date.now()
  ): boolean {
    const changed = this.changedFields(nextState);
    const realChange = changed.filter(
      k => UndoRedoHistoryManager.fieldDiffers(k, (this.currentState as unknown as Record<string, unknown>)[k], nextState[k])
    );
    if (realChange.length === 0) {
      this.currentState = this.sharedClone(nextState, changed);
      return false;
    }

    const canCoalesce =
      allowCoalesce &&
      this.undoStack.length > 0 &&
      this.redoStack.length === 0 &&
      this.currentOperationKey === operationKey &&
      now - this.currentTimestamp <= this.coalesceWindowMs;

    if (!canCoalesce) {
      this.undoStack.push({
        id: `undo-${now}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: this.currentTimestamp,
        operationKey,
        label,
        // currentState is already a private copy that is replaced (never
        // mutated) below — it goes on the stack as is.
        state: this.currentState,
      });
      if (this.undoStack.length > this.maxDepth) {
        this.undoStack.shift();
      }
    }

    // Any new edit after Undo invalidates the Redo branch
    this.redoStack = [];
    this.currentState = this.sharedClone(nextState, changed);
    this.currentOperationKey = operationKey;
    this.currentTimestamp = now;
    // (the app autosaves, debounced — not here, on every change)
    return true;
  }

  /**
   * Resets history stacks and sets a new clean baseline when starting a new document,
   * opening a `.keter.json` project, or completing a full document replacement.
   */
  public resetForNewProject(state: UndoRedoSnapshotState, label: string = 'פרויקט חדש'): void {
    void label;
    this.undoStack = [];
    this.redoStack = [];
    // v0.10.86 (freeze fix) — one private copy (paragraphs shared, see
    // privateCopy), remembered as the live objects so the first change
    // after opening is not taken for a change to the whole book. It used to
    // deep-copy the book twice and autosave it here, and the app autosaved
    // it twice more: seconds of frozen window on every open.
    const copy = {} as Record<string, unknown>;
    const live: Partial<Record<keyof UndoRedoSnapshotState, unknown>> = {};
    for (const k of Object.keys(state) as Array<keyof UndoRedoSnapshotState>) {
      copy[k] = UndoRedoHistoryManager.privateCopy(k, state[k]);
      live[k] = state[k];
    }
    this.lastLive = live;
    this.currentState = copy as unknown as UndoRedoSnapshotState;
    this.savedBaselineState = this.currentState;
    this.currentOperationKey = 'init';
    this.currentTimestamp = Date.now();
  }

  public reset(state: UndoRedoSnapshotState, label: string = 'פרויקט חדש'): void {
    this.resetForNewProject(state, label);
  }

  /**
   * Marks the current state as saved to disk (clears unsaved changes indicator)
   */
  public markSaved(state?: UndoRedoSnapshotState): void {
    if (state) {
      this.currentState = UndoRedoHistoryManager.cloneState(state);
    }
    this.savedBaselineState = UndoRedoHistoryManager.cloneState(this.currentState);
  }

  /**
   * Returns true if the current project state differs from the last saved/opened baseline
   */
  public hasUnsavedChanges(candidateState?: UndoRedoSnapshotState): boolean {
    const target = candidateState ?? this.currentState;
    return !UndoRedoHistoryManager.statesAreEqual(this.savedBaselineState, target);
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public getUndoCount(): number {
    return this.undoStack.length;
  }

  public getRedoCount(): number {
    return this.redoStack.length;
  }

  /**
   * v0.3.0 — named-history accessor for the history panel.
   * Returns every undoable step (oldest → newest) as { label, timestamp },
   * plus the current state as the final entry, so the panel can list the
   * full 500-step history by name without exposing the stored states.
   */
  public listHistoryLabels(): { label: string; timestamp: number }[] {
    const entries = this.undoStack.map(e => ({ label: e.label, timestamp: e.timestamp }));
    entries.push({ label: 'מצב נוכחי', timestamp: this.currentTimestamp });
    return entries;
  }

  /**
   * v0.3.0 — number of undo steps currently retained (max 500 by default).
   */
  public getMaxDepth(): number {
    return this.maxDepth;
  }

  public getLastUndoLabel(): string | undefined {
    return this.undoStack.length > 0
      ? this.undoStack[this.undoStack.length - 1].label
      : undefined;
  }

  public getLastRedoLabel(): string | undefined {
    return this.redoStack.length > 0
      ? this.redoStack[this.redoStack.length - 1].label
      : undefined;
  }

  public undo(): UndoRedoSnapshotState | null {
    if (this.undoStack.length === 0) return null;
    const prevEntry = this.undoStack.pop()!;
    this.redoStack.push({
      id: `redo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      operationKey: prevEntry.operationKey,
      label: prevEntry.label,
      // private copies, replaced and never mutated: moved, not re-copied (T14)
      state: this.currentState,
    });
    this.currentState = prevEntry.state;
    this.currentOperationKey = 'undo';
    this.currentTimestamp = 0;
    // (the app autosaves, debounced)
    return this.handOut();
  }

  public redo(): UndoRedoSnapshotState | null {
    if (this.redoStack.length === 0) return null;
    const nextEntry = this.redoStack.pop()!;
    this.undoStack.push({
      id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      operationKey: nextEntry.operationKey,
      label: nextEntry.label,
      // private copies, replaced and never mutated: moved, not re-copied (T14)
      state: this.currentState,
    });
    this.currentState = nextEntry.state;
    this.currentOperationKey = 'redo';
    this.currentTimestamp = 0;
    // (the app autosaves, debounced)
    return this.handOut();
  }

  /**
   * A copy of the current state for the app to put live, remembered as the
   * live objects (v0.10.86: paragraphs shared, not deep-copied — an undo on
   * a big book used to freeze while the whole book was copied).
   */
  private handOut(): UndoRedoSnapshotState {
    const out = {} as Record<string, unknown>;
    const live: Partial<Record<keyof UndoRedoSnapshotState, unknown>> = {};
    for (const k of Object.keys(this.currentState) as Array<keyof UndoRedoSnapshotState>) {
      const v = UndoRedoHistoryManager.privateCopy(k, this.currentState[k]);
      out[k] = v;
      live[k] = v;
    }
    this.lastLive = live;
    return out as unknown as UndoRedoSnapshotState;
  }

  public getCurrentState(): UndoRedoSnapshotState {
    return UndoRedoHistoryManager.cloneState(this.currentState);
  }
}

export class ProjectPersistenceEngine {
  /**
   * Performs strict structural and semantic validation on an imported or autosaved project payload.
   * Never mutates the original source text or paragraph boundaries.
   */
  public static validateProjectPayload(
    rawPayload: unknown,
    opts: { clone?: boolean } = {}
  ): ProjectValidationResult {
    // v0.10.86 — callers that only write the result out (autosave, the
    // recent list) skip the deep copies: on a big book each one cost
    // hundreds of ms of frozen window.
    const deep = opts.clone !== false;
    const cp = <T,>(v: T): T => (deep ? (JSON.parse(JSON.stringify(v)) as T) : v);
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!rawPayload || typeof rawPayload !== 'object') {
      return {
        valid: false,
        errors: ['קובץ הפרויקט ריק או אינו אובייקט JSON תקין.'],
        warnings,
      };
    }

    const obj = rawPayload as Record<string, any>;

    // Check appSignature if present
    if (
      obj.appSignature !== undefined &&
      obj.appSignature !== 'KeterTypesetterCommercial' &&
      obj.appSignature !== 'KeterTypesetter'
    ) {
      return {
        valid: false,
        errors: [`חתימת יישום לא מזוהה בקובץ הפרויקט: "${String(obj.appSignature)}".`],
        warnings,
      };
    }

    // Check format / formatVersion if present
    if (
      obj.format !== undefined &&
      obj.format !== 'KETER_PROJECT_V2' &&
      obj.format !== 'KETER_PROJECT_V1'
    ) {
      return {
        valid: false,
        errors: [`פורמט קובץ פרויקט לא נתמך או לא תואם: "${String(obj.format)}".`],
        warnings,
      };
    }

    if (
      obj.formatVersion !== undefined &&
      obj.formatVersion !== '1.0.0' &&
      obj.formatVersion !== '2.0.0' &&
      obj.formatVersion !== '2.5.0'
    ) {
      return {
        valid: false,
        errors: [`גרסת פורמט קובץ פרויקט אינה נתמכת: "${String(obj.formatVersion)}".`],
        warnings,
      };
    }

    const candidate: Record<string, any> =
      obj.snapshot && typeof obj.snapshot === 'object' ? obj.snapshot : obj;

    if (!candidate.documentTitle || typeof candidate.documentTitle !== 'string') {
      errors.push('חסרה כותרת מסמך תקינה (documentTitle) בקובץ הפרויקט.');
    }

    if (
      !candidate.layoutType ||
      !VALID_LAYOUT_TYPES.has(candidate.layoutType as BookLayoutType)
    ) {
      errors.push(
        `סוג תבנית עימוד (layoutType="${String(candidate.layoutType)}") חסר או אינו נתמך.`
      );
    }

    if (!Array.isArray(candidate.units) || candidate.units.length === 0) {
      errors.push('קובץ הפרויקט אינו מכיל יחידות תוכן (units) תקינות.');
    } else {
      const seenUnitIds = new Set<string>();
      for (let i = 0; i < candidate.units.length; i++) {
        const u = candidate.units[i];
        if (!u || typeof u !== 'object') {
          errors.push(`יחידת תוכן מספר ${i + 1} פגומה.`);
          continue;
        }
        if (!u.id || typeof u.id !== 'string') {
          errors.push(`ליחידת תוכן מספר ${i + 1} חסר מזהה ייחודי (id).`);
        } else if (seenUnitIds.has(u.id)) {
          errors.push(`מזהה יחידת תוכן כפול נמצא בקובץ: "${u.id}".`);
        } else {
          seenUnitIds.add(u.id);
        }

        if (!u.role || !VALID_CONTENT_ROLES.has(u.role as ContentRole)) {
          errors.push(`תפקיד סמנטי לא חוקי (${String(u.role)}) ביחידה "${u.id || i}".`);
        }

        if (typeof u.rawText !== 'string') {
          errors.push(`טקסט המקור (rawText) ביחידה "${u.id || i}" חסר או שאינו מחרוזת.`);
        }
      }

      // Validate links if present
      if (candidate.links !== undefined) {
        if (!Array.isArray(candidate.links)) {
          errors.push('רשימת קישורי הרב-טקסט (links) אינה במבנה מערך תקין.');
        } else {
          for (let j = 0; j < candidate.links.length; j++) {
            const lnk = candidate.links[j];
            if (!lnk || typeof lnk !== 'object' || !lnk.sourceUnitId || !lnk.commentaryUnitId) {
              errors.push(`קישור רב-טקסט מספר ${j + 1} חסר שדות חובה (sourceUnitId / commentaryUnitId).`);
            } else if (
              !seenUnitIds.has(lnk.sourceUnitId) ||
              !seenUnitIds.has(lnk.commentaryUnitId)
            ) {
              warnings.push(
                `קישור "${lnk.linkId || j}" מפנה ליחידת תוכן שלא נמצאה (${lnk.sourceUnitId} -> ${lnk.commentaryUnitId}).`
              );
            }
          }
        }
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors, warnings };
    }

    // Reconstruct validated ProjectSnapshot preserving 100% of unit texts, runs, footnotes, links, rules, and design settings
    const validatedDesign = this.buildDesignSettingsFromSnapshot(candidate as ProjectSnapshot);
    const geometry: PageGeometry =
      candidate.geometry &&
      typeof candidate.geometry.pageWidth === 'number' &&
      typeof candidate.geometry.pageHeight === 'number'
        ? candidate.geometry
        : validatedDesign.pageLayout.geometry;

    const normalizedSnapshot: ProjectSnapshot = {
      id: typeof candidate.id === 'string' && candidate.id ? candidate.id : `snap-${Date.now()}`,
      timestamp: typeof candidate.timestamp === 'number' ? candidate.timestamp : Date.now(),
      label: typeof candidate.label === 'string' ? candidate.label : 'פרויקט שמור',
      documentTitle: candidate.documentTitle,
      layoutType: candidate.layoutType as BookLayoutType,
      geometry: cp((geometry)),
      units: cp((candidate.units)),
      links: Array.isArray(candidate.links) ? cp((candidate.links)) : [],
      kneeSettings:
        candidate.kneeSettings && typeof candidate.kneeSettings === 'object'
          ? cp((candidate.kneeSettings))
          : validatedDesign.ravText.kneeSettings,
      sourceFontSize:
        typeof candidate.sourceFontSize === 'number'
          ? candidate.sourceFontSize
          : validatedDesign.roleStyles.main_source.character.fontSizePt,
      commentaryFontSize:
        typeof candidate.commentaryFontSize === 'number'
          ? candidate.commentaryFontSize
          : validatedDesign.roleStyles.primary_comment.character.fontSizePt,
      selectedFont:
        typeof candidate.selectedFont === 'string' && candidate.selectedFont
          ? candidate.selectedFont
          : validatedDesign.roleStyles.main_source.character.fontFamily,
      selectedRashiFont:
        typeof candidate.selectedRashiFont === 'string' && candidate.selectedRashiFont
          ? candidate.selectedRashiFont
          : validatedDesign.roleStyles.primary_comment.character.fontFamily,
      selectedTosafotFont:
        typeof candidate.selectedTosafotFont === 'string' && candidate.selectedTosafotFont
          ? candidate.selectedTosafotFont
          : validatedDesign.roleStyles.secondary_comment.character.fontFamily,
      enableOrnaments:
        typeof candidate.enableOrnaments === 'boolean' ? candidate.enableOrnaments : true,
      currentPageIndex:
        typeof candidate.currentPageIndex === 'number' && candidate.currentPageIndex >= 0
          ? candidate.currentPageIndex
          : 0,
      selectedOrnaments: Array.isArray(candidate.selectedOrnaments)
        ? cp((candidate.selectedOrnaments))
        : [],
      ornamentRules: Array.isArray(candidate.ornamentRules)
        ? cp((candidate.ornamentRules))
        : [],
      projectRules: Array.isArray(candidate.projectRules)
        ? cp((candidate.projectRules))
        : [],
      localOverrides: Array.isArray(candidate.localOverrides)
        ? cp((candidate.localOverrides))
        : [],
      designSettings: validatedDesign,
      projectMetadata:
        candidate.projectMetadata && typeof candidate.projectMetadata === 'object'
          ? cp((candidate.projectMetadata))
          : {
              projectId: candidate.id || `project-${Date.now()}`,
              createdAt: candidate.timestamp || Date.now(),
              updatedAt: Date.now(),
              appVersion: '2.5.0-stage15',
            },
    };

    return {
      valid: true,
      snapshot: normalizedSnapshot,
      errors: [],
      warnings,
    };
  }

  /**
   * Autosaves the current project snapshot safely.
   * Validates the snapshot before writing, and preserves the last known good version in
   * `AUTOSAVE_BACKUP_KEY` so a failed or corrupted write never loses user work.
   */
  public static saveAutosave(snapshot: ProjectSnapshot): boolean {
    const validation = this.validateProjectPayload(snapshot, { clone: false });
    if (!validation.valid || !validation.snapshot) {
      return false;
    }

    // v0.10.86 — a big book (a whole Orach Chaim is ~37 MB) never fitted in
    // localStorage: every autosave serialised it, failed, and froze the
    // window for nothing. It is kept in IndexedDB instead, in slices, and
    // only the slices whose paragraphs changed are written again.
    // (the checked snapshot has no page breaks / page locks: keep the
    // original's — v0.10.86, they were lost from every autosave)
    const toSave: ProjectSnapshot = {
      ...validation.snapshot,
      ...(snapshot.breakInstructions ? { breakInstructions: snapshot.breakInstructions } : {}),
      ...(snapshot.pageLocks ? { pageLocks: snapshot.pageLocks } : {}),
    };
    if (isLargeSnapshot(toSave)) {
      void saveLargeAutosave(toSave);
      return true;
    }

    try {
      let rotatedBackup = false;
      const previousGood = localStorage.getItem(AUTOSAVE_KEY);
      if (previousGood) {
        // T14 — the previous autosave was validated when it was written:
        // rotate it to the backup as-is (re-parsing and re-validating a
        // whole book on every save cost hundreds of ms).
        try {
          const t = previousGood.trim();
          if (t.startsWith('{') && t.endsWith('}') && t.includes('"units"')) {
            localStorage.setItem(AUTOSAVE_BACKUP_KEY, previousGood);
            rotatedBackup = true;
          }
        } catch {
          // keep the existing backup untouched
        }
      }

      const serialized = JSON.stringify(toSave);
      localStorage.setItem(AUTOSAVE_KEY, serialized);
      // the newest autosave is this small book, not a big one in IndexedDB
      localStorage.removeItem(LARGE_AUTOSAVE_POINTER_KEY);
      if (!rotatedBackup && !localStorage.getItem(AUTOSAVE_BACKUP_KEY)) {
        localStorage.setItem(AUTOSAVE_BACKUP_KEY, serialized);
      }
      return true;
    } catch {
      // If saving fails (e.g. quota exceeded), the previous AUTOSAVE_KEY / AUTOSAVE_BACKUP_KEY remains intact
      return false;
    }
  }

  /**
   * Loads the last valid autosaved project state on startup along with recovery metadata.
   * Automatically falls back to `AUTOSAVE_BACKUP_KEY` if the primary autosave was corrupted.
   */
  public static loadAutosaveWithRecovery(): {
    snapshot: ProjectSnapshot | null;
    recoveredFromBackup: boolean;
  } {
    try {
      // the newest autosave is a big book in IndexedDB: read it with
      // loadLargeAutosave() (async); the localStorage copies are older
      if (largeAutosavePointer()) return { snapshot: null, recoveredFromBackup: false };
      const rawPrimary = localStorage.getItem(AUTOSAVE_KEY);
      if (rawPrimary) {
        try {
          const parsedPrimary = JSON.parse(rawPrimary);
          const validated = this.validateProjectPayload(parsedPrimary, { clone: false });
          if (validated.valid && validated.snapshot) {
            return { snapshot: validated.snapshot, recoveredFromBackup: false };
          }
        } catch {
          // Primary JSON invalid — fall through to backup
        }
      }

      const rawBackup = localStorage.getItem(AUTOSAVE_BACKUP_KEY);
      if (rawBackup) {
        const parsedBackup = JSON.parse(rawBackup);
        const validatedBackup = this.validateProjectPayload(parsedBackup, { clone: false });
        if (validatedBackup.valid && validatedBackup.snapshot) {
          localStorage.setItem(AUTOSAVE_KEY, rawBackup);
          return { snapshot: validatedBackup.snapshot, recoveredFromBackup: true };
        }
      }

      return { snapshot: null, recoveredFromBackup: false };
    } catch {
      return { snapshot: null, recoveredFromBackup: false };
    }
  }

  /**
   * Loads the last valid autosaved project state on startup.
   * Automatically falls back to `AUTOSAVE_BACKUP_KEY` if the primary autosave was corrupted.
   */
  public static loadAutosave(): ProjectSnapshot | null {
    return this.loadAutosaveWithRecovery().snapshot;
  }

  /**
   * Compares a current ProjectSnapshot against a saved baseline ProjectSnapshot
   * to determine whether the project has unsaved changes.
   */
  public static isSnapshotDirty(
    current: ProjectSnapshot | null | undefined,
    savedBaseline: ProjectSnapshot | null | undefined
  ): boolean {
    if (!current || !savedBaseline) return false;
    const stateA = UndoRedoHistoryManager.fromProjectSnapshot(current);
    const stateB = UndoRedoHistoryManager.fromProjectSnapshot(savedBaseline);
    return !UndoRedoHistoryManager.statesAreEqual(stateA, stateB);
  }

  /**
   * Clears autosave storage (used in isolated tests or explicit reset)
   */
  /** v0.10.86 — when the newest autosave is a big book kept in IndexedDB */
  public static largeAutosaveInfo(): { timestamp: number; documentTitle: string } | null {
    return largeAutosavePointer();
  }

  /** v0.10.86 — reads the big-book autosave back from IndexedDB. */
  public static async loadLargeAutosave(): Promise<ProjectSnapshot | null> {
    const snap = await loadLargeAutosave();
    if (!snap) return null;
    const v = this.validateProjectPayload(snap, { clone: false });
    return v.valid && v.snapshot ? v.snapshot : null;
  }

  public static clearAutosave(): void {
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
      localStorage.removeItem(AUTOSAVE_BACKUP_KEY);
      localStorage.removeItem(LARGE_AUTOSAVE_POINTER_KEY);
    } catch {
      // Ignore
    }
  }

  /**
   * Returns saved version history snapshots
   */
  public static getVersionHistory(): ProjectSnapshot[] {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as ProjectSnapshot[];
    } catch {
      return [];
    }
  }

  /**
   * Saves a named snapshot to version history (keeps up to 25 snapshots)
   */
  public static saveVersionSnapshot(snapshot: ProjectSnapshot): ProjectSnapshot[] {
    // v0.10.94 — a big book never fits the version list in local storage:
    // writing 25 copies of it froze the window on every save, then failed
    if (approxUnitsChars(snapshot) > 250_000) return [];
    const history = this.getVersionHistory();
    const updated = [snapshot, ...history.filter(h => h.id !== snapshot.id)].slice(0, 25);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota exceptions
    }
    return updated;
  }

  // ---------------------------------------------------------------------------
  // v0.3.0 — Frozen print versions
  // A frozen print version is a labelled, deep-copied ProjectSnapshot stored
  // under its own localStorage key. Freezing never touches the live project
  // or the undo history, and later edits can never change a frozen version.
  // The PDF exporter can render from `version.snapshot` even after the
  // project has been edited further (see the v0.3.0 wiring snippet — the
  // exporter itself is intentionally not edited here).
  // ---------------------------------------------------------------------------

  /**
   * Freezes the given project snapshot as a labelled print version.
   * Pass `UndoRedoHistoryManager.toProjectSnapshot(state, label)` from App.
   * Returns the stored PrintVersion { id, label, createdAt, snapshot }.
   */
  public static freezePrintVersion(
    snapshot: ProjectSnapshot,
    label: string
  ): PrintVersion {
    const now = Date.now();
    const version: PrintVersion = {
      id: `print-${now}-${Math.random().toString(36).slice(2, 6)}`,
      label: label.trim() || 'גרסת דפוס',
      createdAt: now,
      // Deep copy so later edits can never mutate the frozen version.
      snapshot: JSON.parse(JSON.stringify(snapshot)) as ProjectSnapshot,
    };
    version.snapshot.label = version.label;
    const versions = [version, ...this.listPrintVersions()].slice(0, MAX_PRINT_VERSIONS);
    try {
      localStorage.setItem(PRINT_VERSIONS_KEY, JSON.stringify(versions));
    } catch {
      // Ignore storage quota exceptions (frozen versions are best-effort)
    }
    return version;
  }

  /** Returns all frozen print versions, newest first. */
  public static listPrintVersions(): PrintVersion[] {
    try {
      const raw = localStorage.getItem(PRINT_VERSIONS_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as PrintVersion[];
    } catch {
      return [];
    }
  }

  /** Returns one frozen print version by id, or null if it does not exist. */
  public static getPrintVersion(id: string): PrintVersion | null {
    return this.listPrintVersions().find(v => v.id === id) ?? null;
  }

  /** Deletes a frozen print version by id. Returns true if one was removed. */
  public static deletePrintVersion(id: string): boolean {
    const versions = this.listPrintVersions();
    const kept = versions.filter(v => v.id !== id);
    if (kept.length === versions.length) return false;
    try {
      localStorage.setItem(PRINT_VERSIONS_KEY, JSON.stringify(kept));
    } catch {
      // Ignore storage quota exceptions
    }
    return true;
  }

  /**
   * Builds a `TypesettingRulesConfig` from a restored `ProjectSnapshot` combined with
   * the persistent global `UserRuleSet` without mutating global defaults.
   */
  public static buildRulesConfigFromSnapshot(
    snapshot: ProjectSnapshot | null | undefined,
    customGlobalUserRules?: UserTypesettingRule[]
  ): TypesettingRulesConfig {
    return TypesettingRulesEngine.createConfig({
      projectId: snapshot?.id,
      userRules: customGlobalUserRules,
      projectRules: Array.isArray(snapshot?.projectRules)
        ? (snapshot!.projectRules as UserTypesettingRule[])
        : [],
      localOverrides: Array.isArray(snapshot?.localOverrides)
        ? (snapshot!.localOverrides as LocalRuleOverride[])
        : [],
    });
  }

  /**
   * Restores or initializes `ProfessionalDesignSettings` from a `ProjectSnapshot`.
   */
  public static buildDesignSettingsFromSnapshot(
    snapshot: ProjectSnapshot | null | undefined
  ): ProfessionalDesignSettings {
    if (snapshot?.designSettings && typeof snapshot.designSettings === 'object') {
      return DesignSettingsEngine.sanitizeAndEnforceHardRules(
        snapshot.designSettings as ProfessionalDesignSettings
      ).settings;
    }
    return DesignSettingsEngine.createDefaultSettings({
      layoutType: snapshot?.layoutType,
      geometry: snapshot?.geometry,
      kneeSettings: snapshot?.kneeSettings,
      sourceFontFamily: snapshot?.selectedFont,
      rashiFontFamily: snapshot?.selectedRashiFont,
      tosafotFontFamily: snapshot?.selectedTosafotFont,
      sourceFontSizePt: snapshot?.sourceFontSize,
      commentaryFontSizePt: snapshot?.commentaryFontSize,
    });
  }

  /**
   * Serializes a project snapshot to a structured ZIP-based `.keter` archive Blob.
   * Archive layout:
   *  - manifest.json: archive metadata, version, document title, layout type, file list
   *  - project.json: complete authoritative ProjectSnapshot
   *  - document/units.json: individual units array
   *  - styles/design.json: typography & styling rules
   */
  public static async serializeKeterArchiveZip(snapshot: ProjectSnapshot): Promise<Blob> {
    const validation = this.validateProjectPayload(snapshot, { clone: false });
    const cleanSnapshot = validation.valid && validation.snapshot ? validation.snapshot : snapshot;

    const zip = new JSZip();

    const manifest = {
      format: 'KETER_ARCHIVE_ZIP_V1',
      appSignature: 'KeterTypesetterCommercial',
      formatVersion: '3.0.0',
      exportedAt: new Date().toISOString(),
      documentTitle: cleanSnapshot.documentTitle,
      layoutType: cleanSnapshot.layoutType,
      unitCount: cleanSnapshot.units?.length ?? 0,
      linkCount: cleanSnapshot.links?.length ?? 0,
      generator: 'Keter Typesetter Studio v2.6.0',
      contents: [
        'manifest.json',
        'project.json',
        'document/units.json',
        'document/links.json',
        'styles/design.json',
      ],
    };

    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    zip.file('project.json', this.serializeKeterProject(cleanSnapshot));
    zip.file('document/units.json', JSON.stringify(cleanSnapshot.units, null, 2));
    zip.file('document/links.json', JSON.stringify(cleanSnapshot.links || [], null, 2));
    zip.file(
      'styles/design.json',
      JSON.stringify(
        {
          designSettings: cleanSnapshot.designSettings,
          geometry: cleanSnapshot.geometry,
          kneeSettings: cleanSnapshot.kneeSettings,
          selectedFont: cleanSnapshot.selectedFont,
          selectedRashiFont: cleanSnapshot.selectedRashiFont,
          selectedTosafotFont: cleanSnapshot.selectedTosafotFont,
          projectRules: cleanSnapshot.projectRules || [],
          localOverrides: cleanSnapshot.localOverrides || [],
          ornaments: cleanSnapshot.selectedOrnaments || [],
          ornamentRules: cleanSnapshot.ornamentRules || [],
        },
        null,
        2
      )
    );

    return zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
      mimeType: 'application/x-keter-project',
    });
  }

  /**
   * Deserializes either a modern structured ZIP `.keter` archive or a legacy JSON `.keter`/`.keter.json`
   */
  public static async deserializeKeterArchive(data: ArrayBuffer | Blob | string): Promise<ProjectSnapshot> {
    // 1. If string passed, parse as JSON
    if (typeof data === 'string') {
      return this.deserializeKeterProject(data);
    }

    // 2. Try loading as ZIP archive via JSZip
    try {
      const zip = await JSZip.loadAsync(data);
      const projectJsonFile = zip.file('project.json');
      if (projectJsonFile) {
        const text = await projectJsonFile.async('string');
        return this.deserializeKeterProject(text);
      }
      // If manifest exists but project.json missing, attempt fallback extraction
      const manifestFile = zip.file('manifest.json');
      if (manifestFile) {
        const manifestText = await manifestFile.async('string');
        const manifest = JSON.parse(manifestText);
        const unitsFile = zip.file('document/units.json');
        if (unitsFile) {
          const unitsText = await unitsFile.async('string');
          const units = JSON.parse(unitsText);
          const linksFile = zip.file('document/links.json');
          const linksText = linksFile ? await linksFile.async('string') : '[]';
          const links = JSON.parse(linksText);
          return this.createNewProjectSnapshot({
            documentTitle: manifest.documentTitle || 'פרויקט משוחזר',
            layoutType: manifest.layoutType || 'rav_text',
            units,
            links,
          });
        }
      }
    } catch {
      // Not a valid ZIP file — fall through to text JSON parsing
    }

    // 3. Fallback: treat buffer/blob as UTF-8 JSON text (existing .keter or .keter.json)
    let text = '';
    if (data instanceof Blob) {
      text = await data.text();
    } else {
      text = new TextDecoder('utf-8').decode(data);
    }
    return this.deserializeKeterProject(text);
  }

  /**
   * Serializes a project snapshot to a JSON string in `.keter.json` format
   */
  public static serializeKeterProject(snapshot: ProjectSnapshot): string {
    const validation = this.validateProjectPayload(snapshot, { clone: false });
    const cleanSnapshot = validation.valid && validation.snapshot ? validation.snapshot : snapshot;
    const payload = {
      appSignature: 'KeterTypesetterCommercial',
      format: 'KETER_PROJECT_V2',
      formatVersion: '2.5.0',
      version: '2.5.0',
      exportedAt: new Date().toISOString(),
      snapshot: cleanSnapshot,
    };
    return JSON.stringify(payload, null, 2);
  }

  public static exportKeterProjectJson(snapshot: ProjectSnapshot): string {
    return this.serializeKeterProject(snapshot);
  }

  /**
   * Validates and parses a `.keter.json` string without throwing, returning `{ valid, snapshot, errorHe, errors, warnings }`
   */
  public static validateAndParseProjectJson(jsonText: string): {
    valid: boolean;
    snapshot?: ProjectSnapshot;
    errorHe?: string;
    errors: string[];
    warnings: string[];
  } {
    if (!jsonText || typeof jsonText !== 'string' || !jsonText.trim()) {
      const msg = 'קובץ הפרויקט ריק או שאינו ניתן לקריאה.';
      return { valid: false, errorHe: msg, errors: [msg], warnings: [] };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      const msg = 'קובץ הפרויקט פגום ואינו בפורמט JSON תקין.';
      return { valid: false, errorHe: msg, errors: [msg], warnings: [] };
    }

    const validation = this.validateProjectPayload(parsed, { clone: false });
    if (!validation.valid || !validation.snapshot) {
      const msg =
        validation.errors[0] || 'קובץ הפרויקט אינו בפורמט Keter תקין או שחסרים בו נתוני חובה.';
      return {
        valid: false,
        errorHe: msg,
        errors: validation.errors,
        warnings: validation.warnings,
      };
    }

    return {
      valid: true,
      snapshot: validation.snapshot,
      errors: [],
      warnings: validation.warnings,
    };
  }

  /**
   * Deserializes and validates a `.keter.json` string, throwing a clear Hebrew error if invalid
   */
  public static deserializeKeterProject(jsonText: string): ProjectSnapshot {
    const res = this.validateAndParseProjectJson(jsonText);
    if (!res.valid || !res.snapshot) {
      throw new Error(res.errorHe || 'קובץ הפרויקט אינו בפורמט Keter תקין.');
    }
    return res.snapshot;
  }

  /**
   * Exports project as a native .keter.json editable project file Blob
   */
  public static exportKeterProjectBlob(snapshot: ProjectSnapshot): Blob {
    const jsonString = this.serializeKeterProject(snapshot);
    return new Blob([jsonString], {
      type: 'application/json;charset=utf-8',
    });
  }

  /**
   * Returns recent projects stored in localStorage
   */
  public static getRecentProjects(): RecentProjectItem[] {
    try {
      const raw = localStorage.getItem(RECENT_PROJECTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        item =>
          item &&
          typeof item === 'object' &&
          typeof item.projectId === 'string' &&
          typeof item.documentTitle === 'string'
      );
    } catch {
      return [];
    }
  }

  /**
   * Records or updates a project in the Recent Projects list (keeps up to 12 recent projects)
   */
  public static recordRecentProject(
    snapshot: ProjectSnapshot,
    customFileName?: string
  ): RecentProjectItem[] {
    try {
      const validation = this.validateProjectPayload(snapshot, { clone: false });
      const cleanSnap = validation.valid && validation.snapshot ? validation.snapshot : snapshot;
      const projectId =
        cleanSnap.projectMetadata?.projectId || cleanSnap.id || `project-${Date.now()}`;
      const baseFileName =
        (customFileName || cleanSnap.documentTitle || 'project')
          .replace(/\.(keter\.json|keter|json)$/i, '')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_') + '.keter';

      const entry: RecentProjectItem = {
        projectId,
        documentTitle: cleanSnap.documentTitle,
        fileName: baseFileName,
        layoutType: cleanSnap.layoutType,
        totalUnits: cleanSnap.units?.length ?? 0,
        updatedAt: Date.now(),
        snapshot: cleanSnap,
      };

      const existing = this.getRecentProjects();
      const updated = [
        entry,
        ...existing.filter(
          p => p.projectId !== projectId && p.documentTitle !== cleanSnap.documentTitle
        ),
      ].slice(0, 12);
      // v0.10.64 — the list keeps only the books' names; the snapshots go
      // to IndexedDB (a real book did not fit, so the list stayed empty).
      void recentDbDo('readwrite', st => st.put(cleanSnap, projectId));
      for (const old of existing) if (old.snapshot) void recentDbDo('readwrite', st => st.put(old.snapshot, old.projectId));
      const light = updated.map(({ snapshot: _s, ...rest }) => rest);
      try {
        localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(light));
      } catch {
        /* the list is small; nothing more to drop */
      }
      return [entry, ...light.slice(1)];
    } catch {
      return this.getRecentProjects();
    }
  }

  /**
   * Removes a project from the recent projects list
   */
  /** v0.10.64 — first-page thumbnails of recent books (by title), for Home. */
  public static getRecentThumbs(): Record<string, string> {
    try {
      const raw = localStorage.getItem(RECENT_THUMBS_KEY);
      const v = raw ? JSON.parse(raw) : {};
      return v && typeof v === 'object' ? v : {};
    } catch {
      return {};
    }
  }

  public static saveRecentThumb(title: string, dataUrl: string): Record<string, string> {
    try {
      if (!/^data:image\/(jpeg|png);base64,/.test(dataUrl) || dataUrl.length > 200_000) return this.getRecentThumbs();
      const keep = new Set(this.getRecentProjects().map(p => p.documentTitle));
      keep.add(title);
      const all = { ...this.getRecentThumbs(), [title]: dataUrl };
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(all)) if (keep.has(k)) next[k] = v;
      localStorage.setItem(RECENT_THUMBS_KEY, JSON.stringify(next));
      return next;
    } catch {
      return this.getRecentThumbs();
    }
  }

  /** v0.10.64 — a recent book's snapshot (from the list or IndexedDB). */
  public static async getRecentSnapshot(item: RecentProjectItem): Promise<ProjectSnapshot | null> {
    if (item.snapshot) return item.snapshot;
    return recentDbDo<ProjectSnapshot>('readonly', st => st.get(item.projectId));
  }

  public static removeRecentProject(projectId: string): RecentProjectItem[] {
    void recentDbDo('readwrite', st => st.delete(projectId));
    try {
      const existing = this.getRecentProjects();
      const updated = existing.filter(p => p.projectId !== projectId);
      localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      return [];
    }
  }

  /**
   * Safely updates a single ContentUnit's text (and optionally Dibbur HaMatchil) for in-place canvas editing
   * while preserving unit ID, semantic role, rich-text formatting runs (`isBold`, `isItalic`, `isUnderline`,
   * `fontSizePt`, `fontFamily`, `textColor`), footnote anchors (`footnoteMarker`, `footnoteUnitId`,
   * `footnoteAnchorWordIndex`), and RavTextLink relationships (including `isUserLocked`).
   */
  /**
   * v0.10.59 (client item 21) — Enter inside a paragraph splits it in two at
   * the caret, as in a word processor. `wordIndex` is the number of words of
   * the WHOLE unit that stay in the first paragraph. Inline formatting and
   * footnote markers stay on their words; the new paragraph keeps the
   * original's role and style. Returns the new unit's id.
   */
  public static splitContentUnit(
    units: ContentUnit[],
    unitId: string,
    wordIndex: number
  ): { units: ContentUnit[]; newUnitId?: string } {
    const idx = units.findIndex(u => u.id === unitId);
    if (idx < 0) return { units };
    const u = units[idx];
    const words = u.rawText.trim().split(/\s+/).filter(Boolean);
    const cut = Math.max(0, Math.min(words.length, Math.round(wordIndex)));
    if (cut === 0 || cut === words.length) {
      // Enter at the very start / end: an empty paragraph is not inserted —
      // the engine has no empty units; nothing to split.
      return { units };
    }
    const runs = u.textRuns && u.textRuns.length > 0
      ? u.textRuns
      : DocxImporter.buildRunsFromRawText(u.rawText, u.role, u.dibburHamatchil);
    // one run per word, keeping every property; the footnote marker rides
    // on the run's last word (as updateContentUnitText does)
    const perWord: TextRun[] = [];
    for (const r of runs) {
      const toks = r.text.trim().split(/\s+/).filter(Boolean);
      toks.forEach((tok, ti) => {
        const last = ti === toks.length - 1;
        perWord.push({
          ...r,
          text: tok,
          footnoteMarker: last ? r.footnoteMarker : undefined,
          footnoteUnitId: last ? r.footnoteUnitId : undefined,
          footnoteAnchorWordIndex: undefined,
          footnoteAnchorCharOffset: undefined,
        });
      });
    }
    const merge = (list: TextRun[]): TextRun[] => {
      const out: TextRun[] = [];
      for (const w of list) {
        const prev = out[out.length - 1];
        const same =
          prev &&
          prev.footnoteMarker === undefined &&
          prev.isBold === w.isBold && prev.isItalic === w.isItalic && prev.isUnderline === w.isUnderline &&
          prev.isDibbur === w.isDibbur && prev.isCitation === w.isCitation && prev.isRemaGloss === w.isRemaGloss &&
          prev.fontSizePt === w.fontSizePt && prev.fontFamily === w.fontFamily;
        if (same) out[out.length - 1] = { ...prev, text: `${prev.text} ${w.text}`, footnoteMarker: w.footnoteMarker, footnoteUnitId: w.footnoteUnitId };
        else out.push({ ...w });
      }
      // word spacing between runs, as the importer writes them
      return out.map((r, i) => (i < out.length - 1 ? { ...r, text: `${r.text} ` } : r));
    };
    const aligned = perWord.length === words.length;
    const firstRuns = aligned ? merge(perWord.slice(0, cut)) : undefined;
    const secondRuns = aligned ? merge(perWord.slice(cut).map(r => ({ ...r, isDibbur: false }))) : undefined;
    const used = new Set(units.map(x => x.id));
    let n = 1;
    while (used.has(`${unitId}-p${n}`)) n++;
    const newUnitId = `${unitId}-p${n}`;
    const first: ContentUnit = { ...u, rawText: words.slice(0, cut).join(' '), textRuns: firstRuns };
    const second: ContentUnit = {
      ...u,
      id: newUnitId,
      rawText: words.slice(cut).join(' '),
      textRuns: secondRuns,
      dibburHamatchil: undefined,
      dibburNode: undefined,
      anchorLink: undefined,
      anchoredCommentaryIds: undefined,
      childIds: undefined,
      chapterTitle: undefined,
    };
    const next = [...units.slice(0, idx), first, second, ...units.slice(idx + 1)].map((x, i) => (x.order === i ? x : { ...x, order: i }));
    return { units: next, newUnitId };
  }

  /**
   * v0.10.59 — Backspace at the start of a paragraph joins it to the one
   * before (the reverse of splitContentUnit). Only units of the same role.
   */
  public static mergeContentUnitWithPrevious(
    units: ContentUnit[],
    unitId: string
  ): { units: ContentUnit[]; mergedIntoId?: string } {
    const idx = units.findIndex(u => u.id === unitId);
    if (idx <= 0) return { units };
    const prev = units[idx - 1];
    const cur = units[idx];
    if (prev.role !== cur.role) return { units };
    const runsOf = (x: ContentUnit) =>
      x.textRuns && x.textRuns.length > 0 ? x.textRuns : DocxImporter.buildRunsFromRawText(x.rawText, x.role, x.dibburHamatchil);
    const a = runsOf(prev);
    const b = runsOf(cur).map(r => ({ ...r, isDibbur: false, footnoteAnchorWordIndex: undefined, footnoteAnchorCharOffset: undefined }));
    const joinedRuns = [...a.slice(0, -1), { ...a[a.length - 1], text: `${a[a.length - 1].text.trimEnd()} ` }, ...b];
    const merged: ContentUnit = {
      ...prev,
      rawText: `${prev.rawText.trim()} ${cur.rawText.trim()}`.trim(),
      textRuns: joinedRuns,
      anchoredCommentaryIds: [...(prev.anchoredCommentaryIds ?? []), ...(cur.anchoredCommentaryIds ?? [])],
    };
    if (!merged.anchoredCommentaryIds?.length) merged.anchoredCommentaryIds = prev.anchoredCommentaryIds;
    const next = [...units.slice(0, idx - 1), merged, ...units.slice(idx + 1)].map((x, i) => (x.order === i ? x : { ...x, order: i }));
    return { units: next, mergedIntoId: prev.id };
  }

  public static updateContentUnitText(
    units: ContentUnit[],
    links: RavTextLink[],
    unitId: string,
    newRawText: string,
    options?: {
      pageWordStartIndex?: number;
      pageWordEndIndexExclusive?: number;
    }
  ): { units: ContentUnit[]; links: RavTextLink[]; updatedUnit?: ContentUnit } {
    const targetUnit = units.find(u => u.id === unitId);
    if (!targetUnit) {
      return { units, links };
    }

    const normalizedInput = newRawText.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
    if (!normalizedInput) {
      return { units, links };
    }

    // If this edit was performed on a multi-page unit slice (`[pageWordStartIndex .. pageWordEndIndexExclusive)`),
    // splice the edited words into the unit's full word sequence so off-page words of the unit are 100% preserved!
    const origWords = targetUnit.rawText.trim().split(/\s+/).filter(Boolean);
    let effectiveRawText = normalizedInput;
    if (
      options &&
      typeof options.pageWordStartIndex === 'number' &&
      typeof options.pageWordEndIndexExclusive === 'number' &&
      (options.pageWordStartIndex > 0 || options.pageWordEndIndexExclusive < origWords.length)
    ) {
      const prefixWords = origWords.slice(0, Math.max(0, options.pageWordStartIndex));
      const suffixWords = origWords.slice(
        Math.min(origWords.length, options.pageWordEndIndexExclusive)
      );
      const editedSliceWords = normalizedInput.split(/\s+/).filter(Boolean);
      effectiveRawText = [...prefixWords, ...editedSliceWords, ...suffixWords].join(' ').trim();
    }

    if (!effectiveRawText) {
      return { units, links };
    }

    let updatedUnit: ContentUnit | undefined;
    let newDibbur: string | undefined;

    const nextUnits = units.map(u => {
      if (u.id !== unitId) return u;

      const isComment =
        u.role === 'primary_comment' ||
        u.role === 'secondary_comment' ||
        u.role === 'tertiary_comment' ||
        u.role === 'dibbur_hamatchil';

      let dibbur = u.dibburHamatchil;
      if (isComment) {
        const delimMatch = effectiveRawText.match(/^([^.:—–\n]{2,55}?)(?:\s*[:—–]|\s+-\s+|\.\s+)/);
        if (delimMatch && delimMatch[1]) {
          dibbur = delimMatch[1]
            .replace(/^[\s[\]()]+/g, '')
            .replace(/^(?:רש["״]י|תוספות|תוס['׳]|ד["״]ה|בד["״]ה)\s+/g, '')
            .trim();
        }
      }
      newDibbur = dibbur;

      // Build word-level formatting & footnote map from existing textRuns so inline rich-text formatting
      // and exact footnote reference word anchors are preserved across in-place edits!
      interface WordStyleSnapshot {
        token: string;
        isBold?: boolean;
        isDibbur?: boolean;
        isItalic?: boolean;
        isUnderline?: boolean;
        fontFamily?: string;
        fontSizePt?: number;
        footnoteMarker?: number | string;
        footnoteUnitId?: string;
      }
      const oldWordSnapshots: WordStyleSnapshot[] = [];
      const existingRuns =
        u.textRuns && u.textRuns.length > 0
          ? u.textRuns
          : DocxImporter.buildRunsFromRawText(u.rawText, u.role, u.dibburHamatchil);

      for (const r of existingRuns) {
        const rTokens = r.text.trim().split(/\s+/).filter(Boolean);
        for (let ti = 0; ti < rTokens.length; ti++) {
          const isLastTokenInRun = ti === rTokens.length - 1;
          oldWordSnapshots.push({
            token: rTokens[ti],
            isBold: r.isBold,
            isDibbur: r.isDibbur,
            isItalic: r.isItalic,
            isUnderline: r.isUnderline,
            fontFamily: r.fontFamily,
            fontSizePt: r.fontSizePt,
            footnoteMarker: isLastTokenInRun ? r.footnoteMarker : undefined,
            footnoteUnitId: isLastTokenInRun ? r.footnoteUnitId : undefined,
          });
        }
      }

      // First build base runs (which handle Dibbur HaMatchil detection for commentaries)
      const baseRuns = DocxImporter.buildRunsFromRawText(effectiveRawText, u.role, dibbur);
      const newTokens = effectiveRawText.split(/\s+/).filter(Boolean);

      // Determine which new words are Dibbur words according to baseRuns
      const newWordDibburFlags: boolean[] = [];
      for (const br of baseRuns) {
        const bTokens = br.text.trim().split(/\s+/).filter(Boolean);
        for (let k = 0; k < bTokens.length; k++) {
          newWordDibburFlags.push(Boolean(br.isDibbur));
        }
      }

      // Align oldWordSnapshots to newTokens using prefix/suffix + token matching so inline formatting
      // and footnote markers stay attached to their exact words when characters/words are inserted or deleted
      let prefixLen = 0;
      while (
        prefixLen < oldWordSnapshots.length &&
        prefixLen < newTokens.length &&
        oldWordSnapshots[prefixLen].token === newTokens[prefixLen]
      ) {
        prefixLen++;
      }

      let oldSuffixIdx = oldWordSnapshots.length - 1;
      let newSuffixIdx = newTokens.length - 1;
      while (
        oldSuffixIdx >= prefixLen &&
        newSuffixIdx >= prefixLen &&
        oldWordSnapshots[oldSuffixIdx].token === newTokens[newSuffixIdx]
      ) {
        oldSuffixIdx--;
        newSuffixIdx--;
      }

      const mappedNewWords: WordStyleSnapshot[] = newTokens.map((tok, idx) => {
        const isDibburWord = newWordDibburFlags[idx] ?? false;
        let matchedOld: WordStyleSnapshot | undefined;
        if (idx < prefixLen) {
          matchedOld = oldWordSnapshots[idx];
        } else if (idx > newSuffixIdx) {
          const offsetFromEnd = newTokens.length - 1 - idx;
          matchedOld = oldWordSnapshots[oldWordSnapshots.length - 1 - offsetFromEnd];
        } else {
          // Inside the edited middle span: inherit style from the nearest corresponding old word in the middle span
          const relIdx = idx - prefixLen;
          const candidateOldIdx = Math.min(
            oldSuffixIdx,
            Math.max(prefixLen, prefixLen + relIdx)
          );
          if (candidateOldIdx >= 0 && candidateOldIdx < oldWordSnapshots.length) {
            matchedOld = oldWordSnapshots[candidateOldIdx];
          }
        }

        return {
          token: tok,
          isDibbur: isDibburWord,
          isBold: isDibburWord ? true : Boolean(matchedOld?.isBold && !matchedOld?.isDibbur),
          isItalic: matchedOld?.isItalic,
          isUnderline: matchedOld?.isUnderline,
          fontFamily: matchedOld?.fontFamily,
          fontSizePt: matchedOld?.fontSizePt,
        };
      });

      // Re-attach every footnote marker from oldWordSnapshots to its exact aligned word in mappedNewWords
      for (let oldIdx = 0; oldIdx < oldWordSnapshots.length; oldIdx++) {
        const snap = oldWordSnapshots[oldIdx];
        if (snap.footnoteMarker === undefined) continue;

        let targetNewIdx = -1;
        if (oldIdx < prefixLen) {
          targetNewIdx = oldIdx;
        } else if (oldIdx > oldSuffixIdx) {
          const offsetFromEnd = oldWordSnapshots.length - 1 - oldIdx;
          targetNewIdx = Math.max(0, mappedNewWords.length - 1 - offsetFromEnd);
        } else {
          targetNewIdx = Math.min(
            mappedNewWords.length - 1,
            Math.max(0, prefixLen + (oldIdx - prefixLen))
          );
        }

        if (targetNewIdx >= 0 && targetNewIdx < mappedNewWords.length) {
          mappedNewWords[targetNewIdx].footnoteMarker = snap.footnoteMarker;
          mappedNewWords[targetNewIdx].footnoteUnitId = snap.footnoteUnitId;
        }
      }

      // Coalesce consecutive words with identical formatting (and no footnote marker boundary) into clean TextRuns
      const rebuiltRuns: NonNullable<ContentUnit['textRuns']> = [];
      for (let wi = 0; wi < mappedNewWords.length; wi++) {
        const w = mappedNewWords[wi];
        const prevRun = rebuiltRuns.length > 0 ? rebuiltRuns[rebuiltRuns.length - 1] : null;
        const canMergeWithPrev =
          prevRun &&
          prevRun.footnoteMarker === undefined &&
          Boolean(prevRun.isBold) === Boolean(w.isBold) &&
          Boolean(prevRun.isDibbur) === Boolean(w.isDibbur) &&
          Boolean(prevRun.isItalic) === Boolean(w.isItalic) &&
          Boolean(prevRun.isUnderline) === Boolean(w.isUnderline) &&
          prevRun.fontFamily === w.fontFamily &&
          prevRun.fontSizePt === w.fontSizePt;

        if (canMergeWithPrev && prevRun) {
          prevRun.text += ' ' + w.token;
          if (w.footnoteMarker !== undefined) {
            prevRun.footnoteMarker = w.footnoteMarker;
            prevRun.footnoteUnitId = w.footnoteUnitId;
            prevRun.footnoteAnchorWordIndex = wi;
          }
        } else {
          rebuiltRuns.push({
            text: w.token,
            isBold: w.isBold,
            isDibbur: w.isDibbur,
            isItalic: w.isItalic,
            isUnderline: w.isUnderline,
            fontFamily: w.fontFamily,
            fontSizePt: w.fontSizePt,
            footnoteMarker: w.footnoteMarker,
            footnoteUnitId: w.footnoteUnitId,
            footnoteAnchorWordIndex: w.footnoteMarker !== undefined ? wi : undefined,
          });
        }
      }

      updatedUnit = {
        ...u,
        rawText: effectiveRawText,
        dibburHamatchil: dibbur,
        chapterTitle: u.role === 'chapter' ? effectiveRawText : u.chapterTitle,
        textRuns: rebuiltRuns,
      };
      return updatedUnit;
    });

    const nextLinks = links.map(lnk => {
      if (lnk.commentaryUnitId === unitId && updatedUnit) {
        return {
          ...lnk,
          // Preserve user-locked Dibbur HaMatchil if locked, or update to newDibbur
          dibburHamatchil: lnk.isUserLocked
            ? lnk.dibburHamatchil || newDibbur || ''
            : newDibbur || lnk.dibburHamatchil,
          commentarySnippet: effectiveRawText.substring(0, 50),
        };
      }
      if (lnk.sourceUnitId === unitId && updatedUnit) {
        return {
          ...lnk,
          sourceSnippet: effectiveRawText.substring(0, 50),
        };
      }
      return lnk;
    });

    return { units: nextUnits, links: nextLinks, updatedUnit };
  }

  /**
   * v0.10.57 — the file the open project belongs to, so Ctrl+S saves to it
   * without a dialog. Desktop: the main process holds the path (the page
   * only knows the name). Browser: a File System Access handle. Null for a
   * new project, or one opened from a plain file input (no handle) — the
   * first save then asks where to save.
   */
  private static currentFile: { kind: 'desktop'; name: string } | { kind: 'handle'; handle: any; name: string } | null = null;

  public static currentProjectFileName(): string | null {
    return this.currentFile?.name ?? null;
  }

  /** New / closed project: the next save asks where to save. */
  public static forgetCurrentProjectFile(): void {
    this.currentFile = null;
    void desktopBridge()?.forgetProjectFile?.();
  }

  // v0.10.89 (the user's notes on 0.10.85: "saving a document should find
  // its own location") — the desktop app remembers each book's file by the
  // book's id, so a book reopened from the home screen's file list, the
  // recent books or the last session saves back to its own file. (Before,
  // those kept whatever file was open before — Ctrl+S could write one book
  // over another's file — or asked where to save.)
  private static projectIdOf(s: ProjectSnapshot): string {
    return String(s.projectMetadata?.projectId || s.id || '');
  }

  /** Tie the open file to this book (desktop), after it was opened or saved. */
  public static rememberCurrentFileFor(snapshot: ProjectSnapshot): void {
    if (this.currentFile?.kind !== 'desktop') return;
    const id = this.projectIdOf(snapshot);
    if (id) void desktopBridge()?.rememberProjectFile?.(id);
  }

  /** A book loaded without a file (recent books, last session): its own file again, if known. */
  public static async adoptFileFor(snapshot: ProjectSnapshot): Promise<boolean> {
    this.forgetCurrentProjectFile();
    const id = this.projectIdOf(snapshot);
    const r = id ? await desktopBridge()?.adoptProjectFile?.(id) : undefined;
    if (r?.adopted && r.name) {
      this.currentFile = { kind: 'desktop', name: r.name };
      return true;
    }
    return false;
  }

  /** A file the user picked in a plain file input: save back to it (desktop). */
  public static async adoptPickedFile(file: File, snapshot: ProjectSnapshot): Promise<boolean> {
    this.forgetCurrentProjectFile();
    const r = /\.keter$/i.test(file.name) ? await desktopBridge()?.adoptPickedProjectFile?.(file) : undefined;
    if (r?.adopted && r.name) {
      this.currentFile = { kind: 'desktop', name: r.name };
      this.rememberCurrentFileFor(snapshot);
      return true;
    }
    return false;
  }

  /**
   * Saves a `.keter` project. With `saveAs` false and a known file (the one
   * opened or last saved), it writes straight to that file — no dialog
   * (Ctrl+S). Otherwise it asks where to save: the desktop app's own
   * dialog, the File System Access picker, or (plain browser) a download.
   * Produces a ZIP archive for `.keter`, raw JSON for `.keter.json`.
   */
  public static async saveProjectFileToDisk(
    snapshot: ProjectSnapshot,
    suggestedFileName?: string,
    options: { saveAs?: boolean } = {}
  ): Promise<{ saved: boolean; fileName: string; silent?: boolean; error?: string }> {
    const rawSuggested = (suggestedFileName || this.currentFile?.name || snapshot.documentTitle || 'project')
      .replace(/[<>:"/\\|?*]+/g, '_')
      .replace(/\s+/g, '_');
    const cleanName = /\.(keter\.json|keter|json)$/i.test(rawSuggested)
      ? rawSuggested
      : `${rawSuggested}.keter`;

    // If file extension is explicitly .keter.json or .json, export pure JSON; otherwise export structured ZIP archive
    const isPureJson = cleanName.toLowerCase().endsWith('.keter.json') || cleanName.toLowerCase().endsWith('.json');
    let fileBlob: Blob;
    if (isPureJson) {
      const jsonString = this.serializeKeterProject(snapshot);
      fileBlob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    } else {
      fileBlob = await this.serializeKeterArchiveZip(snapshot);
    }

    // 1. Ctrl+S on a project that already has a file: write it, no dialog.
    if (!options.saveAs && this.currentFile) {
      try {
        if (this.currentFile.kind === 'desktop') {
          const bridge = desktopBridge();
          const r = await bridge?.saveProject?.({ data: await blobToBase64(fileBlob) });
          if (r?.saved) {
            this.rememberCurrentFileFor(snapshot);
            this.recordRecentProject(snapshot, r.name ?? this.currentFile.name);
            return { saved: true, fileName: r.name ?? this.currentFile.name, silent: true };
          }
        } else {
          const handle = this.currentFile.handle;
          if (typeof handle.requestPermission === 'function') {
            const perm = await handle.requestPermission({ mode: 'readwrite' });
            if (perm !== 'granted') throw new Error('no write permission');
          }
          const writable = await handle.createWritable();
          await writable.write(fileBlob);
          await writable.close();
          this.recordRecentProject(snapshot, this.currentFile.name);
          return { saved: true, fileName: this.currentFile.name, silent: true };
        }
      } catch {
        // the file moved, became read-only, … — fall through to "save as"
      }
    }

    // 2. Desktop app: its own Save dialog (the main process keeps the path).
    const bridge = desktopBridge();
    if (bridge?.saveProjectAs) {
      const r = await bridge.saveProjectAs({ defaultName: cleanName, data: await blobToBase64(fileBlob) });
      if (r.canceled) return { saved: false, fileName: cleanName, ...(r.error ? { error: r.error } : {}) };
      const finalName = r.name ?? cleanName;
      this.currentFile = { kind: 'desktop', name: finalName };
      this.rememberCurrentFileFor(snapshot);
      this.recordRecentProject(snapshot, finalName);
      return { saved: true, fileName: finalName };
    }

    // 3. Browser with the File System Access API.
    const win = typeof window !== 'undefined' ? (window as any) : null;
    if (win && typeof win.showSaveFilePicker === 'function') {
      try {
        const handle = await win.showSaveFilePicker({
          suggestedName: cleanName,
          types: [
            {
              description: 'Keter Typesetter Project (.keter)',
              accept: {
                'application/x-keter-project': ['.keter'],
                'application/json': ['.keter.json', '.json'],
              },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(fileBlob);
        await writable.close();
        const finalName = handle.name || cleanName;
        this.currentFile = { kind: 'handle', handle, name: finalName };
        this.recordRecentProject(snapshot, finalName);
        return { saved: true, fileName: finalName };
      } catch (err: any) {
        if (err && err.name === 'AbortError') {
          return { saved: false, fileName: cleanName };
        }
        // In an iframe where showSaveFilePicker is blocked by cross-origin security, fall through to Blob download
      }
    }

    // 4. Plain browser: a download (no file to save back to).
    const url = URL.createObjectURL(fileBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cleanName;
    a.click();
    URL.revokeObjectURL(url);
    this.recordRecentProject(snapshot, cleanName);
    return { saved: true, fileName: cleanName };
  }

  public static async saveProjectFileDesktop(
    snapshot: ProjectSnapshot,
    suggestedFileName?: string,
    options: { saveAs?: boolean } = {}
  ): Promise<{ saved: boolean; fileName: string; silent?: boolean; error?: string }> {
    return this.saveProjectFileToDisk(snapshot, suggestedFileName, options);
  }

  /** Is there a picker to open a project with (desktop dialog or File System Access)? */
  public static hasProjectFilePicker(): boolean {
    return !!desktopBridge()?.openProject || (typeof window !== 'undefined' && typeof (window as any).showOpenFilePicker === 'function');
  }

  /**
   * Asks for a project file and remembers it as the project's file, so a
   * later Ctrl+S saves back to it. Call `forgetCurrentProjectFile` if
   * loading it then fails.
   */
  public static async openProjectFilePickerDesktop(): Promise<File | null> {
    const bridge = desktopBridge();
    if (bridge?.openProject) {
      const r = await bridge.openProject();
      if (r.canceled || !r.data) return null;
      const name = r.name ?? 'project.keter';
      this.currentFile = /\.keter$/i.test(name) ? { kind: 'desktop', name } : null;
      return new File([base64ToBytes(r.data)], name);
    }
    const win = typeof window !== 'undefined' ? (window as any) : null;
    if (win && typeof win.showOpenFilePicker === 'function') {
      try {
        const [handle] = await win.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'Keter Typesetter Project (.keter, .keter.json, .json)',
              accept: {
                'application/json': ['.keter', '.keter.json', '.json'],
              },
            },
          ],
        });
        if (handle) {
          const file = (await handle.getFile()) as File;
          this.currentFile = { kind: 'handle', handle, name: file.name };
          return file;
        }
      } catch (err: any) {
        if (err && err.name === 'AbortError') {
          return null;
        }
      }
    }
    return null;
  }

  public static createNewProjectSnapshot(options: {
    documentTitle?: string;
    layoutType?: BookLayoutType;
    units?: ContentUnit[];
    links?: RavTextLink[];
    selectedFont?: string;
    selectedRashiFont?: string;
    selectedTosafotFont?: string;
    geometry?: PageGeometry;
    customLayout?: CustomLayoutDesign;
  }): ProjectSnapshot {
    const title = (options.documentTitle || '').trim() || 'ספר קודש חדש';
    const layoutType: BookLayoutType = options.layoutType ?? 'rav_text';
    const blank = this.createBlankProjectSnapshot(title, layoutType);

    const sourceFont = options.selectedFont ?? blank.selectedFont;
    const rashiFont = options.selectedRashiFont ?? blank.selectedRashiFont;
    const tosafotFont = options.selectedTosafotFont ?? blank.selectedTosafotFont;
    const geom = options.geometry ?? blank.geometry;

    const designSettings = DesignSettingsEngine.createDefaultSettings({
      projectId: blank.projectMetadata?.projectId || blank.id,
      layoutType,
      geometry: geom,
      sourceFontFamily: sourceFont,
      rashiFontFamily: rashiFont,
      tosafotFontFamily: tosafotFont,
      customLayout: options.customLayout,
    });

    const unitsToUse =
      Array.isArray(options.units) && options.units.length > 0
        ? JSON.parse(JSON.stringify(options.units))
        : blank.units;

    const linksToUse =
      Array.isArray(options.links) && (options.units?.length ?? 0) > 0
        ? JSON.parse(JSON.stringify(options.links))
        : (options.units?.length ?? 0) > 0
        ? []
        : blank.links;

    return {
      ...blank,
      documentTitle: title,
      layoutType,
      geometry: designSettings.layout.geometry,
      units: unitsToUse,
      links: linksToUse,
      selectedFont: sourceFont,
      selectedRashiFont: rashiFont,
      selectedTosafotFont: tosafotFont,
      designSettings,
    };
  }

  /**
   * Imports and validates a .keter.json project file
   */
  public static async importKeterProjectFile(file: File): Promise<ProjectSnapshot> {
    // v0.10.55 — a .keter is a ZIP archive (KETER_ARCHIVE_ZIP_V1); reading
    // it as text made every saved book fail with "corrupt JSON" here.
    return this.deserializeKeterArchive(file);
  }

  /**
   * Creates a clean blank/starter document state for "New Project"
   */
  public static createBlankProjectSnapshot(
    title: string = 'פרויקט חדש — ספר קודש',
    layoutType: BookLayoutType = 'rav_text'
  ): ProjectSnapshot {
    const defaultDesign = DesignSettingsEngine.createDefaultSettings({
      projectId: `project-${Date.now()}`,
      layoutType,
      sourceFontFamily: 'Frank Ruhl Libre',
      rashiFontFamily: 'Noto Rashi Hebrew',
      tosafotFontFamily: 'Frank Ruhl Libre',
    });

    const units: ContentUnit[] =
      layoutType === 'rav_text' || layoutType === 'mikraot_gedolot'
        ? [
            {
              id: 'unit-new-source-1',
              role: 'main_source',
              rawText:
                'מתניתין: כָּאן יָבוֹא טֶקְסְט הַמָּקוֹר הָרָאשִׁי. נִיתָּן לַעֲרוֹךְ אֶת הַתּוֹכֶן אוֹ לְיַבֵּא קוֹבְצֵי ווֹרְד (DOCX).',
              styleName: 'Main Source',
              order: 1,
              hierarchyLevel: 2,
            },
            {
              id: 'unit-new-rashi-1',
              role: 'primary_comment',
              rawText: 'כָּאן יָבוֹא: פֵּרוּשׁ רַשִׁ״י אוֹ הַמְּפָרֵשׁ הָרָאשִׁי בָּעֲמוּדָה הַיְּמָנִית.',
              styleName: 'Rashi Script',
              order: 2,
              hierarchyLevel: 3,
              dibburHamatchil: 'כָּאן יָבוֹא',
              linkedSourceId: 'unit-new-source-1',
            },
            {
              id: 'unit-new-tosafot-1',
              role: 'secondary_comment',
              rawText: 'כָּאן יָבוֹא טֶקְסְט: פֵּרוּשׁ תּוֹסָפוֹת אוֹ הַמְּפָרֵשׁ הַמִּשְׁנִי בָּעֲמוּדָה הַשְּׂמָאלִית.',
              styleName: 'Tosafot',
              order: 3,
              hierarchyLevel: 3,
              dibburHamatchil: 'כָּאן יָבוֹא טֶקְסְט',
              linkedSourceId: 'unit-new-source-1',
            },
          ]
        : [
            {
              id: 'unit-new-chapter-1',
              role: 'chapter',
              rawText: 'פֶּרֶק רִאשׁוֹן',
              styleName: 'Heading 1',
              order: 1,
              hierarchyLevel: 1,
            },
            {
              id: 'unit-new-source-1',
              role: 'main_source',
              rawText:
                'כָּאן יָבוֹא גּוּף הַסֵּפֶר. לְחַץ עַל "עֲרִיכַת תּוֹכֶן" אוֹ "יְבוּא DOCX" כְּדֵי לְהַזִּין אֶת טֶקְסְט הַסֵּפֶר.',
              styleName: 'Normal',
              order: 2,
              hierarchyLevel: 2,
            },
          ];

    const links: RavTextLink[] =
      layoutType === 'rav_text' || layoutType === 'mikraot_gedolot'
        ? [
            {
              linkId: 'link-new-1',
              sourceUnitId: 'unit-new-source-1',
              commentaryUnitId: 'unit-new-rashi-1',
              dibburHamatchil: 'כָּאן יָבוֹא',
              isUserLocked: false,
              confidenceScore: 1.0,
              sourceSnippet: 'כָּאן יָבוֹא טֶקְסְט הַמָּקוֹר',
              commentarySnippet: 'כָּאן יָבוֹא: פֵּרוּשׁ רַשִׁ״י',
              commentaryType: 'Rashi',
            },
            {
              linkId: 'link-new-2',
              sourceUnitId: 'unit-new-source-1',
              commentaryUnitId: 'unit-new-tosafot-1',
              dibburHamatchil: 'כָּאן יָבוֹא טֶקְסְט',
              isUserLocked: false,
              confidenceScore: 1.0,
              sourceSnippet: 'כָּאן יָבוֹא טֶקְסְט הַמָּקוֹר',
              commentarySnippet: 'כָּאן יָבוֹא טֶקְסְט: פֵּרוּשׁ תּוֹסָפוֹת',
              commentaryType: 'Tosafot',
            },
          ]
        : [];

    const now = Date.now();
    return {
      id: defaultDesign.projectId || `project-${now}`,
      timestamp: now,
      label: 'פרויקט חדש',
      documentTitle: title,
      layoutType,
      geometry: defaultDesign.pageLayout.geometry,
      units,
      links,
      kneeSettings: defaultDesign.ravText.kneeSettings,
      sourceFontSize: defaultDesign.roleStyles.main_source.character.fontSizePt,
      commentaryFontSize: defaultDesign.roleStyles.primary_comment.character.fontSizePt,
      selectedFont: 'Frank Ruhl Libre',
      selectedRashiFont: 'Noto Rashi Hebrew',
      selectedTosafotFont: 'Frank Ruhl Libre',
      enableOrnaments: true,
      currentPageIndex: 0,
      selectedOrnaments: [],
      ornamentRules: [],
      projectRules: [],
      localOverrides: [],
      designSettings: defaultDesign,
      projectMetadata: {
        projectId: defaultDesign.projectId || `project-${now}`,
        createdAt: now,
        updatedAt: now,
        appVersion: '2.5.0-stage15',
      },
    };
  }

  /**
   * Commercial License Management (One-time paid license, 1 active computer at a time)
   */
  public static getLicenseStatus(): LicenseStatus {
    try {
      const raw = localStorage.getItem(LICENSE_KEY);
      if (raw) {
        return JSON.parse(raw) as LicenseStatus;
      }
    } catch {
      // Fallback
    }

    const defaultStatus: LicenseStatus = {
      isActivated: true,
      licenseKey: 'KTR-PRO-2026-VILNA-8842',
      machineId: 'WIN-DESKTOP-IL-01',
      machineName: 'תחנת עבודה ראשית — Windows Desktop',
      activatedAt: new Date().toLocaleDateString('he-IL'),
      ownerEmail: 'typesetter@keter-studio.co.il',
      availableUpdate: {
        version: '2.5.0 (מנוע מחזור חיי מסמך ושמירת פרויקט מלאה)',
        releaseNotes:
          'אימות ושחזור אוטומטי של פרויקטים, הגנה מפני אובדן שינויים לא שמורים, ושמירה מלאה בפורמט .keter.json.',
      },
    };
    return defaultStatus;
  }

  public static saveLicenseStatus(status: LicenseStatus): void {
    try {
      localStorage.setItem(LICENSE_KEY, JSON.stringify(status));
    } catch {
      // Ignore
    }
  }
}
