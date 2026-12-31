import type { DomainFocus, TutorMode } from "./glossAndNotes";
import type { ModelOption, SubscriptionQuotaSummary, UsageEntry, UsageFeature, UsageTotals } from "./searchAndKb";

export type AiProviderId =
  | 'gemini'
  | 'deepseek'
  | 'qwen'
  | 'zhipu'
  | 'moonshot'
  | 'volcengine'
  | 'custom_openai';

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
}

export interface UsageDashboardSummary {
  today: UsageTotals & { estimatedCostCny?: number };
  month: UsageTotals & { estimatedCostCny?: number };
  allTime: UsageTotals & { estimatedCostCny?: number };
  byModel: (UsageTotals & { model: string; estimatedCostCny?: number })[];
  byFeature: (UsageTotals & { feature: UsageFeature; estimatedCostCny?: number })[];
  byProvider?: (UsageTotals & {
    provider: AiProviderId;
    label: string;
    currency: 'USD' | 'CNY';
    consoleUrl: string;
    estimatedCostCny?: number;
  })[];
  activeProvider?: {
    id: AiProviderId;
    label: string;
    region: 'global' | 'china' | 'custom';
    currency: 'USD' | 'CNY';
    consoleUrl: string;
    consoleLabel: string;
    configured: boolean;
    model: string;
    presets: Array<{
      id: AiProviderId;
      label: string;
      region: 'global' | 'china' | 'custom';
      currency: 'USD' | 'CNY';
      consoleUrl: string;
      consoleLabel: string;
    }>;
  };
  webdav?: {
    enabled: boolean;
    url: string;
    lastSyncAt: string | null;
  };
  subscription?: SubscriptionQuotaSummary;
  recent: UsageEntry[];
  quota: {
    billingTier: 'paid' | 'free' | 'unknown';
    freeCreditUsd: number;
    creditUsedUsd: number;
    creditRemainingUsd: number;
    creditExhausted: boolean;
    paidAfterCreditUsd: number;
    monthlyBudgetUsd: number;
    monthlyBudgetCny?: number;
    budgetRemainingUsd: number;
    overBudgetUsd: number;
    usdToEurRate: number;
    usdToCnyRate?: number;
  };
  cloud: {
    isCloudRun: boolean;
    serviceName: string | null;
    revision: string | null;
    region: string | null;
    accountEmail?: string;
    billingAccountName?: string;
    billingCurrency?: string;
    billingEnabled?: boolean | null;
    gcpProjectId: string;
    gcpBillingAccountId: string;
    cloudFileSearchStoreName: string | null;
    storageBytes: number;
    pdfBytes: number;
    textAndNotesBytes: number;
    documentCount: number;
    gcsFreeTierBytes: number;
    dataDir: string;
  };
}

export type AppLanguage = 'zh' | 'en';

export interface AppSettings {
  appLanguage?: AppLanguage;
  aiProvider?: AiProviderId;
  activeProvider?: AiProviderId;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiTranslationModel?: string;
  hasStoredOpenAiKey?: boolean;
  maskedOpenAiKey?: string;
  webdavEnabled?: boolean;
  webdavUrl?: string;
  webdavUsername?: string;
  hasWebDavPassword?: boolean;
  webdavLastSyncAt?: string;
  githubMirrorUrl?: string;
  aiProviders?: AiProviderPreset[];
  geminiAccountEmail?: string;
  preferGeminiAccountCli?: boolean;
  subscriptionPlan?: 'google_ai_ultra' | 'google_ai_pro' | 'google_ai_free' | 'gcp_paid' | 'auto';
  subscriptionCheckedAt?: string;
  defaultModel: string;
  translationModel: string;
  defaultThinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  adaptiveThinking?: boolean;
  ecoTokenMode?: boolean;
  theme: 'obsidian' | 'ivory' | 'sepia';
  layout: 'vertical' | 'split' | 'source' | 'translation';
  fontSize: number;
  lineHeight: number;
  autoHmstTitle?: boolean;
  localTangutGlosserEnabled?: boolean;
  localTangutGlosserUrl?: string;
  voxfiguraEnabled?: boolean;
  voxfiguraUrl?: string;
  hasVoxFiguraToken?: boolean;
  voxfiguraSynthMode?: 'neural' | 'physical';
  cloudFileSearchStoreName?: string;
  gcpProjectId?: string;
  gcpBillingAccountId?: string;
  freeCreditUsd?: number;
  monthlyBudgetUsd?: number;
  monthlyBudgetCny?: number;
  customFonts: {
    latin: string;
    cjk: string;
    tibetan: string;
    devanagari: string;
    tangut: string;
  };
  hasStoredApiKey?: boolean;
  hasEnvApiKey?: boolean;
  hasApiKey?: boolean;
  maskedApiKey?: string;
  models?: ModelOption[];
}

export interface ModeMeta {
  id: TutorMode;
  label: string;
  shortLabel: string;
  description: string;
  defaultPrompt: string;
  quickPrompts: string[];
  autoSearch?: boolean;
}

export const TUTOR_MODES: ModeMeta[] = [
  {
    id: 'quick',
    label: '快速段落解惑',
    shortLabel: '解惑',
    description: '直白拆解長難句、論證結構、上下文承接與核心術語',
    defaultPrompt: '請幫我深入淺出地解析這一段的核心論點、難句結構與關鍵術語。',
    quickPrompts: [
      '拆解這段最難的句法結構與邏輯轉折',
      '這段在整篇論文論證中扮演什麼角色？',
      '檢查這段繁體中文譯文是否精準，有無更貼切的學術譯法？',
    ],
  },
  {
    id: 'etymology',
    label: '語文學與詞源剖析',
    shortLabel: '詞源',
    description: '針對梵/巴/藏/西夏/古漢語專詞做歷史比較語言學構詞與詞源分析',
    defaultPrompt: '請從歷史比較語言學與語文學的角度，詳細剖析本段關鍵專有名詞的構詞法、詞根詞源演變與跨語際對勘含義。',
    quickPrompts: [
      '剖析段中梵語／巴利語複合詞與詞根演變',
      '對勘段中藏語術語與對應梵語原詞（Mahāvyutpatti 傳統）',
      '解析段中西夏語詞彙構字、擬音與漢藏對應關係',
    ],
  },
  {
    id: 'deep_seminar',
    label: '深度學術輔導模式',
    shortLabel: '深研',
    description: '依您 skill 風格：永不精簡、展開思想譜系、3–4 案例對比與批判評價',
    defaultPrompt: '請啟動深度學術輔導模式，對本段每一個核心概念、語文學機制與學術爭議進行徹底、無省略的多維度展開，輔以詳實案例與跨研究批判對比。',
    quickPrompts: [
      '地毯式深度展開本段核心概念與學派思想譜系',
      '從批判性視角評估作者此處的方法論與潛在盲點',
      '結合前後段脈絡做一次完整的章節復盤與橫向學術對比',
    ],
  },
  {
    id: 'gloss',
    label: '原典逐詞 Gloss',
    shortLabel: 'Gloss',
    description: '對引用的梵/藏/西夏原典例句生成嚴格 5 行 ```gloss 塊與句法分析',
    defaultPrompt: '請提取本段中的梵語、藏語或西夏語原典例句／專詞，輸出嚴格 1 對 1 對齊的 5 行 ```gloss 塊（\\ex \\gla \\glb \\glc \\ft），並附完整句法與形態結構分析。',
    quickPrompts: [
      '將本段原典引句做成標準 5 行 ```gloss 逐詞對照與句法分析',
      '分析本段梵文連音（sandhi）還原與格位形態',
      '解析本段古典藏文格助詞、名物化與動詞時態詞幹',
    ],
  },
  {
    id: 'sourcing',
    label: '聯網學術溯源',
    shortLabel: '溯源',
    description: '自動啟用 Google Search 核查學者、頂刊文獻、DOI 與近五年研究前沿',
    defaultPrompt: '請聯網檢索並核查本段提及的學者、核心文獻與觀點，補充可查證的完整書目／DOI，並梳理該主題近五年的前沿進展與開創性經典。',
    quickPrompts: [
      '核查本段提及的學者觀點並補充完整書目與 DOI',
      '檢索此主題近五年頂尖期刊（JAOS / JIABS / IIJ 等）的最新前沿研究',
      '列出深入研究本段議題最權威的 5 篇必讀文獻與研究空白',
    ],
    autoSearch: true,
  },
];

export const DOMAIN_OPTIONS: { id: DomainFocus; label: string }[] = [
  { id: 'buddhist_philology', label: '佛教研究與語文學（梵/巴/藏/西夏）' },
  { id: 'linguistics', label: '歷史比較語言學與文獻學' },
  { id: 'general', label: '一般人文學術論文' },
];

export interface StyleGuideRule {
  ref: string;
  rule: string;
  examples?: string;
}

export interface StyleGuideHistoryEntry {
  versionLabel: string;
  updatedAt: string;
  source: 'antigravity' | 'gemini_api' | 'manual' | 'seed';
  note: string;
}

export interface StyleGuideRecord {
  enabled: boolean;
  priorityMode: 'hmst_first';
  title: string;
  author: string;
  versionLabel: string;
  summary: string;
  linkedDocId?: string;
  linkedDocTitle?: string;
  updatedAt: string;
  sections: {
    generalAndProse: StyleGuideRule[];
    structureAndFootnotes: StyleGuideRule[];
    punctuationAndQuotations: StyleGuideRule[];
    tibetanTransliterationAndNames: StyleGuideRule[];
    sanskritAndOtherScripts: StyleGuideRule[];
    titlesAndTranslations: StyleGuideRule[];
    primarySourcesAndTextualCriticism: StyleGuideRule[];
    secondaryCitations: StyleGuideRule[];
    bibliographyAndReferences: StyleGuideRule[];
    abbreviationsAndSigla: StyleGuideRule[];
  };
  promptPacks: {
    citationAndTitle: string;
    literatureReview: string;
    translationAndFormatting: string;
    generalQA: string;
  };
  customAddendum?: string;
  history: StyleGuideHistoryEntry[];
}
