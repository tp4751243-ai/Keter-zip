import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, FilePlus2, Link2, RotateCcw, Upload, X, Maximize2, Minimize2 } from 'lucide-react';
import type { BookLayoutType, ContentUnit } from '../types/typesetter';
import type { CustomLayoutBox } from '../types/design-settings';
import type { ChosenSetup } from '../engine/sefer-wizard';
import { applySpecValues, type SpecValue } from '../engine/book-spec';
import { DocxImporter } from '../engine/docx-importer';
import { getFontLibraryFamilies, subscribeFontLibrary } from '../engine/font-library';
import {
  addBox,
  assignDocxToStream,
  clearStreamFile,
  defaultSpread,
  detectStreamName,
  fileStreams,
  matchFileToStream,
  streamFirstBox,
  sameStreamName,
  deleteBox,
  mirrorSpread,
  newBoxFor,
  renameBox,
  sampleStreamUnits,
  spreadToDesign,
  spreadUnits,
  spreadWordCount,
  updateBox,
  type CustomSpreadLayout,
  type SpreadSide,
} from '../engine/custom-spread';
import { buildSpreadSettings, roleFontsForSpread } from '../engine/custom-spread-settings';
import { SpreadPageCanvas } from './SpreadPageCanvas';
import { SpreadPreview } from './SpreadPreview';
import { SpreadAdvancedOptions } from './SpreadAdvancedOptions';
import { autoLayoutPlan, autoPlanSettings, type AutoLayoutPlan } from '../engine/custom-spread-auto';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * v0.10.43 — "Custom Layout" on the Home screen: the Spread-Based Custom
 * Layout & Content Ingestion Studio. It replaces the old sixteen-step
 * custom-sefer wizard:
 *
 *  - a two-page spread canvas (right page עמוד א׳, left page עמוד ב׳), each
 *    page with its own boxes; Mirror Right → Left / Left → Right, and Sync
 *    Spread that mirrors every move, resize, add and delete live;
 *  - boxes are moved, resized (8 handles), snapped to the grid and to the
 *    other boxes / margins, renamed in place, linked into one stream or made
 *    independent;
 *  - every box takes its own .docx (drop or Upload); the file's footnotes go
 *    to the footnotes box, on the page of their marker;
 *  - the Live Preview lays the spread out with the real engine (Rav-Text
 *    wrap included), and the Advanced Options under the canvas change it at
 *    once.
 *
 * The book is created from here directly (onCreate) — there is no second
 * import step for a custom layout.
 */

const BASES: Array<{ id: BookLayoutType; he: string; en: string }> = [
  { id: 'rav_text', he: 'גמרא ומפרשים מסביב', en: 'Text with commentaries around' },
  { id: 'two_column', he: 'שני טורים', en: 'Two columns' },
  { id: 'source_top_commentary_bottom', he: 'מקור למעלה, מפרשים למטה', en: 'Source on top, commentaries below' },
  { id: 'mikraot_gedolot', he: 'מקראות גדולות', en: 'Mikraot Gedolot' },
  { id: 'single_column', he: 'טור יחיד', en: 'Single column' },
];

export const SpreadLayoutStudio: React.FC<{
  title: string;
  onCreate: (setup: ChosenSetup) => void;
  /** Fires on every change (Home keeps the chosen setup). */
  onSetupChange?: (setup: ChosenSetup) => void;
  testId: string;
}> = ({ title, onCreate, onSetupChange, testId }) => {
  const { lang } = useLanguage();
  const he = lang !== 'en';
  const [base, setBase] = useState<BookLayoutType>('rav_text');
  const [spread, setSpread] = useState<CustomSpreadLayout>(() => defaultSpread('rav_text'));
  const [spec, setSpec] = useState<Record<string, SpecValue>>({});
  const [specError, setSpecError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ side: SpreadSide; boxId: string } | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileDrag, setFileDrag] = useState(false);
  const dragDepth = useRef(0);
  const [fonts, setFonts] = useState<string[]>(() => getFontLibraryFamilies());
  useEffect(() => subscribeFontLibrary(() => setFonts(getFontLibraryFamilies())), []);

  const settings = useMemo(() => buildSpreadSettings(spread, spec).settings, [spread, spec]);
  const previewUnits = useMemo(() => sampleStreamUnits(spread), [spread]);
  // v0.10.44 — auto layout (default): the boxes give the arrangement, the
  // trained engine sets the pages with all its rules. Off = exact boxes.
  const [auto, setAuto] = useState(true);
  const [autoPlan, setAutoPlan] = useState<AutoLayoutPlan | null>(null);
  useEffect(() => {
    if (!auto) return;
    // re-planned shortly after the last change (a drag does not re-plan every frame)
    const t = setTimeout(() => {
      try { setAutoPlan(autoLayoutPlan(spread, { sample: true, title })); } catch { setAutoPlan(null); }
    }, 250);
    return () => clearTimeout(t);
  }, [auto, spread, title]);
  const autoSettings = useMemo(() => (autoPlan ? autoPlanSettings(autoPlan) : null), [autoPlan]);
  const g = settings.pageLayout.geometry;
  const contentW = g.pageWidth - g.marginInside - g.marginOutside;
  const contentH = g.pageHeight - g.marginTop - g.marginBottom;
  const inset = {
    top: (g.marginTop / g.pageHeight) * 100,
    bottom: (g.marginBottom / g.pageHeight) * 100,
    inside: (g.marginInside / g.pageWidth) * 100,
    outside: (g.marginOutside / g.pageWidth) * 100,
  };
  const gridPct = {
    x: spread.gridSizePt > 0 ? (spread.gridSizePt / contentW) * 100 : 0,
    y: spread.gridSizePt > 0 ? (spread.gridSizePt / contentH) * 100 : 0,
  };

  /** v0.10.44 — the trained setup: the arrangement's engine, the files' units with their roles, the links. */
  const buildAutoSetup = (): ChosenSetup => {
    const plan = autoLayoutPlan(spread, { title });
    return {
      baseLayout: plan.baseLayout,
      ...(plan.recipeId ? { recipeId: plan.recipeId } : {}),
      units: plan.units,
      links: plan.links,
      autoLayout: true,
      autoLabel: { lineHe: plan.labelHe, lineEn: plan.labelEn },
    };
  };

  const buildSetup = (): ChosenSetup => {
    const hasFiles = spread.boxStreams.some(s => s.parsedContent.length > 0 || s.extractedFootnotes.length > 0);
    return {
      baseLayout: 'custom_layout',
      customLayout: spreadToDesign(spread, base),
      spec,
      specComplete: true,
      units: hasFiles ? spreadUnits(spread) : sampleStreamUnits(spread),
      roleFonts: roleFontsForSpread(spread),
    };
  };
  useEffect(() => {
    onSetupChange?.(buildSetup());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spread, spec, base]);

  const selectedBox: { side: SpreadSide; box: CustomLayoutBox } | null = useMemo(() => {
    if (!selected) return null;
    const list = selected.side === 'right' ? spread.rightPageBoxes : spread.leftPageBoxes;
    const box = list.find(b => b.id === selected.boxId);
    return box ? { side: selected.side, box } : null;
  }, [selected, spread]);

  const changeSpec = (id: string, v: SpecValue) => {
    const trial = applySpecValues(settings, { [id]: v });
    if (trial.errors.length) { setSpecError(trial.errors.join(' · ')); return; }
    setSpecError(null);
    setSpec(prev => ({ ...prev, [id]: v }));
  };

  const readFile = async (side: SpreadSide, boxId: string, file: File) => {
    const list = side === 'right' ? spread.rightPageBoxes : spread.leftPageBoxes;
    const box = list.find(b => b.id === boxId);
    if (!box?.streamId) return;
    if (!/\.docx$/i.test(file.name)) {
      setFileError(he ? `"${file.name}" אינו קובץ ‎.docx‎ — אפשר לשייך לתיבה רק קובץ Word.` : `"${file.name}" is not a .docx — only a Word file can be assigned to a box.`);
      return;
    }
    setFileError(null);
    setBusy(prev => new Set(prev).add(boxId));
    try {
      const result = await DocxImporter.importDocx(await file.arrayBuffer(), file.name);
      const streamId = box.streamId;
      const name = detectStreamName(file.name, result.units);
      setSpread(prev => {
        let next = assignDocxToStream(prev, streamId, file.name, result.units);
        // the box is named after what the file is (the user can rename it)
        if (name && !sameStreamName(name, box.labelHe ?? '')) next = renameBox(next, side, boxId, name);
        return next;
      });
    } catch (e) {
      setFileError(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(prev => { const n = new Set(prev); n.delete(boxId); return n; });
    }
  };

  // v0.10.62 (client item 7) — several Word files at once: each one is
  // named from its content and goes to the box of that name, or to the next
  // box without a file.
  const multiInputRef = useRef<HTMLInputElement>(null);
  const [previewLarge, setPreviewLarge] = useState(false);
  const readFiles = async (files: File[]) => {
    const docx = files.filter(f => /\.docx$/i.test(f.name));
    const bad = files.filter(f => !/\.docx$/i.test(f.name));
    setFileError(bad.length ? (he ? `לא קבצי ‎.docx‎: ${bad.map(f => f.name).join(', ')}` : `Not .docx files: ${bad.map(f => f.name).join(', ')}`) : null);
    if (!docx.length) return;
    setBusy(prev => new Set(prev).add('__multi'));
    try {
      const parsed: Array<{ file: File; units: ContentUnit[]; name: string | null }> = [];
      for (const f of docx) {
        try {
          const r = await DocxImporter.importDocx(await f.arrayBuffer(), f.name);
          parsed.push({ file: f, units: r.units, name: detectStreamName(f.name, r.units) });
        } catch (e) {
          setFileError(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      setSpread(prev => {
        let next = prev;
        const taken = new Set<string>();
        const left: string[] = [];
        // files whose name matches a box first, then the rest in order
        const ordered = [...parsed].sort((a, b) => Number(!!b.name) - Number(!!a.name));
        for (const p of ordered) {
          const sid = matchFileToStream(next, p.name, taken);
          if (!sid) { left.push(p.file.name); continue; }
          taken.add(sid);
          next = assignDocxToStream(next, sid, p.file.name, p.units);
          const at = streamFirstBox(next, sid);
          const cur = next.boxStreams.find(x => x.id === sid)?.name ?? '';
          if (p.name && at && !sameStreamName(p.name, cur)) next = renameBox(next, at.side, at.boxId, p.name);
        }
        if (left.length) setFileError(he ? `אין תיבה פנויה עבור: ${left.join(', ')} — הוסיפו תיבה ונסו שוב.` : `No free box for: ${left.join(', ')} — add a box and try again.`);
        return next;
      });
    } finally {
      setBusy(prev => { const n = new Set(prev); n.delete('__multi'); return n; });
    }
  };

  const canvas = (side: SpreadSide) => (
    <SpreadPageCanvas
      side={side}
      spread={spread}
      pageAspect={g.pageHeight / g.pageWidth}
      contentInset={inset}
      selectedBoxId={selected?.side === side ? selected.boxId : null}
      onSelect={id => setSelected(id ? { side, boxId: id } : null)}
      onBoxChange={b => setSpread(prev => updateBox(prev, side, b))}
      onRename={(id, name) => setSpread(prev => renameBox(prev, side, id, name))}
      onAddBox={() => {
        const made = newBoxFor(spread, side, 'commentary');
        setSpread(addBox(made.spread, side, made.box));
        setSelected({ side, boxId: made.box.id });
      }}
      onDeleteBox={id => { setSpread(prev => deleteBox(prev, side, id)); setSelected(null); }}
      onFile={(id, f) => void readFile(side, id, f)}
      onClearFile={id => {
        const sid = (side === 'right' ? spread.rightPageBoxes : spread.leftPageBoxes).find(b => b.id === id)?.streamId;
        if (sid) setSpread(prev => clearStreamFile(prev, sid));
      }}
      fileDragActive={fileDrag}
      busyBoxIds={busy}
      gridPct={gridPct}
      width={290}
      he={he}
      testId={`${testId}-page-${side}`}
    />
  );

  const words = spreadWordCount(spread);
  const notes = spread.boxStreams.reduce((n, s) => n + s.extractedFootnotes.length, 0);
  const btn = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--ui-border)] text-[11px] font-medium text-[var(--ui-text-primary)] bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-hover)]';

  return (
    <div
      className="space-y-4"
      data-testid={testId}
      onDragEnter={e => {
        if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
        dragDepth.current++;
        setFileDrag(true);
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setFileDrag(false);
      }}
      onDragOver={e => { if (fileDrag) e.preventDefault(); }}
      onDrop={e => { e.preventDefault(); dragDepth.current = 0; setFileDrag(false); }}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2" data-testid={`${testId}-toolbar`}>
        <button type="button" className={btn} data-testid={`${testId}-mirror-rl`} onClick={() => setSpread(prev => mirrorSpread(prev, 'right'))} title={he ? 'העתקת התיבות של עמוד ימין לעמוד שמאל, בתמונת ראי' : 'Copy the right page\'s boxes to the left page, mirrored'}>
          <ArrowLeftRight className="w-3.5 h-3.5" /> {he ? 'שיקוף ימין ← שמאל' : 'Mirror Right → Left'}
        </button>
        <button type="button" className={btn} data-testid={`${testId}-mirror-lr`} onClick={() => setSpread(prev => mirrorSpread(prev, 'left'))} title={he ? 'העתקת התיבות של עמוד שמאל לעמוד ימין, בתמונת ראי' : 'Copy the left page\'s boxes to the right page, mirrored'}>
          <ArrowLeftRight className="w-3.5 h-3.5" /> {he ? 'שיקוף שמאל → ימין' : 'Mirror Left → Right'}
        </button>
        <label className={`${btn} cursor-pointer ${spread.mirrorMode === 'sync' ? 'bg-[var(--ui-selected-bg)] border-[var(--ui-selected-border)]' : ''}`} data-testid={`${testId}-sync`}>
          <input
            type="checkbox"
            className="sr-only"
            checked={spread.mirrorMode === 'sync'}
            data-testid={`${testId}-sync-toggle`}
            onChange={e => setSpread(prev => ({ ...prev, mirrorMode: e.target.checked ? 'sync' : 'none' }))}
          />
          <Link2 className="w-3.5 h-3.5" />
          {he ? 'סנכרון כפולה (שיקוף אוטומטי)' : 'Sync Spread (Auto-Mirror)'}
          <span className={`ms-1 inline-block w-6 h-3.5 rounded-full relative transition-colors ${spread.mirrorMode === 'sync' ? 'bg-[var(--ui-accent)]' : 'bg-slate-300'}`}>
            <span className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-all ${spread.mirrorMode === 'sync' ? 'start-3' : 'start-0.5'}`} />
          </span>
        </label>
        <span className="flex items-center gap-1 text-[11px] text-[var(--ui-text-secondary)] ms-auto">
          {/* v0.10.57 (client item 7) — no "Start from" picker: the book's own
              file is uploaded first, then the spread is designed. */}
          <button type="button" className={btn} title={he ? 'איפוס התיבות' : 'Reset the boxes'} data-testid={`${testId}-reset`} onClick={() => { setSpread(defaultSpread(base)); setSelected(null); }}>
            <RotateCcw className="w-3 h-3" />
          </button>
        </span>
      </div>

      {/* v0.10.44 — auto layout with the trained Hebrew typesetting rules */}
      <div className={`rounded-xl border p-3 flex flex-wrap items-start gap-3 ${auto ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-bg)]' : 'border-[var(--ui-border)]'}`} data-testid={`${testId}-auto`}>
        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} data-testid={`${testId}-auto-toggle`} className="accent-[var(--ui-accent)] w-4 h-4" />
          {he ? 'עימוד אוטומטי — כל כללי העימוד העברי המאומנים' : 'Auto layout — all the trained Hebrew typesetting rules'}
        </label>
        <p className="flex-1 min-w-[16rem] text-[11px] leading-relaxed text-[var(--ui-text-secondary)]">
          {auto
            ? (he
                ? 'התיבות קובעות מה יש בספר ואיפה בערך: מפרשים לצד המקור ← רב-טקסט (צורת הדף, ברך, המפרשים עוטפים, כל עמוד מלא, כל דיבור המתחיל באותו עמוד עם המקור שלו); מפרשים מתחת ← מקור למעלה ופירוש למטה; טקסט ראשי בלבד ← סוג הספר מזוהה ומקבל את העיצוב המאומן שלו.'
                : 'The boxes say what the book holds and roughly where: commentaries beside the source → Rav-Text (the Vilna page, the knee, commentaries wrapping the source, every page full, each dibbur hamatchil on its source\'s page); commentaries below → source on top, commentary below; main text only → the book type is recognised and gets its trained design.')
            : (he ? 'תיבות מדויקות: הטקסט זורם בדיוק בתוך התיבות שציירתם.' : 'Exact boxes: the text flows exactly inside the boxes you drew.')}
          {auto && autoPlan && (
            <span className="block mt-1 font-semibold text-[var(--ui-text-primary)]" data-testid={`${testId}-auto-plan`} data-layout={autoPlan.baseLayout}>
              {he ? `ייבנה כ: ${autoPlan.labelHe}` : `Will be set as: ${autoPlan.labelEn}`}
            </span>
          )}
        </p>
      </div>

      {/* The spread: right page on the right, left page on the left */}
      <h3 className="text-sm font-bold text-[var(--ui-text-primary)]" data-testid={`${testId}-step1`}>
        {he ? 'שלב 1: סדרו את התיבות בעמוד' : 'Step 1: arrange the boxes on the page'}
        <span className="ms-2 text-[11px] font-normal text-[var(--ui-text-secondary)]">
          {he ? 'הוסיפו, הזיזו ושנו גודל — הקבצים באים בשלב 2.' : 'Add, move and resize — the files come in step 2.'}
        </span>
      </h3>
      <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] p-3">
        <div dir="rtl" className="flex flex-wrap items-start justify-center gap-3" data-testid={`${testId}-spread`}>
          {canvas('right')}
          {canvas('left')}
        </div>
        <p className="mt-2 text-center text-[10.5px] text-[var(--ui-text-secondary)]">
          {he
            ? 'גררו תיבה להזזה, משכו בידיות לשינוי גודל (Alt = בלי הצמדה), לחצו על השם כדי לשנות אותו. גררו קובץ ‎.docx‎ אל תיבה כדי לשייך לה טקסט.'
            : 'Drag a box to move it, pull a handle to resize (Alt = no snapping), click its name to rename. Drop a .docx on a box to give it text.'}
        </p>
        {(words > 0 || notes > 0) && (
          <p className="mt-1 text-center text-[11px] font-medium text-[var(--ui-text-primary)]" data-testid={`${testId}-summary`}>
            {he ? `${words.toLocaleString()} מילים בקבצים` : `${words.toLocaleString()} words in the files`}
            {notes > 0 && (he ? ` · ${notes.toLocaleString()} הערות שוליים` : ` · ${notes.toLocaleString()} footnotes`)}
          </p>
        )}
        {fileError && <p className="mt-1 text-center text-[11px] text-red-600" dir="auto" data-testid={`${testId}-file-error`}>{fileError}</p>}
      </div>

      {/* v0.10.62 — Step 2: the Word files, one per box */}
      <div className="rounded-xl border border-[var(--ui-border)] p-3 space-y-2" data-testid={`${testId}-step2`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[var(--ui-text-primary)]">
            {he ? 'שלב 2: הוסיפו את קבצי ה-Word' : 'Step 2: add the Word files'}
            <span className="ms-2 text-[11px] font-normal text-[var(--ui-text-secondary)]">
              {he ? 'כתר מזהה כל קובץ (רש״י, תוספות…), נותן לתיבה את שמו ומשייך אותו אליה. אפשר לשנות שם בלחיצה עליו.' : 'Keter recognises each file (Rashi, Tosafot…), names its box and assigns it. Click a name to change it.'}
            </span>
          </h3>
          <input ref={multiInputRef} type="file" multiple accept=".docx" className="hidden" data-testid={`${testId}-multi-input`}
            onChange={e => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; void readFiles(fs); }} />
          <button type="button" className={`${btn} border-[var(--ui-accent)] text-[var(--ui-accent)]`} disabled={busy.size > 0} onClick={() => multiInputRef.current?.click()} data-testid={`${testId}-multi`}>
            <Upload className="w-3.5 h-3.5" /> {he ? 'הוספת קבצים (כמה בבת אחת)' : 'Add files (several at once)'}
          </button>
        </div>
        <ul className="divide-y divide-[var(--ui-border)] rounded-lg border border-[var(--ui-border)]">
          {fileStreams(spread).map(st => {
            const at = streamFirstBox(spread, st.id);
            return (
              <li key={st.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs" data-testid={`${testId}-stream-${st.id}`}>
                <input
                  defaultValue={st.name}
                  key={st.name}
                  aria-label={he ? 'שם התיבה' : 'Box name'}
                  onBlur={e => { if (at && e.target.value.trim() && e.target.value !== st.name) setSpread(prev => renameBox(prev, at.side, at.boxId, e.target.value)); }}
                  onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                  className="w-36 font-semibold bg-transparent border border-transparent hover:border-[var(--ui-border)] focus:border-[var(--ui-accent)] rounded px-1 py-0.5 outline-none"
                />
                {st.docxFile ? (
                  <>
                    <span className="flex-1 min-w-0 truncate text-[var(--ui-text-secondary)]" dir="auto">
                      {st.docxFile.name} · {he ? `${st.docxFile.wordCount.toLocaleString()} מילים` : `${st.docxFile.wordCount.toLocaleString()} words`}
                    </span>
                    <button type="button" className="p-1 rounded hover:bg-[var(--ui-surface-hover)]" title={he ? 'הסרת הקובץ' : 'Remove the file'} onClick={() => setSpread(prev => clearStreamFile(prev, st.id))}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-[var(--ui-text-muted)]">{he ? 'אין קובץ עדיין' : 'No file yet'}</span>
                    {at && (
                      <label className={`${btn} cursor-pointer`}>
                        <Upload className="w-3 h-3" /> {he ? 'בחירת קובץ' : 'Choose file'}
                        <input type="file" accept=".docx" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readFile(at.side, at.boxId, f); }} />
                      </label>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className={previewLarge ? 'flex flex-col gap-4' : 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'}>
        <SpreadAdvancedOptions
          spread={spread}
          onSpread={setSpread}
          settings={settings}
          onSpec={changeSpec}
          specError={specError}
          selected={selectedBox}
          fonts={fonts}
          he={he}
          testId={`${testId}-advanced`}
        />
        {/* the preview stays in view while the options scroll */}
        <div className={previewLarge ? 'order-first' : 'lg:sticky lg:top-2 self-start'}>
          <div className="flex items-center justify-end gap-2 mb-1">
            {words === 0 && (
              <span className="text-[11px] text-[var(--ui-warning,#b45309)]" data-testid={`${testId}-preview-sample`}>
                {he ? 'טקסט לדוגמה — הוסיפו קבצים (שלב 2) כדי לראות את הטקסט שלכם' : 'Sample text — add files (step 2) to see your own text'}
              </span>
            )}
            <button type="button" className={btn} onClick={() => setPreviewLarge(v => !v)} data-testid={`${testId}-preview-size`}>
              {previewLarge ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              {previewLarge ? (he ? 'הקטנה' : 'Smaller') : (he ? 'הגדלה' : 'Larger')}
            </button>
          </div>
          {auto && autoPlan && autoSettings ? (
            <SpreadPreview settings={autoSettings} units={autoPlan.units} links={autoPlan.links} layoutType={autoPlan.baseLayout} title={title} pageWidth={previewLarge ? 420 : 260} he={he} testId={`${testId}-preview`} />
          ) : (
            <SpreadPreview settings={settings} units={previewUnits} title={title} pageWidth={previewLarge ? 420 : 260} he={he} testId={`${testId}-preview`} />
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--ui-border)]">
        <span className="text-[11px] text-[var(--ui-text-secondary)]">
          {words > 0
            ? (he ? 'הספר ייבנה מהקבצים שבתיבות.' : 'The book is built from the boxes\' files.')
            : (he ? 'אין עדיין קבצים — הספר ייפתח עם טקסט לדוגמה בתיבות; אפשר לייבא אחר כך.' : 'No files yet — the book opens with sample text in the boxes; import later.')}
        </span>
        <button
          type="button"
          data-testid={`${testId}-create`}
          disabled={busy.size > 0}
          onClick={() => onCreate(auto ? buildAutoSetup() : buildSetup())}
          className="disabled:opacity-40 px-5 py-2 rounded-lg bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] text-xs font-semibold flex items-center gap-2 shadow-xs"
        >
          <FilePlus2 className="w-4 h-4" />
          {he ? 'צור את הספר ופתח את אולפן העימוד' : 'Create the sefer and open the studio'}
        </button>
      </div>
    </div>
  );
};
