import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, KeyRound, Loader2, ShieldAlert, Sparkles, Trash2, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { useEscapeToClose } from './useDialogEscape';
import { desktopBridge } from '../engine/desktop-bridge';
import { describeGeminiError, GEMINI_ERROR_HEBREW } from '../engine/gemini-service';
import {
  AI_ERROR_TEXT,
  AI_PROVIDERS,
  AiProviderError,
  type AiProviderId,
  clearProviderKey,
  getActiveProvider,
  getOpenAiBaseUrl,
  getProviderInfo,
  getProviderKey,
  getProviderModel,
  looksLikeProviderKey,
  saveProviderKey,
  setActiveProvider,
  setOpenAiBaseUrl,
  setProviderModel,
  testAiProvider,
} from '../engine/ai-providers';

interface GeminiKeyModalProps {
  onClose: () => void;
  onNotify: (message: string, type: 'success' | 'error') => void;
  onKeyChanged: () => void;
}

/**
 * v0.10.61 — AI keys for every provider (Gemini, Claude, OpenAI-compatible).
 * The name is kept for the existing call sites; one provider is "in use" by
 * the assistant, each keeps its own key, model and (OpenAI) server address.
 */
export const GeminiKeyModal: React.FC<GeminiKeyModalProps> = ({
  onClose,
  onNotify,
  onKeyChanged,
}) => {
  const { t, dir } = useLanguage();
  useEscapeToClose(onClose);
  const [provider, setProvider] = useState<AiProviderId>(() => getActiveProvider());
  const [activeProvider, setActive] = useState<AiProviderId>(() => getActiveProvider());
  const info = getProviderInfo(provider);
  const [keyInput, setKeyInput] = useState<string>('');
  const [, bump] = useState(0);
  const keyPresent = getProviderKey(provider) !== null;
  const [modelInput, setModelInput] = useState<string>(() => getProviderModel(getActiveProvider()));
  const [baseUrlInput, setBaseUrlInput] = useState<string>(() => getOpenAiBaseUrl());
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const savedKey = getProviderKey(provider);
  const savedKeyBadFormat = savedKey !== null && !looksLikeProviderKey(provider, savedKey);
  const inputLooksWrong = keyInput.trim() !== '' && !looksLikeProviderKey(provider, keyInput);

  // v0.10.61 (client item 43) — MCP: let external AI agents edit the open book.
  const mcpAvailable = !!desktopBridge()?.setMcpEnabled;
  const [mcpOn, setMcpOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('keter.mcp.enabled') === '1';
    } catch {
      return false;
    }
  });
  const [mcpCommand, setMcpCommand] = useState<string>('');
  const applyMcp = async (on: boolean) => {
    const bridge = desktopBridge();
    if (!bridge?.setMcpEnabled) return;
    const r = await bridge.setMcpEnabled(on);
    setMcpOn(r.enabled);
    if (r.command) setMcpCommand(r.command);
    try {
      localStorage.setItem('keter.mcp.enabled', r.enabled ? '1' : '0');
    } catch {
      // not remembered — on again next time by hand
    }
    if (on && !r.enabled) onNotify(t('לא ניתן היה להפעיל את חיבור סוכני ה־AI'), 'error');
  };
  React.useEffect(() => {
    if (mcpAvailable && mcpOn) void applyMcp(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mcpConfig = JSON.stringify(
    { mcpServers: { keter: { command: mcpCommand || 'C:\\Program Files\\Keter\\Keter.exe', args: ['--mcp'] } } },
    null,
    2
  );

  const pickProvider = (id: AiProviderId) => {
    setProvider(id);
    setKeyInput('');
    setModelInput(getProviderModel(id));
    setTestState('idle');
    setTestMessage(null);
  };

  const commitFields = () => {
    setProviderModel(provider, modelInput);
    if (provider === 'openai') setOpenAiBaseUrl(baseUrlInput);
  };

  const useThisProvider = () => {
    setActiveProvider(provider);
    setActive(provider);
    onKeyChanged();
    onNotify(t('העוזר משתמש כעת ב־') + info.name, 'success');
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    commitFields();
    if (!keyInput.trim()) {
      if (keyPresent) { onNotify(t('ההגדרות נשמרו'), 'success'); return; }
      onNotify(t('הזן מפתח לפני השמירה'), 'error');
      return;
    }
    saveProviderKey(provider, keyInput.trim());
    if (!getProviderKey(activeProvider)) { setActiveProvider(provider); setActive(provider); }
    setTestState('idle');
    setTestMessage(null);
    setKeyInput('');
    bump(v => v + 1);
    onKeyChanged();
    onNotify(t('המפתח נשמר — הצעות AI מופעלות'), 'success');
  };

  const handleClear = () => {
    clearProviderKey(provider);
    setTestState('idle');
    setTestMessage(null);
    bump(v => v + 1);
    onKeyChanged();
    onNotify(t('המפתח נמחק'), 'success');
  };

  /** Saves what was typed, then one tiny request to that provider. */
  const handleTest = async () => {
    if (testState === 'testing') return;
    commitFields();
    const candidate = keyInput.trim();
    if (candidate) {
      saveProviderKey(provider, candidate);
      setKeyInput('');
      bump(v => v + 1);
      onKeyChanged();
    } else if (!getProviderKey(provider)) {
      onNotify(t('הזן מפתח לפני הבדיקה'), 'error');
      return;
    }
    setTestState('testing');
    setTestMessage(null);
    try {
      await testAiProvider(provider);
      setTestState('ok');
      setTestMessage(t('המפתח תקין — המודל עונה'));
    } catch (err) {
      setTestState('error');
      if (err instanceof AiProviderError) {
        const reason = t(AI_ERROR_TEXT[err.kind]);
        setTestMessage(err.detail ? `${reason} — ${err.detail.slice(0, 160)}` : reason);
        return;
      }
      const gi = describeGeminiError(err);
      const reason = t(GEMINI_ERROR_HEBREW[gi.kind]);
      setTestMessage(gi.detail ? `${reason} — ${gi.detail}` : reason);
    }
  };

  return (
    <div
      dir={dir}
      className="keter-dialog-backdrop" onClick={onClose}
    >
      <div className="keter-dialog-surface rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden text-[var(--ui-text-primary)]" onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[var(--ui-surface-subtle)] border-b border-[var(--ui-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#D4AF6A]/15 border border-[#D4AF6A]/40 flex items-center justify-center text-[#E6C786]">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--ui-text-primary)]">{t('מפתחות AI')}</h2>
              <p className="text-[11px] text-[var(--ui-text-secondary)]">
                {t('Gemini, Claude או שרת תואם OpenAI')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] transition-colors"
            title={t('סגור')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          <div className="flex gap-1.5 flex-wrap" role="tablist" data-testid="ai-provider-tabs">
            {AI_PROVIDERS.map(p => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={provider === p.id}
                data-testid={`ai-provider-${p.id}`}
                onClick={() => pickProvider(p.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                  provider === p.id
                    ? 'bg-[#D4AF6A]/20 border-[#D4AF6A] text-[var(--ui-text-primary)]'
                    : 'bg-[var(--ui-surface-subtle)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                }`}
              >
                {p.name}
                {getProviderKey(p.id) ? ' ✓' : ''}
                {activeProvider === p.id ? ` · ${t('בשימוש')}` : ''}
              </button>
            ))}
          </div>
          {/* AI on/off status */}
          <div
            className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
              keyPresent
                ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                : 'bg-[var(--ui-surface-subtle)]/80 border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#E6C786]" />
            <div className="space-y-1">
              <div className="font-bold">
                {keyPresent ? t('מפתח ה־AI מופעל') : t('מפתח ה־AI לא הוגדר')} — {info.name}
              </div>
              <p className="leading-relaxed text-[var(--ui-text-secondary)]">
                {t(
                  'כאשר מפתח מוגדר, עוזר העימוד שולח את הבקשה שלך לספק ה־AI שבשימוש ומציע שינויים לאישורך. בלי מפתח, העוזר ממשיך לעבוד עם כללים מקומיים בלבד.'
                )}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block text-[11px] text-[var(--ui-text-secondary)] mb-1">
                {t('מפתח API')} — {info.name}
              </label>
              <input
                type="password"
                dir="ltr"
                value={keyInput}
                onChange={e => setKeyInput(e.target.value)}
                placeholder={info.keyHint}
                data-testid="ai-key-input"
                autoComplete="off"
                className="w-full px-3 py-2 rounded-lg bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] text-[var(--ui-text-primary)] font-mono text-xs focus:outline-none focus:border-[#D4AF6A]"
              />
              {provider === 'gemini' && (<p className="text-[11px] text-[var(--ui-text-muted)] leading-relaxed mt-1">
                {t(
                  'מפתחות חדשים מ־Google AI Studio מתחילים ב־AQ. ומפתחות ישנים ב־AIza — שני הסוגים עובדים.'
                )}
              </p>)}
            </div>
            <div>
              <label className="block text-[11px] text-[var(--ui-text-secondary)] mb-1">{t('מודל')}</label>
              <input
                type="text"
                dir="ltr"
                value={modelInput}
                onChange={e => setModelInput(e.target.value)}
                placeholder={info.defaultModel}
                data-testid="ai-model-input"
                className="w-full px-3 py-2 rounded-lg bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] text-[var(--ui-text-primary)] font-mono text-xs focus:outline-none focus:border-[#D4AF6A]"
              />
            </div>
            {provider === 'openai' && (
              <div>
                <label className="block text-[11px] text-[var(--ui-text-secondary)] mb-1">{t('כתובת השרת (תואם OpenAI)')}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={baseUrlInput}
                  onChange={e => setBaseUrlInput(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  data-testid="ai-base-url-input"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--ui-surface-subtle)] border border-[var(--ui-border)] text-[var(--ui-text-primary)] font-mono text-xs focus:outline-none focus:border-[#D4AF6A]"
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <a
                href={info.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[#E6C786] hover:text-[#F0D49A] flex items-center gap-1 font-medium"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('קבלת מפתח')}</span>
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testState === 'testing'}
                  className="px-3.5 py-2 rounded-lg bg-[var(--ui-surface-subtle)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text-primary)] font-bold text-xs transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {testState === 'testing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{testState === 'testing' ? t('בודק מפתח…') : t('בדוק מפתח')}</span>
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-gradient-to-b from-[#D4AF6A] to-[#B89047] hover:from-[#DFBE7D] hover:to-[#C59D52] text-[#0B0F17] font-bold text-xs transition-all flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t('שמור מפתח')}</span>
                </button>
              </div>
            </div>
          </form>

          {/* v0.3.3 — key format warnings: current keys start with AQ., legacy with AIza; anything else is flagged */}
          {inputLooksWrong && (
            <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-700/60 flex items-start gap-2 text-amber-200 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <p>
                {t(
                  'המפתח לא נראה כמו מפתח API של הספק הזה — בדוק שהעתקת את המפתח הנכון.'
                )}
              </p>
            </div>
          )}
          {savedKeyBadFormat && !keyInput.trim() && (
            <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-700/60 flex items-start gap-2 text-amber-200 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <p>
                {t(
                  'המפתח השמור לא נראה כמו מפתח API של הספק הזה — מחק אותו והדבק מפתח חדש.'
                )}
              </p>
            </div>
          )}

          {/* v0.3.2 — test result */}
          {testState !== 'idle' && testMessage && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2 leading-relaxed ${
                testState === 'ok'
                  ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                  : testState === 'testing'
                    ? 'bg-[var(--ui-surface-subtle)]/80 border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                    : 'bg-rose-950/50 border-rose-700/60 text-rose-200'
              }`}
            >
              {testState === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : testState === 'testing' ? (
                <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-[var(--ui-text-secondary)]" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              )}
              <p>{testMessage}</p>
            </div>
          )}

          {keyPresent && activeProvider !== provider && (
            <button
              type="button"
              onClick={useThisProvider}
              data-testid="ai-use-provider"
              className="px-3 py-1.5 rounded-lg bg-[#D4AF6A]/20 hover:bg-[#D4AF6A]/30 border border-[#D4AF6A]/60 text-[var(--ui-text-primary)] font-bold flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('השתמש בספק הזה בעוזר')}</span>
            </button>
          )}
          {keyPresent && (
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-200 font-medium flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('מחק מפתח שמור')}</span>
            </button>
          )}

          {mcpAvailable && (
            <div className="p-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] space-y-2" data-testid="mcp-section">
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={mcpOn}
                  onChange={e => void applyMcp(e.target.checked)}
                  data-testid="mcp-enabled"
                />
                <span>{t('אפשר לסוכני AI לערוך את הספר (MCP)')}</span>
              </label>
              <p className="text-[11px] text-[var(--ui-text-secondary)] leading-relaxed">
                {t('כשהאפשרות פעילה, תוכנה כמו Claude Desktop יכולה לקרוא את הספר הפתוח, לערוך טקסט וסוגי פסקאות, לשנות עיצוב ולבנות מפתחות. כל שינוי הוא צעד ביטול אחד. החיבור מקומי בלבד (לא דרך הרשת) ומוגן במפתח סודי. הוסף להגדרות ה־MCP של התוכנה:')}
              </p>
              {mcpOn && (
                <pre dir="ltr" className="text-[10px] font-mono p-2 rounded-lg bg-[var(--ui-surface)] border border-[var(--ui-border)] overflow-x-auto select-all" data-testid="mcp-config">
                  {mcpConfig}
                </pre>
              )}
            </div>
          )}

          {/* Plain-text storage caveat */}
          <div className="p-3 rounded-xl bg-[var(--ui-surface-subtle)]/80 border border-[var(--ui-border)] flex items-start gap-2 text-[var(--ui-text-secondary)] leading-relaxed">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <p>
              {t(
                'המפתח נשמר במחשב זה בלבד (אחסון מקומי, ללא הצפנה). כל מי שיש לו גישה למחשב יכול לקרוא אותו — השתמש במפתח שאפשר לבטל או להחליף.'
              )}
            </p>
          </div>

          {keyPresent && (
            <p className="text-[11px] text-[var(--ui-text-muted)]">
              {t('מפתח שמור כעת במחשב זה. המפתח עצמו אינו מוצג כאן.')}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[var(--ui-surface-subtle)] border-t border-[var(--ui-border)] flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[var(--ui-surface-subtle)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text-primary)] text-xs font-medium transition-colors"
          >
            {t('סגור')}
          </button>
        </div>
      </div>
    </div>
  );
};
