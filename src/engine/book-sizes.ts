import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { PageGeometry } from '../types/typesetter';
import { DesignSettingsEngine } from './design-settings-engine';

/**
 * v0.10.64 — the page size a new book starts with: the common sefer sizes,
 * the user's own saved sizes, and bleed. Margins keep their size on paper,
 * capped so they still fit a small page.
 */
export interface BookTrim {
  widthMm: number;
  heightMm: number;
  bleedMm?: number;
  /** preset id or 'custom' */
  id?: string;
}

export interface BookSizePreset {
  id: string;
  he: string;
  en: string;
  widthMm: number;
  heightMm: number;
}

/**
 * v0.10.83 — the classic paper sizes (the user's list: A4, A3, A5, B5);
 * any other size is a custom size, typed in the picker.
 */
export const BOOK_SIZE_PRESETS: BookSizePreset[] = [
  { id: 'a4', he: 'A4', en: 'A4', widthMm: 210, heightMm: 297 },
  { id: 'a3', he: 'A3', en: 'A3', widthMm: 297, heightMm: 420 },
  { id: 'a5', he: 'A5', en: 'A5', widthMm: 148, heightMm: 210 },
  { id: 'b5', he: 'B5', en: 'B5', widthMm: 176, heightMm: 250 },
];

const MM = 72 / 25.4;
const CUSTOM_KEY = 'keter.bookSizes.v1';

export function loadCustomSizes(): BookSizePreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v)
      ? v.filter(p => p && typeof p.id === 'string' && Number(p.widthMm) > 40 && Number(p.heightMm) > 40).slice(0, 20)
      : [];
  } catch {
    return [];
  }
}

export function saveCustomSize(name: string, widthMm: number, heightMm: number): BookSizePreset[] {
  const label = name.trim() || `${widthMm}×${heightMm}`;
  const list = loadCustomSizes().filter(p => p.he !== label);
  list.unshift({ id: `user_${Date.now()}`, he: label, en: label, widthMm, heightMm });
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* storage full or blocked: the size still applies to this book */
  }
  return list.slice(0, 20);
}

export function deleteCustomSize(id: string): BookSizePreset[] {
  const list = loadCustomSizes().filter(p => p.id !== id);
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export function clampTrim(t: BookTrim): BookTrim {
  const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  return { ...t, widthMm: c(t.widthMm, 60, 500), heightMm: c(t.heightMm, 80, 700), bleedMm: c(t.bleedMm ?? 0, 0, 10) };
}

/** Apply a trim size (and bleed) to the settings; margins keep their size. */
export function applyTrimToSettings(settings: ProfessionalDesignSettings, trimIn: BookTrim): ProfessionalDesignSettings {
  const trim = clampTrim(trimIn);
  const g = settings.pageLayout.geometry;
  const w = trim.widthMm * MM;
  const h = trim.heightMm * MM;
  // margins keep their size on paper (a smaller page should not get
  // thinner margins); each pair is capped at 40% of the new page
  const fit = (a: number, b: number, total: number): [number, number] => {
    const k = a + b > total * 0.4 ? (total * 0.4) / (a + b) : 1;
    return [a * k, b * k];
  };
  const [marginInside, marginOutside] = fit(g.marginInside, g.marginOutside, w);
  const [marginTop, marginBottom] = fit(g.marginTop, g.marginBottom, h);
  const geometry: Partial<PageGeometry> = { pageWidth: w, pageHeight: h, marginInside, marginOutside, marginTop, marginBottom };
  let next = DesignSettingsEngine.updateLayoutSettings(settings, { geometry }, 'user');
  next = { ...next, bookSpec: { ...(next.bookSpec ?? {}), 'page.bleed': trim.bleedMm ?? 0 } };
  return next;
}
