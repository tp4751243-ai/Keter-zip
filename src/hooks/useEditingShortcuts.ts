import { useEffect } from 'react';

export interface UseEditingShortcutsOptions {
  enabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenFindReplace: () => void;
  getActiveEditableElement: () => HTMLElement | null;
  takeOverUndoRedo?: boolean;
}

export function useEditingShortcuts({
  enabled,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenFindReplace,
  getActiveEditableElement,
  takeOverUndoRedo = false,
}: UseEditingShortcutsOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const activeEl = getActiveEditableElement();
      const isFocusedInEditor = Boolean(
        activeEl &&
        (document.activeElement === activeEl || activeEl.contains(document.activeElement))
      );

      if (mod && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onOpenFindReplace();
        return;
      }

      if (takeOverUndoRedo && mod && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          if (canUndo) {
            e.preventDefault();
            onUndo();
          }
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          if (canRedo) {
            e.preventDefault();
            onRedo();
          }
          return;
        }
      }

      if (!isFocusedInEditor || !activeEl) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        activeEl.blur();
        return;
      }

      if (mod && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'a') {
          e.preventDefault();
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(activeEl);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        } else if (key === 'b') {
          e.preventDefault();
          document.execCommand?.('bold');
        } else if (key === 'i') {
          e.preventDefault();
          document.execCommand?.('italic');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    onOpenFindReplace,
    getActiveEditableElement,
    takeOverUndoRedo,
  ]);
}
