import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  AlignRight,
  AlignCenter,
  AlignLeft,
  Check,
  X,
  Minus,
  Plus,
} from 'lucide-react';
import { sanitizePastedText } from '../engine/in-place-edit-engine';
import { useLanguage } from '../i18n/LanguageContext';

export interface InlineFormatPatch {
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  alignment?: 'right' | 'center' | 'left' | 'justify';
}

interface InlineTextEditorProps {
  unitId: string;
  /** The page-slice text to edit (nikud/taamim intact). */
  initialText: string;
  dir?: 'rtl' | 'ltr';
  fontSizePt?: number;
  /** v0.10.41: the block's own typeface, so the text wraps as on the page. */
  fontFamily?: string;
  /** v0.10.41: the distance between the block's lines on the page (px). */
  lineHeightPx?: number;
  /** v0.10.41: the page zoom — the text is drawn at fontSizePt × scale
   *  so the box matches the typeset lines it replaces. */
  scale?: number;
  /** v0.10.41: the height of the block being edited (the box starts there). */
  minHeightPx?: number;
  /** v0.10.41: the room left on the page below the block's top — the box
   *  scrolls inside instead of growing over the content beneath it. */
  maxHeightPx?: number;
  /** Called once with the final plain text when the edit commits. */
  onCommit: (text: string) => void;
  /** Called when the user discards the edit (✕ button). */
  onCancel: () => void;
  /** Live formatting changes (font size / bold / alignment) for the block. */
  onFormatChange?: (patch: InlineFormatPatch) => void;
  /** v0.10.59 — Enter: split the paragraph at the caret (text before / after). */
  onSplit?: (before: string, after: string) => boolean;
  /** v0.10.59 — Backspace at the very start: join with the paragraph before. */
  onMergeBackward?: (text: string) => boolean;
  /** v0.10.59 — where the caret starts: 'end' (default), 'start', 'all'
   *  (the whole text selected, so typing replaces it), or N characters from
   *  the end. */
  initialCaret?: 'end' | 'start' | 'all' | { fromEnd: number };
  /** v0.10.62 — where the click that opened the editor landed, as character
   *  offsets into `initialText` (used when `initialCaret` is not given). */
  initialRange?: { anchor: number; focus: number };
  /** v0.10.62 — Enter starts a new paragraph inside this box at once (no
   *  wait for the page layout); when the edit ends, the paragraphs are
   *  handed over here to become separate paragraphs of the book. */
  onCommitParagraphs?: (parts: string[]) => void;
}

/**
 * v0.5.0 Part C — Module 8: direct on-page text editing.
 *
 * A real `contenteditable` box placed over the block being edited. The
 * rules that keep it safe:
 * - The DOM owns the text while editing: `textContent` is set ONCE on
 *   mount (keyed by `unitId`) and never re-rendered from props, so React
 *   can never yank the caret or re-render the text mid-keystroke.
 * - `dir` + `unicode-bidi: plaintext` keep BiDi/RTL cursor behaviour
 *   native, and nothing ever splits a base letter from its nikud/taamim
 *   — edits read back whole `textContent`, grapheme clusters intact.
 * - Paste is sanitized (`sanitizePastedText`): HTML tags, control chars
 *   and zero-width chars are stripped, nikud and line structure survive.
 * - Escape, Enter, or clicking outside commits (blur commits); the ✕
 *   button discards. Bold/italic use the browser's contenteditable
 *   command inside the box; the floating toolbar also reports the change
 *   to the parent so it can persist as a local override.
 */
export const InlineTextEditor: React.FC<InlineTextEditorProps> = ({
  unitId,
  initialText,
  dir = 'rtl',
  fontSizePt = 14,
  scale = 1,
  fontFamily,
  lineHeightPx,
  minHeightPx,
  maxHeightPx,
  onCommit,
  onCancel,
  onFormatChange,
  onSplit,
  onMergeBackward,
  initialCaret,
  initialRange,
  onCommitParagraphs,
}) => {
  const { t } = useLanguage();
  const editorRef = useRef<HTMLDivElement>(null);
  const latestTextRef = useRef<string>(initialText);
  const committedRef = useRef(false);
  // v0.9.2 Part C — the edit session the box currently shows. When the
  // edited unit changes under the editor (the user clicked another
  // paragraph mid-edit), the previous unit's pending text is committed
  // through ITS OWN onCommit (which splices it back with that unit's
  // page map) before the box is swapped to the new unit — otherwise the
  // previous unit's uncommitted keystrokes are lost when textContent is
  // replaced below. The parent's guarded exit makes that commit a
  // save-only: it cannot close the new edit.
  const editSessionRef = useRef<{
    unitId: string;
    initialText: string;
    onCommit: (text: string) => void;
  } | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanupRef.current?.(), []);
  const [fontSize, setFontSize] = useState(fontSizePt);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [alignment, setAlignment] = useState<'right' | 'center' | 'left' | 'justify'>(
    dir === 'rtl' ? 'right' : 'left'
  );

  // Set the text once and place the caret at the end. Never runs again
  // for the same unit, so typing never fights React.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    // v0.9.2 Part C — unit switched under the editor: save the previous
    // unit's pending text first (see editSessionRef).
    const prev = editSessionRef.current;
    if (prev && prev.unitId !== unitId) {
      const pending = (latestTextRef.current || '').replace(/\s+/g, ' ').trim();
      const prevInitial = prev.initialText.replace(/\s+/g, ' ').trim();
      if (pending && pending !== prevInitial) {
        prev.onCommit(pending);
      }
    }
    editSessionRef.current = { unitId, initialText, onCommit };
    committedRef.current = false;
    latestTextRef.current = initialText;
    el.textContent = initialText;
    el.focus({ preventScroll: true });
    const sel = window.getSelection();
    const node = el.firstChild;
    const len = node?.textContent?.length ?? 0;
    const clamp = (n: number) => Math.max(0, Math.min(len, n));
    if (node && !initialCaret && initialRange) {
      // the caret goes where the user clicked, like a word processor
      sel?.setBaseAndExtent(node, clamp(initialRange.anchor), node, clamp(initialRange.focus));
    } else {
      const caret = initialCaret ?? 'end';
      const range = document.createRange();
      range.selectNodeContents(el);
      if (caret === 'start') range.collapse(true);
      else if (typeof caret === 'object' && node) {
        range.setStart(node, clamp(len - caret.fromEnd));
        range.collapse(true);
      } else if (caret !== 'all') range.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    // v0.10.62 — the editor opens on mousedown: if the button is still held,
    // dragging selects text from the click point, as in any editor.
    const caretAt = (x: number, y: number): { node: Node; offset: number } | null => {
      const d = document as Document & {
        caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      };
      const p = d.caretPositionFromPoint?.(x, y);
      if (p) return { node: p.offsetNode, offset: p.offset };
      const r = document.caretRangeFromPoint?.(x, y);
      return r ? { node: r.startContainer, offset: r.startOffset } : null;
    };
    const onMove = (e: MouseEvent) => {
      if (!(e.buttons & 1)) return stop();
      const at = caretAt(e.clientX, e.clientY);
      const s2 = window.getSelection();
      if (!at || !s2 || !el.contains(at.node) || s2.rangeCount === 0) return;
      s2.extend(at.node, at.offset);
    };
    const stop = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', stop);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', stop);
    dragCleanupRef.current = stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId]);

  const commit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    const raw = latestTextRef.current || '';
    if (onCommitParagraphs && raw.includes('\n')) {
      const parts = raw.split('\n').map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (parts.length > 1) {
        onCommitParagraphs(parts);
        return;
      }
    }
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text) onCommit(text);
    else onCancel();
  };

  // v0.10.62 — replace the selection with `insert` by rewriting the text
  // node (a "\n" typed through execCommand would become a <br>/<div>).
  const replaceSelection = (insert: string) => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const r = sel.getRangeAt(0);
    if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) return;
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(r.startContainer, r.startOffset);
    const start = pre.toString().length;
    const end = start + r.toString().length;
    const text = el.textContent ?? '';
    el.textContent = text.slice(0, start) + insert + text.slice(end);
    latestTextRef.current = el.textContent;
    const node = el.firstChild;
    if (node) {
      const at = start + insert.length;
      sel.setBaseAndExtent(node, at, node, at);
    }
  };

  const handleInput = () => {
    latestTextRef.current = editorRef.current?.textContent ?? '';
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const raw = e.clipboardData.getData('text/plain');
    const clean = sanitizePastedText(raw);
    if (clean) document.execCommand('insertText', false, clean);
  };

  // v0.10.59 — the caret's character offset inside the box (null when the
  // selection is not a collapsed caret inside it).
  const caretOffset = (): number | null => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (!el.contains(r.startContainer)) return null;
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(r.startContainer, r.startOffset);
    return pre.toString().length;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // v0.10.59 (client item 21) — Enter splits the paragraph at the caret,
    // like a word processor; Shift+Enter / Esc finish editing.
    if (e.key === 'Enter' && !e.shiftKey && onCommitParagraphs) {
      // a new paragraph, right here and now — Word-like
      e.preventDefault();
      replaceSelection('\n');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && onSplit) {
      e.preventDefault();
      const text = editorRef.current?.textContent ?? latestTextRef.current ?? '';
      const at = caretOffset() ?? text.length;
      committedRef.current = true;
      // the split already saved this text: the unit switch that follows
      // must not write it back over the first paragraph
      const session = editSessionRef.current;
      editSessionRef.current = null;
      // false = nothing to split here: keep editing in this box
      if (!onSplit(text.slice(0, at), text.slice(at))) {
        committedRef.current = false;
        editSessionRef.current = session;
      }
      return;
    }
    if (e.key === 'Backspace' && onMergeBackward && caretOffset() === 0 && !(editorRef.current?.textContent ?? '').includes('\n')) {
      e.preventDefault();
      committedRef.current = true;
      const session = editSessionRef.current;
      editSessionRef.current = null;
      if (!onMergeBackward(editorRef.current?.textContent ?? latestTextRef.current ?? '')) {
        committedRef.current = false;
        editSessionRef.current = session;
      }
      return;
    }
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      commit();
      editorRef.current?.blur();
    }
  };

  const changeFontSize = (delta: number) => {
    const next = Math.max(6, Math.min(72, Number((fontSize + delta).toFixed(1))));
    setFontSize(next);
    onFormatChange?.({ fontSizePt: next });
  };

  const toggleBold = () => {
    document.execCommand('bold', false);
    const next = !isBold;
    setIsBold(next);
    onFormatChange?.({ bold: next });
  };

  const toggleItalic = () => {
    document.execCommand('italic', false);
    const next = !isItalic;
    setIsItalic(next);
    onFormatChange?.({ italic: next });
  };

  const setAlign = (next: 'right' | 'center' | 'left' | 'justify') => {
    setAlignment(next);
    onFormatChange?.({ alignment: next });
  };

  // Toolbar buttons use onMouseDown + preventDefault so clicking them
  // never blurs the editor (a blur would commit the edit mid-formatting).
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const toolBtn =
    'p-1.5 rounded hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]';
  const toolBtnActive =
    'p-1.5 rounded bg-[var(--ui-selected-bg)] text-[var(--ui-accent)]';

  return (
    <div
      className="absolute z-40 rounded-sm outline outline-2 outline-[var(--ui-accent)] bg-[var(--ui-page-bg)] shadow-[var(--ui-floating-shadow)]"
      style={{ insetInline: 0, top: 0 }}
      title={t('Esc או Enter או לחיצה מחוץ לתיבה — שומר. ✕ — מבטל בלי לשמור.')}
      onClick={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()}
    >
      {/* Floating mini-toolbar — v0.10.41: above the box, so it never
          covers or pushes down the text being edited; on the left, where
          the short last line of the Hebrew paragraph above leaves room. */}
      <div
        dir="ltr"
        data-testid="inline-editor-toolbar"
        className="absolute bottom-full mb-1 left-0 flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] shadow-[var(--ui-floating-shadow)] whitespace-nowrap"
        onMouseDown={keepFocus}
      >
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => changeFontSize(-0.5)}
          className={toolBtn}
          title={t('הקטן גופן')}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] font-mono w-9 text-center text-[var(--ui-text-primary)]">
          {fontSize.toFixed(1)}
        </span>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => changeFontSize(0.5)}
          className={toolBtn}
          title={t('הגדל גופן')}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-[var(--ui-border)] mx-1" />
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={toggleBold}
          className={isBold ? toolBtnActive : toolBtn}
          title={t('מודגש (Ctrl+B)')}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={toggleItalic}
          className={isItalic ? toolBtnActive : toolBtn}
          title={t('נטוי (Ctrl+I)')}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-[var(--ui-border)] mx-1" />
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setAlign('right')}
          className={alignment === 'right' ? toolBtnActive : toolBtn}
          title={t('יישור לימין')}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setAlign('center')}
          className={alignment === 'center' ? toolBtnActive : toolBtn}
          title={t('יישור למרכז')}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setAlign('left')}
          className={alignment === 'left' ? toolBtnActive : toolBtn}
          title={t('יישור לשמאל')}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <span className="flex-1" />
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => {
            commit();
            editorRef.current?.blur();
          }}
          className="p-1.5 rounded bg-[var(--ui-accent)] text-white"
          title={t('סיים עריכה ושמור (Esc)')}
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={onCancel}
          className={toolBtn}
          title={t('בטל עריכה בלי לשמור')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* The editable text itself */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        dir={dir}
        role="textbox"
        data-keter-inline-editor={unitId}
        aria-label={t('עריכת טקסט ישירה על הדף')}
        aria-multiline={onSplit ? 'true' : 'false'}
        onInput={handleInput}
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
        onBlur={commit}
        data-testid="inline-editor-text"
        className="px-0.5 outline-none text-[#121214] overflow-y-auto"
        style={{
          fontSize: `${fontSize * scale}px`,
          lineHeight: lineHeightPx ? `${lineHeightPx}px` : 1.45,
          minHeight: minHeightPx !== undefined ? `${Math.max(lineHeightPx ?? fontSize * scale * 1.45, minHeightPx)}px` : undefined,
          maxHeight: maxHeightPx !== undefined ? `${maxHeightPx}px` : undefined,
          fontFamily: fontFamily ? `"${fontFamily}", "Frank Ruhl Libre", serif` : '"Frank Ruhl Libre", serif',
          textAlign: alignment,
          unicodeBidi: 'plaintext',
          whiteSpace: 'pre-wrap',
        }}
      />
    </div>
  );
};
