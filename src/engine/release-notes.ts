/**
 * v0.10.65 — release notes in the update dialog. A release's notes are
 * Hebrew first, then a line `---`, then English; the dialog shows only the
 * part in the interface language, as formatted text (headings, bullets,
 * bold and code), not the raw Markdown.
 */
export type NotesBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'para'; text: string };

export type NotesSpan = { text: string; bold?: boolean; code?: boolean };

const HEBREW = /[\u0590-\u05FF]/g;
const LATIN = /[A-Za-z]/g;

function isHebrewPart(part: string): boolean {
  const he = part.match(HEBREW)?.length ?? 0;
  const en = part.match(LATIN)?.length ?? 0;
  return he > en;
}

/** The part of the notes written in `lang` (all of it when it is not split). */
export function notesForLanguage(markdown: string, lang: 'he' | 'en'): string {
  const text = (markdown ?? '').replace(/\r\n?/g, '\n');
  const parts = text.split(/^\s*-{3,}\s*$/m).map(p => p.trim()).filter(Boolean);
  if (parts.length < 2) return text.trim();
  const want = parts.filter(p => isHebrewPart(p) === (lang === 'he'));
  return (want.length ? want : [parts[lang === 'he' ? 0 : parts.length - 1]]).join('\n\n');
}

/** Markdown lines → blocks (a bullet's wrapped lines join it). */
export function parseNotes(markdown: string): NotesBlock[] {
  const out: NotesBlock[] = [];
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    const b = line.match(/^[-*•]\s+(.*)$/);
    if (h) out.push({ kind: 'heading', text: h[1] });
    else if (b) out.push({ kind: 'bullet', text: b[1] });
    else {
      const last = out[out.length - 1];
      if (last && last.kind !== 'heading' && /^\s/.test(raw)) last.text += ' ' + line;
      else out.push({ kind: 'para', text: line });
    }
  }
  return out;
}

/** `**bold**` and `code` inside a line. */
export function parseSpans(text: string): NotesSpan[] {
  const out: NotesSpan[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let at = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else out.push({ text: m[2], code: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
