import React, { useMemo, useState } from 'react';
import { BookCheck, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  applyGrammarMarks,
  countGrammarMarks,
  findGrammarMarks,
  type GrammarApplyOptions,
  type GrammarMark,
  type GrammarMarkKind,
} from '../engine/grammar-marks';
import type { ContentUnit } from '../types/typesetter';

/**
 * v0.10.66 — grammar marks: find shva na, dagesh chazak and kamatz katan in
 * the book's pointed text, check what was found, then write it in (kamatz
 * katan as U+05C7, optional signs after a shva na / dagesh chazak). One
 * "apply" is one undo step.
 */

const EXCEPTIONS_KEY = 'keter.grammarMarks.exceptions';

export type GrammarScope = 'book' | 'paragraph';

interface GrammarMarksPanelProps {
  units: ContentUnit[];
  selectedUnitId: string | null;
  onApply: (units: ContentUnit[]) => void;
  onClose: () => void;
}

const KIND_LABEL: Record<GrammarMarkKind, string> = {
  shvaNa: 'שווא נע',
  dageshChazak: 'דגש חזק',
  kamatzKatan: 'קמץ קטן',
};

function loadExceptions(): string {
  try {
    return localStorage.getItem(EXCEPTIONS_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveExceptions(v: string) {
  try {
    localStorage.setItem(EXCEPTIONS_KEY, v);
  } catch {
    /* storage unavailable */
  }
}

/** Apply grammar marks to one unit: its raw text and each of its text runs. */
export function applyGrammarToUnit(u: ContentUnit, opts: GrammarApplyOptions): { unit: ContentUnit; marks: number } {
  const raw = applyGrammarMarks(u.rawText ?? '', opts);
  if (raw.marks.length === 0 || raw.text === u.rawText) return { unit: u, marks: 0 };
  const runs = u.textRuns?.map(r => ({ ...r, text: applyGrammarMarks(r.text, opts).text }));
  return { unit: { ...u, rawText: raw.text, ...(runs ? { textRuns: runs } : {}) }, marks: raw.marks.length };
}

export const GrammarMarksPanel: React.FC<GrammarMarksPanelProps> = ({ units, selectedUnitId, onApply, onClose }) => {
  const { t, tf, dir } = useLanguage();
  const [kinds, setKinds] = useState<Record<GrammarMarkKind, boolean>>({
    shvaNa: false,
    dageshChazak: false,
    kamatzKatan: true,
  });
  const [scope, setScope] = useState<GrammarScope>(selectedUnitId ? 'paragraph' : 'book');
  const [kamatzAsU05c7, setKamatzAsU05c7] = useState(true);
  const [shvaSign, setShvaSign] = useState('');
  const [dageshSign, setDageshSign] = useState('');
  const [exceptionsText, setExceptionsText] = useState(loadExceptions);
  const [applied, setApplied] = useState<number | null>(null);

  const exceptions = useMemo(
    () => exceptionsText.split(/[\s,]+/).map(s => s.trim()).filter(Boolean),
    [exceptionsText]
  );
  const opts: GrammarApplyOptions = useMemo(
    () => ({
      ...kinds,
      exceptions,
      kamatzKatanAs: kamatzAsU05c7 ? 'u05c7' : 'none',
      shvaNaSign: shvaSign,
      dageshChazakSign: dageshSign,
    }),
    [kinds, exceptions, kamatzAsU05c7, shvaSign, dageshSign]
  );

  const inScope = (u: ContentUnit) => (scope === 'book' ? true : u.id === selectedUnitId);

  const found = useMemo(() => {
    const marks: GrammarMark[] = [];
    for (const u of units) {
      if (!inScope(u) || !u.rawText) continue;
      marks.push(...findGrammarMarks(u.rawText, opts));
    }
    return marks;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, opts, scope, selectedUnitId]);
  const counts = countGrammarMarks(found);
  const samples = useMemo(() => {
    const seen = new Set<string>();
    const out: GrammarMark[] = [];
    for (const m of found) {
      const k = m.kind + '|' + m.word;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(m);
      if (out.length >= 40) break;
    }
    return out;
  }, [found]);

  const canWrite =
    (kinds.kamatzKatan && kamatzAsU05c7 && counts.kamatzKatan > 0) ||
    (kinds.shvaNa && shvaSign !== '' && counts.shvaNa > 0) ||
    (kinds.dageshChazak && dageshSign !== '' && counts.dageshChazak > 0);

  const apply = () => {
    let total = 0;
    const next = units.map(u => {
      if (!inScope(u)) return u;
      const r = applyGrammarToUnit(u, opts);
      total += r.marks;
      return r.unit;
    });
    if (total > 0) onApply(next);
    setApplied(total);
  };

  const addException = (word: string) => {
    const v = exceptionsText.trim() ? `${exceptionsText.trim()}\n${word}` : word;
    setExceptionsText(v);
    saveExceptions(v);
  };

  return (
    <div
      dir={dir}
      data-testid="grammar-marks-panel"
      className="fixed bottom-11 inset-e-5 w-[28rem] max-w-[calc(100vw-2.5rem)] max-h-[75vh] flex flex-col bg-[var(--ui-surface)] border border-[var(--ui-border)] shadow-[var(--ui-floating-shadow)] rounded-xl z-50 overflow-hidden text-[var(--ui-text-primary)]"
    >
      <div className="h-10 shrink-0 bg-[var(--ui-surface-subtle)] border-b border-[var(--ui-border)] flex items-center justify-between px-3.5">
        <div className="flex items-center gap-2">
          <BookCheck className="w-4 h-4 text-[var(--ui-accent)]" />
          <span className="text-xs font-semibold">{t('סימני דקדוק בניקוד')}</span>
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-[var(--ui-surface-hover)] rounded text-[var(--ui-text-secondary)]"
          title={t('סגירה')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="overflow-auto p-3.5 space-y-3 text-xs">
        <p className="text-[var(--ui-text-secondary)] leading-relaxed">
          {t('התוכנה מוצאת לפי כללי הדקדוק שווא נע, דגש חזק וקמץ קטן בטקסט המנוקד. בדקו את הרשימה לפני שמכניסים לטקסט; מילה שגויה אפשר להוסיף לרשימת החריגים.')}
        </p>

        <fieldset className="space-y-1.5">
          <legend className="font-semibold mb-1">{t('מה לחפש')}</legend>
          {(Object.keys(KIND_LABEL) as GrammarMarkKind[]).map(k => (
            <label key={k} className="flex items-center gap-2">
              <input
                type="checkbox"
                data-testid={`grammar-kind-${k}`}
                checked={kinds[k]}
                onChange={e => setKinds({ ...kinds, [k]: e.target.checked })}
              />
              <span>{t(KIND_LABEL[k])}</span>
              <span className="text-[var(--ui-text-secondary)]">({counts[k]})</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="flex items-center gap-4">
          <legend className="font-semibold mb-1">{t('היכן')}</legend>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={scope === 'book'} onChange={() => setScope('book')} data-testid="grammar-scope-book" />
            {t('כל הספר')}
          </label>
          <label className={`flex items-center gap-1.5 ${selectedUnitId ? '' : 'opacity-50'}`}>
            <input
              type="radio"
              disabled={!selectedUnitId}
              checked={scope === 'paragraph'}
              onChange={() => setScope('paragraph')}
              data-testid="grammar-scope-paragraph"
            />
            {t('הפסקה שנבחרה')}
          </label>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="font-semibold mb-1">{t('איך לכתוב')}</legend>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={kamatzAsU05c7} onChange={e => setKamatzAsU05c7(e.target.checked)} />
            {t('קמץ קטן בסימן המיוחד שלו (ׇ)')}
          </label>
          <label className="flex items-center gap-2">
            <span className="min-w-[8rem]">{t('סימן אחרי שווא נע')}</span>
            <input
              value={shvaSign}
              maxLength={2}
              onChange={e => setShvaSign(e.target.value)}
              placeholder={t('בלי')}
              className="w-16 px-1.5 py-0.5 border border-[var(--ui-border)] rounded bg-[var(--ui-surface)]"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="min-w-[8rem]">{t('סימן אחרי דגש חזק')}</span>
            <input
              value={dageshSign}
              maxLength={2}
              onChange={e => setDageshSign(e.target.value)}
              placeholder={t('בלי')}
              className="w-16 px-1.5 py-0.5 border border-[var(--ui-border)] rounded bg-[var(--ui-surface)]"
            />
          </label>
        </fieldset>

        <div>
          <div className="font-semibold mb-1">{t('חריגים (מילים שלא יסומנו)')}</div>
          <textarea
            dir="rtl"
            data-testid="grammar-exceptions"
            value={exceptionsText}
            onChange={e => {
              setExceptionsText(e.target.value);
              saveExceptions(e.target.value);
            }}
            rows={3}
            className="w-full px-2 py-1 border border-[var(--ui-border)] rounded bg-[var(--ui-surface)] font-[inherit]"
          />
        </div>

        <div>
          <div className="font-semibold mb-1">
            {found.length === 0 ? t('לא נמצאו מילים') : tf('נמצאו {n} סימנים. דוגמאות:', { n: found.length })}
          </div>
          <ul className="space-y-0.5 max-h-40 overflow-auto" data-testid="grammar-samples">
            {samples.map(m => (
              <li key={m.kind + m.word + m.offset} className="flex items-center justify-between gap-2">
                <span dir="rtl" className="text-sm">{m.word}</span>
                <span className="text-[var(--ui-text-secondary)]">{t(KIND_LABEL[m.kind])}</span>
                <button
                  onClick={() => addException(m.word)}
                  className="text-[11px] text-[var(--ui-accent)] hover:underline"
                >
                  {t('לא נכון — הוסף לחריגים')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="shrink-0 border-t border-[var(--ui-border)] p-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--ui-text-secondary)]" data-testid="grammar-applied">
          {applied === null ? '' : applied === 0 ? t('לא שונה דבר') : tf('נכתבו {n} סימנים (ביטול: Ctrl+Z)', { n: applied })}
        </span>
        <button
          onClick={apply}
          disabled={!canWrite}
          data-testid="grammar-apply"
          className="px-3 py-1.5 rounded bg-[var(--ui-accent)] text-white text-xs disabled:opacity-40"
          title={canWrite ? '' : t('בחרו איך לכתוב את מה שנמצא')}
        >
          {t('הכנס לטקסט')}
        </button>
      </div>
    </div>
  );
};
