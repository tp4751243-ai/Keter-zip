import React, { useEffect, useState } from 'react';

/**
 * v0.10.59 (client item 30) — every slider gets a number box next to it.
 *
 * A drop-in for `<input type="range" … />`: it takes the same props and
 * renders the slider plus a small number field bound to the same value.
 * Typing is kept as a draft and applied when it is a valid number inside
 * the slider's range (immediately), or clamped into range on blur / Enter,
 * so half-typed values ("", "1.") never reach the book.
 */
type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

const decimalsOf = (step: Props['step']): number => {
  const s = String(step ?? '1');
  const i = s.indexOf('.');
  return i < 0 ? 0 : Math.min(3, s.length - i - 1);
};

export const RangeInput: React.FC<Props> = ({ className, style, ...props }) => {
  const { value, min, max, step, onChange, disabled } = props;
  const testId = (props as Record<string, unknown>)['data-testid'] as string | undefined;
  const numeric = Number(value);
  const shown = Number.isFinite(numeric) ? numeric.toFixed(decimalsOf(step)).replace(/\.0+$/, '') : '';
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [value]);

  const lo = min !== undefined ? Number(min) : -Infinity;
  const hi = max !== undefined ? Number(max) : Infinity;

  const emit = (v: number, target: HTMLInputElement) => {
    if (!onChange) return;
    // the slider's handlers read e.target.value / valueAsNumber
    const proxy = { value: String(v), valueAsNumber: v, checked: false } as unknown as HTMLInputElement;
    onChange({ target: proxy, currentTarget: target } as unknown as React.ChangeEvent<HTMLInputElement>);
  };

  const commit = (target: HTMLInputElement) => {
    if (draft === null) return;
    const v = Number(draft);
    setDraft(null);
    if (draft.trim() === '' || !Number.isFinite(v)) return;
    const clamped = Math.max(lo, Math.min(hi, v));
    if (clamped !== numeric) emit(clamped, target);
  };

  return (
    <span className="flex items-center gap-1.5 w-full" style={style}>
      <input type="range" {...props} className={`${className ?? ''} flex-1 min-w-0`} />
      <input
        type="number"
        dir="ltr"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={props['aria-label'] ? `${props['aria-label']} (number)` : undefined}
        data-testid={testId ? `${testId}-number` : undefined}
        value={draft ?? shown}
        onChange={e => {
          const text = e.target.value;
          setDraft(text);
          const v = Number(text);
          // a complete in-range number applies at once
          if (text.trim() !== '' && !/[.\-]$/.test(text) && Number.isFinite(v) && v >= lo && v <= hi) emit(v, e.target);
        }}
        onBlur={e => commit(e.target)}
        onKeyDown={e => {
          if (e.key === 'Enter') commit(e.currentTarget);
        }}
        className="w-16 shrink-0 bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-1.5 py-0.5 text-[11px] font-mono text-[var(--ui-text-primary)] disabled:opacity-50"
      />
    </span>
  );
};
