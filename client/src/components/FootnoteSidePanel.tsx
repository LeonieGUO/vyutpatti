import { useEffect, useMemo, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  BookOpen,
  Check,
  CornerUpLeft,
  Edit3,
  Link2,
  Quote,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { FootnoteEntry } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface FootnoteSidePanelProps {
  footnotes: FootnoteEntry[];
  activeNoteId: string | null;
  syncedNoteIds: string[];
  currentVisiblePageRange?: string;
  onSelectNote: (noteId: string) => void;
  onJumpToBodyParagraph: (paragraphId: string, noteId: string) => void;
  onSaveFootnoteEdit: (paragraphId: string, source: string, translation: string) => Promise<void>;
  onAskGeminiOnFootnote: (paragraphId: string) => void;
  onSwitchToGemini: () => void;
  onClose: () => void;
  widthPx?: number;
}

function stripLeadingNoteMarker(text: string): string {
  return text
    .replace(/^\[\^[^\]]+\]:\s*/, '')
    .replace(/^(?:\[\d+\]|\d+[.)：:]|\^\d+)\s+/, '')
    .trim();
}

function formatPageLabel(raw?: string): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (!t) return null;
  if (/^(?:原文\s*)?(?:約)?第\s*\d+/.test(t)) return t.startsWith('原文') ? t : `原文 ${t}`;
  const rangeM = t.match(/^(?:pp?\.?\s*)?(\d+)\s*[-–—]\s*(\d+)$/i);
  if (rangeM) {
    return rangeM[1] === rangeM[2]
      ? `原文 第 ${rangeM[1]} 頁`
      : `原文 第 ${rangeM[1]}–${rangeM[2]} 頁`;
  }
  const singleM = t.match(/^(?:pp?\.?\s*)?(\d+)$/i);
  if (singleM) return `原文 第 ${singleM[1]} 頁`;
  return `原文 ${t}`;
}

export function FootnoteSidePanel({
  footnotes,
  activeNoteId,
  syncedNoteIds,
  currentVisiblePageRange,
  onSelectNote,
  onJumpToBodyParagraph,
  onSaveFootnoteEdit,
  onAskGeminiOnFootnote,
  onSwitchToGemini,
  onClose,
  widthPx,
}: FootnoteSidePanelProps) {
  const { t } = useI18n();
  const [st, setters] = useFieldState({
    typeFilter: 'all' as 'all' | 'footnote' | 'endnote', autoSync: true, searchQuery: '',
    editingParaId: null as string | null, editBilingual: false, draftSource: '', draftTranslation: '', saving: false,
  });
  const { typeFilter, autoSync, searchQuery, editingParaId, editBilingual, draftSource, draftTranslation, saving } = st;
  const { setTypeFilter, setAutoSync, setSearchQuery, setEditingParaId, setEditBilingual, setDraftSource, setDraftTranslation, setSaving } = setters;

  const listRef = useRef<HTMLDivElement | null>(null);
  const syncedSet = useMemo(() => new Set(syncedNoteIds), [syncedNoteIds]);

  const footnoteCount = useMemo(
    () => footnotes.filter((f) => f.noteType === 'footnote').length,
    [footnotes],
  );
  const endnoteCount = useMemo(
    () => footnotes.filter((f) => f.noteType === 'endnote').length,
    [footnotes],
  );

  const visibleFootnotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return footnotes.filter((f) => {
      if (typeFilter !== 'all' && f.noteType !== typeFilter) return false;
      if (!q) return true;
      return (
        f.noteId.toLowerCase().includes(q) ||
        f.source.toLowerCase().includes(q) ||
        f.translation.toLowerCase().includes(q) ||
        (f.pageRange || '').toLowerCase().includes(q)
      );
    });
  }, [footnotes, typeFilter, searchQuery]);

  // Scroll to explicitly clicked footnote
  useEffect(() => {
    if (!activeNoteId) return;
    const el = document.getElementById(`fn-card-${encodeURIComponent(activeNoteId)}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeNoteId]);

  // Auto-sync scroll when user scrolls body paragraphs (if autoSync is ON and not searching)
  useEffect(() => {
    if (!autoSync || searchQuery.trim() || editingParaId) return;
    const targetId = syncedNoteIds[0];
    if (!targetId) {
      // Fallback: match by current visible pageRange
      if (currentVisiblePageRange) {
        const pageMatch = footnotes.find((f) => f.pageRange === currentVisiblePageRange);
        if (pageMatch) {
          const el = document.getElementById(`fn-card-${encodeURIComponent(pageMatch.noteId)}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
      return;
    }
    const el = document.getElementById(`fn-card-${encodeURIComponent(targetId)}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [autoSync, syncedNoteIds, currentVisiblePageRange, footnotes, searchQuery, editingParaId]);

  const startEdit = (entry: FootnoteEntry) => {
    const initiallyBilingual = Boolean(
      entry.translation?.trim() &&
        entry.source?.replace(/\s+/g, '') !== entry.translation.replace(/\s+/g, ''),
    );
    setEditBilingual(initiallyBilingual);
    setEditingParaId(entry.paragraphId);
    setDraftSource(entry.source);
    setDraftTranslation(entry.translation);
  };

  const handleSave = async (entry: FootnoteEntry) => {
    setSaving(true);
    try {
      const nextSource = draftSource.trim();
      const nextTranslation = editBilingual ? draftTranslation.trim() : nextSource;
      await onSaveFootnoteEdit(entry.paragraphId, nextSource, nextTranslation);
      setEditingParaId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside
      className="glass-panel flex flex-col h-full border-l shrink-0"
      style={{
        width: widthPx ? `${widthPx}px` : '340px',
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Header */}
      <div className="p-3.5 border-b space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Quote className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span
              className="text-xs font-bold tracking-wide truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {t('頁下注與尾注同步欄', 'Synchronized Footnotes & Endnotes')}
            </span>
            <span
              className="px-1.5 py-0.5 rounded-full text-[10px] font-mono shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {footnotes.length}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onSwitchToGemini}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10.5px] font-medium border cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
              title="切換至右側 Gemini 助教"
            >
              <Sparkles className="w-3 h-3" />
              <span>助教</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:opacity-80 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              title="收合腳註側欄"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Type Filter + Auto-Sync Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: `全部 (${footnotes.length})` },
                { id: 'footnote', label: `頁下注 (${footnoteCount})` },
                { id: 'endnote', label: `尾注 (${endnoteCount})` },
              ] as const
            ).map((opt) => {
              const active = typeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTypeFilter(opt.id)}
                  className="px-2 py-0.5 rounded-full border font-medium transition cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    borderColor: active ? 'rgba(231, 201, 138, 0.45)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAutoSync((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border cursor-pointer transition"
            style={{
              backgroundColor: autoSync ? 'rgba(52, 211, 153, 0.12)' : 'transparent',
              borderColor: autoSync ? 'rgba(52, 211, 153, 0.35)' : 'var(--border-subtle)',
              color: autoSync ? 'var(--emerald)' : 'var(--text-muted)',
            }}
            title="捲動正文時自動同步高亮並定位至目前段落引用的腳註"
          >
            <Link2 className="w-2.5 h-2.5" />
            <span>{autoSync ? '隨文同步' : '已暫停同步'}</span>
          </button>
        </div>

        {/* Search box */}
        {footnotes.length > 0 && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋腳註編號、原文或譯文…"
              className="w-full bg-transparent text-[11px] focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Synchronized Notes List */}
      <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {visibleFootnotes.length === 0 ? (
          <div
            className="rounded-2xl border p-5 text-center space-y-2 mt-3"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Quote className="w-6 h-6 mx-auto opacity-50" style={{ color: 'var(--accent)' }} />
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {footnotes.length === 0 ? '本篇尚未檢出頁下注或尾注' : '沒有符合篩選條件的註釋'}
            </div>
            <p className="text-[11px] leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
              {footnotes.length === 0
                ? '匯入含有頁下注／尾注的 PDF、Word（.docx）或 Markdown（[^1]: ...）論文時，所有註釋原文與繁體中文翻譯會自動歸納至此，並與正文編號雙向同步。'
                : '請清除搜尋關鍵字或切換回「全部」查看所有註釋。'}
            </p>
          </div>
        ) : (
          visibleFootnotes.map((entry) => {
            const isClickedActive = activeNoteId === entry.noteId;
            const isSynced = syncedSet.has(entry.noteId);
            const isEndnote = entry.noteType === 'endnote';
            const displayBadge = isEndnote
              ? `尾注 ${entry.noteId.replace(/^e/i, '')}`
              : `註 ${entry.noteId}`;
            const pageLabel = formatPageLabel(entry.pageRange);
            const cleanSource = stripLeadingNoteMarker(entry.source);
            const cleanTranslation = stripLeadingNoteMarker(entry.translation);
            const isEditing = editingParaId === entry.paragraphId;

            return (
              <div
                key={entry.paragraphId}
                id={`fn-card-${encodeURIComponent(entry.noteId)}`}
                onClick={() => onSelectNote(entry.noteId)}
                className="group rounded-2xl border p-3 space-y-2 transition-all duration-150"
                style={{
                  backgroundColor: isClickedActive
                    ? 'var(--bg-elevated)'
                    : isSynced
                      ? 'var(--bg-active)'
                      : 'var(--bg-subtle)',
                  borderColor: isClickedActive
                    ? 'var(--accent)'
                    : isSynced
                      ? 'rgba(231, 201, 138, 0.5)'
                      : 'var(--border-subtle)',
                  boxShadow: isClickedActive
                    ? '0 0 0 1px var(--accent), 0 8px 24px -8px rgba(231, 201, 138, 0.25)'
                    : undefined,
                }}
              >
                {/* Note Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold shrink-0"
                      style={{
                        backgroundColor:
                          isClickedActive || isSynced ? 'var(--accent)' : 'var(--accent-soft)',
                        color: isClickedActive || isSynced ? '#09090b' : 'var(--accent)',
                      }}
                    >
                      {displayBadge}
                    </span>

                    {isSynced && (
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                        style={{
                          backgroundColor: 'rgba(52, 211, 153, 0.14)',
                          color: 'var(--emerald)',
                        }}
                      >
                        本段引用
                      </span>
                    )}

                    {pageLabel && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px]"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <BookOpen className="w-2.5 h-2.5" style={{ color: 'var(--accent)' }} />
                        <span>{pageLabel}</span>
                      </span>
                    )}
                  </div>

                  {/* Jump Back to Body + Edit + Ask Gemini */}
                  <div className="flex items-center gap-1 shrink-0">
                    {entry.referencedByParaIds.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onJumpToBodyParagraph(entry.referencedByParaIds[0], entry.noteId);
                        }}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono border cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--accent)',
                        }}
                        title={`跳回正文引用處（§${entry.referencedByParaIndices[0] + 1}）`}
                      >
                        <CornerUpLeft className="w-2.5 h-2.5" />
                        <span>§{entry.referencedByParaIndices[0] + 1}</span>
                      </button>
                    )}

                    {!isEditing && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEdit(entry);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:opacity-80 cursor-pointer transition-opacity"
                          style={{ color: 'var(--text-muted)' }}
                          title="編輯此條註釋與翻譯"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAskGeminiOnFootnote(entry.paragraphId);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:opacity-80 cursor-pointer transition-opacity"
                          style={{ color: 'var(--accent)' }}
                          title="針對此條註釋詢問 Gemini 助教"
                        >
                          <Sparkles className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Body or Inline Editor */}
                {isEditing ? (
                  <div className="space-y-2 pt-1" onClick={(e) => e.stopPropagation()}>
                    <textarea
                      rows={editBilingual ? 3 : 4}
                      value={draftSource}
                      onChange={(e) => setDraftSource(e.target.value)}
                      placeholder={editBilingual ? '註釋原文' : '註釋正文（單語）'}
                      className="w-full rounded-xl border p-2 text-xs leading-relaxed focus:outline-none script-safe"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    {editBilingual ? (
                      <textarea
                        rows={3}
                        value={draftTranslation}
                        onChange={(e) => setDraftTranslation(e.target.value)}
                        placeholder="註釋繁體中文翻譯"
                        className="w-full rounded-xl border p-2 text-xs leading-relaxed focus:outline-none script-safe"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    ) : null}
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (editBilingual) {
                            setDraftTranslation(draftSource);
                            setEditBilingual(false);
                          } else {
                            setDraftTranslation('');
                            setEditBilingual(true);
                          }
                        }}
                        className="text-[10.5px] hover:underline cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {editBilingual ? '合併為單語' : '＋ 新增譯文'}
                      </button>
                      <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingParaId(null)}
                        className="px-2.5 py-1 rounded-full border text-[11px] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        <Check className="w-3 h-3" />
                        <span>{saving ? '儲存中…' : '儲存'}</span>
                      </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Original Footnote Content */}
                    {cleanSource && (
                      <div
                        className="text-[12.5px] leading-relaxed script-safe"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <MarkdownRenderer content={cleanSource} />
                      </div>
                    )}

                    {/* Translated Footnote Content */}
                    {cleanTranslation ? (
                      <div
                        className="rounded-xl px-2.5 py-2 border-l-2 text-[12px] leading-relaxed script-safe"
                        style={{
                          backgroundColor: 'var(--bg-translation)',
                          borderLeftColor: 'var(--accent)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <MarkdownRenderer content={cleanTranslation} />
                      </div>
                    ) : (
                      <div className="text-[11px] italic" style={{ color: 'var(--text-muted)' }}>
                        （尚無翻譯，可點擊編輯補充或問 Gemini）
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
