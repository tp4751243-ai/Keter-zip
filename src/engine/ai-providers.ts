/**
 * v0.10.61 — AI assistant providers (item 42).
 *
 * The assistant can run on Google Gemini, Anthropic Claude, or any
 * OpenAI-compatible chat endpoint (OpenAI itself, or a local / hosted
 * server that speaks the same API). Each provider keeps its own key, an
 * optional model override and, for OpenAI-compatible servers, a base URL —
 * all in this computer's localStorage only. A key is sent only to its own
 * provider's API, never anywhere else, and never written into a project.
 *
 * Callers use `askAi` / `testAiProvider`; the chat panel parses the reply
 * the same way whatever model answered (see parseGeminiActionResponse).
 */
import Anthropic from '@anthropic-ai/sdk';
import {
  askGemini,
  clearGeminiKey,
  getGeminiKey,
  saveGeminiKey,
  GEMINI_MODEL,
  type GeminiErrorKind,
} from './gemini-service';

export type AiProviderId = 'gemini' | 'anthropic' | 'openai';

export interface AiProviderInfo {
  id: AiProviderId;
  /** Display name (not translated — product names). */
  name: string;
  defaultModel: string;
  /** Where the user creates a key. */
  keyUrl: string;
  /** Placeholder for the key box. */
  keyHint: string;
}

export const AI_PROVIDERS: ReadonlyArray<AiProviderInfo> = Object.freeze([
  {
    id: 'gemini',
    name: 'Google Gemini',
    defaultModel: GEMINI_MODEL,
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AIza… / AQ.…',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    defaultModel: 'claude-opus-5-5',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'sk-ant-…',
  },
  {
    id: 'openai',
    name: 'OpenAI / compatible',
    defaultModel: 'gpt-5-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-…',
  },
]);

export const OPENAI_DEFAULT_BASE_URL = 'https://api.openai.com/v1';

const PROVIDER_KEY = 'keter.ai.provider';
const keyStorage = (id: AiProviderId) => `keter.ai.key.${id}`;
const modelStorage = (id: AiProviderId) => `keter.ai.model.${id}`;
const BASE_URL_STORAGE = 'keter.ai.baseUrl.openai';

function read(key: string): string | null {
  try {
    const v = localStorage.getItem(key);
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null || !value.trim()) localStorage.removeItem(key);
    else localStorage.setItem(key, value.trim());
  } catch {
    // storage unavailable — nothing to keep
  }
}

export function getProviderInfo(id: AiProviderId): AiProviderInfo {
  return AI_PROVIDERS.find(p => p.id === id) ?? AI_PROVIDERS[0];
}

function isProviderId(v: unknown): v is AiProviderId {
  return v === 'gemini' || v === 'anthropic' || v === 'openai';
}

/** The provider the assistant uses. Defaults to the first one with a key. */
export function getActiveProvider(): AiProviderId {
  const stored = read(PROVIDER_KEY);
  if (isProviderId(stored)) return stored;
  return AI_PROVIDERS.find(p => getProviderKey(p.id))?.id ?? 'gemini';
}
export function setActiveProvider(id: AiProviderId): void {
  write(PROVIDER_KEY, id);
}

export function getProviderKey(id: AiProviderId): string | null {
  if (id === 'gemini') return getGeminiKey();
  return read(keyStorage(id));
}
/** Saves a key; whitespace is stripped (a real key never contains any). */
export function saveProviderKey(id: AiProviderId, key: string): void {
  const clean = key.replace(/\s+/g, '');
  if (id === 'gemini') saveGeminiKey(clean);
  else write(keyStorage(id), clean);
}
export function clearProviderKey(id: AiProviderId): void {
  if (id === 'gemini') clearGeminiKey();
  else write(keyStorage(id), null);
}

export function getProviderModel(id: AiProviderId): string {
  return read(modelStorage(id)) ?? getProviderInfo(id).defaultModel;
}
/** Empty or the default model clears the override. */
export function setProviderModel(id: AiProviderId, model: string): void {
  const m = model.trim();
  write(modelStorage(id), m && m !== getProviderInfo(id).defaultModel ? m : null);
}

export function getOpenAiBaseUrl(): string {
  return read(BASE_URL_STORAGE) ?? OPENAI_DEFAULT_BASE_URL;
}
export function setOpenAiBaseUrl(url: string): void {
  const u = url.trim().replace(/\/+$/, '');
  write(BASE_URL_STORAGE, u && u !== OPENAI_DEFAULT_BASE_URL ? u : null);
}

/** True when the active provider has a key (the assistant can call a model). */
export function hasActiveAiKey(): boolean {
  return getProviderKey(getActiveProvider()) !== null;
}

/** Shape-only check — whether a key is valid is the provider's call. */
export function looksLikeProviderKey(id: AiProviderId, key: string): boolean {
  const k = key.trim();
  if (!k || /\s/.test(k) || k.length < 20) return false;
  if (k.startsWith('ya29.') || k.startsWith('eyJ')) return false;
  if (id === 'anthropic') return k.startsWith('sk-ant-');
  return true;
}

/** Error from a non-Gemini provider; `kind` uses the same classes as Gemini's. */
export class AiProviderError extends Error {
  readonly kind: GeminiErrorKind;
  readonly provider: AiProviderId;
  readonly detail: string;
  constructor(provider: AiProviderId, kind: GeminiErrorKind, detail = '') {
    super(AI_ERROR_TEXT[kind]);
    this.name = 'AiProviderError';
    this.provider = provider;
    this.kind = kind;
    this.detail = detail;
  }
}

export class AiKeyMissingError extends Error {
  readonly provider: AiProviderId;
  constructor(provider: AiProviderId) {
    super(`No API key is set for ${provider}.`);
    this.name = 'AiKeyMissingError';
    this.provider = provider;
  }
}

/** Provider-neutral Hebrew messages (translated through t()). */
export const AI_ERROR_TEXT: Record<GeminiErrorKind, string> = {
  invalid_key: 'שגיאת AI: המפתח לא תקין — בדוק שהעתקת את המפתח הנכון ונסה שוב.',
  api_not_enabled: 'שגיאת AI: השירות לא מופעל לחשבון של המפתח.',
  permission_denied: 'שגיאת AI: אין הרשאה למפתח הזה.',
  model_not_found: 'שגיאת AI: המודל לא נמצא — בדוק את שם המודל בהגדרות ה־AI.',
  quota: 'שגיאת AI: חרגת מהמכסה או נשלחו יותר מדי בקשות — המתן מעט ונסה שוב.',
  network: 'שגיאת AI: אין חיבור לשרת — בדוק את החיבור ואת כתובת השרת ונסה שוב.',
  empty_response: 'שגיאת AI: התקבלה תשובה ריקה — נסה שוב.',
  auth_key_rejected: 'שגיאת AI: הספק דחה את המפתח.',
  unknown: 'שגיאת AI — ממשיך עם כללים מקומיים',
};

function kindForStatus(status: number | undefined): GeminiErrorKind {
  if (status === 401) return 'invalid_key';
  if (status === 403) return 'permission_denied';
  if (status === 404) return 'model_not_found';
  if (status === 429 || status === 529) return 'quota';
  return 'unknown';
}

const SYSTEM_PROMPT =
  'You are the typesetting assistant inside Keter, a Hebrew sefarim typesetter. ' +
  'Follow the reply format described in the context exactly.';

async function askAnthropic(prompt: string, context: string | undefined, apiKey: string): Promise<string> {
  // The key is the user's own, typed into their own desktop app, and goes
  // only to api.anthropic.com — the SDK's browser guard is about shipping a
  // shared key to website visitors, which is not the case here.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const content = context ? `${context}\n\nUser request:\n${prompt}` : prompt;
  let response: Anthropic.Beta.BetaMessage;
  try {
    // Server-side fallback: if the chosen model declines a request on a
    // safety classifier, the API re-runs it on a suitable model in the
    // same call instead of returning an empty refusal.
    response = await client.beta.messages.create({
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      model: getProviderModel('anthropic'),
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AiProviderError('anthropic', 'invalid_key', err.message);
    if (err instanceof Anthropic.PermissionDeniedError) throw new AiProviderError('anthropic', 'permission_denied', err.message);
    if (err instanceof Anthropic.NotFoundError) throw new AiProviderError('anthropic', 'model_not_found', err.message);
    if (err instanceof Anthropic.RateLimitError) throw new AiProviderError('anthropic', 'quota', err.message);
    if (err instanceof Anthropic.APIConnectionError) throw new AiProviderError('anthropic', 'network', err.message);
    if (err instanceof Anthropic.APIError) throw new AiProviderError('anthropic', kindForStatus(err.status), err.message);
    throw new AiProviderError('anthropic', 'unknown', err instanceof Error ? err.message : String(err));
  }
  if (response.stop_reason === 'refusal') {
    throw new AiProviderError('anthropic', 'empty_response', 'refusal');
  }
  const text = response.content
    .map(b => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new AiProviderError('anthropic', 'empty_response');
  return text;
}

async function askOpenAiCompatible(prompt: string, context: string | undefined, apiKey: string): Promise<string> {
  const content = context ? `${context}\n\nUser request:\n${prompt}` : prompt;
  let res: Response;
  try {
    res = await fetch(`${getOpenAiBaseUrl()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: getProviderModel('openai'),
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content },
        ],
      }),
    });
  } catch (err) {
    throw new AiProviderError('openai', 'network', err instanceof Error ? err.message : String(err));
  }
  const body = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new AiProviderError('openai', kindForStatus(res.status), body.error?.message ?? `HTTP ${res.status}`);
  }
  const text = body.choices?.[0]?.message?.content?.trim();
  if (!text) throw new AiProviderError('openai', 'empty_response');
  return text;
}

/**
 * Ask the active provider. Returns the raw reply text; the caller parses it
 * and never applies a change without the user's approval.
 */
export async function askAi(prompt: string, context?: string): Promise<string> {
  const provider = getActiveProvider();
  if (provider === 'gemini') return askGemini(prompt, context);
  const key = getProviderKey(provider);
  if (!key) throw new AiKeyMissingError(provider);
  return provider === 'anthropic'
    ? askAnthropic(prompt, context, key)
    : askOpenAiCompatible(prompt, context, key);
}

/** One tiny request against a provider (temporarily active) to test its key. */
export async function testAiProvider(id: AiProviderId): Promise<string> {
  const previous = read(PROVIDER_KEY);
  setActiveProvider(id);
  try {
    return await askAi('Reply with only the word OK and nothing else.');
  } finally {
    write(PROVIDER_KEY, previous);
  }
}
