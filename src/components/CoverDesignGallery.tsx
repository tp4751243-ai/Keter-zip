/**
 * v0.10.88 — the cover-design picker: the user's cover collections as
 * thumbnails, grouped. Picking one loads its full artwork (bundled with the
 * program) and places the title-page text in the design's own zones.
 */
import React, { useState } from 'react';
import type { TitlePageSettings } from '../types/design-settings';
import {
  COVER_DESIGNS,
  COVER_DESIGN_GROUPS,
  applyCoverDesign,
  coverDesignThumbUrl,
  type CoverDesignGroup,
} from '../engine/cover-designs';

const FULL_IMAGES = import.meta.glob('../assets/covers/*.jpg', { query: '?inline', import: 'default' }) as Record<
  string,
  () => Promise<string>
>;

/** The design's full artwork as a data URL (it is stored with the book). */
export async function loadCoverDesignDataUrl(id: string): Promise<string> {
  const load = FULL_IMAGES[`../assets/covers/${id}.jpg`];
  if (!load) throw new Error(`unknown cover design ${id}`);
  return load();
}

export const CoverDesignGallery: React.FC<{
  titlePage: TitlePageSettings;
  onApply: (next: TitlePageSettings, summary: string) => void;
  he: boolean;
  /** Narrow layout for the side panel. */
  compact?: boolean;
}> = ({ titlePage, onApply, he, compact }) => {
  const [group, setGroup] = useState<CoverDesignGroup>(() => {
    const cur = COVER_DESIGNS.find(d => d.id === titlePage.coverDesignId);
    return cur?.g ?? 'sefer';
  });
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const activeId = titlePage.enabled && titlePage.customBorderImage ? titlePage.coverDesignId ?? null : null;

  const pick = async (id: string) => {
    setLoading(id);
    setError(false);
    try {
      const dataUrl = await loadCoverDesignDataUrl(id);
      onApply(applyCoverDesign(titlePage, id, dataUrl), he ? 'עיצוב שער' : 'Cover design');
    } catch {
      setError(true);
    } finally {
      setLoading(null);
    }
  };

  const designs = COVER_DESIGNS.filter(d => d.g === group);
  return (
    <div data-testid="cover-design-gallery" className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {COVER_DESIGN_GROUPS.map(g => (
          <button
            key={g.id}
            type="button"
            role="tab"
            aria-selected={group === g.id}
            data-testid={`cover-design-group-${g.id}`}
            onClick={() => setGroup(g.id)}
            className={`px-2.5 py-1 rounded-full border text-xs ${group === g.id ? 'border-[var(--ui-accent)] bg-[var(--ui-selected-bg)] text-[var(--ui-accent)] font-semibold' : 'border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)]'}`}
          >
            {he ? g.he : g.en} <span className="opacity-60">({COVER_DESIGNS.filter(d => d.g === g.id).length})</span>
          </button>
        ))}
      </div>
      {error && (
        <p className="text-xs text-[var(--ui-danger,#b42318)]">{he ? 'טעינת העיצוב נכשלה — נסו שוב.' : 'Could not load the design — try again.'}</p>
      )}
      <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-6'}`}>
        {designs.map((d, i) => {
          const active = activeId === d.id;
          return (
            <button
              key={d.id}
              type="button"
              aria-pressed={active}
              data-testid={`cover-design-${d.id}`}
              disabled={loading !== null}
              onClick={() => void pick(d.id)}
              title={`${he ? 'עיצוב' : 'Design'} ${i + 1}`}
              className={`relative rounded-lg border p-1 transition-colors ${active ? 'border-[var(--ui-accent)] ring-2 ring-[var(--ui-accent)]/40' : 'border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]'} ${loading === d.id ? 'opacity-60' : ''}`}
            >
              <img
                src={coverDesignThumbUrl(d.id)}
                alt=""
                loading="lazy"
                draggable={false}
                className="block w-full rounded bg-white object-fill"
                style={{ aspectRatio: '3 / 4.2' }}
              />
              {loading === d.id && (
                <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-[var(--ui-text-primary)]">
                  {he ? 'טוען…' : 'Loading…'}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
