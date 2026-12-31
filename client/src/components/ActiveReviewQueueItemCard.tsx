import { CheckCircle2, Pencil, Sparkles, Wand2, X } from 'lucide-react';
import { useI18n } from '../i18n';
import type { ActiveReviewQueueItem } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface ActiveReviewEditDraft {
  key: string;
  markdown: string;
  reviewerNote: string;
}

interface ActiveReviewQueueItemCardProps {
  item: ActiveReviewQueueItem;
  isBusy: boolean;
  editing: ActiveReviewEditDraft | null;
  onQuickVerify: (item: ActiveReviewQueueItem, useYueJiNorm: boolean) => void;
  onStartEdit: (draft: ActiveReviewEditDraft) => void;
  onChangeEdit: (draft: ActiveReviewEditDraft) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
}

export function ActiveReviewQueueItemCard({
  item,
  isBusy,
  editing,
  onQuickVerify,
  onStartEdit,
  onChangeEdit,
  onSaveEdit,
  onCancelEdit,
}: ActiveReviewQueueItemCardProps) {
  const { t } = useI18n();
  const isEditingThis = editing?.key === item.entry.key;

  return (
    <div
      className="rounded-xl p-4 space-y-3"
      style={{
        backgroundColor: 'rgba(255,255,255,0.024)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold"
            style={{ backgroundColor: 'rgba(251, 191, 36, 0.14)', color: '#fcd34d' }}
          >
            價值分 {item.priorityScore}
          </span>
          <span
            className="px-2 py-0.5 rounded-md text-[11px]"
            style={{ backgroundColor: 'rgba(56, 189, 248, 0.12)', color: '#7dd3fc' }}
          >
            {item.entry.sourceDoc || '未標註來源'}
          </span>
          {item.reasons.map((r, i) => (
            <span
              key={i}
              className="px-2 py-0.5 rounded-md text-[11px]"
              style={{ backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--text-secondary)' }}
            >
              {r}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {item.changedByYuejiNorm && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onQuickVerify(item, true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition hover:opacity-90 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.18)', color: '#6ee7b7' }}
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
            onClick={() => onQuickVerify(item, false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition hover:bg-white/10 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#34d399' }} />
            <span>{t('原樣審定', 'Verify As-Is')}</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onStartEdit({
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
              style={{ backgroundColor: 'rgba(167, 139, 250, 0.12)', color: '#d8b4fe' }}
            >
              {p}
            </span>
          ))}
        </div>
      )}

      {isEditingThis && editing ? (
        <div className="space-y-2.5 pt-1">
          <textarea
            value={editing.markdown}
            onChange={(e) => onChangeEdit({ ...editing, markdown: e.target.value })}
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
              onChange={(e) => onChangeEdit({ ...editing, reviewerNote: e.target.value })}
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
              onClick={onSaveEdit}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.2)', color: '#6ee7b7' }}
            >
              {t('儲存並標記為人工審定', 'Save & Verify')}
            </button>
            <button
              type="button"
              onClick={onCancelEdit}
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
                {t(
                  '統一標準自動預正規化建議（點擊上方「套用統一標準並審定」即一鍵寫入人工審定語料庫）：',
                  'Canonical Auto-Normalization Preview:',
                )}
              </div>
              <MarkdownRenderer content={item.yuejiNormalizedMarkdown} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
