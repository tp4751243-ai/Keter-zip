/**
 * v0.10.88 — the cover designs (the user's two cover collections): full-
 * page artwork for the title page, each with the places its text goes.
 *
 * Every zone is a fraction of the page [x, y, w, h] measured on the
 * artwork (the open centre of the frame, a plaque above or below it, a
 * side strip). A fifth element of 1 marks a dark zone — its text prints
 * light. `main` always exists; `top` / `bottom` are the design's own
 * plaques: the title goes in the top plaque, the publisher and year in the
 * bottom one, everything else in the main zone.
 *
 * The images themselves live in src/assets/covers (loaded on demand) and
 * their thumbnails in public/covers/thumbs.
 */

import type { TitlePageSettings } from '../types/design-settings';

export type CoverDesignGroup = 'sefer' | 'cover' | 'gemara' | 'frame';

/** [x, y, w, h] as page fractions, optionally followed by 1 = dark. */
export type CoverZone = [number, number, number, number] | [number, number, number, number, number];

export interface CoverDesign {
  id: string;
  g: CoverDesignGroup;
  /** Pixel size of the artwork. */
  w: number;
  h: number;
  main: CoverZone;
  top?: CoverZone;
  bottom?: CoverZone;
}

export const COVER_DESIGN_GROUPS: Array<{ id: CoverDesignGroup; he: string; en: string }> = [
  { id: 'sefer', he: 'שערי ספר — שחור, לבן ואפור', en: 'Sefer covers — black, white and grey' },
  { id: 'cover', he: 'שערים מעוצבים', en: 'Designed covers' },
  { id: 'gemara', he: 'שערי גמרא', en: 'Gemara gates' },
  { id: 'frame', he: 'מסגרות', en: 'Frames' },
];

export const COVER_DESIGNS: CoverDesign[] = [
  {"id":"sefer-01","g":"sefer","w":1060,"h":1500,"main":[0.041,0.124,0.918,0.759]},
  {"id":"sefer-02","g":"sefer","w":600,"h":893,"main":[0.33,0.3,0.36,0.4],"top":[0.12,0.03,0.76,0.08],"bottom":[0.12,0.88,0.76,0.08]},
  {"id":"sefer-03","g":"sefer","w":600,"h":849,"main":[0.207,0.191,0.595,0.648]},
  {"id":"sefer-04","g":"sefer","w":1060,"h":1500,"main":[0.083,0.124,0.845,0.759]},
  {"id":"sefer-05","g":"sefer","w":1061,"h":1500,"main":[0.166,0.08,0.668,0.84,1]},
  {"id":"sefer-06","g":"sefer","w":1060,"h":1500,"main":[0.145,0.117,0.71,0.766]},
  {"id":"sefer-07","g":"sefer","w":1047,"h":1500,"main":[0.155,0.102,0.689,0.795]},
  {"id":"sefer-08","g":"sefer","w":1060,"h":1500,"main":[0.207,0.205,0.585,0.582]},
  {"id":"sefer-09","g":"sefer","w":1060,"h":1500,"main":[0.218,0.183,0.564,0.634]},
  {"id":"sefer-10","g":"sefer","w":1061,"h":1500,"main":[0.239,0.249,0.522,0.501]},
  {"id":"sefer-11","g":"sefer","w":1064,"h":1500,"main":[0.207,0.176,0.585,0.656]},
  {"id":"sefer-12","g":"sefer","w":369,"h":493,"main":[0.166,0.176,0.679,0.648]},
  {"id":"sefer-13","g":"sefer","w":1060,"h":1500,"main":[0.145,0.014,0.71,0.957]},
  {"id":"sefer-14","g":"sefer","w":1061,"h":1500,"main":[0.353,0.242,0.293,0.501]},
  {"id":"sefer-15","g":"sefer","w":600,"h":849,"main":[0.291,0.308,0.418,0.399]},
  {"id":"sefer-16","g":"sefer","w":1060,"h":1500,"main":[0.249,0.205,0.491,0.59]},
  {"id":"sefer-17","g":"sefer","w":1061,"h":1500,"main":[0.333,0.338,0.335,0.325]},
  {"id":"sefer-18","g":"sefer","w":1060,"h":1500,"main":[0.239,0.198,0.522,0.604]},
  {"id":"sefer-19","g":"sefer","w":1060,"h":1500,"main":[0.218,0.161,0.564,0.685]},
  {"id":"sefer-20","g":"sefer","w":1060,"h":1500,"main":[0.27,0.22,0.47,0.56]},
  {"id":"sefer-21","g":"sefer","w":1060,"h":1500,"main":[0.26,0.22,0.481,0.56]},
  {"id":"sefer-22","g":"sefer","w":1060,"h":1500,"main":[0.333,0.242,0.335,0.641]},
  {"id":"sefer-23","g":"sefer","w":1060,"h":1500,"main":[0.322,0.087,0.356,0.773]},
  {"id":"sefer-24","g":"sefer","w":1060,"h":1500,"main":[0.28,0.308,0.45,0.384]},
  {"id":"sefer-25","g":"sefer","w":760,"h":1075,"main":[0.291,0.198,0.408,0.604]},
  {"id":"sefer-26","g":"sefer","w":1047,"h":1500,"main":[0.24,0.22,0.52,0.56,1]},
  {"id":"sefer-27","g":"sefer","w":1060,"h":1500,"main":[0.218,0.146,0.564,0.7]},
  {"id":"sefer-28","g":"sefer","w":600,"h":849,"main":[0.343,0.249,0.314,0.648]},
  {"id":"sefer-29","g":"sefer","w":1060,"h":1500,"main":[0.249,0.212,0.491,0.582]},
  {"id":"sefer-30","g":"sefer","w":600,"h":849,"main":[0.207,0.33,0.585,0.34]},
  {"id":"sefer-31","g":"sefer","w":506,"h":710,"main":[0.353,0.235,0.293,0.487]},
  {"id":"sefer-32","g":"sefer","w":1060,"h":1500,"main":[0.207,0.205,0.585,0.582]},
  {"id":"sefer-33","g":"sefer","w":1060,"h":1500,"main":[0.218,0.183,0.564,0.634]},
  {"id":"sefer-34","g":"sefer","w":1060,"h":1500,"main":[0.207,0.338,0.585,0.325]},
  {"id":"sefer-35","g":"sefer","w":1061,"h":1500,"main":[0.333,0.338,0.335,0.325]},
  {"id":"sefer-36","g":"sefer","w":1072,"h":1500,"main":[0.312,0.22,0.377,0.597]},
  {"id":"sefer-37","g":"sefer","w":1061,"h":1500,"main":[0.322,0.286,0.356,0.435]},
  {"id":"cover-01","g":"cover","w":864,"h":1173,"main":[0.27,0.3,0.46,0.45],"bottom":[0.36,0.805,0.28,0.05]},
  {"id":"cover-02","g":"cover","w":843,"h":1184,"main":[0.301,0.338,0.398,0.509]},
  {"id":"cover-03","g":"cover","w":854,"h":1184,"main":[0.343,0.249,0.345,0.501]},
  {"id":"cover-04","g":"cover","w":832,"h":1172,"main":[0.26,0.389,0.502,0.376],"top":[0.395,0.264,0.23,0.03]},
  {"id":"cover-05","g":"cover","w":854,"h":1184,"main":[0.28,0.308,0.45,0.45],"bottom":[0.375,0.838,0.251,0.03]},
  {"id":"cover-06","g":"cover","w":857,"h":1184,"main":[0.364,0.286,0.314,0.428]},
  {"id":"cover-07","g":"cover","w":262,"h":366,"main":[0.312,0.286,0.366,0.443],"bottom":[0.333,0.882,0.324,0.045]},
  {"id":"cover-08","g":"cover","w":262,"h":366,"main":[0.28,0.323,0.429,0.523]},
  {"id":"cover-09","g":"cover","w":266,"h":378,"main":[0.28,0.316,0.429,0.399]},
  {"id":"cover-10","g":"cover","w":282,"h":383,"main":[0.301,0.338,0.408,0.413],"bottom":[0.385,0.831,0.24,0.03]},
  {"id":"cover-11","g":"cover","w":272,"h":379,"main":[0.28,0.33,0.45,0.479]},
  {"id":"cover-12","g":"cover","w":260,"h":365,"main":[0.301,0.345,0.387,0.501]},
  {"id":"cover-13","g":"cover","w":264,"h":372,"main":[0.26,0.382,0.502,0.391],"top":[0.375,0.257,0.272,0.03]},
  {"id":"cover-14","g":"cover","w":267,"h":370,"main":[0.291,0.286,0.439,0.428]},
  {"id":"cover-15","g":"cover","w":276,"h":381,"main":[0.343,0.212,0.356,0.568]},
  {"id":"cover-16","g":"cover","w":272,"h":377,"main":[0.27,0.316,0.46,0.443],"bottom":[0.354,0.838,0.303,0.03]},
  {"id":"cover-17","g":"cover","w":999,"h":1500,"main":[0.291,0.367,0.418,0.553]},
  {"id":"cover-18","g":"cover","w":1122,"h":1500,"main":[0.114,0.08,0.772,0.832]},
  {"id":"cover-19","g":"cover","w":477,"h":652,"main":[0.12,0.14,0.34,0.72]},
  {"id":"cover-20","g":"cover","w":477,"h":652,"main":[0.14,0.1,0.32,0.8]},
  {"id":"cover-21","g":"cover","w":477,"h":652,"main":[0.176,0.139,0.647,0.729]},
  {"id":"cover-22","g":"cover","w":477,"h":652,"main":[0.24,0.3,0.52,0.52]},
  {"id":"cover-23","g":"cover","w":477,"h":652,"main":[0.135,0.11,0.731,0.781]},
  {"id":"cover-24","g":"cover","w":477,"h":652,"main":[0.041,0.029,0.595,0.943]},
  {"id":"cover-25","g":"cover","w":965,"h":1500,"main":[0.291,0.264,0.418,0.523]},
  {"id":"cover-26","g":"cover","w":1082,"h":1500,"main":[0.343,0.293,0.314,0.516]},
  {"id":"cover-27","g":"cover","w":1012,"h":1500,"main":[0.301,0.279,0.398,0.538]},
  {"id":"cover-28","g":"cover","w":1061,"h":1500,"main":[0.26,0.161,0.533,0.81]},
  {"id":"cover-29","g":"cover","w":1060,"h":1500,"main":[0.31,0.6,0.38,0.18],"top":[0.32,0.17,0.36,0.11]},
  {"id":"cover-30","g":"cover","w":793,"h":1122,"main":[0.25,0.2,0.5,0.6]},
  {"id":"cover-31","g":"cover","w":476,"h":667,"main":[0.2,0.39,0.6,0.21]},
  {"id":"cover-32","g":"cover","w":424,"h":619,"main":[0.27,0.316,0.491,0.369]},
  {"id":"cover-33","g":"cover","w":444,"h":648,"main":[0.27,0.316,0.47,0.354]},
  {"id":"cover-34","g":"cover","w":441,"h":626,"main":[0.35,0.6,0.3,0.17],"top":[0.3,0.15,0.4,0.11]},
  {"id":"cover-35","g":"cover","w":487,"h":697,"main":[0.207,0.212,0.585,0.575]},
  {"id":"cover-36","g":"cover","w":380,"h":535,"main":[0.187,0.212,0.606,0.568]},
  {"id":"cover-37","g":"cover","w":377,"h":534,"main":[0.155,0.198,0.689,0.597]},
  {"id":"cover-38","g":"cover","w":366,"h":519,"main":[0.3,0.25,0.4,0.45]},
  {"id":"cover-39","g":"cover","w":372,"h":426,"main":[0.2,0.2,0.6,0.58]},
  {"id":"cover-40","g":"cover","w":1061,"h":1500,"main":[0.301,0.264,0.398,0.568]},
  {"id":"cover-41","g":"cover","w":330,"h":482,"main":[0.28,0.3,0.44,0.38],"top":[0.16,0.05,0.68,0.08],"bottom":[0.16,0.83,0.68,0.08]},
  {"id":"cover-42","g":"cover","w":793,"h":1122,"main":[0.24,0.32,0.52,0.5]},
  {"id":"cover-43","g":"cover","w":657,"h":928,"main":[0.197,0.257,0.595,0.487]},
  {"id":"cover-44","g":"cover","w":481,"h":696,"main":[0.291,0.264,0.481,0.523]},
  {"id":"cover-45","g":"cover","w":459,"h":635,"main":[0.26,0.323,0.46,0.516]},
  {"id":"cover-46","g":"cover","w":434,"h":634,"main":[0.312,0.352,0.377,0.428]},
  {"id":"cover-47","g":"cover","w":502,"h":704,"main":[0.27,0.24,0.46,0.52]},
  {"id":"cover-48","g":"cover","w":472,"h":644,"main":[0.145,0.132,0.783,0.715]},
  {"id":"cover-49","g":"cover","w":365,"h":518,"main":[0.218,0.279,0.554,0.435]},
  {"id":"cover-50","g":"cover","w":464,"h":677,"main":[0.17,0.16,0.66,0.66]},
  {"id":"cover-51","g":"cover","w":472,"h":676,"main":[0.26,0.26,0.48,0.46]},
  {"id":"cover-52","g":"cover","w":449,"h":621,"main":[0.301,0.279,0.429,0.244],"top":[0.302,0.073,0.428,0.074],"bottom":[0.302,0.654,0.428,0.052]},
  {"id":"cover-53","g":"cover","w":426,"h":596,"main":[0.207,0.308,0.575,0.391],"top":[0.27,0.066,0.459,0.082],"bottom":[0.27,0.853,0.459,0.082]},
  {"id":"cover-54","g":"cover","w":793,"h":1122,"main":[0.3,0.33,0.4,0.3]},
  {"id":"cover-55","g":"cover","w":374,"h":534,"main":[0.228,0.227,0.554,0.523]},
  {"id":"cover-56","g":"cover","w":331,"h":507,"main":[0.26,0.24,0.48,0.52]},
  {"id":"cover-57","g":"cover","w":502,"h":709,"main":[0.27,0.271,0.46,0.457]},
  {"id":"cover-58","g":"cover","w":585,"h":782,"main":[0.27,0.212,0.46,0.597]},
  {"id":"cover-59","g":"cover","w":341,"h":445,"main":[0.176,0.198,0.627,0.634]},
  {"id":"cover-60","g":"cover","w":443,"h":645,"main":[0.27,0.242,0.47,0.222],"bottom":[0.333,0.625,0.345,0.111]},
  {"id":"cover-61","g":"cover","w":1060,"h":1500,"main":[0.24,0.4,0.52,0.2]},
  {"id":"cover-62","g":"cover","w":306,"h":429,"main":[0.22,0.34,0.56,0.3],"bottom":[0.15,0.74,0.7,0.14]},
  {"id":"cover-63","g":"cover","w":512,"h":733,"main":[0.3,0.3,0.4,0.4]},
  {"id":"cover-64","g":"cover","w":505,"h":706,"main":[0.18,0.32,0.64,0.3],"top":[0.15,0.08,0.7,0.16],"bottom":[0.15,0.72,0.7,0.16]},
  {"id":"cover-65","g":"cover","w":493,"h":657,"main":[0.291,0.249,0.439,0.457]},
  {"id":"cover-66","g":"cover","w":1061,"h":1500,"main":[0.26,0.242,0.481,0.509]},
  {"id":"cover-67","g":"cover","w":497,"h":632,"main":[0.228,0.301,0.543,0.391]},
  {"id":"cover-68","g":"cover","w":1061,"h":1500,"main":[0.26,0.242,0.481,0.509]},
  {"id":"cover-69","g":"cover","w":457,"h":665,"main":[0.26,0.308,0.47,0.376]},
  {"id":"cover-70","g":"cover","w":1061,"h":1500,"main":[0.27,0.293,0.46,0.413]},
  {"id":"cover-71","g":"cover","w":456,"h":647,"main":[0.27,0.345,0.46,0.384]},
  {"id":"cover-72","g":"cover","w":1061,"h":1500,"main":[0.24,0.22,0.52,0.52]},
  {"id":"cover-73","g":"cover","w":373,"h":531,"main":[0.312,0.257,0.345,0.472]},
  {"id":"cover-74","g":"cover","w":1060,"h":1500,"main":[0.291,0.293,0.418,0.413]},
  {"id":"cover-75","g":"cover","w":512,"h":725,"main":[0.24,0.28,0.52,0.42],"top":[0.3,0.1,0.4,0.06],"bottom":[0.3,0.83,0.4,0.06]},
  {"id":"cover-76","g":"cover","w":1061,"h":1500,"main":[0.35,0.37,0.3,0.26]},
  {"id":"cover-77","g":"cover","w":460,"h":681,"main":[0.218,0.154,0.564,0.693]},
  {"id":"cover-78","g":"cover","w":1012,"h":1500,"main":[0.541,0.014,0.439,0.972]},
  {"id":"cover-79","g":"cover","w":728,"h":1500,"main":[0.291,0.257,0.418,0.582]},
  {"id":"gemara-01","g":"gemara","w":864,"h":1160,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"gemara-02","g":"gemara","w":864,"h":1160,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"gemara-03","g":"gemara","w":864,"h":1160,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"gemara-04","g":"gemara","w":864,"h":1160,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"gemara-05","g":"gemara","w":864,"h":1160,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"gemara-06","g":"gemara","w":864,"h":1152,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"gemara-07","g":"gemara","w":864,"h":1160,"main":[0.34,0.32,0.32,0.34],"bottom":[0.4,0.755,0.2,0.04]},
  {"id":"frame-01","g":"frame","w":330,"h":481,"main":[0.093,0.087,0.825,0.832]},
  {"id":"frame-02","g":"frame","w":503,"h":675,"main":[0.218,0.11,0.564,0.773]},
  {"id":"frame-03","g":"frame","w":1152,"h":1500,"main":[0.135,0.102,0.731,0.795]},
  {"id":"frame-04","g":"frame","w":1021,"h":1500,"main":[0.124,0.154,0.752,0.759]},
  {"id":"frame-05","g":"frame","w":1050,"h":1500,"main":[0.187,0.205,0.637,0.59]},
  {"id":"frame-06","g":"frame","w":978,"h":1500,"main":[0.176,0.117,0.647,0.766]},
  {"id":"frame-07","g":"frame","w":978,"h":1500,"main":[0.155,0.11,0.689,0.788]},
  {"id":"frame-08","g":"frame","w":1101,"h":1500,"main":[0.187,0.132,0.627,0.737]},
  {"id":"frame-09","g":"frame","w":1046,"h":1500,"main":[0.072,0.183,0.856,0.634]},
  {"id":"frame-10","g":"frame","w":1096,"h":1500,"main":[0.187,0.176,0.627,0.648]},
  {"id":"frame-11","g":"frame","w":507,"h":715,"main":[0.155,0.11,0.679,0.773]},
  {"id":"frame-12","g":"frame","w":1096,"h":1500,"main":[0.187,0.139,0.637,0.722]},
  {"id":"frame-13","g":"frame","w":467,"h":624,"main":[0.041,0.029,0.918,0.943]},
  {"id":"frame-14","g":"frame","w":379,"h":536,"main":[0.041,0.029,0.918,0.943]},
  {"id":"frame-15","g":"frame","w":375,"h":535,"main":[0.103,0.154,0.783,0.685]},
  {"id":"frame-16","g":"frame","w":415,"h":601,"main":[0.145,0.102,0.71,0.795]},
  {"id":"frame-17","g":"frame","w":418,"h":597,"main":[0.145,0.11,0.71,0.781]},
  {"id":"frame-18","g":"frame","w":379,"h":536,"main":[0.1,0.1,0.8,0.8]},
  {"id":"frame-19","g":"frame","w":330,"h":481,"main":[0.1,0.1,0.8,0.8]},
];

const BY_ID = new Map(COVER_DESIGNS.map(d => [d.id, d]));

export function getCoverDesign(id: string | null | undefined): CoverDesign | null {
  return id ? BY_ID.get(id) ?? null : null;
}

/** The picker thumbnail (a plain asset under public/). */
export function coverDesignThumbUrl(id: string): string {
  return `covers/thumbs/${id}.jpg`;
}

/** The file name stored with the project when a design is applied. */
export function coverDesignFileName(id: string): string {
  return `${id}.jpg`;
}

export interface CoverZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
  dark: boolean;
}

export function coverZoneRect(zone: CoverZone, pageWidthPt: number, pageHeightPt: number): CoverZoneRect {
  return {
    x: zone[0] * pageWidthPt,
    y: zone[1] * pageHeightPt,
    w: zone[2] * pageWidthPt,
    h: zone[3] * pageHeightPt,
    dark: zone[4] === 1,
  };
}

/**
 * Apply a cover design to the title page: the artwork fills the page (no
 * inset, no stock frame, no old template), the text stays as it is and
 * moves into the design's zones (old drag offsets are reset so it lands
 * where the design puts it).
 */
export function applyCoverDesign(
  settings: TitlePageSettings,
  id: string,
  dataUrl: string
): TitlePageSettings {
  const next = JSON.parse(JSON.stringify(settings)) as TitlePageSettings & Record<string, unknown>;
  delete next.templateId;
  next.enabled = true;
  next.coverDesignId = id;
  next.customBorderImage = { fileName: coverDesignFileName(id), dataUrl, persisted: true };
  next.border = { ...next.border, styleId: 'none', insetMm: 0, paddingMm: 0, scalePct: 100, offsetXMm: 0, offsetYMm: 0 };
  for (const key of ['title', 'subtitle', 'author', 'translator', 'publisher', 'volume', 'year'] as const) {
    next[key] = { ...next[key], xOffsetPt: 0, yOffsetPt: 0 };
  }
  next.extraLines = (next.extraLines ?? []).map(l => ({ ...l, xOffsetPt: 0, yOffsetPt: 0 }));
  return next;
}
