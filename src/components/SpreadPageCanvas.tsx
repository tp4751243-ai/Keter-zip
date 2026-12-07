import React, { useRef, useState } from 'react';
import { FileText, Plus, Upload, X } from 'lucide-react';
import type { CustomLayoutBox } from '../types/design-settings';
import {
  RESIZE_HANDLES,
  moveBox,
  resizeBoxByHandle,
  snapBox,
  streamChain,
  type CustomSpreadLayout,
  type ResizeHandle,
  type SnapGuide,
  type SpreadSide,
} from '../engine/custom-spread';

/**
 * v0.10.43 — one page of the custom spread: its boxes, which the user
 * moves (drag) and resizes (8 handles) with grid + alignment-guide
 * snapping and live % readouts; a box's name is renamed in place (click
 * it); each box is a .docx drop zone with its own Upload button.
 *
 * The page works in % of the content area (the same coordinates the
 * pagination engine reads), so what is drawn here is what is laid out.
 */

const HANDLE_CURSOR: Record<ResizeHandle, string> = {
  n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
  ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize',
};
const HANDLE_POS: Record<ResizeHandle, React.CSSProperties> = {
  nw: { left: -4, top: -4 }, n: { left: 'calc(50% - 4px)', top: -4 }, ne: { right: -4, top: -4 },
  e: { right: -4, top: 'calc(50% - 4px)' }, se: { right: -4, bottom: -4 }, s: { left: 'calc(50% - 4px)', bottom: -4 },
  sw: { left: -4, bottom: -4 }, w: { left: -4, top: 'calc(50% - 4px)' },
};

const ROLE_TINT: Record<string, string> = {
  main_text: 'rgba(37, 99, 235, 0.10)',
  commentary: 'rgba(217, 119, 6, 0.10)',
  footnote: 'rgba(5, 150, 105, 0.10)',
  side_note: 'rgba(147, 51, 234, 0.10)',
  header: 'rgba(100, 116, 139, 0.12)',
};
const ROLE_LINE: Record<string, string> = {
  main_text: 'rgba(37, 99, 235, 0.65)',
  commentary: 'rgba(217, 119, 6, 0.7)',
  footnote: 'rgba(5, 150, 105, 0.7)',
  side_note: 'rgba(147, 51, 234, 0.7)',
  header: 'rgba(100, 116, 139, 0.7)',
};

interface DragState {
  mode: 'move' | 'resize';
  handle?: ResizeHandle;
  boxId: string;
  startX: number;
  startY: number;
  orig: CustomLayoutBox;
  moved: boolean;
}

export interface SpreadPageCanvasProps {
  side: SpreadSide;
  spread: CustomSpreadLayout;
  /** Page and content-area proportions (from the book's geometry). */
  pageAspect: number;
  contentInset: { top: number; bottom: number; inside: number; outside: number };
  selectedBoxId: string | null;
  onSelect: (boxId: string | null) => void;
  /** A box changed (live, while dragging too). */
  onBoxChange: (box: CustomLayoutBox) => void;
  onRename: (boxId: string, name: string) => void;
  onAddBox: () => void;
  onDeleteBox: (boxId: string) => void;
  /** A .docx was dropped / chosen for a box. */
  onFile: (boxId: string, file: File) => void;
  onClearFile: (boxId: string) => void;
  /** A file is being dragged anywhere over the studio (every box lights up). */
  fileDragActive: boolean;
  /** Box ids whose file is being read. */
  busyBoxIds: Set<string>;
  gridPct: { x: number; y: number };
  width: number;
  he: boolean;
  testId: string;
}

export const SpreadPageCanvas: React.FC<SpreadPageCanvasProps> = ({
  side, spread, pageAspect, contentInset, selectedBoxId, onSelect, onBoxChange, onRename, onAddBox, onDeleteBox,
  onFile, onClearFile, fileDragActive, busyBoxIds, gridPct, width, he, testId,
}) => {
  const boxes = side === 'right' ? spread.rightPageBoxes : spread.leftPageBoxes;
  const contentRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [readout, setReadout] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [dropBoxId, setDropBoxId] = useState<string | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const height = Math.round(width * pageAspect);
  const streamOf = (b: CustomLayoutBox) => spread.boxStreams.find(s => s.id === b.streamId);
  const nameOf = (b: CustomLayoutBox) => streamOf(b)?.name ?? b.labelHe ?? b.labelEn ?? b.role;

  const onPointerDown = (e: React.PointerEvent, box: CustomLayoutBox, handle?: ResizeHandle) => {
    if (e.button !== 0 || editingId) return;
    e.stopPropagation();
    onSelect(box.id);
    drag.current = { mode: handle ? 'resize' : 'move', handle, boxId: box.id, startX: e.clientX, startY: e.clientY, orig: box, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = contentRef.current;
    if (!d || !el) return;
    const r = el.getBoundingClientRect();
    const dx = ((e.clientX - d.startX) / Math.max(1, r.width)) * 100;
    const dy = ((e.clientY - d.startY) / Math.max(1, r.height)) * 100;
    if (!d.moved && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) return;
    d.moved = true;
    const raw = d.mode === 'move' ? moveBox(d.orig, dx, dy) : resizeBoxByHandle(d.orig, d.handle!, dx, dy);
    const others = boxes.filter(b => b.id !== d.boxId);
    const snapped = e.altKey
      ? { box: raw, guides: [] }
      : snapBox(raw, others, { handle: d.mode === 'resize' ? d.handle : undefined, gridXPct: gridPct.x, gridYPct: gridPct.y });
    setGuides(snapped.guides);
    const b = snapped.box;
    setReadout(
      d.mode === 'move'
        ? `x ${b.xPct.toFixed(1)}% · y ${b.yPct.toFixed(1)}%`
        : `${he ? 'רוחב' : 'W'} ${b.widthPct.toFixed(1)}% · ${he ? 'גובה' : 'H'} ${b.heightPct.toFixed(1)}%`
    );
    onBoxChange(b);
  };
  const endDrag = () => {
    drag.current = null;
    setGuides([]);
    setReadout(null);
  };

  const startRename = (b: CustomLayoutBox) => {
    renameDone.current = false;
    setEditingId(b.id);
    setDraftName(nameOf(b));
  };
  // the input's blur after Enter / Escape must not save a second time
  const renameDone = useRef(false);
  const finishRename = (save: boolean) => {
    if (renameDone.current) return;
    renameDone.current = true;
    if (save && editingId && draftName.trim()) onRename(editingId, draftName.trim());
    setEditingId(null);
  };

  const pageLabel = side === 'right'
    ? (he ? 'עמוד ימין · עמוד א׳ (Recto)' : 'Right page · עמוד א׳ (Recto)')
    : (he ? 'עמוד שמאל · עמוד ב׳ (Verso)' : 'Left page · עמוד ב׳ (Verso)');

  return (
    <div className="flex flex-col items-center gap-1.5" data-testid={testId}>
      <div className="flex items-center justify-between gap-2 w-full" style={{ maxWidth: width }}>
        <span className="text-[11px] font-semibold text-[var(--ui-text-secondary)]">{pageLabel}</span>
        <button
          type="button"
          onClick={onAddBox}
          data-testid={`${testId}-add-box`}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--ui-border)] text-[10.5px] text-[var(--ui-accent)] hover:bg-[var(--ui-surface-hover)]"
        >
          <Plus className="w-3 h-3" />
          {he ? 'הוסף תיבה' : 'Add Box'}
        </button>
      </div>
      <div
        dir="ltr"
        className="relative bg-white shadow-md rounded-[2px] border border-[var(--ui-border)] select-none"
        style={{ width, height }}
        onPointerDown={() => onSelect(null)}
      >
        <div
          ref={contentRef}
          className="absolute outline outline-1 outline-dashed outline-slate-300"
          data-testid={`${testId}-content`}
          style={{
            top: `${contentInset.top}%`,
            bottom: `${contentInset.bottom}%`,
            // the spine is between the two pages: inside margin on the spine side
            left: `${side === 'right' ? contentInset.inside : contentInset.outside}%`,
            right: `${side === 'right' ? contentInset.outside : contentInset.inside}%`,
          }}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {guides.map((g, i) => (
            <div
              key={i}
              className="absolute pointer-events-none"
              data-testid={`${testId}-guide`}
              style={g.axis === 'x'
                ? { left: `${g.pos}%`, top: -6, bottom: -6, width: 0, borderLeft: '1px solid #ec4899' }
                : { top: `${g.pos}%`, left: -6, right: -6, height: 0, borderTop: '1px solid #ec4899' }}
            />
          ))}
          {boxes.map(b => {
            const selected = b.id === selectedBoxId;
            const stream = streamOf(b);
            const name = nameOf(b);
            const chain = b.streamId ? streamChain(spread, b.streamId) : [];
            const pos = chain.findIndex(c => c.box.id === b.id);
            const isFootnotes = b.role === 'footnote';
            const busy = busyBoxIds.has(b.id);
            const hovering = dropBoxId === b.id;
            const canTakeFile = !!b.streamId && !isFootnotes;
            return (
              <div
                key={b.id}
                data-testid={`${testId}-box`}
                data-box-id={b.id}
                data-stream-id={b.streamId ?? ''}
                className="absolute flex flex-col overflow-hidden rounded-[3px] cursor-move"
                style={{
                  left: `${b.xPct}%`,
                  top: `${b.yPct}%`,
                  width: `${b.widthPct}%`,
                  height: `${b.heightPct}%`,
                  background: hovering ? 'rgba(236, 72, 153, 0.18)' : ROLE_TINT[b.role] ?? ROLE_TINT.main_text,
                  border: `${selected || hovering ? 2 : 1}px ${fileDragActive && canTakeFile ? 'dashed' : 'solid'} ${hovering ? '#ec4899' : fileDragActive && canTakeFile ? '#f59e0b' : ROLE_LINE[b.role] ?? ROLE_LINE.main_text}`,
                  overflow: selected ? 'visible' : 'hidden',
                  zIndex: selected ? 5 : 1,
                }}
                onPointerDown={e => onPointerDown(e, b)}
                onDragOver={e => {
                  if (!canTakeFile) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setDropBoxId(b.id);
                }}
                onDragLeave={() => setDropBoxId(id => (id === b.id ? null : id))}
                onDrop={e => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDropBoxId(null);
                  const f = e.dataTransfer.files?.[0];
                  if (f && canTakeFile) onFile(b.id, f);
                }}
              >
                <div dir="rtl" className="flex items-center gap-1 px-1 py-0.5 bg-white/70 border-b border-black/5 min-h-[18px]">
                  {editingId === b.id ? (
                    <input
                      autoFocus
                      data-testid={`${testId}-rename-input`}
                      value={draftName}
                      onChange={e => setDraftName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') { e.preventDefault(); finishRename(true); }
                        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishRename(false); }
                      }}
                      onBlur={() => finishRename(true)}
                      onPointerDown={e => e.stopPropagation()}
                      className="w-full min-w-0 text-[10.5px] px-1 py-0 rounded border border-[var(--ui-accent)] bg-white text-slate-900"
                    />
                  ) : (
                    <button
                      type="button"
                      data-testid={`${testId}-box-label`}
                      title={he ? 'לחצו לשינוי השם' : 'Click to rename'}
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => { e.stopPropagation(); onSelect(b.id); startRename(b); }}
                      className="min-w-0 truncate text-[10.5px] font-bold text-slate-800 hover:underline cursor-text"
                    >
                      {name}
                      {chain.length > 1 && pos >= 0 && <span className="font-normal text-slate-500"> [{pos + 1}/{chain.length}]</span>}
                    </button>
                  )}
                  {selected && editingId !== b.id && (
                    <button
                      type="button"
                      data-testid={`${testId}-box-delete`}
                      title={he ? 'מחק תיבה' : 'Delete box'}
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => { e.stopPropagation(); onDeleteBox(b.id); }}
                      className="ms-auto shrink-0 p-0.5 rounded hover:bg-red-100 text-red-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div dir="rtl" className="flex-1 min-h-0 p-1 text-[9.5px] leading-tight text-slate-700 overflow-hidden">
                  {hovering ? (
                    <div className="font-bold text-pink-700" data-testid={`${testId}-drop-target`}>{he ? `שיוך הקובץ אל: ${name}` : `Assign file to: ${name}`}</div>
                  ) : busy ? (
                    <div className="text-slate-500">{he ? 'קורא את הקובץ…' : 'Reading the file…'}</div>
                  ) : isFootnotes ? (
                    <div className="text-slate-500" data-testid={`${testId}-footnotes-note`}>
                      {(() => {
                        const n = spread.boxStreams.reduce((k, s) => k + s.extractedFootnotes.length, 0);
                        return n
                          ? (he ? `${n.toLocaleString()} הערות שוליים מהקבצים — כל הערה בעמוד של הסימן שלה` : `${n.toLocaleString()} footnotes from the files — each on its marker's page`)
                          : (he ? 'הערות השוליים של הקובץ הראשי יופיעו כאן' : "The main file's footnotes appear here");
                      })()}
                    </div>
                  ) : stream?.docxFile ? (
                    <div className="flex flex-wrap items-center gap-1" data-testid={`${testId}-file-badge`} onPointerDown={e => e.stopPropagation()}>
                      <span className="inline-flex items-center gap-0.5 rounded bg-white/90 border border-slate-300 px-1 py-px font-medium">
                        <FileText className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate max-w-[9rem]" dir="ltr">{stream.docxFile.name}</span>
                        <span className="text-slate-500">• {stream.docxFile.wordCount.toLocaleString()} {he ? 'מילים' : 'words'}</span>
                      </span>
                      <button type="button" className="underline text-[var(--ui-accent)]" data-testid={`${testId}-file-replace`} onClick={() => fileInputs.current[b.id]?.click()}>{he ? 'החלף' : 'Replace'}</button>
                      <button type="button" className="text-red-600" title={he ? 'הסר קובץ' : 'Remove file'} data-testid={`${testId}-file-clear`} onClick={() => onClearFile(b.id)}><X className="w-2.5 h-2.5" /></button>
                    </div>
                  ) : canTakeFile ? (
                    <div
                      className="space-y-0.5"
                      data-testid={`${testId}-drop-empty`}
                      title={he ? `גררו קובץ ‎.docx‎ עבור "${name}" או לחצו לבחירה` : `Drop .docx for "${name}" or click to browse`}
                    >
                      {/* a narrow box shows the button only; the prompt is its tooltip */}
                      {b.widthPct >= 30 && (
                        <div className="text-slate-500">{he ? `גררו קובץ ‎.docx‎ עבור "${name}" או לחצו לבחירה` : `Drop .docx for "${name}" or click to browse`}</div>
                      )}
                      <button
                        type="button"
                        data-testid={`${testId}-upload`}
                        onPointerDown={e => e.stopPropagation()}
                        onClick={e => { e.stopPropagation(); fileInputs.current[b.id]?.click(); }}
                        className="inline-flex items-center gap-0.5 rounded border border-slate-300 bg-white/90 px-1 py-px font-medium text-[var(--ui-accent)] hover:bg-white"
                      >
                        <Upload className="w-2.5 h-2.5" /> {b.widthPct >= 30 ? (he ? 'העלאת ‎.docx' : 'Upload .docx') : '.docx'}
                      </button>
                      <div className="text-slate-400 italic">{b.role === 'main_text' ? 'מתניתין מאימתי קורין את שמע בערבית…' : 'מאימתי קורין: זמן קריאת שמע של ערבית…'}</div>
                    </div>
                  ) : null}
                </div>
                {canTakeFile && (
                  <input
                    ref={el => { fileInputs.current[b.id] = el; }}
                    type="file"
                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    data-testid={`${testId}-file-input`}
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) onFile(b.id, f);
                      e.target.value = '';
                    }}
                  />
                )}
                {selected && RESIZE_HANDLES.map(h => (
                  <span
                    key={h}
                    data-testid={`${testId}-handle-${h}`}
                    onPointerDown={e => onPointerDown(e, b, h)}
                    className="absolute w-2 h-2 bg-white border border-[var(--ui-accent)] rounded-[1px]"
                    style={{ ...HANDLE_POS[h], cursor: HANDLE_CURSOR[h], zIndex: 6 }}
                  />
                ))}
                {selected && readout && (
                  <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-slate-900/85 text-white text-[9.5px] px-1 py-px pointer-events-none" data-testid={`${testId}-readout`}>
                    {readout}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
