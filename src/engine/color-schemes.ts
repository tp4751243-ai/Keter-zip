import type { BookColorScheme, HeadingOrnamentRule, ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';

/**
 * v0.10.89 — colour schemes for sifrei kodesh (the user's notes on 0.10.85:
 * "add colour schemes suited to sifrei kodesh", and an ornament colour
 * that follows the book's scheme).
 *
 * A scheme sets three things together: the paper, the ornaments (every
 * heading ornament whose colour is "auto") and the headings. The body text
 * stays black in every scheme — a sefer is read in black.
 */
export const COLOR_SCHEMES: ReadonlyArray<BookColorScheme & { he: string; en: string }> = [
  { id: 'classic', he: 'קלאסי — שחור על לבן', en: 'Classic — black on white', page: '', ornament: '#2A2622', heading: '#141210' },
  { id: 'brown', he: 'חום ושמנת', en: 'Brown and cream', page: '#FBF7EC', ornament: '#78350F', heading: '#451A03' },
  { id: 'burgundy', he: 'בורדו', en: 'Burgundy', page: '#FBF7EC', ornament: '#7A1F2B', heading: '#5A1520' },
  { id: 'navy', he: 'כחול מלכותי', en: 'Royal blue', page: '', ornament: '#1F3A68', heading: '#162B4E' },
  { id: 'gold', he: 'זהב עתיק', en: 'Antique gold', page: '#F7F1E1', ornament: '#94742A', heading: '#3A2E14' },
  { id: 'parchment', he: 'קלף וספיה', en: 'Parchment and sepia', page: '#F1E6CC', ornament: '#6B4E2E', heading: '#3E2A16' },
  { id: 'olive', he: 'ירוק זית', en: 'Olive green', page: '#FBF7EC', ornament: '#4B5E2A', heading: '#2F3B1A' },
];

/** The colour the ornaments use when nothing else is chosen (the classic brown). */
export const DEFAULT_ORNAMENT_COLOR = '#78350F';

const HEADING_ROLES = ['main_title', 'chapter', 'heading', 'subheading', 'siman'] as const;

/** The colour an ornament rule draws in: its own colour, or the book's scheme. */
export function ornamentColorOf(rule: Pick<HeadingOrnamentRule, 'color'> | undefined, settings: ProfessionalDesignSettings | undefined): string {
  // (only #rrggbb is accepted: the colour goes into drawn SVG markup, and a
  // book file may carry anything)
  const hex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  if (hex(rule?.color)) return rule!.color!;
  const scheme = settings?.colorScheme?.ornament;
  return hex(scheme) ? scheme : DEFAULT_ORNAMENT_COLOR;
}

/** Apply a scheme: paper, headings and the "auto" ornament colour. */
export function applyColorScheme(settings: ProfessionalDesignSettings, id: string): ProfessionalDesignSettings {
  const s = COLOR_SCHEMES.find(c => c.id === id);
  if (!s) return settings;
  let next: ProfessionalDesignSettings = {
    ...settings,
    colorScheme: { id: s.id, page: s.page, ornament: s.ornament, heading: s.heading },
    pageBackground: s.page ? { color: s.page } : undefined,
  };
  for (const role of HEADING_ROLES) next = DesignSettingsEngine.updateRoleCharacterStyle(next, role as never, { textColor: s.heading }, 'user');
  return next;
}
