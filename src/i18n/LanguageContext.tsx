import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { EN_STRINGS, EN_STRING_TEMPLATES } from './strings';

export type UiLanguage = 'he' | 'en';

const STORAGE_KEY = 'keter-ui-lang';

function readInitialLanguage(): UiLanguage {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'he') return saved;
    }
  } catch {
    // Ignore storage access errors (SSR / restricted environments)
  }
  return 'he';
}

export function translateUiString(heKey: string, langOverride?: UiLanguage): string {
  const lang: UiLanguage = langOverride ?? readInitialLanguage();
  if (lang === 'en') {
    return EN_STRINGS[heKey] ?? heKey;
  }
  return heKey;
}

const HEBREW_LETTER = /[\u05D0-\u05EA]/;

/**
 * v0.10.84 — a message built at run time from known pieces ("פיצול פסקה
 * (u12)", "שגיאה בייצוא: …", "סגנון: מקור"): in English each Hebrew piece
 * is looked up on its own, between the separators. A piece with no English
 * stays as it is (book text — a title, a word — is never translated).
 */
export function translateUiMessage(message: string, lang: UiLanguage): string {
  if (lang !== 'en' || !message || !HEBREW_LETTER.test(message)) return message;
  const whole = EN_STRINGS[message] ?? EN_STRINGS[message.trim()];
  if (whole) return whole;
  const parts = message.split(/(\s*[:—–·|()\[\]\n]\s*|\s+-\s+)/);
  return parts
    .map(p => {
      if (!HEBREW_LETTER.test(p)) return p;
      const k = p.trim();
      const en = EN_STRINGS[k] ?? EN_STRINGS[k + ':'] ?? EN_STRINGS[k.replace(/[.:]$/, '')];
      if (en) return p.replace(k, en.replace(/:$/, ''));
      // "דחיפת שורה מעמוד 12" — a known phrase followed by a number.
      const num = /^(.*?)\s+(\d+)$/.exec(k);
      const enNum = num ? EN_STRINGS[num[1]] : undefined;
      return enNum ? p.replace(k, `${enNum} ${num![2]}`) : p;
    })
    .join('');
}

export interface LanguageContextValue {
  lang: UiLanguage;
  dir: 'rtl' | 'ltr';
  t: (he: string) => string;
  /** v0.10.84 — a run-time message (toast, undo label): see translateUiMessage. */
  tm: (message: string) => string;
  tf: (heTemplate: string, params?: Record<string, string | number>) => string;
  setLang: (lang: UiLanguage) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'he',
  dir: 'rtl',
  t: (he: string) => he,
  tm: (message: string) => message,
  tf: (heTemplate: string, params?: Record<string, string | number>) =>
    heTemplate.replace(/\{(\w+)\}/g, (_, k) =>
      params && params[k] !== undefined ? String(params[k]) : `{${k}}`
    ),
  setLang: () => {},
  toggleLanguage: () => {},
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UiLanguage>(() => readInitialLanguage());

  const dir: 'rtl' | 'ltr' = lang === 'he' ? 'rtl' : 'ltr';

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, lang);
      }
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.lang = lang;
        document.documentElement.dir = dir;
      }
    } catch {
      // Ignore DOM/storage access errors in non-browser contexts
    }
  }, [lang, dir]);

  const setLang = useCallback((next: UiLanguage) => {
    setLangState(next);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLangState(prev => (prev === 'he' ? 'en' : 'he'));
  }, []);

  const t = useCallback(
    (he: string): string => {
      if (lang === 'en') {
        return EN_STRINGS[he] ?? he;
      }
      return he;
    },
    [lang]
  );

  const tm = useCallback((message: string): string => translateUiMessage(message, lang), [lang]);

  const tf = useCallback(
    (heTemplate: string, params?: Record<string, string | number>): string => {
      const tpl =
        lang === 'en'
          ? (EN_STRING_TEMPLATES[heTemplate] ?? heTemplate)
          : heTemplate;
      if (!params) return tpl;
      return tpl.replace(/\{(\w+)\}/g, (_, k) =>
        params[k] !== undefined ? String(params[k]) : `{${k}}`
      );
    },
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({ lang, dir, t, tm, tf, setLang, toggleLanguage }),
    [lang, dir, t, tm, tf, setLang, toggleLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
