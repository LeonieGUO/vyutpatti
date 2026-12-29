import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { fetchActiveReviewQueue, updateGlossCorpusEntryApi } from '../api';
import { useI18n } from '../i18n';
import type { ActiveReviewQueueItem, ActiveReviewQueueResponse } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ActiveReviewQueuePanelProps {
  sources: Array<{ name: string; count: number }>;
  onVerifiedChange?: () => void;
}

export function ActiveReviewQueuePanel({
  sources,
  onVerifiedChange,
}: ActiveReviewQueuePanelProps) {
  const { t } = useI18n();
  const [scope, setScope] = useState<'imported' | 'draft' | 'all'>('imported');
  const [focus, setFocus] = useState<
    'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain'
  >('all');
  const [source, setSource] = useState('all');
  const [data, setData] = useState<ActiveReviewQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    key: string;
    markdown: string;
    reviewerNote: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchActiveReviewQueue({ scope, focus, source, limit: 25 });
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '無法載入審校佇列。');
    } finally {
      setLoading(false);
    }
  }, [scope, focus, source]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleQuickVerify = async (item: ActiveReviewQueueItem, useYueJiNorm: boolean) => {
    setBusyKey(item.entry.key);
    setErrorMsg('');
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
      setErrorMsg(err instanceof Error ? err.message : '審定寫入失敗。');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEditVerify = async () => {
    if (!editing) return;
    setBusyKey(editing.key);
    setErrorMsg('');
    try {
      await updateGlossCorpusEntryApi(editing.key, {
        status: 'verified',
        markdown: editing.markdown,
        reviewerNote: editing.reviewerNote || '依統一萊比錫標準手動校訂並審定',
      });
      setEditing(null);
      await loadQueue();
      onVerifiedChange?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '儲存校訂失敗。');
    } finally {
      setBusyKey(null);
    }
  };

  const progressPct = data
    ? Math.min(100, Math.round((data.verifiedCount / Math.max(1, data.nextMilestone)) * 100))
    : 0;

  return (
    <div className="space-y-4">
      {/* Gold Progress & Unified Leipzig Training Standard Banner */}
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
                {data?.verifiedCount ?? '—'} / {data?.nextMilestone ?? 250}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="ghost-btn p-1.5 cursor-pointer"
              title={t('重新排序佇列', 'Refresh queue')}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: '#34d399' }}
          />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
          <div className="apple-segmented inline-flex items-center">
            {([
              ['imported', t(`文獻摘錄 (${data?.importedCount ?? '…'})`, `Imported (${data?.importedCount ?? '…'})`)],
              ['draft', t(`詞典草稿 (${data?.draftCount ?? '…'})`, `Draft (${data?.draftCount ?? '…'})`)],
              ['all', t('全部待審', 'All Pending')],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-active={scope === val}
                onClick={() => setScope(val)}
                className="apple-segmented-item px-2.5 py-1 font-medium cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={focus}
            onChange={(e) => setFocus(e.target.value as typeof focus)}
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
            value={source}
            onChange={(e) => setSource(e.target.value)}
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
            {t(`候選 ${data?.totalCandidates ?? 0} 條 · 顯示前 ${data?.items.length ?? 0} 條`, `${data?.totalCandidates ?? 0} candidates · top ${data?.items.length ?? 0}`)}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div
          className="rounded-lg px-3 py-2 text-[12px]"
          style={{ backgroundColor: 'rgba(248, 113, 113, 0.12)', color: '#fca5a5' }}
        >
          {errorMsg}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-12 gap-2 text-[13px]" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t('正在計算西夏語語料訓練價值排序…', 'Scoring high-value Tangut training candidates…')}</span>
        </div>
      ) : !data || data.items.length === 0 ? (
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
          {data.items.map((item) => {
            const isBusy = busyKey === item.entry.key;
            const isEditingThis = editing?.key === item.entry.key;
            return (
              <div
                key={item.entry.key}
                className="rounded-xl p-4 space-y-3"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.024)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {/* Top metadata & priority reasons */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'rgba(251, 191, 36, 0.14)',
                        color: '#fcd34d',
                      }}
                    >
                      價值分 {item.priorityScore}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-md text-[11px]"
                      style={{
                        backgroundColor: 'rgba(56, 189, 248, 0.12)',
                        color: '#7dd3fc',
                      }}
                    >
                      {item.entry.sourceDoc || '未標註來源'}
                    </span>
                    {item.reasons.map((r, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-md text-[11px]"
                        style={{
                          backgroundColor: 'rgba(255,255,255,0.05)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {r}
                      </span>
                    ))}
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.changedByYuejiNorm && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickVerify(item, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition hover:opacity-90 cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: 'rgba(52, 211, 153, 0.18)',
                          color: '#6ee7b7',
                        }}
                        title={t(
                          '自動將舊標籤轉為統一標準並標記為人工審定的語料',
                          'Apply canonical tag normalization and mark Verified',
                        )}
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>{t('套用統一標準並審定', 'Normalize & Verify')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleQuickVerify(item, false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition hover:bg-white/10 cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.06)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#34d399' }} />
                      <span>{t('原樣審定', 'Verify As-Is')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        setEditing({
                          key: item.entry.key,
                          markdown: item.changedByYuejiNorm
                            ? item.yuejiNormalizedMarkdown
                            : item.entry.markdown,
                          reviewerNote: item.entry.reviewerNote || '',
                        })
                      }
                      className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11.5px] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{t('細修後審定', 'Edit')}</span>
                    </button>
                  </div>
                </div>

                {/* Ambiguous particle badges */}
                {item.ambiguousParticles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span style={{ color: 'var(--text-muted)' }}>
                      <Sparkles className="w-3 h-3 inline mr-1" />
                      {t('關鍵虛詞焦點：', 'Key particles:')}
                    </span>
                    {item.ambiguousParticles.map((p) => (
                      <span
                        key={p}
                        className="px-1.5 py-0.5 rounded font-mono script-safe"
                        style={{
                          backgroundColor: 'rgba(167, 139, 250, 0.12)',
                          color: '#d8b4fe',
                        }}
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                )}

                {/* Gloss preview or inline editor */}
                {isEditingThis ? (
                  <div className="space-y-2.5 pt-1">
                    <textarea
                      value={editing.markdown}
                      onChange={(e) => setEditing({ ...editing, markdown: e.target.value })}
                      rows={8}
                      className="w-full rounded-lg p-3 font-mono text-[12px] outline-none script-safe"
                      style={{
                        backgroundColor: 'rgba(0,0,0,0.35)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editing.reviewerNote}
                        onChange={(e) => setEditing({ ...editing, reviewerNote: e.target.value })}
                        placeholder={t('審校按語（選填，如：確認 𗗙 作 -OBJ）', 'Reviewer note (optional)')}
                        className="flex-1 min-w-[200px] rounded-lg px-3 py-1.5 text-[12px] outline-none"
                        style={{
                          backgroundColor: 'rgba(255,255,255,0.04)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveEditVerify()}
                        className="px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer"
                        style={{ backgroundColor: 'rgba(52, 211, 153, 0.2)', color: '#6ee7b7' }}
                      >
                        {t('儲存並標記為人工審定', 'Save & Verify')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="ghost-btn px-2.5 py-1.5 text-[12px] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 inline mr-0.5" />
                        {t('取消', 'Cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <MarkdownRenderer content={item.entry.markdown} />
                    {item.changedByYuejiNorm && (
                      <div
                        className="rounded-lg p-3 space-y-1.5"
                        style={{
                          backgroundColor: 'rgba(52, 211, 153, 0.04)',
                          border: '1px dashed rgba(52, 211, 153, 0.28)',
                        }}
                      >
                        <div className="text-[11px] font-medium" style={{ color: '#6ee7b7' }}>
                          {t('統一標準自動預正規化建議（點擊上方「套用統一標準並審定」即一鍵寫入人工審定語料庫）：', 'Canonical Auto-Normalization Preview:')}
                        </div>
                        <MarkdownRenderer content={item.yuejiNormalizedMarkdown} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
