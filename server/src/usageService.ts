import * as fs from 'node:fs';
import * as path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { ensureDataDirs, getDataDir, getSettings, getStorageStats } from './storage.js';

export type UsageFeature =
  | 'pdf_translate'
  | 'text_translate'
  | 'paragraph_tutor'
  | 'kb_chat'
  | 'hmst_citation'
  | 'outline_extract'
  | 'leipzig_gloss'
  | 'literature_review';

export interface UsageEntry {
  id: string;
  timestamp: string;
  feature: UsageFeature;
  model: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  cachedTokens: number;
  totalTokens: number;
  googleSearchUsed: boolean;
  estimatedCostUsd: number;
  label?: string;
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

function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  thoughtTokens: number,
): number {
  const rate = MODEL_PRICING_PER_1M[model] || { input: 0.5, output: 3.0 };
  const inputCost = (inputTokens / 1_000_000) * rate.input;
  const outputCost = ((outputTokens + thoughtTokens) / 1_000_000) * rate.output;
  return Number((inputCost + outputCost).toFixed(6));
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

  const entry: UsageEntry = {
    id: `use-${uuidv4().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    feature: params.feature,
    model: params.model,
    inputTokens,
    outputTokens,
    thoughtTokens,
    cachedTokens,
    totalTokens,
    googleSearchUsed: Boolean(params.googleSearchUsed),
    estimatedCostUsd: estimateCostUsd(params.model, inputTokens, outputTokens, thoughtTokens),
    label: params.label?.slice(0, 80),
  };

  const log = readUsageLog();
  log.unshift(entry);
  // Retain latest 2,000 entries to keep usage_log.json compact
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
  };
  for (const e of entries) {
    out.inputTokens += e.inputTokens;
    out.outputTokens += e.outputTokens;
    out.thoughtTokens += e.thoughtTokens;
    out.totalTokens += e.totalTokens;
    if (e.googleSearchUsed) out.googleSearchCalls += 1;
    out.estimatedCostUsd += e.estimatedCostUsd;
  }
  out.estimatedCostUsd = Number(out.estimatedCostUsd.toFixed(4));
  return out;
}

export function getUsageDashboardSummary() {
  const entries = readUsageLog();
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthStr = now.toISOString().slice(0, 7);

  const todayEntries = entries.filter((e) => e.timestamp.startsWith(todayStr));
  const monthEntries = entries.filter((e) => e.timestamp.startsWith(monthStr));

  // Breakdown by model (this month)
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

  // Breakdown by feature (this month)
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

  const storage = getStorageStats();
  const settings = getSettings();
  const gcpProjectId =
    process.env.GCP_PROJECT_ID?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    settings.gcpProjectId?.trim() ||
    '';
  const gcpBillingAccountId = settings.gcpBillingAccountId?.trim() || '';

  return {
    today: aggregate(todayEntries),
    month: aggregate(monthEntries),
    allTime: aggregate(entries),
    byModel,
    byFeature,
    recent: entries.slice(0, 25),
    cloud: {
      isCloudRun: Boolean(process.env.K_SERVICE),
      serviceName: process.env.K_SERVICE || null,
      revision: process.env.K_REVISION || null,
      region: process.env.CLOUD_RUN_REGION || null,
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
