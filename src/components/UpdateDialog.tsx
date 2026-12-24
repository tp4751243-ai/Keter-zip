import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { useEscapeToClose } from './useDialogEscape';
import { desktopBridge, type UpdateInfo, type UpdateProgress } from '../engine/desktop-bridge';
import { notesForLanguage, parseNotes, parseSpans } from '../engine/release-notes';

/** v0.10.65 — the notes as formatted text, in the interface language only. */
const ReleaseNotes: React.FC<{ markdown: string; lang: 'he' | 'en' }> = ({ markdown, lang }) => {
  const blocks = parseNotes(notesForLanguage(markdown, lang));
  const spans = (text: string) =>
    parseSpans(text).map((sp, i) =>
      sp.code ? (
        <code key={i} dir="ltr" className="px-1 rounded bg-[var(--ui-surface-hover)] text-[0.95em]">{sp.text}</code>
      ) : sp.bold ? (
        <strong key={i}>{sp.text}</strong>
      ) : (
        <React.Fragment key={i}>{sp.text}</React.Fragment>
      )
    );
  const bullets: React.ReactNode[] = [];
  const out: React.ReactNode[] = [];
  const flush = () => {
    if (bullets.length) out.push(<ul key={`u${out.length}`} className="list-disc ps-5 space-y-1.5">{bullets.splice(0)}</ul>);
  };
  blocks.forEach((b, i) => {
    if (b.kind === 'bullet') {
      bullets.push(<li key={i}>{spans(b.text)}</li>);
      return;
    }
    flush();
    out.push(
      b.kind === 'heading' ? (
        <h3 key={i} className="font-bold text-[13px] mb-1">{spans(b.text)}</h3>
      ) : (
        <p key={i}>{spans(b.text)}</p>
      )
    );
  });
  flush();
  return (
    <div
      data-testid="update-release-notes"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      className="max-h-72 overflow-auto rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] p-3 text-xs leading-relaxed space-y-2 text-start"
    >
      {out}
    </div>
  );
};

/**
 * v0.10.57 — "Check for updates" (client item 4): the latest GitHub release,
 * its notes (what changed), and an "Update now" button that downloads,
 * verifies and installs it inside the app — no trip to the GitHub page.
 */
export const UpdateDialog: React.FC<{ initial?: UpdateInfo | null; title?: string; onClose: () => void }> = ({ initial, title, onClose }) => {
  const { t, dir, lang } = useLanguage();
  useEscapeToClose(onClose);
  const bridge = desktopBridge();
  const [info, setInfo] = useState<UpdateInfo | null>(initial ?? null);
  const [checking, setChecking] = useState(!initial);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (initial || !bridge?.checkForUpdate) {
      setChecking(false);
      return;
    }
    let alive = true;
    bridge.checkForUpdate().then(r => {
      if (!alive) return;
      setInfo(r);
      setChecking(false);
    });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => bridge?.onUpdateProgress?.(p => setProgress(p)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const install = async () => {
    if (!bridge?.installUpdate) return;
    setInstalling(true);
    setProgress({ stage: 'downloading', percent: 0 });
    const r = await bridge.installUpdate();
    if (!r.started) {
      setInstalling(false);
      setProgress({ stage: 'error', message: r.error ?? t('העדכון נכשל') });
    }
  };

  return (
    <div dir={dir} className="keter-dialog-backdrop" onClick={installing ? undefined : onClose}>
      <div
        className="keter-dialog-surface bg-[var(--ui-surface)] border border-[var(--ui-border)] w-full max-w-lg rounded-2xl shadow-[var(--ui-floating-shadow)] overflow-hidden flex flex-col text-[var(--ui-text-primary)]"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-label={title ?? t('עדכון התוכנה')}
      >
        <div className="h-12 bg-[var(--ui-surface-subtle)] border-b border-[var(--ui-border)] flex items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 text-[var(--ui-accent)]" />
            <h2 className="text-sm font-bold">{title ?? t('עדכון התוכנה')}</h2>
          </div>
          {!installing && (
            <button onClick={onClose} className="p-1.5 hover:bg-[var(--ui-surface-hover)] rounded-lg" title={t('סגירה')}>
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="p-5 space-y-3 text-sm">
          {!bridge && <p>{t('העדכון מתוך התוכנה זמין בתוכנה המותקנת (Windows).')}</p>}
          {bridge && checking && <p>{t('בודק אם יש גרסה חדשה…')}</p>}
          {bridge && !checking && info && (
            <>
              <p>
                {t('הגרסה שלך')}: <strong>{info.current}</strong>
                {info.latest && (
                  <>
                    {' · '}
                    {t('הגרסה האחרונה')}: <strong>{info.latest}</strong>
                  </>
                )}
              </p>
              {info.error && <p className="text-[var(--ui-danger)]">{t('לא ניתן היה לבדוק עדכונים')}: {info.error}</p>}
              {!info.error && !info.available && !title && <p>{t('יש לך את הגרסה האחרונה.')}</p>}
              {info.available && <p className="font-semibold">{t('יש גרסה חדשה. מה השתנה:')}</p>}
              {info.notes && (
                <ReleaseNotes markdown={info.notes} lang={lang} />
              )}
            </>
          )}
          {progress?.stage === 'downloading' && (
            <div>
              <div className="text-xs mb-1">{t('מוריד את העדכון')}… {progress.percent}%</div>
              <div className="h-2 rounded bg-[var(--ui-surface-subtle)] overflow-hidden">
                <div className="h-full bg-[var(--ui-accent)] transition-all" style={{ width: `${progress.percent}%` }} />
              </div>
            </div>
          )}
          {progress?.stage === 'ready' && <p className="font-semibold">{t('מתקין… צורת הדף תיסגר ותיפתח מחדש בגרסה החדשה.')}</p>}
          {progress?.stage === 'error' && <p className="text-[var(--ui-danger)]">{t('העדכון נכשל')}: {progress.message}</p>}
        </div>
        <div className="px-5 pb-5 flex gap-2 justify-end">
          {info?.available && !installing && (
            <button onClick={install} className="px-3 py-2 rounded-md bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-white text-xs font-medium flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              {t('עדכן עכשיו')}
            </button>
          )}
          {!installing && (
            <button onClick={onClose} className="px-3 py-2 rounded-md border border-[var(--ui-border)] text-xs">
              {info?.available ? t('אחר כך') : t('סגירה')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
