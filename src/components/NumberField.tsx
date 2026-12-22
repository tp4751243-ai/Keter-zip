import React, { useEffect, useRef, useState } from 'react';

/**
 * v0.10.83 — a number box you can type in. The settings round or limit
 * the value they store (a margin in mm, a size between 6 and 72), and the
 * old boxes showed the stored value back on every key press: typing "15"
 * became "6" after the "1", and the number jumped away. This box keeps what
 * you type while it has the focus; a complete number inside the limits is
 * applied as you type, anything else when you leave the box or press Enter
 * (then limited to the allowed range). Escape puts the stored value back.
 */
export const NumberField: React.FC<
  {
    value: number | undefined | null;
    onCommit: (n: number) => void;
    min?: number;
    max?: number;
    step?: number;
    testId?: string;
  } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'step' | 'type'>
> = ({ value, onCommit, min, max, step, testId, onBlur, onFocus, onKeyDown, ...rest }) => {
  const shown = value === undefined || value === null || !Number.isFinite(value) ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(shown);
  }, [shown]);
  const parse = (s: string) => {
    const n = Number(s.replace(',', '.'));
    return s.trim() !== '' && Number.isFinite(n) ? n : null;
  };
  const inRange = (n: number) => (min === undefined || n >= min) && (max === undefined || n <= max);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const finish = () => {
    focused.current = false;
    const n = parse(draft);
    if (n === null) {
      setDraft(shown);
      return;
    }
    const c = clamp(n);
    if (c !== value) onCommit(c);
    setDraft(String(c));
  };
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      dir="ltr"
      data-testid={testId}
      value={draft}
      onFocus={e => {
        focused.current = true;
        onFocus?.(e);
      }}
      onChange={e => {
        const s = e.target.value;
        if (!/^-?[0-9]*[.,]?[0-9]*$/.test(s)) return;
        setDraft(s);
        const n = parse(s);
        if (n !== null && inRange(n) && n !== value) onCommit(n);
      }}
      onBlur={e => {
        finish();
        onBlur?.(e);
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          finish();
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(shown);
          (e.target as HTMLInputElement).blur();
        } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && step) {
          e.preventDefault();
          const n = clamp((parse(draft) ?? value ?? 0) + (e.key === 'ArrowUp' ? step : -step));
          const r = Math.round(n * 1000) / 1000;
          setDraft(String(r));
          onCommit(r);
        }
        onKeyDown?.(e);
      }}
    />
  );
};
