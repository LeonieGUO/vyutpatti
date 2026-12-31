import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, Pencil, Save, Sparkles } from 'lucide-react';
import { classifyExampleProvenance } from '../../../../shared/provenanceAndCitation';
import { updateGlossCorpusEntryApi } from '../../api';
import type { TangutDictEntryExample, TangutDictSense } from '../../types';
import { classifyTangutCorpusTier } from '../../utils/tangutCorpusTier';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { TangutCorpusTierBadge } from '../TangutCorpusTierBadge';
import { TangutSpeakButton } from '../TangutSpeakButton';

export interface DictExampleItemProps {
  ex: TangutDictEntryExample;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSendToGloss: (tangutText: string) => void;
}

export function DictExampleItem({ ex, verifyingKey, onVerify, onSendToGloss }: DictExampleItemProps) {
  const [edit, setEdit] = useState<{
    active: boolean;
    draft: string;
    saving: boolean;
    error: string | null;
  }>({ active: false, draft: '', saving: false, error: null });
  const [localOverride, setLocalOverride] = useState<{
    markdown: string | null;
    status: TangutDictEntryExample['glossedStatus'] | null;
  }>({ markdown: null, status: null });

  const { active: isEditing, draft: editDraft, saving: savingEdit, error: editError } = edit;

  useEffect(() => {
    setLocalOverride({ markdown: null, status: null });
    setEdit((prev) => (prev.active || prev.error ? { ...prev, active: false, error: null } : prev));
  }, [ex.glossedKey, ex.glossedMarkdown, ex.glossedStatus]);

  const effectiveMarkdown = localOverride.markdown ?? ex.glossedMarkdown;
  const effectiveStatus = localOverride.status ?? ex.glossedStatus;

  const startEditing = () => {
    setEdit({ active: true, draft: effectiveMarkdown || '', saving: false, error: null });
  };

  const handleSaveInlineEdit = async () => {
    if (!ex.glossedKey || !editDraft.trim()) return;
    setEdit((prev) => ({ ...prev, saving: true, error: null }));
    try {
      const res = await updateGlossCorpusEntryApi(ex.glossedKey, {
        markdown: editDraft.trim(),
        status: 'verified',
      });
      setLocalOverride({ markdown: res.entry?.markdown || editDraft.trim(), status: 'verified' });
      setEdit((prev) => ({ ...prev, active: false, saving: false }));
    } catch (err) {
      setEdit((prev) => ({
        ...prev,
        saving: false,
        error: err instanceof Error ? err.message : '儲存失敗',
      }));
    }
  };

  const provenance = effectiveMarkdown
    ? classifyExampleProvenance({
        status: effectiveStatus,
        model: effectiveStatus === 'draft' || !effectiveStatus ? 'V4 MLX' : undefined,
        hasScholarCitation: Boolean(ex.citation),
        isMachineGenerated: !effectiveStatus || effectiveStatus === 'draft',
      })
    : null;

  const statusBadge = provenance
    ? provenance.tier === 'verified'
      ? {
          label: provenance.labelZh,
          tooltip: provenance.tooltipZh,
          bg: 'var(--status-verified-bg)',
          color: 'var(--status-verified-fg)',
        }
      : provenance.tier === 'scholar-cited'
        ? {
            label: provenance.labelZh,
            tooltip: provenance.tooltipZh,
            bg: 'var(--status-info-bg)',
            color: 'var(--status-info-fg)',
          }
        : {
            label: provenance.labelZh,
            tooltip: provenance.tooltipZh,
            bg: 'var(--status-warn-bg)',
            color: 'var(--status-warn-fg)',
          }
    : null;

  return (
    <div
      className="rounded-lg p-3 space-y-1.5"
      style={{
        backgroundColor: 'var(--bg-inset)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {effectiveMarkdown ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {statusBadge && (
                <span
                  className="px-1.5 py-0.5 rounded font-medium"
                  style={{ backgroundColor: statusBadge.bg, color: statusBadge.color }}
                  title={statusBadge.tooltip}
                >
                  {statusBadge.label}
                </span>
              )}
              {ex.citation && (
                <>
                  <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                    {ex.citation}
                  </span>
                  <TangutCorpusTierBadge
                    tier={classifyTangutCorpusTier({ citation: ex.citation })}
                    compact
                  />
                </>
              )}
            </div>
            <div className="flex items-center gap-1">
              <TangutSpeakButton text={ex.et} compact label="朗讀" />
              {ex.glossedKey && (
                <button
                  type="button"
                  onClick={() => (isEditing ? setEdit((p) => ({ ...p, active: false })) : startEditing())}
                  className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                  style={{ color: isEditing ? 'var(--text-primary)' : '#93c5fd' }}
                  title="直接在詞典卡片上修改萊比錫標註並自動儲存至語料庫"
                >
                  <Pencil className="w-3 h-3" />
                  <span>{isEditing ? '取消' : '編輯'}</span>
                </button>
              )}
              {ex.glossedKey && effectiveStatus === 'draft' && !isEditing && (
                <button
                  type="button"
                  disabled={verifyingKey === ex.glossedKey}
                  onClick={() => onVerify(ex.glossedKey!)}
                  className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                  style={{ color: '#6ee7b7' }}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>審定</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSendToGloss(ex.et)}
                className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3 h-3" />
                <span>重標</span>
              </button>
            </div>
          </div>
          {isEditing ? (
            <div className="space-y-2 pt-1">
              <textarea
                value={editDraft}
                onChange={(ev) => setEdit((p) => ({ ...p, draft: ev.target.value }))}
                rows={8}
                spellCheck={false}
                className="w-full rounded-lg p-2.5 text-[12px] font-mono leading-relaxed script-safe focus:outline-none"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.42)',
                  border: '1px solid rgba(231, 201, 138, 0.36)',
                  color: 'var(--text-primary)',
                }}
              />
              {editError && (
                <div className="text-[11px]" style={{ color: '#fca5a5' }}>
                  {editError}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  儲存後將立即寫入語料庫並標記為「已審定 Verified」。
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEdit((p) => ({ ...p, active: false }))}
                    className="ghost-btn px-2.5 py-1 text-[11px] cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleSaveInlineEdit()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition hover:opacity-90"
                    style={{
                      backgroundColor: 'rgba(52, 211, 153, 0.18)',
                      border: '1px solid rgba(52, 211, 153, 0.42)',
                      color: '#6ee7b7',
                    }}
                  >
                    {savingEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                    <span>儲存並審定</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <MarkdownRenderer content={effectiveMarkdown} />
          )}
          {ex.ez && (
            <div
              className="text-[11.5px] leading-relaxed pt-1 border-t script-safe"
              style={{ borderColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
            >
              <span className="text-[10.5px] mr-1.5" style={{ color: 'var(--text-muted)' }}>
                韓氏釋文：
              </span>
              {ex.ez}
            </div>
          )}
        </>
      ) : (
        <>
          {ex.citation && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                {ex.citation}
              </span>
              <TangutCorpusTierBadge
                tier={classifyTangutCorpusTier({ citation: ex.citation })}
                compact
              />
            </div>
          )}
          <div className="flex items-start justify-between gap-2">
            <div
              className="text-[16px] leading-relaxed script-safe"
              style={{
                fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                color: 'var(--text-primary)',
              }}
            >
              {ex.et}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <TangutSpeakButton text={ex.et} compact label="朗讀" />
              <button
                type="button"
                onClick={() => onSendToGloss(ex.et)}
                className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] shrink-0 cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3 h-3" />
                <span>標註</span>
              </button>
            </div>
          </div>
          {ex.ez && (
            <div className="text-[12px] leading-relaxed script-safe" style={{ color: 'var(--text-secondary)' }}>
              {ex.ez}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export interface SenseBlockProps {
  sense: TangutDictSense;
  defaultVisibleExamples: number;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSendToGloss: (tangutText: string) => void;
  anchorId?: string;
}

export function SenseBlock({
  sense,
  defaultVisibleExamples,
  verifyingKey,
  onVerify,
  onSendToGloss,
  anchorId,
}: SenseBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const examples = sense.examples || [];
  const visible = expanded ? examples : examples.slice(0, defaultVisibleExamples);
  const hiddenCount = examples.length - visible.length;

  return (
    <div id={anchorId} className="space-y-2 scroll-mt-6">
      {(sense.num || sense.text) && (
        <div className="text-[13px] leading-relaxed script-safe" style={{ color: 'var(--text-primary)' }}>
          {sense.num && (
            <span className="font-semibold mr-1" style={{ color: 'var(--accent)' }}>
              {sense.num}
            </span>
          )}
          <span>{sense.text}</span>
        </div>
      )}
      {visible.length > 0 && (
        <div className="space-y-2 pl-2 border-l" style={{ borderColor: 'rgba(231, 201, 138, 0.18)' }}>
          {visible.map((ex, idx) => (
            <DictExampleItem
              key={`${ex.et.slice(0, 16)}-${idx}`}
              ex={ex}
              verifyingKey={verifyingKey}
              onVerify={onVerify}
              onSendToGloss={onSendToGloss}
            />
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>展開其餘 {hiddenCount} 條例句（共 {examples.length} 條）</span>
            </button>
          )}
          {expanded && examples.length > defaultVisibleExamples && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>收合部分例句</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
