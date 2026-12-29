import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { execNeedsShell, findExecutable } from './platformUtils.js';
import { AI_PROVIDER_PRESETS, getActiveAiProvider, getProviderPreset, hasOpenAiCompatKey } from './openaiCompatService.js';
import { ensureDataDirs, getDataDir, getSettings, getStorageStats, saveSettings } from './storage.js';
import type { AiProviderId } from './types.js';

export type UsageFeature =
  | 'pdf_translate'
  | 'text_translate'
  | 'paragraph_tutor'
  | 'kb_chat'
  | 'hmst_citation'
  | 'outline_extract'
  | 'leipzig_gloss'
  | 'literature_review'
  | 'style_guide_refresh'
  | 'phonetic_glossary_extract'
  | 'voice_dictation';

export interface UsageEntry {
  id: string;
  timestamp: string;
  feature: UsageFeature;
  provider?: AiProviderId;
  model: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  cachedTokens: number;
  totalTokens: number;
  googleSearchUsed: boolean;
  estimatedCostUsd: number;
  estimatedCostCny?: number;
  label?: string;
}

export interface DetectedGcloudBilling {
  accountEmail: string;
  projectId: string;
  billingAccountId: string;
  billingAccountName: string;
  billingCurrency: string;
  billingEnabled: boolean | null;
  checkedAt: string;
}

export interface SubscriptionQuotaSummary {
  planId: 'google_ai_ultra' | 'google_ai_pro' | 'google_ai_free' | 'gcp_paid' | 'auto';
  planLabel: string;
  accountEmail: string;
  verifiedSource: string;
  lastCheckedAt: string;
  nextCheckAt: string;
  agyConnected: boolean;
  geminiWeeklyRemainingPct: number | null;
  geminiWeeklyResetAt: string | null;
  geminiFiveHourRemainingPct: number | null;
  geminiFiveHourResetAt: string | null;
  claudeWeeklyRemainingPct: number | null;
  claudeWeeklyResetAt: string | null;
  claudeFiveHourRemainingPct: number | null;
  claudeFiveHourResetAt: string | null;
  googleOneUrl: string;
  aiStudioPlanUrl: string;
}

const PLAN_LABELS: Record<SubscriptionQuotaSummary['planId'], string> = {
  google_ai_ultra: 'Google AI Ultra',
  google_ai_pro: 'Google AI Pro',
  google_ai_free: 'Google AI Free Tier',
  gcp_paid: 'Google Cloud Pay-as-you-go',
  auto: '自動偵測方案',
};

let cachedAgyQuota: {
  checkedAtMs: number;
  agyConnected: boolean;
  geminiWeeklyRemainingPct: number | null;
  geminiWeeklyResetAt: string | null;
  geminiFiveHourRemainingPct: number | null;
  geminiFiveHourResetAt: string | null;
  claudeWeeklyRemainingPct: number | null;
  claudeWeeklyResetAt: string | null;
  claudeFiveHourRemainingPct: number | null;
  claudeFiveHourResetAt: string | null;
} | null = null;

function findAgyBin(): string | null {
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  return (
    findExecutable(['agy'], [
      path.join(home, '.gemini', 'bin', 'agy'),
      path.join(home, '.gemini', 'bin', 'agy.exe'),
      path.join(localAppData, 'Programs', 'Antigravity', 'bin', 'agy.cmd'),
      '/opt/homebrew/bin/agy',
      '/usr/local/bin/agy',
    ]) || null
  );
}

function parseAgyUsageText(raw: string) {
  const clean = raw.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '\n');
  const connected = /Quota:|Gemini Models/i.test(clean);
  const gWk = clean.match(/Gemini Models\s+Weekly Limit Remaining\s+(\d+)%\s*([^\n]*)/i);
  const g5h = clean.match(/Gemini Models\s+Five Hour Limit Remaining\s+(\d+)%\s*([^\n]*)/i);
  const cWk = clean.match(/Claude and GPT models\s+Weekly Limit Remaining\s+(\d+)%\s*([^\n]*)/i);
  const c5h = clean.match(/Claude and GPT models\s+Five Hour Limit Remaining\s+(\d+)%\s*([^\n]*)/i);
  return {
    agyConnected: connected,
    geminiWeeklyRemainingPct: gWk ? Number(gWk[1]) : null,
    geminiWeeklyResetAt: gWk?.[2]?.trim() || null,
    geminiFiveHourRemainingPct: g5h ? Number(g5h[1]) : null,
    geminiFiveHourResetAt: g5h?.[2]?.trim() || null,
    claudeWeeklyRemainingPct: cWk ? Number(cWk[1]) : null,
    claudeWeeklyResetAt: cWk?.[2]?.trim() || null,
    claudeFiveHourRemainingPct: c5h ? Number(c5h[1]) : null,
    claudeFiveHourResetAt: c5h?.[2]?.trim() || null,
  };
}

let agyRefreshInFlight: Promise<void> | null = null;
let gcloudRefreshInFlight: Promise<void> | null = null;

function runAgyQuotaRefresh(agyBin: string): Promise<void> {
  if (agyRefreshInFlight) return agyRefreshInFlight;
  agyRefreshInFlight = new Promise<void>((resolve) => {
    execFile(agyBin, ['usage'], { timeout: 8000, shell: execNeedsShell(agyBin) }, (err, stdout) => {
      const parsed =
        err || !stdout
          ? {
              agyConnected: false,
              geminiWeeklyRemainingPct: null,
              geminiWeeklyResetAt: null,
              geminiFiveHourRemainingPct: null,
              geminiFiveHourResetAt: null,
              claudeWeeklyRemainingPct: null,
              claudeWeeklyResetAt: null,
              claudeFiveHourRemainingPct: null,
              claudeFiveHourResetAt: null,
            }
          : parseAgyUsageText(stdout);
      cachedAgyQuota = { checkedAtMs: Date.now(), ...parsed };
      try {
        saveSettings({ subscriptionCheckedAt: new Date(cachedAgyQuota.checkedAtMs).toISOString() });
      } catch {
        // ignore
      }
      resolve();
    });
  }).finally(() => {
    agyRefreshInFlight = null;
  });
  return agyRefreshInFlight;
}

export async function detectSubscriptionAndQuota(force = false): Promise<SubscriptionQuotaSummary> {
  const settings = getSettings();
  const refreshIntervalMs = 15 * 60_000;
  const agyBin = process.env.K_SERVICE ? null : findAgyBin();

  const agyStale = !cachedAgyQuota || Date.now() - cachedAgyQuota.checkedAtMs > refreshIntervalMs;
  if (agyBin && (force || agyStale)) {
    if (force) {
      await runAgyQuotaRefresh(agyBin);
    } else {
      // Stale-while-revalidate: never block homepage/summary HTTP response on CLI subprocesses
      void runAgyQuotaRefresh(agyBin);
    }
  }

  const detectedGcloud = await detectLocalGcloudBilling(force);
  const configuredPlan = settings.subscriptionPlan || 'auto';
  const effectivePlanId: SubscriptionQuotaSummary['planId'] =
    configuredPlan !== 'auto'
      ? configuredPlan
      : cachedAgyQuota?.agyConnected
        ? 'google_ai_pro'
        : detectedGcloud?.billingEnabled
          ? 'gcp_paid'
          : 'google_ai_free';

  const checkedAtMs = cachedAgyQuota?.checkedAtMs || Date.now();
  return {
    planId: effectivePlanId,
    planLabel: PLAN_LABELS[effectivePlanId] || 'Google AI',
    accountEmail: settings.geminiAccountEmail?.trim() || detectedGcloud?.accountEmail || '',
    verifiedSource: cachedAgyQuota?.agyConnected
      ? 'Antigravity CLI (agy usage) · 每 15 分鐘自動校驗額度'
      : detectedGcloud
        ? 'Google Cloud CLI (gcloud billing) · 自動偵測'
        : '本機方案紀錄（可手動刷新）',
    lastCheckedAt: new Date(checkedAtMs).toISOString(),
    nextCheckAt: new Date(checkedAtMs + refreshIntervalMs).toISOString(),
    agyConnected: Boolean(cachedAgyQuota?.agyConnected),
    geminiWeeklyRemainingPct: cachedAgyQuota?.geminiWeeklyRemainingPct ?? null,
    geminiWeeklyResetAt: cachedAgyQuota?.geminiWeeklyResetAt ?? null,
    geminiFiveHourRemainingPct: cachedAgyQuota?.geminiFiveHourRemainingPct ?? null,
    geminiFiveHourResetAt: cachedAgyQuota?.geminiFiveHourResetAt ?? null,
    claudeWeeklyRemainingPct: cachedAgyQuota?.claudeWeeklyRemainingPct ?? null,
    claudeWeeklyResetAt: cachedAgyQuota?.claudeWeeklyResetAt ?? null,
    claudeFiveHourRemainingPct: cachedAgyQuota?.claudeFiveHourRemainingPct ?? null,
    claudeFiveHourResetAt: cachedAgyQuota?.claudeFiveHourResetAt ?? null,
    googleOneUrl: 'https://one.google.com/ai',
    aiStudioPlanUrl: 'https://aistudio.google.com/plan_information',
  };
}

let periodicPlanMonitorStarted = false;
let planMonitorBootTimer: ReturnType<typeof setTimeout> | null = null;
let planMonitorInterval: ReturnType<typeof setInterval> | null = null;

export function startPeriodicPlanMonitor(): void {
  if (periodicPlanMonitorStarted || process.env.K_SERVICE) return;
  periodicPlanMonitorStarted = true;
  // Warm up shortly after startup and refresh every 30 minutes automatically
  planMonitorBootTimer = setTimeout(() => {
    planMonitorBootTimer = null;
    void detectSubscriptionAndQuota(false).catch(() => {});
  }, 5_000);
  planMonitorBootTimer.unref();
  planMonitorInterval = setInterval(() => {
    void detectSubscriptionAndQuota(true).catch(() => {});
  }, 30 * 60_000);
  planMonitorInterval.unref();
}

export function stopPeriodicPlanMonitor(): void {
  if (planMonitorBootTimer) {
    clearTimeout(planMonitorBootTimer);
    planMonitorBootTimer = null;
  }
  if (planMonitorInterval) {
    clearInterval(planMonitorInterval);
    planMonitorInterval = null;
  }
  periodicPlanMonitorStarted = false;
}

/**
 * Reference per-1M-token USD pricing estimates for Gemini models (for local reference only;
 * exact billing is always determined by Google Cloud Billing / AI Studio).
 */
const MODEL_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-4-carbon': { input: 2.5, output: 15.0 },
  'gemini-4-neon': { input: 1.25, output: 10.0 },
  'gemini-4-hydrogen': { input: 0.3, output: 2.5 },
  'gemini-3.5-flash-lite': { input: 0.1, output: 0.4 },
};

const USD_TO_CNY_RATE = 7.25;

/** Reference per-1M-token CNY pricing estimates for Mainland China providers (local reference only). */
const CN_MODEL_PRICING_CNY_PER_1M: Record<string, { input: number; output: number }> = {
  'deepseek-flash': { input: 2.2, output: 8.7 },
  'deepseek-v4-pro': { input: 9.6, output: 28.7 },
  'deepseek-chat': { input: 2.0, output: 8.0 },
  'deepseek-reasoner': { input: 4.0, output: 16.0 },
  'qwen-plus': { input: 0.8, output: 2.0 },
  'qwen-max': { input: 2.4, output: 9.6 },
  'qwen-turbo': { input: 0.3, output: 0.6 },
  'qwq-plus': { input: 1.6, output: 4.0 },
  'glm-4-plus': { input: 5.0, output: 5.0 },
  'glm-4-air': { input: 0.5, output: 0.5 },
  'glm-4-flash': { input: 0.0, output: 0.0 },
  'kimi-k2-0711-preview': { input: 4.0, output: 16.0 },
  'moonshot-v1-8k': { input: 2.0, output: 10.0 },
  'moonshot-v1-32k': { input: 5.0, output: 20.0 },
  'moonshot-v1-128k': { input: 10.0, output: 30.0 },
  'doubao-1-5-pro-32k-250115': { input: 0.8, output: 2.0 },
  'doubao-1-5-thinking-pro-250415': { input: 4.0, output: 16.0 },
};

function inferProviderFromModel(model: string, explicit?: AiProviderId): AiProviderId {
  if (explicit) return explicit;
  const m = (model || '').toLowerCase();
  if (m.startsWith('gemini-')) return 'gemini';
  if (m.startsWith('deepseek')) return 'deepseek';
  if (m.startsWith('qwen') || m.startsWith('qwq')) return 'qwen';
  if (m.startsWith('glm-')) return 'zhipu';
  if (m.startsWith('moonshot') || m.startsWith('kimi')) return 'moonshot';
  if (m.startsWith('doubao') || m.startsWith('ep-')) return 'volcengine';
  return 'custom_openai';
}

const GCLOUD_CANDIDATES = [
  '/opt/homebrew/share/google-cloud-sdk/bin/gcloud',
  '/opt/homebrew/bin/gcloud',
  '/usr/local/bin/gcloud',
];

let cachedGcloudInfo: DetectedGcloudBilling | null = null;
let cachedGcloudAt = 0;

function findGcloudBin(): string | null {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return (
    findExecutable(['gcloud'], [
      ...GCLOUD_CANDIDATES,
      path.join(localAppData, 'Google', 'Cloud SDK', 'google-cloud-sdk', 'bin', 'gcloud.cmd'),
    ]) || null
  );
}

function execGcloudJson<T>(bin: string, args: string[], timeoutMs = 12_000): Promise<T | null> {
  return new Promise((resolve) => {
    const extraPath =
      process.platform === 'win32'
        ? ''
        : `/opt/homebrew/share/google-cloud-sdk/bin${path.delimiter}/opt/homebrew/bin${path.delimiter}/usr/local/bin${path.delimiter}`;
    execFile(
      bin,
      [...args, '--format=json'],
      {
        timeout: timeoutMs,
        shell: execNeedsShell(bin),
        env: {
          ...process.env,
          PATH: `${extraPath}${process.env.PATH || ''}`,
        },
      },
      (err, stdout) => {
        if (err || !stdout.trim()) {
          resolve(null);
          return;
        }
        try {
          resolve(JSON.parse(stdout) as T);
        } catch {
          resolve(null);
        }
      },
    );
  });
}

async function runGcloudBillingDetection(): Promise<DetectedGcloudBilling | null> {
  const bin = findGcloudBin();
  if (!bin) return null;

  const cfg = await execGcloudJson<{ core?: { account?: string; project?: string } }>(bin, [
    'config',
    'list',
  ]);
  const accountEmail = cfg?.core?.account?.trim() || '';
  const projectId = cfg?.core?.project?.trim() || '';

  let billingAccountId = '';
  let billingAccountName = '';
  let billingCurrency = 'USD';
  let billingEnabled: boolean | null = null;

  if (projectId) {
    const projBilling = await execGcloudJson<{
      billingAccountName?: string;
      billingEnabled?: boolean;
    }>(bin, ['billing', 'projects', 'describe', projectId]);
    if (projBilling) {
      billingEnabled = Boolean(projBilling.billingEnabled);
      if (projBilling.billingAccountName) {
        billingAccountId = projBilling.billingAccountName.replace(/^billingAccounts\//, '').trim();
      }
    }
  }

  const accounts = await execGcloudJson<
    Array<{ name?: string; displayName?: string; currencyCode?: string; open?: boolean }>
  >(bin, ['billing', 'accounts', 'list']);

  if (Array.isArray(accounts) && accounts.length > 0) {
    const matched =
      (billingAccountId
        ? accounts.find((a) => a.name?.endsWith(billingAccountId))
        : accounts.find((a) => a.open)) || accounts[0];
    if (matched) {
      if (!billingAccountId && matched.name) {
        billingAccountId = matched.name.replace(/^billingAccounts\//, '').trim();
      }
      billingAccountName = matched.displayName || '';
      billingCurrency = matched.currencyCode || 'USD';
    }
  }

  if (!accountEmail && !projectId && !billingAccountId) return null;
  const info: DetectedGcloudBilling = {
    accountEmail,
    projectId,
    billingAccountId,
    billingAccountName,
    billingCurrency,
    billingEnabled,
    checkedAt: new Date().toISOString(),
  };
  cachedGcloudInfo = info;
  cachedGcloudAt = Date.now();
  return info;
}

/**
 * Dynamically inspects local gcloud CLI configuration & linked billing account at runtime
 * (zero hardcoded personal IDs in source code!). Non-blocking stale-while-revalidate unless force=true.
 */
export async function detectLocalGcloudBilling(force = false): Promise<DetectedGcloudBilling | null> {
  if (process.env.K_SERVICE) return null; // Cloud Run uses env vars instead of local gcloud CLI
  const isFresh = cachedGcloudAt > 0 && Date.now() - cachedGcloudAt < 15 * 60_000;
  if (!force && isFresh) {
    return cachedGcloudInfo;
  }
  if (!force) {
    if (!gcloudRefreshInFlight) {
      gcloudRefreshInFlight = runGcloudBillingDetection()
        .catch(() => null)
        .finally(() => {
          if (cachedGcloudAt === 0) cachedGcloudAt = Date.now();
          gcloudRefreshInFlight = null;
        })
        .then(() => undefined);
    }
    return cachedGcloudInfo;
  }
  return runGcloudBillingDetection();
}

function estimateCostDual(
  model: string,
  provider: AiProviderId,
  inputTokens: number,
  outputTokens: number,
  thoughtTokens: number,
): { usd: number; cny: number } {
  const mLower = (model || '').toLowerCase();
  const cnRate =
    CN_MODEL_PRICING_CNY_PER_1M[mLower] ||
    (provider === 'deepseek'
      ? { input: 2.0, output: 8.0 }
      : provider === 'qwen'
        ? { input: 0.8, output: 2.0 }
        : provider === 'zhipu'
          ? { input: 1.0, output: 1.0 }
          : provider === 'moonshot'
            ? { input: 4.0, output: 16.0 }
            : provider === 'volcengine'
              ? { input: 0.8, output: 2.0 }
              : provider === 'custom_openai'
                ? { input: 0.0, output: 0.0 }
                : null);

  if (cnRate) {
    const cny =
      (inputTokens / 1_000_000) * cnRate.input +
      ((outputTokens + thoughtTokens) / 1_000_000) * cnRate.output;
    return {
      usd: Number((cny / USD_TO_CNY_RATE).toFixed(6)),
      cny: Number(cny.toFixed(6)),
    };
  }

  const rate = MODEL_PRICING_PER_1M[model] || { input: 0.5, output: 3.0 };
  const usd =
    (inputTokens / 1_000_000) * rate.input +
    ((outputTokens + thoughtTokens) / 1_000_000) * rate.output;
  return {
    usd: Number(usd.toFixed(6)),
    cny: Number((usd * USD_TO_CNY_RATE).toFixed(6)),
  };
}

function getUsageLogPath(): string {
  return path.join(getDataDir(), 'usage_log.json');
}

export function readUsageLog(): UsageEntry[] {
  ensureDataDirs();
  const fp = getUsageLogPath();
  if (!fs.existsSync(fp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as UsageEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearUsageLog(): void {
  ensureDataDirs();
  fs.writeFileSync(getUsageLogPath(), '[]', 'utf-8');
}

export function recordUsage(params: {
  feature: UsageFeature;
  model: string;
  provider?: AiProviderId;
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    total_cached_tokens?: number;
    total_tokens?: number;
  } | null;
  googleSearchUsed?: boolean;
  label?: string;
}): UsageEntry {
  const u = params.usage || {};
  const inputTokens = Number(u.total_input_tokens || 0);
  const outputTokens = Number(u.total_output_tokens || 0);
  const thoughtTokens = Number(u.total_thought_tokens || 0);
  const cachedTokens = Number(u.total_cached_tokens || 0);
  const totalTokens = Number(u.total_tokens || inputTokens + outputTokens + thoughtTokens);
  const provider = inferProviderFromModel(params.model, params.provider);
  const cost = estimateCostDual(params.model, provider, inputTokens, outputTokens, thoughtTokens);

  const entry: UsageEntry = {
    id: `use-${uuidv4().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    feature: params.feature,
    provider,
    model: params.model,
    inputTokens,
    outputTokens,
    thoughtTokens,
    cachedTokens,
    totalTokens,
    googleSearchUsed: Boolean(params.googleSearchUsed),
    estimatedCostUsd: cost.usd,
    estimatedCostCny: cost.cny,
    label: params.label?.slice(0, 80),
  };

  const log = readUsageLog();
  log.unshift(entry);
  const trimmed = log.slice(0, 2000);
  fs.writeFileSync(getUsageLogPath(), JSON.stringify(trimmed, null, 2), 'utf-8');
  return entry;
}

interface BucketTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  googleSearchCalls: number;
  estimatedCostUsd: number;
  estimatedCostCny: number;
}

function aggregate(entries: UsageEntry[]): BucketTotals {
  const out: BucketTotals = {
    calls: entries.length,
    inputTokens: 0,
    outputTokens: 0,
    thoughtTokens: 0,
    totalTokens: 0,
    googleSearchCalls: 0,
    estimatedCostUsd: 0,
    estimatedCostCny: 0,
  };
  for (const e of entries) {
    out.inputTokens += e.inputTokens;
    out.outputTokens += e.outputTokens;
    out.thoughtTokens += e.thoughtTokens;
    out.totalTokens += e.totalTokens;
    if (e.googleSearchUsed) out.googleSearchCalls += 1;
    out.estimatedCostUsd += e.estimatedCostUsd;
    out.estimatedCostCny +=
      typeof e.estimatedCostCny === 'number'
        ? e.estimatedCostCny
        : e.estimatedCostUsd * USD_TO_CNY_RATE;
  }
  out.estimatedCostUsd = Number(out.estimatedCostUsd.toFixed(4));
  out.estimatedCostCny = Number(out.estimatedCostCny.toFixed(4));
  return out;
}

export async function getUsageDashboardSummary(forceDetectGcloud = false) {
  const entries = readUsageLog();
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthStr = now.toISOString().slice(0, 7);

  const todayEntries = entries.filter((e) => e.timestamp.startsWith(todayStr));
  const monthEntries = entries.filter((e) => e.timestamp.startsWith(monthStr));

  const byModelMap = new Map<string, UsageEntry[]>();
  for (const e of monthEntries) {
    const arr = byModelMap.get(e.model) || [];
    arr.push(e);
    byModelMap.set(e.model, arr);
  }
  const byModel = Array.from(byModelMap.entries()).map(([model, list]) => ({
    model,
    ...aggregate(list),
  }));

  const byFeatureMap = new Map<UsageFeature, UsageEntry[]>();
  for (const e of monthEntries) {
    const arr = byFeatureMap.get(e.feature) || [];
    arr.push(e);
    byFeatureMap.set(e.feature, arr);
  }
  const byFeature = Array.from(byFeatureMap.entries()).map(([feature, list]) => ({
    feature,
    ...aggregate(list),
  }));

  const byProviderMap = new Map<AiProviderId, UsageEntry[]>();
  for (const e of monthEntries) {
    const pid = inferProviderFromModel(e.model, e.provider);
    const arr = byProviderMap.get(pid) || [];
    arr.push(e);
    byProviderMap.set(pid, arr);
  }
  const byProvider = Array.from(byProviderMap.entries()).map(([provider, list]) => {
    const preset = getProviderPreset(provider);
    return {
      provider,
      label: preset.label,
      currency: preset.currency,
      consoleUrl: preset.consoleUrl,
      ...aggregate(list),
    };
  });

  const activeProviderId = getActiveAiProvider();
  const activePreset = getProviderPreset(activeProviderId);

  const storage = getStorageStats();
  const settings = getSettings();
  const detected = await detectLocalGcloudBilling(forceDetectGcloud);
  const subscription = await detectSubscriptionAndQuota(forceDetectGcloud);

  const gcpProjectId =
    settings.gcpProjectId?.trim() ||
    process.env.GCP_PROJECT_ID?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    detected?.projectId ||
    '';
  const gcpBillingAccountId =
    settings.gcpBillingAccountId?.trim() || detected?.billingAccountId || '';

  const todayTotals = aggregate(todayEntries);
  const monthTotals = aggregate(monthEntries);
  const allTimeTotals = aggregate(entries);

  const freeCreditUsd =
    typeof settings.freeCreditUsd === 'number' && Number.isFinite(settings.freeCreditUsd) && settings.freeCreditUsd >= 0
      ? settings.freeCreditUsd
      : 0;
  const monthlyBudgetUsd =
    typeof settings.monthlyBudgetUsd === 'number' && Number.isFinite(settings.monthlyBudgetUsd) && settings.monthlyBudgetUsd >= 0
      ? settings.monthlyBudgetUsd
      : 5;

  const creditRemainingUsd = Number(Math.max(0, freeCreditUsd - allTimeTotals.estimatedCostUsd).toFixed(4));
  const paidAfterCreditUsd = Number(Math.max(0, allTimeTotals.estimatedCostUsd - freeCreditUsd).toFixed(4));
  const creditExhausted = freeCreditUsd > 0 ? allTimeTotals.estimatedCostUsd >= freeCreditUsd : true;

  const budgetRemainingUsd = Number(Math.max(0, monthlyBudgetUsd - monthTotals.estimatedCostUsd).toFixed(4));
  const overBudgetUsd = Number(Math.max(0, monthTotals.estimatedCostUsd - monthlyBudgetUsd).toFixed(4));

  return {
    today: todayTotals,
    month: monthTotals,
    allTime: allTimeTotals,
    byModel,
    byFeature,
    byProvider,
    activeProvider: {
      id: activeProviderId,
      label: activePreset.label,
      region: activePreset.region,
      currency: activePreset.currency,
      consoleUrl: activePreset.consoleUrl,
      consoleLabel: activePreset.consoleLabel,
      configured: activeProviderId === 'gemini' ? Boolean(settings.apiKey || process.env.GEMINI_API_KEY) : hasOpenAiCompatKey(),
      model: activeProviderId === 'gemini' ? settings.defaultModel : (settings.openaiModel || activePreset.defaultModel),
      presets: AI_PROVIDER_PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
        region: p.region,
        currency: p.currency,
        consoleUrl: p.consoleUrl,
        consoleLabel: p.consoleLabel,
      })),
    },
    subscription,
    recent: entries.slice(0, 25),
    quota: {
      billingTier:
        detected?.billingEnabled === true || Boolean(gcpBillingAccountId)
          ? ('paid' as const)
          : detected?.billingEnabled === false
            ? ('free' as const)
            : ('unknown' as const),
      freeCreditUsd,
      creditUsedUsd: Number(Math.min(freeCreditUsd, allTimeTotals.estimatedCostUsd).toFixed(4)),
      creditRemainingUsd,
      creditExhausted,
      paidAfterCreditUsd,
      monthlyBudgetUsd,
      monthlyBudgetCny:
        typeof settings.monthlyBudgetCny === 'number' && Number.isFinite(settings.monthlyBudgetCny) && settings.monthlyBudgetCny >= 0
          ? settings.monthlyBudgetCny
          : Number((monthlyBudgetUsd * USD_TO_CNY_RATE).toFixed(2)),
      budgetRemainingUsd,
      overBudgetUsd,
      usdToEurRate: 0.92,
      usdToCnyRate: USD_TO_CNY_RATE,
    },
    webdav: {
      enabled: Boolean(settings.webdavEnabled && settings.webdavUrl),
      url: settings.webdavUrl || '',
      lastSyncAt: settings.webdavLastSyncAt || null,
    },
    cloud: {
      isCloudRun: Boolean(process.env.K_SERVICE),
      serviceName: process.env.K_SERVICE || null,
      revision: process.env.K_REVISION || null,
      region: process.env.CLOUD_RUN_REGION || null,
      accountEmail: detected?.accountEmail || '',
      billingAccountName: detected?.billingAccountName || '',
      billingCurrency: detected?.billingCurrency || 'USD',
      billingEnabled: detected?.billingEnabled ?? null,
      gcpProjectId,
      gcpBillingAccountId,
      cloudFileSearchStoreName: settings.cloudFileSearchStoreName || null,
      storageBytes: storage.totalBytes,
      pdfBytes: storage.pdfBytes,
      textAndNotesBytes: storage.textAndNotesBytes,
      documentCount: storage.documentCount,
      gcsFreeTierBytes: 5 * 1024 * 1024 * 1024, // 5 GB free tier reference
      dataDir: storage.dataDir,
    },
  };
}
