import type { AiProviderId, AppSettings } from '../types';

export interface ProviderModelOption {
  id: string;
  label: string;
}

const FALLBACK_PROVIDER_LABELS: Record<AiProviderId, string> = {
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
  qwen: '通義千問 Qwen',
  zhipu: '智譜 GLM',
  moonshot: 'Kimi / Moonshot',
  volcengine: '豆包 Doubao',
  custom_openai: '自訂 OpenAI',
};

const NON_OPENAI_MODEL_RE = /^(?:gemini-|agy:|antigravity:|local:|google\/gemini)/i;

function normalizeClientDeepSeekModel(provider: AiProviderId, baseUrl: string | undefined, modelId: string): string {
  const trimmed = modelId.trim();
  const effectiveUrl = (baseUrl || '').trim() || 'https://api.deepseek.com/v1';
  if (provider === 'deepseek' && /^https?:\/\/api\.deepseek\.com(?:\/|$)/i.test(effectiveUrl)) {
    const lower = trimmed.toLowerCase();
    if (lower === 'deepseek-chat' || lower === 'deepseek-v3' || lower === 'deepseek-v4-flash') {
      return 'deepseek-flash';
    }
    if (lower === 'deepseek-reasoner' || lower === 'deepseek-r1') {
      return 'deepseek-v4-pro';
    }
  }
  return trimmed;
}

/**
 * Resolves the model selector options and active default model for any AI view
 * (Gloss Studio, Literature Review, Paragraph Tutor, Knowledge Base) so that
 * China / OpenAI-compatible providers never show or submit Gemini / `agy:` IDs.
 */
export function resolveViewModelOptions(
  settings: AppSettings,
  geminiOptions: ProviderModelOption[],
  geminiDefaultModel: string,
): {
  isOpenAiCompat: boolean;
  providerId: AiProviderId;
  providerLabel: string;
  options: ProviderModelOption[];
  defaultModel: string;
} {
  const providerId: AiProviderId = settings.aiProvider || settings.activeProvider || 'gemini';
  const isOpenAiCompat = providerId !== 'gemini';

  if (!isOpenAiCompat) {
    return {
      isOpenAiCompat: false,
      providerId: 'gemini',
      providerLabel: 'Google Gemini',
      options: geminiOptions,
      defaultModel: geminiDefaultModel,
    };
  }

  const preset = (settings.aiProviders || []).find((p) => p.id === providerId);
  const shortProviderLabel =
    (preset?.label || FALLBACK_PROVIDER_LABELS[providerId] || providerId)
      .replace(/（.*?）/g, '')
      .trim();

  const rawConfigured = (settings.openaiModel || '').trim();
  const safeConfigured =
    rawConfigured && !NON_OPENAI_MODEL_RE.test(rawConfigured)
      ? normalizeClientDeepSeekModel(providerId, settings.openaiBaseUrl, rawConfigured)
      : '';

  const presetOptions: ProviderModelOption[] = (preset?.models || []).map((m) => ({
    id: m.id,
    label: `${shortProviderLabel} · ${m.label}`,
  }));

  const defaultModel = safeConfigured || preset?.defaultModel || presetOptions[0]?.id || 'deepseek-flash';

  const options: ProviderModelOption[] = [];
  if (defaultModel && !presetOptions.some((o) => o.id === defaultModel)) {
    options.push({
      id: defaultModel,
      label: `${shortProviderLabel} · ${defaultModel}`,
    });
  }
  options.push(...presetOptions);

  if (options.length === 0) {
    options.push({
      id: defaultModel,
      label: `${shortProviderLabel} · ${defaultModel}`,
    });
  }

  return {
    isOpenAiCompat: true,
    providerId,
    providerLabel: shortProviderLabel,
    options,
    defaultModel,
  };
}
