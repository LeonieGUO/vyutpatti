import { useCallback, useEffect, useReducer } from 'react';
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { fetchActiveReviewQueue, updateGlossCorpusEntryApi } from '../api';
import { useI18n } from '../i18n';
import type { ActiveReviewQueueItem, ActiveReviewQueueResponse } from '../types';
import {
  ActiveReviewQueueItemCard,
  type ActiveReviewEditDraft,
} from './ActiveReviewQueueItemCard';

interface ActiveReviewQueuePanelProps {
  sources: Array<{ name: string; count: number }>;
  onVerifiedChange?: () => void;
}

type QueueScope = 'imported' | 'draft' | 'all';
type QueueFocus =
  | 'all'
  | 'ambiguous_particles'
  | 'non_yueji_tags'
  | 'glued_affixes'
  | 'uncertain';

interface QueuePanelState {
  scope: QueueScope;
  focus: QueueFocus;
  source: string;
  data: ActiveReviewQueueResponse | null;
  loading: boolean;
  busyKey: string | null;
  editing: ActiveReviewEditDraft | null;
  errorMsg: string;
}

const INITIAL_QUEUE_STATE: QueuePanelState = {
  scope: 'imported',
  focus: 'all',
  source: 'all',
  data: null,
  loading: true,
  busyKey: null,
  editing: null,
  errorMsg: '',
};

function queuePanelReducer(
  state: QueuePanelState,
  patch: Partial<QueuePanelState>,
): QueuePanelState {
  return { ...state, ...patch };
}

export function ActiveReviewQueuePanel({
  sources,
  onVerifiedChange,
}: ActiveReviewQueuePanelProps) {
  const { t } = useI18n();
  const [st, patch] = useReducer(queuePanelReducer, INITIAL_QUEUE_STATE);

  const loadQueue = useCallback(async () => {
    patch({ loading: true, errorMsg: '' });
    try {
      const res = await fetchActiveReviewQueue({
        scope: st.scope,
        focus: st.focus,
        source: st.source,
        limit: 25,
      });
      patch({ data: res });
    } catch (err) {
      patch({ errorMsg: err instanceof Error ? err.message : '無法載入審校佇列。' });
    } finally {
      patch({ loading: false });
    }
  }, [st.scope, st.focus, st.source]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleQuickVerify = async (item: ActiveReviewQueueItem, useYueJiNorm: boolean) => {
    patch({ busyKey: item.entry.key, errorMsg: '' });
    try {
      await updateGlossCorpusEntryApi(item.entry.key, {
        status: 'verified',
        markdown: useYueJiNorm ? item.yuejiNormalizedMarkdown : item.entry.markdown,
        reviewerNote: useYueJiNorm
          ? `${item.entry.reviewerNote ? `${item.entry.reviewerNote} · ` : ''}依統一萊比錫標準審定`
          : item.entry.reviewerNote || '人工審定的語料',
      });
      await loadQueue();
      onVerifiedChange?.();
    } catch (err) {
      patch({ errorMsg: err instanceof Error ? err.message : '審定寫入失敗。' });
    } finally {
      patch({ busyKey: null });
    }
  };

  const handleSaveEditVerify = async () => {
    if (!st.editing) return;
    patch({ busyKey: st.editing.key, errorMsg: '' });
    try {
      await updateGlossCorpusEntryApi(st.editing.key, {
        status: 'verified',
        markdown: st.editing.markdown,
        reviewerNote: st.editing.reviewerNote || '依統一萊比錫標準手動校訂並審定',
      });
      patch({ editing: null });
      await loadQueue();
      onVerifiedChange?.();
    } catch (err) {
      patch({ errorMsg: err instanceof Error ? err.message : '儲存校訂失敗。' });
    } finally {
      patch({ busyKey: null });
    }
  };

  const progressPct = st.data
    ? Math.min(100, Math.round((st.data.verifiedCount / Math.max(1, st.data.nextMilestone)) * 100))
    : 0;

  return (
    <div className="space-y-4">
      <div
        className="rounded-xl p-4 space-y-3"
        style={{
          backgroundColor: 'rgba(52, 211, 153, 0.05)',
          border: '1px solid rgba(52, 211, 153, 0.22)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" style={{ color: '#34d399' }} />
              <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t(
                  '主動學習人工審定語料佇列（統一萊比錫標準）',
                  'Active-Learning Gold Review Queue (Unified Leipzig Standard)',
                )}
              </span>
            </div>
            <p className="text-[11.5px] m-0" style={{ color: 'var(--text-muted)' }}>
              {t(
                '系統自動依「高歧義虛詞（𗗙/𘂆/𗫂/DIR1/DIR2）、待統一舊標籤、黏連詞綴、殘缺標記」計算訓練價值分數，優先呈現對微調模型 V3.x 增益最大的例句。',
                'Automatically prioritizes unverified sentences with polysemous particles, legacy non-canonical tags, glued affixes, or uncertain tokens for maximum V3.x fine-tuning gain.',
              )}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {t('人工審定進度', 'Human-Verified Progress')}
              </div>
              <div className="font-mono text-[13px] font-semibold" style={{ color: '#6ee7b7' }}>
                {st.data?.verifiedCount ?? '—'} / {st.data?.nextMilestone ?? 250}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="ghost-btn p-1.5 cursor-pointer"
              title={t('重新排序佇列', 'Refresh queue')}
            >
              <RefreshCw className={`w-4 h-4 ${st.loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: '#34d399' }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
          <div className="apple-segmented inline-flex items-center">
            {([
              ['imported', t(`文獻摘錄 (${st.data?.importedCount ?? '…'})`, `Imported (${st.data?.importedCount ?? '…'})`)],
              ['draft', t(`詞典草稿 (${st.data?.draftCount ?? '…'})`, `Draft (${st.data?.draftCount ?? '…'})`)],
              ['all', t('全部待審', 'All Pending')],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-active={st.scope === val}
                onClick={() => patch({ scope: val })}
                className="apple-segmented-item px-2.5 py-1 font-medium cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={st.focus}
            onChange={(e) => patch({ focus: e.target.value as QueueFocus })}
            className="rounded-lg px-2.5 py-1 text-[11.5px] outline-none"
            style={{
              backgroundColor: 'rgba(255,255,255,0.05)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <option value="all">{t('全部高價值類型', 'All High-Value Types')}</option>
            <option value="ambiguous_particles">{t('高歧義虛詞（𗗙 / 𘂆 / 𗫂 / DIR）', 'Ambiguous Function Words')}</option>
            <option value="non_yueji_tags">{t('待統一舊標籤（PFV / ANTIERG / P1）', 'Legacy Non-Canonical Tags')}</option>
            <option value="glued_affixes">{t('黏連詞綴（= / - 待切分）', 'Glued Affixes / Clitics')}</option>
            <option value="uncertain">{t('殘缺／存疑標記（? / △）', 'Uncertain / Missing Tokens')}</option>
          </select>

          <select
            value={st.source}
            onChange={(e) => patch({ source: e.target.value })}
            className="rounded-lg px-2.5 py-1 text-[11.5px] outline-none max-w-[240px]"
            style={{
              backgroundColor: 'rgba(255,255,255,0.05)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <option value="all">{t('全部來源文獻', 'All Sources')}</option>
            {sources.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} ({s.count})
              </option>
            ))}
          </select>

          <span className="ml-auto font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t(
              `候選 ${st.data?.totalCandidates ?? 0} 條 · 顯示前 ${st.data?.items.length ?? 0} 條`,
              `${st.data?.totalCandidates ?? 0} candidates · top ${st.data?.items.length ?? 0}`,
            )}
          </span>
        </div>
      </div>

      {st.errorMsg && (
        <div
          className="rounded-lg px-3 py-2 text-[12px]"
          style={{ backgroundColor: 'rgba(248, 113, 113, 0.12)', color: '#fca5a5' }}
        >
          {st.errorMsg}
        </div>
      )}

      {st.loading && !st.data ? (
        <div
          className="flex items-center justify-center py-12 gap-2 text-[13px]"
          style={{ color: 'var(--text-muted)' }}
        >
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t('正在計算西夏語語料訓練價值排序…', 'Scoring high-value Tangut training candidates…')}</span>
        </div>
      ) : !st.data || st.data.items.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center text-[13px]"
          style={{
            backgroundColor: 'rgba(255,255,255,0.025)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          {t('目前篩選條件下已無待審條目！', 'No pending candidates under the current filters!')}
        </div>
      ) : (
        <div className="space-y-3">
          {st.data.items.map((item) => (
            <ActiveReviewQueueItemCard
              key={item.entry.key}
              item={item}
              isBusy={st.busyKey === item.entry.key}
              editing={st.editing}
              onQuickVerify={(it, useNorm) => void handleQuickVerify(it, useNorm)}
              onStartEdit={(draft) => patch({ editing: draft })}
              onChangeEdit={(draft) => patch({ editing: draft })}
              onSaveEdit={() => void handleSaveEditVerify()}
              onCancelEdit={() => patch({ editing: null })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
