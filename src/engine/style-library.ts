/**
 * v0.10.85 (the user's document) — save the book's paragraph & character
 * styles to a file and bring styles in from another project.
 *
 * A style is what the settings show per style: roleStyles[role] (the
 * resolved character + paragraph attributes), the project override
 * projectRoleStyles[role] and, for the main text, its book-spec values
 * (char.* / para.*). A styles file carries those for the styles the book
 * uses; importing applies them to the styles of the same name in this book
 * (a style this book does not use is skipped).
 */
import type { ProfessionalDesignSettings, SemanticStyleRole } from '../types/design-settings';

export const STYLES_FILE_FORMAT = 'TZURA_STYLES_V1';

export interface StylesFile {
  format: typeof STYLES_FILE_FORMAT;
  savedAt: string;
  sourceTitle?: string;
  roles: string[];
  roleStyles: Record<string, unknown>;
  projectRoleStyles: Record<string, unknown>;
  mainSpec: Record<string, unknown>;
}

const isStyleSpecId = (id: string) => id.startsWith('char.') || id.startsWith('para.');
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export function exportStyles(s: ProfessionalDesignSettings, roles: string[], sourceTitle?: string): StylesFile {
  const roleStyles: Record<string, unknown> = {};
  const projectRoleStyles: Record<string, unknown> = {};
  for (const r of roles) {
    const rs = (s.roleStyles as Record<string, unknown>)[r];
    if (rs) roleStyles[r] = clone(rs);
    const ps = (s.projectRoleStyles as Record<string, unknown> | undefined)?.[r];
    if (ps) projectRoleStyles[r] = clone(ps);
  }
  const mainSpec: Record<string, unknown> = {};
  if (roles.includes('main_source')) {
    for (const [k, v] of Object.entries(s.bookSpec ?? {})) if (isStyleSpecId(k)) mainSpec[k] = v;
  }
  return { format: STYLES_FILE_FORMAT, savedAt: new Date().toISOString(), sourceTitle, roles: Object.keys(roleStyles), roleStyles, projectRoleStyles, mainSpec };
}

/** Reads a styles file, or the design settings of a project (.keter snapshot JSON). */
export function stylesFromAny(data: unknown): StylesFile | null {
  if (!data || typeof data !== 'object') return null;
  const o = data as Record<string, any>;
  if (o.format === STYLES_FILE_FORMAT && o.roleStyles) return o as StylesFile;
  const ds = o.designSettings ?? o.snapshot?.designSettings ?? (o.roleStyles ? o : null);
  if (ds?.roleStyles) {
    const f = exportStyles(ds as ProfessionalDesignSettings, Object.keys(ds.roleStyles), o.documentTitle ?? o.snapshot?.documentTitle);
    return f;
  }
  return null;
}

/**
 * Applies the file's styles to this book's styles of the same name. Only
 * `onlyRoles` (the styles the book uses) are touched; returns the new
 * settings and the styles applied.
 */
export function importStyles(
  s: ProfessionalDesignSettings,
  file: StylesFile,
  onlyRoles: string[]
): { settings: ProfessionalDesignSettings; applied: string[] } {
  const applied: string[] = [];
  const roleStyles = { ...s.roleStyles } as Record<string, unknown>;
  const projectRoleStyles = { ...(s.projectRoleStyles ?? {}) } as Record<string, unknown>;
  for (const r of file.roles) {
    if (!onlyRoles.includes(r)) continue;
    if (file.roleStyles[r]) roleStyles[r] = clone(file.roleStyles[r]);
    if (file.projectRoleStyles?.[r]) projectRoleStyles[r] = clone(file.projectRoleStyles[r]);
    else delete projectRoleStyles[r];
    applied.push(r);
  }
  let bookSpec = s.bookSpec;
  if (applied.includes('main_source') && file.mainSpec) {
    bookSpec = { ...(s.bookSpec ?? {}) };
    for (const k of Object.keys(bookSpec)) if (isStyleSpecId(k)) delete bookSpec[k];
    Object.assign(bookSpec, clone(file.mainSpec));
  }
  return {
    settings: {
      ...s,
      roleStyles: roleStyles as Record<SemanticStyleRole, any>,
      projectRoleStyles: projectRoleStyles as ProfessionalDesignSettings['projectRoleStyles'],
      bookSpec,
    },
    applied,
  };
}
