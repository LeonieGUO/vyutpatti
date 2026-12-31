import { useCallback, useEffect } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import { useModalEscape } from '../hooks/useModalEscape';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Cpu,
  DollarSign,
  ExternalLink,
  Gift,
  HardDrive,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  fetchLibraryComposition,
  fetchStudyTimeSummary,
  fetchUsageSummary,
  resetStudyTimeApi,
  resetUsageLog,
  updateSettings,
} from '../api';
import type {
  LibraryCompositionSummary,
  StudyTimeSummary,
  UsageDashboardSummary,
  UsageFeature,
} from '../types';
import { getLocalYmd } from '../utils/useStudyTimeTracker';
import { LibraryContextMeter } from './LibraryContextMeter';
import { StudyTimeStackedCard } from './StudyTimeStackedCard';

interface UsageModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDocument?: (docId: string) => void;
}

const FEATURE_LABELS: Record<UsageFeature, string> = {
  pdf_translate: 'PDF 批次翻譯',
  text_translate: '文本／博客翻譯',
  paragraph_tutor: '段落 Gemini 助教',
  kb_chat: '知識庫跨文獻問答',
  hmst_citation: 'HMST 引著生成',
  outline_extract: 'AI 章節結構識別',
  leipzig_gloss: '萊比錫逐詞標註',
  literature_review: '文獻綜述與考釋史',
  voice_dictation: '語音聽寫與潤飾',
};

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function UsageModal({ open, onClose, onOpenDocument }: UsageModalProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [st, setters] = useFieldState({
    summary: null as UsageDashboardSummary | null, studyTime: null as StudyTimeSummary | null,
    libComposition: null as LibraryCompositionSummary | null, activeTab: 'study' as 'study' | 'api',
    loading: false, projectIdInput: '', billingIdInput: '', freeCreditInput: '0', monthlyBudgetInput: '5',
    planInput: 'google_ai_ultra' as 'google_ai_ultra' | 'google_ai_pro' | 'google_ai_free' | 'gcp_paid' | 'auto',
    savingIds: false, savedIdsToast: false,
  });
  const { summary, studyTime, libComposition, activeTab, loading, projectIdInput, billingIdInput, freeCreditInput, monthlyBudgetInput, planInput, savingIds, savedIdsToast } = st;
  const { setSummary, setStudyTime, setLibComposition, setActiveTab, setLoading, setProjectIdInput, setBillingIdInput, setFreeCreditInput, setMonthlyBudgetInput, setPlanInput, setSavingIds, setSavedIdsToast } = setters;

  const load = useCallback(async (forceDetect = false) => {
    setLoading(true);
    try {
      const [data, studyData, comp] = await Promise.all([
        fetchUsageSummary(forceDetect),
        fetchStudyTimeSummary(getLocalYmd()).catch(() => null),
        fetchLibraryComposition(forceDetect).catch(() => null),
      ]);
      setSummary(data);
      if (studyData) setStudyTime(studyData);
      if (comp) setLibComposition(comp);
      setProjectIdInput(data.cloud.gcpProjectId || '');
      setBillingIdInput(data.cloud.gcpBillingAccountId || '');
      setFreeCreditInput(String(data.quota?.freeCreditUsd ?? 0));
      setMonthlyBudgetInput(String(data.quota?.monthlyBudgetUsd ?? 5));
      if (data.subscription?.planId) {
        setPlanInput(data.subscription.planId);
      }
    } finally {
      setLoading(false);
    }
  }, [setBillingIdInput, setFreeCreditInput, setLibComposition, setLoading, setMonthlyBudgetInput, setPlanInput, setProjectIdInput, setStudyTime, setSummary]);

  const handlePlanChange = async (
    nextPlan: 'google_ai_ultra' | 'google_ai_pro' | 'google_ai_free' | 'gcp_paid' | 'auto',
  ) => {
    setPlanInput(nextPlan);
    await updateSettings({ subscriptionPlan: nextPlan });
    await load(true);
  };

  useEffect(() => {
    if (open) {
      setSavedIdsToast(false);
      void load(false);
    }
  }, [open, load, setSavedIdsToast]);

  useModalEscape(open, onClose);

  if (!open) return null;

  const handleSaveCloudIds = async () => {
    setSavingIds(true);
    try {
      const parsedCredit = Math.max(0, Number(freeCreditInput) || 0);
      const parsedBudget = Math.max(0, Number(monthlyBudgetInput) || 0);
      await updateSettings({
        gcpProjectId: projectIdInput.trim(),
        gcpBillingAccountId: billingIdInput.trim(),
        freeCreditUsd: parsedCredit,
        monthlyBudgetUsd: parsedBudget,
      });
      await load(false);
      setSavedIdsToast(true);
      setTimeout(() => setSavedIdsToast(false), 1800);
    } finally {
      setSavingIds(false);
    }
  };

  const handleReset = async () => {
    if (
      !(await confirm({
        title: t('清空 API 呼叫紀錄', 'Clear API Usage Log'),
        message: t(
          '確定要清空本機統計的 API 呼叫紀錄嗎？（不會影響 Google 實際帳單）',
          'Clear local API usage logs? (This does not affect your actual Google Cloud billing.)',
        ),
        confirmLabel: t('清空', 'Clear'),
      }))
    ) {
      return;
    }
    const res = await resetUsageLog();
    setSummary(res.summary);
  };

  const projectId = projectIdInput.trim();
  const billingId = billingIdInput.trim();
  const billingUrl = billingId
    ? `https://console.cloud.google.com/billing/${encodeURIComponent(billingId)}/reports`
    : projectId
      ? `https://console.cloud.google.com/billing/linkedaccount?project=${encodeURIComponent(projectId)}`
      : 'https://console.cloud.google.com/billing';
  const creditsUrl = billingId
    ? `https://console.cloud.google.com/billing/${encodeURIComponent(billingId)}/credits`
    : 'https://console.cloud.google.com/billing';
  const cloudRunUrl = projectId
    ? `https://console.cloud.google.com/run?project=${encodeURIComponent(projectId)}`
    : 'https://console.cloud.google.com/run';
  const aiStudioUsageUrl = 'https://aistudio.google.com/usage';

  const gcsPct = summary
    ? Math.min(100, (summary.cloud.storageBytes / summary.cloud.gcsFreeTierBytes) * 100)
    : 0;
  const eurRate = summary?.quota?.usdToEurRate || 0.92;
  const cnyRate = summary?.quota?.usdToCnyRate || 7.25;
  const isEurBilling = summary?.cloud.billingCurrency === 'EUR';
  const isCnyPrimary = summary?.activeProvider?.currency === 'CNY';
  const fmtMoney = (usd: number, explicitCny?: number) => {
    const cny = typeof explicitCny === 'number' ? explicitCny : usd * cnyRate;
    if (isCnyPrimary) return `¥${cny.toFixed(4)}（≈ $${usd.toFixed(4)}）`;
    if (isEurBilling) return `$${usd.toFixed(4)}（≈ €${(usd * eurRate).toFixed(4)} · ¥${cny.toFixed(2)}）`;
    return `$${usd.toFixed(4)}（≈ ¥${cny.toFixed(2)}）`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold m-0" style={{ color: 'var(--text-primary)' }}>
                {t('研讀時間統計與 AI 用量監控', 'Study Time & AI Usage Monitor')}
              </h2>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '各板塊與論文閱讀時長分佈，以及各通道 API Token 消耗與官方帳單直達',
                  'Reading time distribution across workspaces and papers, plus API token consumption and billing links',
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="stb-seg-ctl" role="tablist" aria-label="Usage modal view">
              <div
                className="stb-thumb"
                style={{
                  transform: activeTab === 'api' ? 'translateX(100%)' : 'translateX(0%)',
                }}
              />
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'study'}
                className="stb-tab"
                onClick={() => setActiveTab('study')}
              >
                {t('研讀統計', 'Study Time')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'api'}
                className="stb-tab"
                onClick={() => setActiveTab('api')}
              >
                {t('AI 用量', 'AI Usage')}
              </button>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void load(true)}
              className="p-1.5 rounded-full border hover:opacity-80 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              title={t('重新整理統計並重新偵測本機 gcloud 帳戶', 'Refresh statistics and re-check local gcloud account')}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {activeTab === 'study' ? (
            <div className="space-y-4">
              <StudyTimeStackedCard
                summary={studyTime}
                loading={loading && !studyTime}
                onOpenDocument={onOpenDocument}
                onReset={async () => {
                  if (
                    !(await confirm({
                      title: t('清空研讀時間紀錄', 'Reset Reading Time Logs'),
                      message: t(
                        '確定要清空所有板塊與文章的研讀時間紀錄嗎？',
                        'Reset all workspace and paper reading time logs?',
                      ),
                      confirmLabel: t('清空', 'Reset'),
                    }))
                  ) {
                    return;
                  }
                  const res = await resetStudyTimeApi();
                  setStudyTime(res.summary);
                }}
              />
              <LibraryContextMeter
                summary={libComposition}
                loading={loading && !libComposition}
                onRefresh={() => void load(true)}
              />
            </div>
          ) : !summary ? (
            <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {t('正在載入用量統計…', 'Loading usage statistics…')}
            </div>
          ) : (
            <>
              {/* Active AI Provider & Mainland China Direct Billing Consoles */}
              {summary.activeProvider && (
                <section
                  className="rounded-2xl border p-4 space-y-3"
                  style={{
                    backgroundColor: 'rgba(52, 211, 153, 0.04)',
                    borderColor: 'rgba(52, 211, 153, 0.25)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-4 h-4" style={{ color: '#34d399' }} />
                      <h3 className="text-xs font-bold tracking-wider m-0" style={{ color: 'var(--text-primary)' }}>
                        {t('目前啟用介面：', 'Active Provider: ')}{summary.activeProvider.label}
                      </h3>
                      <span
                        className="px-2 py-0.5 rounded-full font-mono text-[10.5px]"
                        style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}
                      >
                        {summary.activeProvider.model}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                        style={{
                          backgroundColor: summary.activeProvider.configured
                            ? 'rgba(52, 211, 153, 0.16)'
                            : 'rgba(251, 191, 36, 0.16)',
                          color: summary.activeProvider.configured ? '#6ee7b7' : '#fcd34d',
                        }}
                      >
                        {summary.activeProvider.configured
                          ? t('已配置金鑰', 'Key Configured')
                          : t('尚未設定金鑰', 'No Key Set')}
                      </span>
                    </div>
                    {summary.webdav?.enabled && (
                      <span
                        className="text-[10.5px] px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
                      >
                        {t('WebDAV 同步已啟用', 'WebDAV Sync Active')}{summary.webdav.lastSyncAt ? ` · ${new Date(summary.webdav.lastSyncAt).toLocaleDateString()}` : ''}
                      </span>
                    )}
                  </div>

                  {/* Quick China & Global Billing Console Links */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span style={{ color: 'var(--text-muted)' }}>
                      {t('中國大陸／國內 API 帳單與額度直達：', 'Provider Billing & Quota Consoles:')}
                    </span>
                    {summary.activeProvider.presets
                      .filter((p) => p.region === 'china' && p.consoleUrl)
                      .map((p) => (
                        <a
                          key={p.id}
                          href={p.consoleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border no-underline hover:opacity-85 transition"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor:
                              p.id === summary.activeProvider?.id
                                ? 'rgba(52, 211, 153, 0.5)'
                                : 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span>{p.consoleLabel}</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </a>
                      ))}
                  </div>

                  {/* Monthly Breakdown by Provider (CNY + USD) */}
                  {summary.byProvider && summary.byProvider.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {summary.byProvider.map((row) => (
                        <div
                          key={row.provider}
                          className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {row.label.replace(/（.*?）/g, '')}
                            </div>
                            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                              {t(`本月 ${row.calls} 次呼叫`, `${row.calls} calls this month`)} · {fmtNum(row.totalTokens)} tokens
                            </div>
                          </div>
                          <div className="text-right font-mono text-[11px] shrink-0" style={{ color: '#6ee7b7' }}>
                            <div>¥{(row.estimatedCostCny ?? row.estimatedCostUsd * cnyRate).toFixed(4)}</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              ${row.estimatedCostUsd.toFixed(4)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Google AI Ultra / Paid Subscription & Periodic Live Quota Monitor */}
              {summary.subscription && (
                <section
                  className="rounded-2xl border p-4 space-y-3"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    borderColor: 'rgba(231, 201, 138, 0.25)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      <h3 className="text-xs font-bold tracking-wider m-0" style={{ color: 'var(--text-primary)' }}>
                        Google 付費方案與即時帳號額度（$0 API 計費通道）
                      </h3>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold"
                        style={{
                          backgroundColor: 'rgba(231, 201, 138, 0.16)',
                          color: 'var(--accent)',
                        }}
                      >
                        {summary.subscription.planLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={planInput}
                        onChange={(e) =>
                          void handlePlanChange(
                            e.target.value as
                              | 'google_ai_ultra'
                              | 'google_ai_pro'
                              | 'google_ai_free'
                              | 'gcp_paid'
                              | 'auto',
                          )
                        }
                        className="rounded-lg px-2 py-1 text-[11px] bg-black/25 outline-none cursor-pointer"
                        style={{
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                        title="目前綁定的 Google 訂閱套餐（系統每 30 分鐘定期校驗額度與帳單狀態）"
                      >
                        <option value="google_ai_ultra" style={{ background: '#111114' }}>
                          Google AI Ultra
                        </option>
                        <option value="google_ai_pro" style={{ background: '#111114' }}>
                          Google AI Pro
                        </option>
                        <option value="google_ai_free" style={{ background: '#111114' }}>
                          Google AI Free
                        </option>
                        <option value="gcp_paid" style={{ background: '#111114' }}>
                          GCP Pay-as-you-go
                        </option>
                        <option value="auto" style={{ background: '#111114' }}>
                          自動偵測
                        </option>
                      </select>
                      <a
                        href={summary.subscription.googleOneUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] no-underline hover:opacity-80"
                        style={{
                          backgroundColor: 'rgba(255,255,255,0.05)',
                          color: 'var(--text-secondary)',
                        }}
                        title="開啟 Google One / Google AI 訂閱管理頁確認最新套餐"
                      >
                        <span>查核套餐</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div
                      className="rounded-xl p-3 space-y-2"
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.025)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          Gemini 4 模型額度
                        </span>
                        <span className="font-mono text-[11px]" style={{ color: 'var(--emerald)' }}>
                          {summary.subscription.geminiWeeklyRemainingPct != null
                            ? `週餘 ${summary.subscription.geminiWeeklyRemainingPct}% · 5h 餘 ${summary.subscription.geminiFiveHourRemainingPct ?? '—'}%`
                            : '未偵測到本機 CLI'}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden bg-white/10">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${summary.subscription.geminiWeeklyRemainingPct ?? 0}%`,
                            backgroundColor: 'var(--emerald)',
                          }}
                        />
                      </div>
                      {summary.subscription.geminiWeeklyResetAt && (
                        <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          重置時間：{summary.subscription.geminiWeeklyResetAt}
                        </div>
                      )}
                    </div>

                    <div
                      className="rounded-xl p-3 space-y-2"
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.025)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          Claude / GPT 模型額度
                        </span>
                        <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                          {summary.subscription.claudeWeeklyRemainingPct != null
                            ? `週餘 ${summary.subscription.claudeWeeklyRemainingPct}% · 5h 餘 ${summary.subscription.claudeFiveHourRemainingPct ?? '—'}%`
                            : '未偵測到本機 CLI'}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden bg-white/10">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${summary.subscription.claudeWeeklyRemainingPct ?? 0}%`,
                            backgroundColor: 'var(--accent)',
                          }}
                        />
                      </div>
                      {summary.subscription.claudeWeeklyResetAt && (
                        <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          重置時間：{summary.subscription.claudeWeeklyResetAt}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      帳號：{summary.subscription.accountEmail || '本機已登入'} · {summary.subscription.verifiedSource}
                    </span>
                    <span>
                      上次校驗：{new Date(summary.subscription.lastCheckedAt).toLocaleString()}
                    </span>
                  </div>
                </section>
              )}

              {/* Top 3 KPI Cards: Today / This Month / All Time */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { title: '今日 API 用量', data: summary.today, accent: 'var(--accent)' },
                  { title: '本月 API 用量', data: summary.month, accent: 'var(--emerald)' },
                  { title: '累計總用量', data: summary.allTime, accent: 'var(--gold)' },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="rounded-2xl border p-3.5 space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: 'var(--text-muted)' }}>{card.title}</span>
                      <span className="font-mono text-[11px]" style={{ color: card.accent }}>
                        {card.data.calls} 次呼叫
                      </span>
                    </div>
                    <div className="text-xl font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                      {fmtNum(card.data.totalTokens)}{' '}
                      <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                        tokens
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      <span>
                        入 {fmtNum(card.data.inputTokens)} / 出 {fmtNum(card.data.outputTokens + card.data.thoughtTokens)}
                      </span>
                      <span className="font-mono font-semibold" style={{ color: card.accent }}>
                        ≈ ${card.data.estimatedCostUsd.toFixed(4)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Free Quota, Trial Credits & Post-Free-Tier Spend Tracker */}
              {summary.quota && (
                <section
                  className="rounded-2xl border p-4 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'rgba(231, 201, 138, 0.35)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                      className="text-xs font-bold tracking-wider flex items-center gap-1.5 m-0"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Wallet className="w-4 h-4" />
                      免費額度、贈金扣抵與實際花費狀態
                    </h3>
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                      style={
                        summary.quota.billingTier === 'paid'
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }
                          : summary.quota.billingTier === 'free'
                            ? {
                                backgroundColor: 'rgba(52, 211, 153, 0.14)',
                                color: 'var(--emerald)',
                              }
                            : {
                                backgroundColor: 'var(--bg-subtle)',
                                color: 'var(--text-secondary)',
                              }
                      }
                    >
                      {summary.quota.billingTier === 'paid'
                        ? `付費層級 Paid Tier${summary.cloud.billingCurrency ? ` (${summary.cloud.billingCurrency})` : ''}`
                        : summary.quota.billingTier === 'free'
                          ? '免費層級 Free Tier（不綁定信用卡）'
                          : '尚未偵測到計費層級'}
                    </span>
                  </div>

                  {/* Plain-language explanation of Gemini Free Tier vs Paid Tier + GCP $300 Credits */}
                  <div
                    className="rounded-xl px-3 py-2 text-[11px] leading-relaxed"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {summary.quota.billingTier === 'paid' ? (
                      <>
                        您的專案已啟用 Google Cloud 帳單帳戶，屬於 <strong>Gemini API 付費層級（按量計費，無每月固定免費 Token 額度）</strong>。
                        若您享有 <strong>Google Cloud 新戶試用贈金（通常為 90 天 $300 USD）</strong>，在贈金用完或到期前會先從贈金扣抵，實際扣款為 0；
                        請在下方填入您的贈金餘額（或點右側「贈金餘額頁」查詢官方精確餘額）即可即時追蹤是否用完及超額花費。
                      </>
                    ) : (
                      <>
                        Gemini API <strong>免費層級（未綁定帳單）</strong>係採每日／每分鐘速率限制（而非每月固定金額），用完當日上限只會暫時限流、不會扣款；
                        一旦綁定 GCP 帳單帳戶則轉為按量付費層級（若有新戶 $300 贈金會優先扣抵）。
                      </>
                    )}
                  </div>

                  {/* 3 Crisp Quota / Overage Status Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div
                      className="rounded-xl border p-3 space-y-1"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        免費贈金是否用完
                      </div>
                      {summary.quota.freeCreditUsd > 0 ? (
                        <>
                          <div
                            className="text-sm font-bold inline-flex items-center gap-1"
                            style={{
                              color: summary.quota.creditExhausted ? '#fca5a5' : 'var(--emerald)',
                            }}
                          >
                            {summary.quota.creditExhausted ? (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>已用完</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>尚未用完</span>
                              </>
                            )}
                          </div>
                          <div className="text-[10.5px] font-mono" style={{ color: 'var(--text-secondary)' }}>
                            剩餘 {fmtMoney(summary.quota.creditRemainingUsd)}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold" style={{ color: 'var(--accent)' }}>
                            未設定贈金（直接計費）
                          </div>
                          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            如有 $300 試用贈金可在下方填入
                          </div>
                        </>
                      )}
                    </div>

                    <div
                      className="rounded-xl border p-3 space-y-1"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor:
                          summary.quota.paidAfterCreditUsd > 0
                            ? 'rgba(231, 201, 138, 0.45)'
                            : 'var(--border-subtle)',
                      }}
                    >
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        免費額度用完後已花費
                      </div>
                      <div
                        className="text-sm font-bold font-mono"
                        style={{
                          color:
                            summary.quota.paidAfterCreditUsd > 0
                              ? 'var(--gold)'
                              : 'var(--emerald)',
                        }}
                      >
                        {fmtMoney(summary.quota.paidAfterCreditUsd)}
                      </div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {summary.quota.freeCreditUsd > 0
                          ? `累計 $${summary.allTime.estimatedCostUsd.toFixed(4)} − 贈金 $${summary.quota.freeCreditUsd}`
                          : '依本機記錄推估之累計 API 花費'}
                      </div>
                    </div>

                    <div
                      className="rounded-xl border p-3 space-y-1"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        本月預估花費 vs 月度上限
                      </div>
                      <div
                        className="text-sm font-bold font-mono"
                        style={{
                          color:
                            summary.quota.overBudgetUsd > 0 ? '#fca5a5' : 'var(--text-primary)',
                        }}
                      >
                        {fmtMoney(summary.month.estimatedCostUsd)}
                      </div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {summary.quota.monthlyBudgetUsd > 0
                          ? summary.quota.overBudgetUsd > 0
                            ? `超出月度上限 $${summary.quota.overBudgetUsd.toFixed(4)}`
                            : `距離 $${summary.quota.monthlyBudgetUsd} 上限尚餘 $${summary.quota.budgetRemainingUsd.toFixed(2)}`
                          : '未設定月度提醒上限'}
                      </div>
                    </div>
                  </div>

                  {/* Quick Editable Credit & Monthly Budget Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end pt-1">
                    <div>
                      <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        我的免費試用贈金總額 USD（如新戶 $300，無則填 0）
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={freeCreditInput}
                        onChange={(e) => setFreeCreditInput(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none font-mono"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        每月花費提醒上限 USD（例：5）
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={monthlyBudgetInput}
                        onChange={(e) => setMonthlyBudgetInput(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none font-mono"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingIds}
                      onClick={() => void handleSaveCloudIds()}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    >
                      {savedIdsToast ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{savedIdsToast ? '已更新' : '儲存額度'}</span>
                    </button>
                  </div>
                </section>
              )}

              {/* Google Cloud Status & Direct Billing Links */}
              <section
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Cloud className="w-4 h-4" />
                    Google Cloud 運行狀態與官方帳單直達
                  </h3>
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                    style={{
                      backgroundColor: summary.cloud.isCloudRun
                        ? 'rgba(52, 211, 153, 0.14)'
                        : 'var(--bg-subtle)',
                      color: summary.cloud.isCloudRun ? 'var(--emerald)' : 'var(--text-secondary)',
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: summary.cloud.isCloudRun ? 'var(--emerald)' : 'var(--accent)',
                      }}
                    />
                    {summary.cloud.isCloudRun
                      ? `Google Cloud Run 運行中 (${summary.cloud.region || 'Cloud'})`
                      : 'Mac 本機／Google Drive 模式'}
                  </span>
                </div>

                {/* Storage vs GCS 5GB Free Tier Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                      <HardDrive className="w-3.5 h-3.5" />
                      書庫總容量（{summary.cloud.documentCount} 篇文獻 · PDF {fmtBytes(summary.cloud.pdfBytes)} / 文字筆記 {fmtBytes(summary.cloud.textAndNotesBytes)}）
                    </span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--text-primary)' }}>
                      {fmtBytes(summary.cloud.storageBytes)} / 5 GB 免費額度 ({gcsPct.toFixed(2)}%)
                    </span>
                  </div>
                  <div
                    className="h-2 rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(gcsPct, 1)}%`,
                        background: 'linear-gradient(90deg, #34d399, #e7c98a)',
                      }}
                    />
                  </div>
                  <p className="text-[10.5px] m-0" style={{ color: 'var(--text-muted)' }}>
                    Cloud Run 免費額度參考：每月 200 萬次請求、180,000 vCPU 秒、360,000 GiB 秒；無人使用自動休眠為 0 實例不計費。
                  </p>
                </div>

                {/* Detected Account Summary Pill */}
                {(summary.cloud.accountEmail || summary.cloud.billingAccountName) && (
                  <div
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] px-3 py-1.5 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {summary.cloud.accountEmail && (
                      <span>
                        已自動偵測 GCP 帳號：<strong style={{ color: 'var(--text-primary)' }}>{summary.cloud.accountEmail}</strong>
                      </span>
                    )}
                    {summary.cloud.billingAccountName && (
                      <span>
                        帳單帳戶：<strong style={{ color: 'var(--accent)' }}>{summary.cloud.billingAccountName}</strong> ({summary.cloud.billingCurrency || 'USD'})
                      </span>
                    )}
                  </div>
                )}

                {/* Quick Direct Links to Official Consoles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {[
                    { label: '官方帳單明細', url: billingUrl, icon: DollarSign },
                    { label: '試用贈金餘額', url: creditsUrl, icon: Gift },
                    { label: 'AI Studio 用量', url: aiStudioUsageUrl, icon: Sparkles },
                    { label: 'Cloud Run 指標', url: cloudRunUrl, icon: Cpu },
                  ].map((link) => {
                    const Icon = link.icon;
                    return (
                      <a
                        key={link.label}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium no-underline hover:opacity-85 transition"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <span className="truncate">{link.label}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                      </a>
                    );
                  })}
                </div>

                {/* Optional Project ID & Billing ID Binding for Exact Deep Links */}
                <div
                  className="pt-2.5 border-t grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                      Google Cloud Project ID（直達連結用）
                    </label>
                    <input
                      type="text"
                      value={projectIdInput}
                      onChange={(e) => setProjectIdInput(e.target.value)}
                      placeholder="例：my-gcp-project-id"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                      帳單帳戶 ID（選填，直達您的帳單頁）
                    </label>
                    <input
                      type="text"
                      value={billingIdInput}
                      onChange={(e) => setBillingIdInput(e.target.value)}
                      placeholder="例：XXXXXX-XXXXXX-XXXXXX"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingIds}
                    onClick={() => void handleSaveCloudIds()}
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    {savedIdsToast ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{savedIdsToast ? '已儲存' : '綁定連結'}</span>
                  </button>
                </div>
              </section>

              {/* Monthly Breakdown by Model & Feature */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <h4 className="text-xs font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                    本月各模型消耗分布
                  </h4>
                  {summary.byModel.length === 0 ? (
                    <p className="text-xs m-0" style={{ color: 'var(--text-muted)' }}>
                      本月尚無 API 呼叫紀錄。
                    </p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {summary.byModel.map((row) => (
                        <div
                          key={row.model}
                          className="flex items-center justify-between py-1 border-b last:border-b-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-primary)' }}>
                            {row.model}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {row.calls}次 · {fmtNum(row.totalTokens)} tok ·{' '}
                            <strong style={{ color: 'var(--accent)' }}>
                              ${row.estimatedCostUsd.toFixed(4)}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <h4 className="text-xs font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                    本月各功能消耗分布
                  </h4>
                  {summary.byFeature.length === 0 ? (
                    <p className="text-xs m-0" style={{ color: 'var(--text-muted)' }}>
                      本月尚無 API 呼叫紀錄。
                    </p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {summary.byFeature.map((row) => (
                        <div
                          key={row.feature}
                          className="flex items-center justify-between py-1 border-b last:border-b-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span style={{ color: 'var(--text-primary)' }}>
                            {FEATURE_LABELS[row.feature] || row.feature}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {row.calls}次 · {fmtNum(row.totalTokens)} tok ·{' '}
                            <strong style={{ color: 'var(--accent)' }}>
                              ${row.estimatedCostUsd.toFixed(4)}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Recent API Calls Table */}
              <section
                className="rounded-2xl border p-3.5 space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                    最近 API 呼叫明細（最新 {summary.recent.length} 筆）
                  </h4>
                  {summary.recent.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleReset()}
                      className="inline-flex items-center gap-1 text-[11px] hover:opacity-80 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>清空本機紀錄</span>
                    </button>
                  )}
                </div>

                {summary.recent.length === 0 ? (
                  <p className="text-xs m-0 py-2" style={{ color: 'var(--text-muted)' }}>
                    當您執行 PDF 翻譯、段落問答、HMST 標題整理或知識庫查詢後，這裡會即時記錄每一筆精確 Token 數與估算費用。
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr style={{ color: 'var(--text-muted)' }}>
                          <th className="text-left py-1.5 pr-2 font-medium">時間</th>
                          <th className="text-left py-1.5 pr-2 font-medium">功能</th>
                          <th className="text-left py-1.5 pr-2 font-medium">模型</th>
                          <th className="text-right py-1.5 pr-2 font-medium">Tokens (入/出)</th>
                          <th className="text-right py-1.5 font-medium">估算 USD</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.recent.map((item) => (
                          <tr
                            key={item.id}
                            className="border-t"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            <td className="py-1.5 pr-2 font-mono whitespace-nowrap">
                              {new Date(item.timestamp).toLocaleTimeString('zh-Hant', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-1.5 pr-2 truncate max-w-[160px]" title={item.label}>
                              {FEATURE_LABELS[item.feature] || item.feature}
                              {item.label ? ` · ${item.label}` : ''}
                            </td>
                            <td className="py-1.5 pr-2 font-mono whitespace-nowrap">{item.model}</td>
                            <td className="py-1.5 pr-2 text-right font-mono whitespace-nowrap">
                              {fmtNum(item.inputTokens)} / {fmtNum(item.outputTokens + item.thoughtTokens)}
                            </td>
                            <td className="py-1.5 text-right font-mono whitespace-nowrap" style={{ color: 'var(--accent)' }}>
                              ${item.estimatedCostUsd.toFixed(4)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="text-[10.5px] m-0 pt-1" style={{ color: 'var(--text-muted)' }}>
                  註：本頁美元金額為依官方定價表換算之即時參考估算；精確帳單與免費抵免額度請點上方「GCP 帳單總覽」或「Gemini API 用量」確認。
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
