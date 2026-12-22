import React, { useEffect, useMemo, useState } from 'react';
import { LineToolControls } from './LineToolControls';
import type { LineInfo } from '../engine/line-info';
import {
  Bold,
  AlignRight,
  AlignCenter,
  AlignJustify,
  Sliders,
  Layers,
  Minus,
  Plus,
  X,
  Edit3,
} from 'lucide-react';
import {
  BookLayoutType,
  ContentUnit,
  LocalFontEntry,
} from '../types/typesetter';
import {
  DesignAlignment,
  ProfessionalDesignSettings,
  getSemanticRoleLabel,
} from '../types/design-settings';
import { DesignSettingsEngine } from '../engine/design-settings-engine';
import {
  applyCharacterStyleChange,
  applyParagraphStyleChange,
  type TextStyleTarget,
} from '../engine/text-style-apply';
import { getFontLibraryFamilies, subscribeFontLibrary } from '../engine/font-library';
import { InspectorMainTab } from './DesignTypesettingPanel';
import { useLanguage } from '../i18n/LanguageContext';

interface FloatingContextToolbarProps {
  designSettings: ProfessionalDesignSettings;
  onUpdateDesignSettings: (
    next: ProfessionalDesignSettings,
    summaryHe?: string
  ) => void;
  availableFonts: LocalFontEntry[];
  selectedUnit: ContentUnit | null;
  selectedWordInfo?: {
    unitId: string;
    wordIndex: number;
    wordText: string;
    role: string;
  } | null;
  onClearSelection: () => void;
  currentPageIndex: number;
  layoutType: BookLayoutType;
  showKneeGuide: boolean;
  onToggleKneeGuide: () => void;
  onOpenInspectorTab: (tab: InspectorMainTab) => void;
  onEditSelectedUnit?: (unitId: string) => void;
  /**
   * v0.6.0 (Part B): genuine Auto-Center for the selected block (App owns
   * the break instructions). When absent, or with nothing selected, the
   * button falls back to the engine's in-flow centring.
   */
  onAutoCenterBlock?: () => void;
  /**
   * v0.9.8 Phase 5 — one-click proofing micro-adjustments (App owns the
   * break instructions, same as Auto-Center). Push moves this page's
   * last line to the next page; pull moves the next page's first line
   * onto this page. When absent (or disabled) the buttons render
   * disabled with the reason, never dead.
   */
  onPushLineToNextPage?: () => void;
  onPullLineToThisPage?: () => void;
  canPushLine?: boolean;
  canPullLine?: boolean;
  /** v0.10.64 — the line under the selected word (line tool info card). */
  lineInfo?: LineInfo | null;
  /** v0.10.59 (client item 20) — change the selected paragraph's type. */
  onChangeUnitRole?: (unitId: string, role: ContentUnit['role']) => void;
  /** The book's main body role (main_source or regular_paragraph). */
  mainRole?: ContentUnit['role'];
}

/** v0.10.59 — the paragraph types offered in the toolbar (item 20). */
const PARAGRAPH_TYPES: ReadonlyArray<{ key: string; he: string; en: string; role: (main: ContentUnit['role']) => ContentUnit['role'] }> = [
  { key: 'main', he: 'טקסט ראשי', en: 'Main text', role: main => main },
  { key: 'chapter', he: 'כותרת פרק', en: 'Chapter heading', role: () => 'chapter' },
  { key: 'heading', he: 'כותרת', en: 'Heading', role: () => 'heading' },
  { key: 'subheading', he: 'כותרת משנה', en: 'Subheading', role: () => 'subheading' },
  { key: 'commentary', he: 'פירוש', en: 'Commentary', role: () => 'primary_comment' },
  { key: 'commentary2', he: 'פירוש שני', en: 'Second commentary', role: () => 'secondary_comment' },
  { key: 'commentary3', he: 'פירוש שלישי', en: 'Third commentary', role: () => 'tertiary_comment' },
  { key: 'intro', he: 'הקדמה', en: 'Introduction', role: () => 'introduction' },
  { key: 'footnote', he: 'הערת שוליים', en: 'Footnote', role: () => 'footnote' },
  { key: 'quote', he: 'ציטוט / פסוק', en: 'Quote / verse', role: () => 'verse' },
];

export const FloatingContextToolbar: React.FC<FloatingContextToolbarProps> = ({
  designSettings,
  onUpdateDesignSettings,
  availableFonts,
  selectedUnit,
  selectedWordInfo,
  onClearSelection,
  layoutType,
  showKneeGuide,
  onToggleKneeGuide,
  onOpenInspectorTab,
  onEditSelectedUnit,
  onAutoCenterBlock,
  // v0.9.8 Phase 5: push / pull line micro-adjustments.
  onPushLineToNextPage,
  onPullLineToThisPage,
  canPushLine = false,
  canPullLine = false,
  onChangeUnitRole,
  lineInfo,
  mainRole = 'main_source',
}) => {
  const { t, dir, lang } = useLanguage();
  const activeRole = selectedUnit?.role ?? 'main_source';
  const roleLabel = getSemanticRoleLabel(activeRole, lang);

  // v0.5.0 (integrator — Module 1c): the toolbar's font list also offers
  // system + imported fonts, not only the built-ins (same library the
  // design panel's dropdown reads). Re-renders when the library changes
  // (scan / import / delete).
  const [fontLibraryVersion, setFontLibraryVersion] = useState(0);
  useEffect(
    () => subscribeFontLibrary(() => setFontLibraryVersion(v => v + 1)),
    []
  );
  const toolbarFontOptions = useMemo(() => {
    void fontLibraryVersion;
    const seen = new Set<string>();
    const list: Array<{ family: string; displayNameHe: string }> = [];
    for (const f of availableFonts) {
      if (!seen.has(f.family)) {
        seen.add(f.family);
        list.push(f);
      }
    }
    for (const family of getFontLibraryFamilies()) {
      if (!seen.has(family)) {
        seen.add(family);
        list.push({ family, displayNameHe: family });
      }
    }
    return list;
  }, [availableFonts, fontLibraryVersion]);

  const resolvedStyle = DesignSettingsEngine.resolveRoleAndUnitStyle(
    designSettings,
    activeRole,
    selectedUnit?.id,
    selectedWordInfo?.wordIndex
  );

  const charStyle = resolvedStyle.character;
  const paraStyle = resolvedStyle.paragraph;

  const isRavLayout =
    layoutType === 'rav_text' || layoutType === 'mikraot_gedolot';

  /**
   * v0.9.2 Part B — the style target is computed ONCE here (selected word
   * > selected unit > role) and both writers below go through the ONE
   * shared handler in engine/text-style-apply.ts — the same handler the
   * Design panel and the keyboard shortcut use, so a change made here
   * can never diverge from one made there.
   */
  const styleTarget: TextStyleTarget =
    selectedWordInfo && selectedUnit
      ? { role: activeRole, unitId: selectedUnit.id, wordIndex: selectedWordInfo.wordIndex }
      : selectedUnit
        ? { role: activeRole, unitId: selectedUnit.id }
        : { role: activeRole };

  const applyCharChange = (
    patch: Partial<typeof charStyle>,
    summaryHe: string
  ) => {
    const next = applyCharacterStyleChange(designSettings, styleTarget, patch);
    const scope =
      selectedWordInfo && selectedUnit
        ? `${t('מילה')}: "${selectedWordInfo.wordText}"`
        : selectedUnit
          ? t('דריסה מקומית')
          : roleLabel;
    onUpdateDesignSettings(next, `${t(summaryHe)} (${scope})`);
  };

  const applyParaChange = (
    patch: Partial<typeof paraStyle>,
    summaryHe: string
  ) => {
    const paraTarget: TextStyleTarget = selectedUnit
      ? { role: activeRole, unitId: selectedUnit.id }
      : { role: activeRole };
    const next = applyParagraphStyleChange(designSettings, paraTarget, patch);
    const scope = selectedUnit ? t('דריסה מקומית') : roleLabel;
    onUpdateDesignSettings(next, `${t(summaryHe)} (${scope})`);
  };

  return (
    <div
      dir={dir}
      data-testid="style-bar"
      className="flex flex-wrap w-full items-center gap-1.5 px-3 py-1.5 bg-[var(--ui-surface)] text-xs text-[var(--ui-text-primary)] select-none transition-all"
    >
      {/* Active Target Badge */}
      <div className="flex items-center gap-1.5 pe-2 border-e border-[var(--ui-border)]">
        <span
          className={`w-2 h-2 rounded-full ${
            selectedWordInfo
              ? 'bg-[var(--ui-accent)]'
              : selectedUnit
              ? 'bg-[var(--ui-accent)]/80'
              : 'bg-[var(--ui-text-muted)]'
          }`}
        />
        {selectedUnit && onChangeUnitRole && selectedUnit.role !== 'continuation' ? (
          <>
          <label className="text-[11px] text-[var(--ui-text-secondary)] whitespace-nowrap" htmlFor="keter-paragraph-type">
            {t('סוג פסקה:')}
          </label>
          <select
            id="keter-paragraph-type"
            data-testid="paragraph-type-select"
            value={PARAGRAPH_TYPES.find(p => p.role(mainRole) === selectedUnit.role)?.key ?? ''}
            onChange={e => {
              const pt = PARAGRAPH_TYPES.find(p => p.key === e.target.value);
              if (pt) onChangeUnitRole(selectedUnit.id, pt.role(mainRole));
            }}
            title={t('סוג הפסקה')}
            className="text-[11px] font-semibold bg-[var(--ui-surface-subtle)] border border-[var(--ui-accent)]/50 rounded px-1 py-0.5 max-w-[190px]"
          >
            {!PARAGRAPH_TYPES.some(p => p.role(mainRole) === selectedUnit.role) && (
              <option value="">{roleLabel}</option>
            )}
            {PARAGRAPH_TYPES.map(p => (
              <option key={p.key} value={p.key}>{lang === 'en' ? p.en : p.he}</option>
            ))}
          </select>
          {selectedWordInfo && (
            <span className="text-[11px] text-[var(--ui-text-muted)] max-w-[110px] truncate" dir="auto">
              {`"${selectedWordInfo.wordText}"`}
            </span>
          )}
          <span className="w-px h-4 bg-[var(--ui-border)] mx-1" />
          <LineToolControls designSettings={designSettings} onUpdateDesignSettings={onUpdateDesignSettings} unitId={selectedUnit.id} info={lineInfo ?? null} />
          </>
        ) : (
        <span className="text-[11px] font-medium text-[var(--ui-text-primary)] max-w-[165px] truncate">
          {selectedWordInfo
            ? `${t('מילה')}: "${selectedWordInfo.wordText}"`
            : selectedUnit
            ? `${t('יחידה')}: ${roleLabel.split(' ')[0]}`
            : `${t('סגנון')}: ${roleLabel.split(' ')[0]}`}
        </span>
        )}
        {(selectedUnit || selectedWordInfo) && (
          <button
            onClick={onClearSelection}
            className="p-0.5 rounded hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-muted)] hover:text-[var(--ui-text-primary)] transition-colors"
            title={t("נקה בחירה מקומית וחזור לסגנון תפקיד")}
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Edit Unit Text In-Place Action when a unit is selected */}
      {selectedUnit && onEditSelectedUnit && selectedUnit.role !== 'continuation' && (
        <>
          <button
            onClick={() => onEditSelectedUnit(selectedUnit.id)}
            className="px-2 py-1 rounded bg-[var(--ui-accent)] text-white hover:bg-[var(--ui-accent-hover)] text-[11px] font-medium flex items-center gap-1 transition-colors"
            title={t("ערוך טקסט יחידה זו ישירות על הדף (או לחיצה כפולה על הטקסט)")}
          >
            <Edit3 className="w-3 h-3" />
            <span>{t("ערוך טקסט במקום")}</span>
          </button>
          <div className="h-4 w-px bg-[var(--ui-border)]" />
        </>
      )}

      {/* Font Family Selector */}
      <select
        value={charStyle.fontFamily}
        onChange={e =>
          applyCharChange(
            { fontFamily: e.target.value },
            lang === 'en' ? `Font ${e.target.value}` : `גופן ${e.target.value}`
          )
        }
        className="bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded px-2 py-1 text-[11px] text-[var(--ui-text-primary)] focus:outline-none focus:border-[var(--ui-accent)] max-w-[140px]"
        title={t("בחירת גופן")}
      >
        {toolbarFontOptions.map(f => (
          <option key={f.family} value={f.family}>
            {t(f.displayNameHe) || f.family}
          </option>
        ))}
      </select>

      {/* Font Size Stepper */}
      <div className="flex items-center bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded overflow-hidden">
        <button
          onClick={() =>
            applyCharChange(
              { fontSizePt: Math.max(7, Number((charStyle.fontSizePt - 0.5).toFixed(1))) },
              t("הקטנת גופן")
            )
          }
          className="px-1.5 py-1 hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] transition-colors"
          title={t("הקטן גופן ב-0.5pt")}
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="px-2 text-[11px] font-mono text-[var(--ui-text-primary)] min-w-[44px] text-center">
          {charStyle.fontSizePt}pt
        </span>
        <button
          onClick={() =>
            applyCharChange(
              { fontSizePt: Math.min(36, Number((charStyle.fontSizePt + 0.5).toFixed(1))) },
              t("הגדלת גופן")
            )
          }
          className="px-1.5 py-1 hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] transition-colors"
          title={t("הגדל גופן ב-0.5pt")}
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      {/* Line Spacing (Leading) Quick Stepper */}
      <div
        className="flex items-center bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded px-1.5 py-0.5 gap-1"
        title={t("מרווח בין השורות")}
      >
        <span className="text-[10px] text-[var(--ui-text-secondary)]">{t("מרווח:")}</span>
        <button
          onClick={() =>
            applyParaChange(
              {
                lineSpacingRatio: Math.max(
                  1.08,
                  Number((paraStyle.lineSpacingRatio - 0.04).toFixed(2))
                ),
              },
              t("צמצום מרווח שורות")
            )
          }
          className="p-0.5 hover:bg-[var(--ui-surface-hover)] rounded text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]"
        >
          <Minus className="w-2.5 h-2.5" />
        </button>
        <span className="text-[11px] font-mono text-[var(--ui-text-primary)]">
          {paraStyle.lineSpacingRatio.toFixed(2)}
        </span>
        <button
          onClick={() =>
            applyParaChange(
              {
                lineSpacingRatio: Math.min(
                  2.0,
                  Number((paraStyle.lineSpacingRatio + 0.04).toFixed(2))
                ),
              },
              t("הגדלת מרווח שורות")
            )
          }
          className="p-0.5 hover:bg-[var(--ui-surface-hover)] rounded text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]"
        >
          <Plus className="w-2.5 h-2.5" />
        </button>
      </div>

      {/* Bold Toggle */}
      <button
        onClick={() =>
          applyCharChange(
            {
              isBold: !charStyle.isBold,
              fontWeight: !charStyle.isBold ? 700 : 400,
            },
            !charStyle.isBold ? t("הדגשת טקסט") : t("ביטול הדגשה")
          )
        }
        className={`p-1.5 rounded border transition-colors ${
          charStyle.isBold
            ? 'bg-[var(--ui-selected-bg)] border-[var(--ui-accent)]/40 text-[var(--ui-accent)] font-semibold'
            : 'bg-transparent border-transparent text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] hover:bg-[var(--ui-surface-hover)]'
        }`}
        title={t("הדגשה (Bold)")}
      >
        <Bold className="w-3.5 h-3.5" />
      </button>

      {/* Paragraph Alignment Buttons — v0.10.83 (the user's document, B8):
          one group, every button alike, with the window ("חלון") beside
          the alignments. */}
      {(() => {
        const isChalon = String(paraStyle.indentMode ?? '').startsWith('chalon');
        const btn = (key: string, active: boolean, onClick: () => void, label: string, icon: React.ReactNode, testId?: string) => (
          <button
            key={key}
            type="button"
            data-testid={testId}
            aria-pressed={active}
            onClick={onClick}
            className={`w-7 h-7 flex items-center justify-center rounded transition-colors ${
              active
                ? 'bg-[var(--ui-surface)] text-[var(--ui-accent)] shadow-2xs border border-[var(--ui-border)]'
                : 'border border-transparent text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]'
            }`}
            title={label}
          >
            {icon}
          </button>
        );
        return (
          <div className="flex items-center bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] rounded p-0.5 gap-0.5" data-testid="style-bar-align">
            {(
              [
                { id: 'justify', icon: AlignJustify, label: t("יישור מלא (בלוק)") },
                { id: 'right', icon: AlignRight, label: t("יישור לימין") },
                { id: 'center', icon: AlignCenter, label: t("מרכוז") },
              ] as Array<{ id: DesignAlignment; icon: any; label: string }>
            ).map(al => {
              const Icon = al.icon;
              return btn(al.id, paraStyle.alignment === al.id,
                () => applyParaChange({ alignment: al.id }, lang === 'en' ? `Alignment: ${al.label}` : `יישור: ${al.label}`),
                al.label, <Icon className="w-3.5 h-3.5" />);
            })}
            {btn('chalon', isChalon,
              () => applyParaChange(
                isChalon
                  ? { indentMode: 'none' }
                  : { indentMode: 'chalon_opening_word', chalonWordCount: paraStyle.chalonWordCount || 2, firstLineIndentPt: 0, hangingIndentPt: 0 },
                isChalon ? t('ביטול חלון') : t('חלון')
              ),
              t('חלון — המילים הראשונות בולטות והשורה השנייה מתחילה מתחתן'),
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" aria-hidden="true">
                <rect x="9" y="2" width="5" height="5" fill="currentColor" opacity="0.85" />
                <path d="M2 3.5h5.5M2 6h5.5M2 9h12M2 12h12" stroke="currentColor" strokeWidth="1.4" />
              </svg>,
              'style-bar-chalon')}
          </div>
        );
      })()}

      {/* v0.10.57 (client items 23, 24, 36) — the knee-line toggle, the
          "Gemara and commentaries" shortcut and push/pull line are no longer
          offered here; v0.10.83 — nor the separate auto-center (it looked
          like a second "center" button). */}

      {/* All the style's settings — in the book settings, by style */}
      <button
        type="button"
        data-testid="style-bar-more"
        onClick={() => onOpenInspectorTab('book_spec')}
        className="w-7 h-7 flex items-center justify-center rounded border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-accent)] transition-colors"
        title={t("כל ההגדרות של הסגנון")}
      >
        <Sliders className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
