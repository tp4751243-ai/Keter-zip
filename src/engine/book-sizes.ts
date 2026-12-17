import type { ProfessionalDesignSettings } from '../types/design-settings';
import type { PageGeometry } from '../types/typesetter';
import { DesignSettingsEngine } from './design-settings-engine';

/**
 * v0.10.64 — the page size a new book starts with: the common sefer sizes,
 * the user's own saved sizes, and bleed. Margins follow the size (scaled
 * with the page, so a small sefer does not keep a large book's margins).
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

/** Sizes printers in Bnei Brak / Jerusalem / Brooklyn print sefarim in (width × height). */
export const BOOK_SIZE_PRESETS: BookSizePreset[] = [
  { id: 'sefer_165x235', he: 'ספר רגיל 16.5×23.5', en: 'Standard sefer 16.5×23.5 cm', widthMm: 165, heightMm: 235 },
  { id: 'sefer_170x240', he: 'ספר גדול 17×24', en: 'Large sefer 17×24 cm', widthMm: 170, heightMm: 240 },
  { id: 'sefer_140x210', he: 'בינוני 14×21', en: 'Medium 14×21 cm', widthMm: 140, heightMm: 210 },
  { id: 'sefer_135x210', he: 'בינוני צר 13.5×21', en: 'Narrow medium 13.5×21 cm', widthMm: 135, heightMm: 210 },
  { id: 'pocket_120x170', he: 'כיס 12×17', en: 'Pocket 12×17 cm', widthMm: 120, heightMm: 170 },
  { id: 'us_6x9', he: '6×9 אינץ׳', en: '6×9 in', widthMm: 152.4, heightMm: 228.6 },
  { id: 'gemara_240x340', he: 'גמרא 24×34', en: 'Gemara 24×34 cm', widthMm: 240, heightMm: 340 },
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

/** Apply a trim size (and bleed) to the settings; margins scale with the page. */
export function applyTrimToSettings(settings: ProfessionalDesignSettings, trimIn: BookTrim): ProfessionalDesignSettings {
  const trim = clampTrim(trimIn);
  const g = settings.pageLayout.geometry;
  const w = trim.widthMm * MM;
  const h = trim.heightMm * MM;
  const kx = g.pageWidth > 0 ? w / g.pageWidth : 1;
  const ky = g.pageHeight > 0 ? h / g.pageHeight : 1;
  const geometry: Partial<PageGeometry> = {
    pageWidth: w,
    pageHeight: h,
    marginInside: g.marginInside * kx,
    marginOutside: g.marginOutside * kx,
    marginTop: g.marginTop * ky,
    marginBottom: g.marginBottom * ky,
  };
  let next = DesignSettingsEngine.updateLayoutSettings(settings, { geometry }, 'user');
  next = { ...next, bookSpec: { ...(next.bookSpec ?? {}), 'page.bleed': trim.bleedMm ?? 0 } };
  return next;
}
