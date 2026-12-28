import { getSettings } from './storage.js';
import type { AiProviderId } from './types.js';

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  labelEn: string;
  region: 'global' | 'china' | 'custom';
  defaultBaseUrl: string;
  defaultModel: string;
  models: Array<{ id: string; label: string; desc: string }>;
  consoleUrl: string;
  consoleLabel: string;
  currency: 'USD' | 'CNY';
  envKeyNames: string[];
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini（官方）',
    labelEn: 'Google Gemini (Official)',
    region: 'global',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-4-neon',
    models: [
      { id: 'gemini-4-neon', label: 'Gemini 4 Neon', desc: '主力推薦 · 支援原生 PDF 與自適應思考' },
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', desc: '輕量高速多模態' },
      { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', desc: '深度重推理模型' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', desc: '超低成本日常問答' },
    ],
    consoleUrl: 'https://aistudio.google.com/apikey',
    consoleLabel: 'Google AI Studio',
    currency: 'USD',
    envKeyNames: ['GEMINI_API_KEY'],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek 深度求索',
    labelEn: 'DeepSeek (Mainland China Direct)',
    region: 'china',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-flash',
    models: [
      { id: 'deepseek-flash', label: 'DeepSeek-V4.1-Flash (deepseek-flash)', desc: '主力推薦 · 1M 上下文 · 性價比極高 · 適合論文翻譯、Gloss 與日常問答' },
      { id: 'deepseek-v4-pro', label: 'DeepSeek-V4-Pro (deepseek-v4-pro)', desc: '旗艦深度推理 · 1M 上下文 · 適合語文學考證與文獻綜述' },
    ],
    consoleUrl: 'https://platform.deepseek.com/usage',
    consoleLabel: 'DeepSeek 開放平台',
    currency: 'CNY',
    envKeyNames: ['DEEPSEEK_API_KEY', 'OPENAI_API_KEY'],
  },
  {
    id: 'qwen',
    label: '阿里雲百煉 · 通義千問 Qwen（直連）',
    labelEn: 'Alibaba Cloud DashScope · Qwen',
    region: 'china',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    models: [
      { id: 'qwen-plus', label: 'Qwen-Plus（均衡主力）', desc: '約 ¥0.8/百萬輸入 · 中英藏梵古文獻理解穩定' },
      { id: 'qwen-max', label: 'Qwen-Max（旗艦）', desc: '約 ¥2.4/百萬輸入 · 適合複雜論文精譯與綜述' },
      { id: 'qwen-turbo', label: 'Qwen-Turbo（極速低價）', desc: '約 ¥0.3/百萬輸入 · 適合快速大綱與批次預處理' },
      { id: 'qwq-plus', label: 'QwQ-Plus（深度思考）', desc: '推理鏈模型 · 適合語法分析與校勘' },
    ],
    consoleUrl: 'https://bailian.console.aliyun.com/',
    consoleLabel: '阿里雲百煉控制台',
    currency: 'CNY',
    envKeyNames: ['DASHSCOPE_API_KEY', 'QWEN_API_KEY', 'OPENAI_API_KEY'],
  },
  {
    id: 'zhipu',
    label: '智譜清言 GLM BigModel（直連）',
    labelEn: 'Zhipu AI · GLM BigModel',
    region: 'china',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-plus',
    models: [
      { id: 'glm-4-plus', label: 'GLM-4-Plus（旗艦）', desc: '約 ¥5/百萬 Token · 中文學術行文自然流暢' },
      { id: 'glm-4-air', label: 'GLM-4-Air（高性價比）', desc: '約 ¥0.5/百萬 Token · 適合長文翻譯' },
      { id: 'glm-4-flash', label: 'GLM-4-Flash（免費額度）', desc: '官方長期免費 · 適合零成本測試與基礎整理' },
    ],
    consoleUrl: 'https://open.bigmodel.cn/finance/overview',
    consoleLabel: '智譜開放平台帳單',
    currency: 'CNY',
    envKeyNames: ['ZHIPU_API_KEY', 'BIGMODEL_API_KEY', 'OPENAI_API_KEY'],
  },
  {
    id: 'moonshot',
    label: '月之暗面 Kimi / Moonshot（直連）',
    labelEn: 'Moonshot AI · Kimi',
    region: 'china',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'kimi-k2-0711-preview',
    models: [
      { id: 'kimi-k2-0711-preview', label: 'Kimi K2（新一代主力）', desc: '約 ¥4/百萬輸入 · 長上下文與學術翻譯極佳' },
      { id: 'moonshot-v1-32k', label: 'Moonshot v1 32K', desc: '約 ¥12/百萬 Token · 經典長文穩定版' },
      { id: 'moonshot-v1-128k', label: 'Moonshot v1 128K', desc: '超長篇幅整本專著上下文' },
    ],
    consoleUrl: 'https://platform.moonshot.cn/console/account',
    consoleLabel: 'Moonshot 開放平台',
    currency: 'CNY',
    envKeyNames: ['MOONSHOT_API_KEY', 'KIMI_API_KEY', 'OPENAI_API_KEY'],
  },
  {
    id: 'volcengine',
    label: '火山方舟 · 豆包 Doubao（直連）',
    labelEn: 'Volcengine Ark · Doubao',
    region: 'china',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'doubao-1-5-pro-32k-250115',
    models: [
      { id: 'doubao-1-5-pro-32k-250115', label: 'Doubao-1.5-Pro-32K', desc: '約 ¥0.8/百萬輸入（也可填寫您的方舟 Endpoint ID `ep-...`）' },
      { id: 'doubao-1-5-thinking-pro-250415', label: 'Doubao-1.5-Thinking-Pro', desc: '深度思考模型 · 適合語法與文獻分析' },
    ],
    consoleUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/openManagement',
    consoleLabel: '火山方舟控制台',
    currency: 'CNY',
    envKeyNames: ['ARK_API_KEY', 'VOLCENGINE_API_KEY', 'OPENAI_API_KEY'],
  },
  {
    id: 'custom_openai',
    label: '自訂 OpenAI 相容介面（中轉站 / Ollama）',
    labelEn: 'Custom OpenAI-Compatible (Relay / Ollama)',
    region: 'custom',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'gemma4:e2b-it-q4_K_M',
    models: [
      { id: 'gemma4:e2b-it-q4_K_M', label: '自訂模型（請於下方直接輸入模型 ID）', desc: '相容 OneAPI / NewAPI / SiliconFlow / OpenRouter / 本地 Ollama' },
    ],
    consoleUrl: '',
    consoleLabel: '自訂控制台',
    currency: 'CNY',
    envKeyNames: ['OPENAI_API_KEY'],
  },
];

export function getProviderPreset(providerId?: AiProviderId | string): AiProviderPreset {
  return AI_PROVIDER_PRESETS.find((p) => p.id === providerId) || AI_PROVIDER_PRESETS[0];
}

export function getActiveAiProvider(): AiProviderId {
  const s = getSettings();
  const p = s.aiProvider;
  if (
    p === 'deepseek' ||
    p === 'qwen' ||
    p === 'zhipu' ||
    p === 'moonshot' ||
    p === 'volcengine' ||
    p === 'custom_openai'
  ) {
    return p;
  }
  return 'gemini';
}

export function isOpenAiCompatActive(): boolean {
  return getActiveAiProvider() !== 'gemini';
}

/**
 * Returns true if a model ID belongs to Google Gemini, Antigravity CLI (`agy:...`),
 * or local non-OpenAI engines and must NEVER be sent to an OpenAI-compatible provider.
 */
export function isNonOpenAiModelId(modelId?: string): boolean {
  const m = (modelId || '').trim();
  if (!m) return false;
  return /^(?:gemini-|agy:|antigravity:|local:|google\/gemini)/i.test(m);
}

/**
 * Automatically maps retired official provider model aliases (e.g. DeepSeek's retired
 * `deepseek-chat` / `deepseek-reasoner` on `api.deepseek.com`) to their current canonical IDs,
 * while leaving custom third-party relays untouched.
 */
export function normalizeProviderModelId(
  provider: AiProviderId,
  baseUrl: string,
  modelId: string,
): string {
  const trimmed = modelId.trim();
  if (provider === 'deepseek' && /^https?:\/\/api\.deepseek\.com(?:\/|$)/i.test(baseUrl)) {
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

export function resolveOpenAiCompatConfig(overrideModel?: string): {
  provider: AiProviderId;
  preset: AiProviderPreset;
  baseUrl: string;
  apiKey: string;
  model: string;
} {
  const s = getSettings();
  const provider = getActiveAiProvider();
  const preset = getProviderPreset(provider);
  const baseUrl = (s.openaiBaseUrl?.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');

  let apiKey = s.openaiApiKey?.trim() || '';
  if (!apiKey) {
    for (const envName of preset.envKeyNames) {
      const val = process.env[envName]?.trim();
      if (val) {
        apiKey = val;
        break;
      }
    }
  }

  // Allow localhost / Ollama without a real API key
  const isLocalEndpoint = /^https?:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0)(?::\d+)?/i.test(baseUrl);
  if (!apiKey && isLocalEndpoint) {
    apiKey = 'ollama-local';
  }

  const rawConfigured = s.openaiModel?.trim() || '';
  const configuredModel =
    rawConfigured && !isNonOpenAiModelId(rawConfigured) ? rawConfigured : preset.defaultModel;
  // Ignore Gemini / Antigravity (`agy:...`) model IDs when routing to an OpenAI-compatible provider
  const rawOverride = overrideModel?.trim() || '';
  const chosenModel =
    rawOverride && !isNonOpenAiModelId(rawOverride)
      ? rawOverride
      : configuredModel || preset.defaultModel;
  const model = normalizeProviderModelId(provider, baseUrl, chosenModel);

  return { provider, preset, baseUrl, apiKey, model };
}

export function resolveOpenAiTranslationModel(): string {
  const s = getSettings();
  const cfg = resolveOpenAiCompatConfig();
  const tr = s.openaiTranslationModel?.trim();
  if (tr && !isNonOpenAiModelId(tr)) {
    return normalizeProviderModelId(cfg.provider, cfg.baseUrl, tr);
  }
  return cfg.model;
}

export function hasOpenAiCompatKey(): boolean {
  if (!isOpenAiCompatActive()) return false;
  const cfg = resolveOpenAiCompatConfig();
  return Boolean(cfg.apiKey && cfg.baseUrl);
}

export interface OpenAiCompatUsage {
  total_input_tokens: number;
  total_output_tokens: number;
  total_thought_tokens: number;
  total_cached_tokens: number;
  total_tokens: number;
}

export async function streamOpenAiCompatChat(params: {
  systemInstruction: string;
  userPrompt: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  onTextDelta?: (text: string) => void;
  onThoughtDelta?: (thought: string) => void;
}): Promise<{
  fullText: string;
  thoughtSummary: string;
  modelUsed: string;
  provider: AiProviderId;
  usage: OpenAiCompatUsage;
}> {
  const cfg = resolveOpenAiCompatConfig(params.model);
  if (!cfg.apiKey) {
    throw new Error(
      `尚未設定 ${cfg.preset.label} 的 API Key。請點擊「設定」填寫 API Key。`,
    );
  }

  const url = `${cfg.baseUrl}/chat/completions`;
  const isReasoner = /reasoner|qwq|thinking/i.test(cfg.model);
  const body: Record<string, unknown> = {
    model: cfg.model,
    stream: true,
    messages: [
      ...(params.systemInstruction ? [{ role: 'system', content: params.systemInstruction }] : []),
      { role: 'user', content: params.userPrompt },
    ],
  };
  if (typeof params.temperature === 'number' && !isReasoner) {
    body.temperature = params.temperature;
  }
  if (typeof params.maxTokens === 'number') {
    body.max_tokens = params.maxTokens;
  }
  // Request token usage in final SSE chunk (supported by DeepSeek, Qwen DashScope, Moonshot, Volcengine, OpenAI)
  if (cfg.provider !== 'zhipu') {
    body.stream_options = { include_usage: true };
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(
      `${cfg.preset.label} 請求失敗 (HTTP ${resp.status})：${errText.slice(0, 300) || resp.statusText}`,
    );
  }

  if (!resp.body) {
    throw new Error(`${cfg.preset.label} 未回傳串流回應。`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let thoughtSummary = '';
  const usage: OpenAiCompatUsage = {
    total_input_tokens: 0,
    total_output_tokens: 0,
    total_thought_tokens: 0,
    total_cached_tokens: 0,
    total_tokens: 0,
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let nlIdx = buffer.indexOf('\n');
    while (nlIdx !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      nlIdx = buffer.indexOf('\n');

      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{
            delta?: { content?: string | null; reasoning_content?: string | null };
          }>;
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
            total_tokens?: number;
            prompt_cache_hit_tokens?: number;
            completion_tokens_details?: { reasoning_tokens?: number };
          };
        };

        const delta = parsed.choices?.[0]?.delta;
        if (delta?.reasoning_content) {
          thoughtSummary += delta.reasoning_content;
          params.onThoughtDelta?.(delta.reasoning_content);
        }
        if (delta?.content) {
          fullText += delta.content;
          params.onTextDelta?.(delta.content);
        }

        if (parsed.usage) {
          usage.total_input_tokens = Number(parsed.usage.prompt_tokens || 0);
          usage.total_output_tokens = Number(parsed.usage.completion_tokens || 0);
          usage.total_thought_tokens = Number(
            parsed.usage.completion_tokens_details?.reasoning_tokens || 0,
          );
          usage.total_cached_tokens = Number(parsed.usage.prompt_cache_hit_tokens || 0);
          usage.total_tokens = Number(
            parsed.usage.total_tokens || usage.total_input_tokens + usage.total_output_tokens,
          );
        }
      } catch {
        // Ignore partial SSE comment/keepalive frames
      }
    }
  }

  // Fallback rough token estimation if provider omitted stream usage chunk (e.g. Zhipu / local Ollama)
  if (usage.total_tokens === 0) {
    const estIn = Math.ceil((params.systemInstruction.length + params.userPrompt.length) / 2.2);
    const estOut = Math.ceil((fullText.length + thoughtSummary.length) / 2.2);
    usage.total_input_tokens = estIn;
    usage.total_output_tokens = estOut;
    usage.total_tokens = estIn + estOut;
  }

  return { fullText, thoughtSummary, modelUsed: cfg.model, provider: cfg.provider, usage };
}

export async function completeOpenAiCompatChat(params: {
  systemInstruction: string;
  userPrompt: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<{
  fullText: string;
  thoughtSummary: string;
  modelUsed: string;
  provider: AiProviderId;
  usage: OpenAiCompatUsage;
}> {
  return streamOpenAiCompatChat(params);
}

const DEFAULT_OLLAMA_BASE = 'http://127.0.0.1:11434';

function pickPreferredOllamaModel(models: string[]): string | null {
  if (models.length === 0) return null;
  const preferredPatterns = [
    /^gemma4:e4b/i,
    /^gemma4:e2b/i,
    /^gemma4/i,
    /^gemma3/i,
    /^qwen2\.5:7b/i,
    /^qwen2\.5:14b/i,
    /^qwen3/i,
    /^qwen2\.5/i,
    /^deepseek-r1/i,
    /^llama3/i,
  ];
  for (const pat of preferredPatterns) {
    const found = models.find((m) => pat.test(m));
    if (found) return found;
  }
  return models[0];
}

export async function getLocalOllamaStatus(
  baseUrl = DEFAULT_OLLAMA_BASE,
): Promise<{
  running: boolean;
  baseUrl: string;
  models: string[];
  recommendedModel: string | null;
}> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const resp = await fetch(`${cleanBase}/api/tags`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      return { running: false, baseUrl: cleanBase, models: [], recommendedModel: null };
    }
    const json = (await resp.json()) as { models?: Array<{ name?: string; model?: string }> };
    const models = (json.models || [])
      .map((m) => String(m.name || m.model || '').trim())
      .filter(Boolean);
    return {
      running: true,
      baseUrl: cleanBase,
      models,
      recommendedModel: pickPreferredOllamaModel(models),
    };
  } catch {
    return { running: false, baseUrl: cleanBase, models: [], recommendedModel: null };
  }
}

export async function streamLocalOllamaChat(params: {
  systemInstruction: string;
  userPrompt: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  onTextDelta?: (text: string) => void;
  onThoughtDelta?: (thought: string) => void;
}): Promise<{
  fullText: string;
  thoughtSummary: string;
  modelUsed: string;
}> {
  const status = await getLocalOllamaStatus(params.baseUrl || DEFAULT_OLLAMA_BASE);
  if (!status.running) {
    throw new Error(
      '本機 Ollama 服務未啟動。請先執行 `ollama serve`（或 `brew services start ollama`）。',
    );
  }
  const chosenModel =
    (params.model?.trim() && status.models.includes(params.model.trim())
      ? params.model.trim()
      : null) ||
    status.recommendedModel ||
    params.model?.trim();

  if (!chosenModel) {
    throw new Error('本機 Ollama 尚未下載任何模型，請先執行 `ollama pull gemma4:e2b-it-q4_K_M`。');
  }

  const resp = await fetch(`${status.baseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ollama-local',
    },
    body: JSON.stringify({
      model: chosenModel,
      stream: true,
      temperature: typeof params.temperature === 'number' ? params.temperature : 0.3,
      messages: [
        ...(params.systemInstruction
          ? [{ role: 'system', content: params.systemInstruction }]
          : []),
        { role: 'user', content: params.userPrompt },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(
      `本機 Ollama (${chosenModel}) 請求失敗 (HTTP ${resp.status})：${errText.slice(0, 260) || resp.statusText}`,
    );
  }
  if (!resp.body) {
    throw new Error(`本機 Ollama (${chosenModel}) 未回傳串流內容。`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let thoughtSummary = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nlIdx = buffer.indexOf('\n');
    while (nlIdx !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      nlIdx = buffer.indexOf('\n');
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{
            delta?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null };
          }>;
        };
        const delta = parsed.choices?.[0]?.delta;
        const reasoningChunk = delta?.reasoning_content || delta?.reasoning;
        if (reasoningChunk) {
          thoughtSummary += reasoningChunk;
          params.onThoughtDelta?.(reasoningChunk);
        }
        if (delta?.content) {
          fullText += delta.content;
          params.onTextDelta?.(delta.content);
        }
      } catch {
        // ignore keepalive chunks
      }
    }
  }

  return { fullText, thoughtSummary, modelUsed: chosenModel };
}

export async function testOpenAiCompatConnection(params: {
  provider: AiProviderId;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}): Promise<{ ok: boolean; provider: AiProviderId; model: string; latencyMs: number; message: string }> {
  const preset = getProviderPreset(params.provider);
  const baseUrl = (params.baseUrl?.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
  const rawModel = params.model?.trim() || '';
  const model = normalizeProviderModelId(
    params.provider,
    baseUrl,
    rawModel && !isNonOpenAiModelId(rawModel) ? rawModel : preset.defaultModel,
  );
  const isLocal = /^https?:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0)(?::\d+)?/i.test(baseUrl);
  const apiKey = params.apiKey?.trim() || (isLocal ? 'ollama-local' : '');

  if (!apiKey) {
    return {
      ok: false,
      provider: params.provider,
      model,
      latencyMs: 0,
      message: `請先輸入 ${preset.label} 的 API Key。`,
    };
  }

  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15_000);
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 32,
        ...(isLocal ? { reasoning_effort: 'none' } : {}),
        messages: [{ role: 'user', content: 'Reply OK' }],
      }),
    });
    clearTimeout(timer);
    const latencyMs = Date.now() - t0;
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return {
        ok: false,
        provider: params.provider,
        model,
        latencyMs,
        message: `HTTP ${resp.status}: ${txt.slice(0, 180) || resp.statusText}`,
      };
    }
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning?: string; reasoning_content?: string } }>;
    };
    const msg = json.choices?.[0]?.message;
    const reply = msg?.content?.trim() || msg?.reasoning?.trim() || msg?.reasoning_content?.trim() || 'OK';
    return {
      ok: true,
      provider: params.provider,
      model,
      latencyMs,
      message: `連線成功（${latencyMs}ms · 回覆：${reply.slice(0, 30)}）`,
    };
  } catch (err) {
    return {
      ok: false,
      provider: params.provider,
      model,
      latencyMs: Date.now() - t0,
      message: err instanceof Error ? err.message : '無法連線至該介面',
    };
  }
}
