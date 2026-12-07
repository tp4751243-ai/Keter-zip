/**
 * v0.10.43 — the custom spread studio's settings: the spread as the book's
 * custom-layout design, the Advanced Options values (book-spec strings) and
 * each stream's font. The studio's live preview and the created book use
 * the same function, so what the preview shows is what the book gets.
 */
import type { ContentRole } from '../types/typesetter';
import type { ProfessionalDesignSettings } from '../types/design-settings';
import { DesignSettingsEngine } from './design-settings-engine';
import { applySpecValues, type SpecValue } from './book-spec';
import { primaryRoleForBox, spreadToDesign, type CustomSpreadLayout } from './custom-spread';

/** A font family per role, from the streams' typography. */
export function roleFontsForSpread(spread: CustomSpreadLayout): Partial<Record<ContentRole, string>> {
  const out: Partial<Record<ContentRole, string>> = {};
  const boxes = [...spread.rightPageBoxes, ...spread.leftPageBoxes];
  for (const s of spread.boxStreams) {
    const fam = s.styleOverrides?.fontFamily;
    const box = boxes.find(b => b.streamId === s.id);
    if (!fam || !box) continue;
    const role = primaryRoleForBox(box);
    out[role] = fam;
    if (role === 'primary_comment') out.dibbur_hamatchil = fam;
  }
  return out;
}

/** Applies a font family per role. */
export function applyRoleFonts(
  settings: ProfessionalDesignSettings,
  roleFonts: Partial<Record<ContentRole, string>> | undefined
): ProfessionalDesignSettings {
  let next = settings;
  for (const [role, fontFamily] of Object.entries(roleFonts ?? {})) {
    if (fontFamily) next = DesignSettingsEngine.updateRoleCharacterStyle(next, role as ContentRole, { fontFamily });
  }
  return next;
}

/** The settings a spread lays out with (preview = the created book). */
export function buildSpreadSettings(
  spread: CustomSpreadLayout,
  spec: Record<string, SpecValue>,
  base?: ProfessionalDesignSettings
): { settings: ProfessionalDesignSettings; errors: string[] } {
  let s = base ?? DesignSettingsEngine.createDefaultSettings({ layoutType: 'custom_layout' });
  s = DesignSettingsEngine.setCustomLayout(s, spreadToDesign(spread), 'user').settings;
  const applied = applySpecValues(s, spec);
  return { settings: applyRoleFonts(applied.settings, roleFontsForSpread(spread)), errors: applied.errors };
}
