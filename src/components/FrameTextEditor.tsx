import React, { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import { sanitizePastedText } from '../engine/in-place-edit-engine';
import type { FrameBlock } from '../engine/frame-edit';
import { useLanguage } from '../i18n/LanguageContext';

/** one paragraph of the frame, drawn as on the page */
export interface FrameEditorParagraph {
  unitId: string;
  text: string;
  fontFamily?: string;
  fontSizePx: number;
  lineHeightPx: number;
  align: 'right' | 'center' | 'left' | 'justify';
  bold?: boolean;
  dir: 'rtl' | 'ltr';
  /** the room above it on the page (between it and the paragraph before) */
  spaceBeforePx: number;
}

interface FrameTextEditorProps {
  paragraphs: FrameEditorParagraph[];
  /** where the caret starts: the paragraph and the character offsets in it */
  focusUnitId: string;
  focusRange?: { anchor: number; focus: number };
  /** the page's paper colour (the editor covers the frame's typeset text) */
  background: string;
  minHeightPx: number;
  maxHeightPx: number;
  onCommit: (blocks: FrameBlock[]) => void;
  onCancel: () => void;
}

/**
 * v0.10.89 (the user's notes on 0.10.85, item 1) — the text frame edited in
 * place, as in DesignCraft: ONE editable text over the whole frame (the
 * column, or the page's text block) with all its paragraphs, not a box per
 * paragraph and not a separate panel. The caret goes anywhere in the frame;
 * Enter starts a paragraph, Backspace at a paragraph's start joins it to the
 * one before, a selection can run over several paragraphs. Each paragraph
 * keeps its own font, size, leading and alignment from the page.
 *
 * The DOM owns the text while editing (built once on mount, never
 * re-rendered by React), so typing never fights the framework. The
 * paragraphs carry their book paragraph in `data-unit-id`; frame-edit.ts
 * turns the blocks back into the book's paragraphs in one step. Escape,
 * ✓ or a click outside the frame ends the edit and keeps it; ✕ discards.
 */
export const FrameTextEditor: React.FC<FrameTextEditorProps> = ({
  paragraphs,
  focusUnitId,
  focusRange,
  background,
  minHeightPx,
  maxHeightPx,
  onCommit,
  onCancel,
}) => {
  const { t } = useLanguage();
  const rootRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.replaceChildren();
    let focusEl: HTMLElement | null = null;
    for (const p of paragraphs) {
      const el = document.createElement('div');
      el.dataset.unitId = p.unitId;
      el.dir = p.dir;
      el.textContent = p.text;
      Object.assign(el.style, {
        fontFamily: p.fontFamily ? `"${p.fontFamily}", "Frank Ruhl Libre", serif` : '"Frank Ruhl Libre", serif',
        fontSize: `${p.fontSizePx}px`,
        lineHeight: `${p.lineHeightPx}px`,
        textAlign: p.align,
        textAlignLast: p.align === 'justify' ? (p.dir === 'rtl' ? 'right' : 'left') : '',
        fontWeight: p.bold ? '700' : '400',
        marginTop: `${p.spaceBeforePx}px`,
        unicodeBidi: 'plaintext',
      } as Partial<CSSStyleDeclaration>);
      root.appendChild(el);
      if (p.unitId === focusUnitId && !focusEl) focusEl = el;
    }
    try {
      document.execCommand('defaultParagraphSeparator', false, 'div');
    } catch {
      /* not supported: Enter still makes a new block */
    }
    root.focus({ preventScroll: true });
    const target = focusEl ?? (root.firstChild as HTMLElement | null);
    const node = target?.firstChild;
    if (node && node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent?.length ?? 0;
      const a = Math.max(0, Math.min(len, focusRange?.anchor ?? len));
      const f = Math.max(0, Math.min(len, focusRange?.focus ?? a));
      const sel = window.getSelection();
      if (sel) {
        const r = document.createRange();
        r.setStart(node, a);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
        if (f !== a) sel.extend(node, f);
      }
      target?.scrollIntoView?.({ block: 'nearest' });
    }
    // built once per frame: typing must never be re-rendered from props
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** the blocks as they stand: each paragraph block with its book paragraph */
  const readBlocks = (): FrameBlock[] => {
    const root = rootRef.current;
    if (!root) return [];
    const out: FrameBlock[] = [];
    for (const n of Array.from(root.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) {
        if ((n.textContent ?? '').trim()) out.push({ unitId: null, text: n.textContent ?? '' });
        continue;
      }
      if (!(n instanceof HTMLElement)) continue;
      const id = n.dataset.unitId ?? null;
      const joined = (n.dataset.joined ?? '').split(',').filter(Boolean);
      // a line break inside a block (Shift+Enter, a pasted line) is a new paragraph
      const lines = (n.innerText ?? n.textContent ?? '').split('\n');
      lines.forEach((line, i) => out.push({ unitId: i === 0 ? id : null, text: line, joined: i === 0 && joined.length ? joined : undefined }));
    }
    return out;
  };

  /**
   * Backspace at a paragraph's start / Delete at its end joins the two
   * paragraphs with a space between them (the browser glued the last word
   * of one to the first of the other), and records the join so the whole
   * paragraph joins — also its words in the next column.
   */
  const joinAtEdge = (back: boolean): boolean => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel || !sel.isCollapsed || !sel.anchorNode) return false;
    let block: Node | null = sel.anchorNode;
    while (block && block.parentNode !== root) block = block.parentNode;
    if (!(block instanceof HTMLElement)) return false;
    const pre = document.createRange();
    pre.selectNodeContents(block);
    if (back) pre.setEnd(sel.anchorNode, sel.anchorOffset);
    else pre.setStart(sel.anchorNode, sel.anchorOffset);
    if (pre.toString().length > 0) return false;
    const first = back ? block.previousElementSibling : block;
    const second = back ? block : block.nextElementSibling;
    if (!(first instanceof HTMLElement) || !(second instanceof HTMLElement)) return false;
    const a = (first.textContent ?? '').replace(/\s+$/, '');
    const b = (second.textContent ?? '').replace(/^\s+/, '');
    first.textContent = a && b ? `${a} ${b}` : a + b;
    const joined = [
      ...(first.dataset.joined ?? '').split(','),
      second.dataset.unitId ?? '',
      ...(second.dataset.joined ?? '').split(','),
    ].filter(Boolean);
    if (joined.length) first.dataset.joined = joined.join(',');
    second.remove();
    const node = first.firstChild;
    if (node) {
      const r = document.createRange();
      r.setStart(node, a.length);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return true;
  };

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(readBlocks());
  };
  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCancel();
  };

  return (
    <div className="relative" data-testid="frame-editor">
      <div
        className="absolute -top-8 flex items-center gap-0.5 rounded-full border border-[#D6C7A8] bg-white/95 p-0.5 text-xs text-[#5B4636] shadow-sm"
        style={{ insetInlineEnd: 0 }}
        data-testid="frame-editor-toolbar"
        title={t('עריכה בתוך התיבה — Enter פסקה חדשה, Esc סיום')}
        onMouseDown={e => e.preventDefault()}
      >
        <button
          type="button"
          className="rounded bg-[#8B5A2B] p-1 text-white hover:bg-[#6F4520]"
          title={t('שמור')}
          data-testid="frame-editor-done"
          onClick={commit}
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          className="rounded p-1 hover:bg-[#F3EBDD]"
          title={t('בטל')}
          data-testid="frame-editor-cancel"
          onClick={cancel}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div
        ref={rootRef}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        data-keter-inline-editor={focusUnitId}
        data-testid="frame-editor-text"
        // v0.10.94 — no frame of its own: the text is typed in the text box
        // itself, which is already outlined
        className="outline-none"
        style={{
          background,
          color: '#1F1A14',
          minHeight: `${minHeightPx}px`,
          maxHeight: `${maxHeightPx}px`,
          overflowY: 'auto',
          cursor: 'text',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.preventDefault();
            commit();
          } else if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.metaKey && joinAtEdge(e.key === 'Backspace')) {
            e.preventDefault();
          }
          e.stopPropagation();
        }}
        onPaste={e => {
          e.preventDefault();
          const text = sanitizePastedText(e.clipboardData.getData('text/plain'));
          document.execCommand('insertText', false, text);
        }}
        onBlur={e => {
          // focus moved to the toolbar inside the editor: keep editing
          const next = e.relatedTarget as Node | null;
          if (next && e.currentTarget.parentElement?.contains(next)) return;
          commit();
        }}
      />
    </div>
  );
};
