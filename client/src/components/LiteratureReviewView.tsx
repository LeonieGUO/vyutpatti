import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Folder,
  Globe,
  History,
  Loader2,
  Network,
  Sparkles,
  StickyNote,
  StopCircle,
  Trash2,
  X,
} from 'lucide-react';
import {
  createStandaloneNote,
  deleteLiteratureReviewApi,
  fetchLiteratureReviews,
  generateLiteratureReviewStream,
  getLiteratureReviewExportUrl,
  updateLiteratureReviewApi,
} from '../api';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import type {
  AppSettings,
  CitationItem,
  DocumentSummary,
  FolderRecord,
  LiteratureReviewRecord,
  ReviewDiscipline,
  ReviewOrganizationMode,
} from '../types';
import { resolveViewModelOptions } from '../utils/aiProviderModels';
import { MarkdownRenderer } from './MarkdownRenderer';

interface LiteratureReviewViewProps {
  documents: DocumentSummary[];
  folders: FolderRecord[];
  settings: AppSettings;
  syncRevision: number;
  onOpenDocument: (docId: string) => void;
  onOpenSettings: () => void;
  onNotesChanged: () => void;
}

const ORG_OPTIONS: Array<{ id: ReviewOrganizationMode; label: string; desc: string }> = [
  { id: 'both', label: '年代考釋史 ＋ 主題分類', desc: '先按年代串連考釋史，再依研究方向大主題橫向剖析' },
  { id: 'chronological', label: '純年代考釋史', desc: '嚴格由早到晚依時間軸展開學術演進與交鋒' },
  { id: 'thematic', label: '研究大主題為主', desc: '按翻譯、語文學、義理、音韻等大主題分組（組內按年代）' },
];

const DISCIPLINE_OPTIONS: Array<{ id: ReviewDiscipline; label: string }> = [
  { id: 'auto', label: '自動判斷學科與主題' },
  { id: 'buddhist_studies', label: '佛教研究（翻譯／語文學／義理／歷史）' },
  { id: 'linguistics', label: '語言學（音韻／形態／句法／語源／文字）' },
  { id: 'general', label: '人文與其他學科（自適應大主題）' },
];

const REVIEW_MODELS = [
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon（預設 · 深度譜系推理）' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon（極致深度綜合）' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen（快速省 Token）' },
];

export function LiteratureReviewView({
  documents,
  folders,
  settings,
  syncRevision,
  onOpenDocument,
  onOpenSettings,
  onNotesChanged,
}: LiteratureReviewViewProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() =>
    documents.map((d) => d.id),
  );
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [topic, setTopic] = useState('');
  const [organizationMode, setOrganizationMode] = useState<ReviewOrganizationMode>('both');
  const [discipline, setDiscipline] = useState<ReviewDiscipline>('auto');
  const [includeUserNotes, setIncludeUserNotes] = useState(true);
  const [useGoogleSearch, setUseGoogleSearch] = useState(false);
  const modelConfig = resolveViewModelOptions(
    settings,
    REVIEW_MODELS,
    settings.defaultModel || 'gemini-4-neon',
  );
  const modelOptionIdsKey = modelConfig.options.map((o) => o.id).join('|');
  const [model, setModel] = useState<string>(modelConfig.defaultModel);

  useEffect(() => {
    const validIds = new Set(modelOptionIdsKey.split('|'));
    setModel((prev) => (validIds.has(prev) ? prev : modelConfig.defaultModel));
  }, [modelConfig.providerId, modelConfig.defaultModel, modelOptionIdsKey]);

  const [reviews, setReviews] = useState<LiteratureReviewRecord[]>([]);
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);

  // Streaming generation state
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [streamContent, setStreamContent] = useState('');
  const [streamThought, setStreamThought] = useState('');
  const [streamCitations, setStreamCitations] = useState<CitationItem[]>([]);
  const [showThought, setShowThought] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  // Editing saved review state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedToNotes, setSavedToNotes] = useState(false);
  const [showSourceList, setShowSourceList] = useState(false);

  useEffect(() => {
    void fetchLiteratureReviews()
      .then((list) => {
        setReviews(list);
        setActiveReviewId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : list[0]?.id || null,
        );
      })
      .catch(() => {});
  }, [syncRevision]);

  // Keep selectedDocIds clean if documents are added/deleted
  useEffect(() => {
    setSelectedDocIds((prev) => {
      const validIds = new Set(documents.map((d) => d.id));
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length === 0 && documents.length > 0) {
        return documents.map((d) => d.id);
      }
      return kept;
    });
  }, [documents]);

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      if (folderFilter === 'all') return true;
      if (folderFilter === 'uncategorized') return !d.folderId;
      return d.folderId === folderFilter;
    });
  }, [documents, folderFilter]);

  const activeReview = useMemo(
    () => reviews.find((r) => r.id === activeReviewId) || null,
    [reviews, activeReviewId],
  );

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllFiltered = () => {
    const filteredIds = filteredDocs.map((d) => d.id);
    setSelectedDocIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const clearSelection = () => {
    setSelectedDocIds([]);
  };

  const handleGenerate = async () => {
    if (selectedDocIds.length === 0 || generating) return;
    setError('');
    setEditing(false);
    setGenerating(true);
    setStatusMsg(`正在準備 ${selectedDocIds.length} 篇文獻…`);
    setStreamContent('');
    setStreamThought('');
    setStreamCitations([]);
    setActiveReviewId(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await generateLiteratureReviewStream(
        {
          docIds: selectedDocIds,
          topic: topic.trim() || undefined,
          organizationMode,
          discipline,
          includeUserNotes,
          useGoogleSearch,
          model,
          thinkingLevel: settings.defaultThinkingLevel || 'medium',
        },
        (eventName, data) => {
          const payload = data as Record<string, unknown>;
          if (eventName === 'status' && typeof payload.message === 'string') {
            setStatusMsg(payload.message);
          } else if (eventName === 'delta' && typeof payload.text === 'string') {
            setStreamContent((prev) => prev + payload.text);
          } else if (eventName === 'thought' && typeof payload.text === 'string') {
            setStreamThought((prev) => prev + payload.text);
          } else if (eventName === 'citations' && Array.isArray(payload.citations)) {
            setStreamCitations(payload.citations as CitationItem[]);
          } else if (eventName === 'done' && payload.review) {
            const created = payload.review as LiteratureReviewRecord;
            const list = Array.isArray(payload.reviews)
              ? (payload.reviews as LiteratureReviewRecord[])
              : [created, ...reviews];
            setReviews(list);
            setActiveReviewId(created.id);
          } else if (eventName === 'error' && typeof payload.error === 'string') {
            setError(payload.error);
          }
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : '文獻綜述生成失敗。');
      }
    } finally {
      abortRef.current = null;
      setGenerating(false);
      setStatusMsg('');
    }
  };

  const handleStartEdit = () => {
    if (!activeReview) return;
    setEditTitle(activeReview.title);
    setEditContent(activeReview.content);
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!activeReview || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await updateLiteratureReviewApi(activeReview.id, {
        title: editTitle.trim() || activeReview.title,
        content: editContent,
      });
      setReviews(res.reviews);
      setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteReview = async (id: string) => {
    if (
      !(await confirm({
        title: t('刪除文獻綜述', 'Delete Literature Review'),
        message: t('確定要刪除此篇已保存的文獻綜述嗎？', 'Delete this saved literature review?'),
        confirmLabel: t('刪除', 'Delete'),
      }))
    ) {
      return;
    }
    const updated = await deleteLiteratureReviewApi(id);
    setReviews(updated);
    if (activeReviewId === id) {
      setActiveReviewId(updated[0]?.id || null);
      setEditing(false);
    }
  };

  const handleCopyMarkdown = async () => {
    const content = activeReview ? activeReview.content : streamContent;
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveToStandaloneNotes = async () => {
    if (!activeReview) return;
    await createStandaloneNote({
      title: activeReview.title,
      content: activeReview.content,
      tags: ['文獻綜述', '考釋史', activeReview.discipline === 'buddhist_studies' ? '佛教研究' : '學術譜系'],
    });
    onNotesChanged();
    setSavedToNotes(true);
    setTimeout(() => setSavedToNotes(false), 2200);
  };

  const displayedContent = generating ? streamContent : activeReview?.content || '';
  const displayedThought = generating ? streamThought : activeReview?.thoughtSummary || '';
  const displayedCitations = generating ? streamCitations : activeReview?.citations || [];

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-4">
      {/* Top Hero Banner */}
      <div
        className="glass-panel rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Network className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-bold m-0" style={{ color: 'var(--text-primary)' }}>
              {t('文獻綜述與考釋史工作室', 'Forschungsgeschichte & Literature Review Studio')}
            </h1>
          </div>
          <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
            {t(
              '自由勾選文章範圍，依年代鋪排考釋史與研究大主題分類，直指各家核心觀點、強調重點、批判對象、學術譜系、證據強度與學界共識。',
              'Select papers across your library to synthesize chronological Forschungsgeschichte, intellectual genealogies, thematic pillars, explicit critiques, evidential strength, and scholarly consensus.',
            )}
          </p>
        </div>
        {!settings.hasApiKey && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            {t('先設定 Gemini API Key', 'Set Gemini API Key')}
          </button>
        )}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5 items-start">
        {/* Left Config & Scope Column */}
        <div className="space-y-4">
          {/* Scope Selector */}
          <div
            className="glass-panel rounded-2xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                1. 選擇納入綜述的文章（已選{' '}
                <strong style={{ color: 'var(--accent)' }}>{selectedDocIds.length}</strong> /{' '}
                {documents.length} 篇）
              </span>
              <div className="flex items-center gap-1.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  全選
                </button>
                <span style={{ color: 'var(--border-strong)' }}>|</span>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="hover:underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  清空
                </button>
              </div>
            </div>

            {/* Folder Filter Pills */}
            <div className="flex flex-wrap gap-1 text-[10.5px]">
              <button
                type="button"
                onClick={() => setFolderFilter('all')}
                className="px-2 py-0.5 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: folderFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
                  borderColor:
                    folderFilter === 'all' ? 'rgba(231, 201, 138, 0.45)' : 'var(--border-subtle)',
                  color: folderFilter === 'all' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                全部
              </button>
              <button
                type="button"
                onClick={() => setFolderFilter('uncategorized')}
                className="px-2 py-0.5 rounded-full border cursor-pointer"
                style={{
                  backgroundColor:
                    folderFilter === 'uncategorized' ? 'var(--accent-soft)' : 'transparent',
                  borderColor:
                    folderFilter === 'uncategorized'
                      ? 'rgba(231, 201, 138, 0.45)'
                      : 'var(--border-subtle)',
                  color: folderFilter === 'uncategorized' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                未分類
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolderFilter(f.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border cursor-pointer max-w-[130px] truncate"
                  style={{
                    backgroundColor: folderFilter === f.id ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      folderFilter === f.id ? 'rgba(231, 201, 138, 0.45)' : 'var(--border-subtle)',
                    color: folderFilter === f.id ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <Folder className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>

            {/* Document Checkboxes */}
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              {filteredDocs.length === 0 ? (
                <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                  此資料夾尚無文獻。
                </div>
              ) : (
                filteredDocs.map((doc) => {
                  const checked = selectedDocIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className="flex items-start gap-2 p-2 rounded-xl border cursor-pointer transition hover:opacity-95"
                      style={{
                        backgroundColor: checked ? 'var(--bg-active)' : 'var(--bg-subtle)',
                        borderColor: checked
                          ? 'rgba(231, 201, 138, 0.35)'
                          : 'var(--border-subtle)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDoc(doc.id)}
                        className="mt-0.5 accent-[#e7c98a] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[11.5px] font-medium leading-snug line-clamp-2 script-safe"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {doc.title}
                        </div>
                        <div
                          className="text-[10px] mt-0.5 flex items-center gap-1.5 truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>{doc.paragraphCount} 段</span>
                          {doc.authors && <span className="truncate">· {doc.authors}</span>}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Review Options Card */}
          <div
            className="glass-panel rounded-2xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              2. 綜述維度與分類設定
            </div>

            <div className="space-y-1">
              <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                聚焦議題／關鍵詞（選填，留空則綜述全選範圍）
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="如：藏譯佛典譯例、中觀空性、西夏語前綴…"
                className="w-full rounded-xl border px-3 py-1.5 text-xs focus:outline-none script-safe"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                鋪排架構
              </label>
              <div className="space-y-1">
                {ORG_OPTIONS.map((opt) => {
                  const active = organizationMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOrganizationMode(opt.id)}
                      className="w-full text-left px-3 py-2 rounded-xl border transition cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        borderColor: active
                          ? 'rgba(231, 201, 138, 0.5)'
                          : 'var(--border-subtle)',
                      }}
                    >
                      <div
                        className="text-xs font-semibold"
                        style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                學科大主題分類體系
              </label>
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value as ReviewDiscipline)}
                className="w-full rounded-xl border px-3 py-1.5 text-xs focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {DISCIPLINE_OPTIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                推理模型
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded-xl border px-3 py-1.5 text-xs focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {modelConfig.options.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 pt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUserNotes}
                  onChange={(e) => setIncludeUserNotes(e.target.checked)}
                  className="accent-[#e7c98a]"
                />
                <span>納入我對所選文獻的個人筆記與書籤</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useGoogleSearch}
                  onChange={(e) => setUseGoogleSearch(e.target.checked)}
                  className="accent-[#e7c98a]"
                />
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  <span>聯網核查外國學者通行中文名與先驅譜系</span>
                </span>
              </label>
            </div>

            {generating ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold border cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.14)',
                  borderColor: 'rgba(239, 68, 68, 0.4)',
                  color: '#fca5a5',
                }}
              >
                <StopCircle className="w-4 h-4" />
                <span>中止生成</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedDocIds.length === 0}
                onClick={() => void handleGenerate()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-45 transition"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                <Sparkles className="w-4 h-4" />
                <span>生成文獻綜述（{selectedDocIds.length} 篇）</span>
              </button>
            )}
          </div>

          {/* Saved Reviews History */}
          <div
            className="glass-panel rounded-2xl border p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              <History className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>已保存的文獻綜述 ({reviews.length})</span>
            </div>

            {reviews.length === 0 ? (
              <div className="text-[11px] py-2" style={{ color: 'var(--text-muted)' }}>
                尚無紀錄。勾選上方文章並點「生成文獻綜述」，系統將自動保存並跨設備同步。
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {reviews.map((rev) => {
                  const isActive = activeReviewId === rev.id && !generating;
                  return (
                    <div
                      key={rev.id}
                      onClick={() => {
                        setEditing(false);
                        setActiveReviewId(rev.id);
                      }}
                      className="group flex items-start justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition"
                      style={{
                        backgroundColor: isActive ? 'var(--bg-active)' : 'var(--bg-subtle)',
                        borderColor: isActive
                          ? 'rgba(231, 201, 138, 0.45)'
                          : 'var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-semibold line-clamp-2"
                          style={{ color: isActive ? 'var(--accent)' : 'var(--text-primary)' }}
                        >
                          {rev.title}
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {rev.selectedDocIds.length} 篇 · {rev.updatedAt.slice(0, 10)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteReview(rev.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:opacity-80 cursor-pointer shrink-0 transition-opacity"
                        style={{ color: 'var(--text-muted)' }}
                        title="刪除此篇綜述"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Output Canvas */}
        <div
          className="glass-panel rounded-2xl border p-5 sm:p-7 min-h-[540px] space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {error && (
            <div
              className="rounded-xl border px-4 py-3 text-xs"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                borderColor: 'rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
              }}
            >
              {error}
            </div>
          )}

          {generating && (
            <div
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'rgba(231, 201, 138, 0.35)',
                color: 'var(--accent)',
              }}
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{statusMsg || '正在串連年代考釋史、學術譜系與證據強度…'}</span>
            </div>
          )}

          {/* Review Header & Toolbar */}
          {!generating && activeReview && (
            <div
              className="pb-4 border-b space-y-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  {editing ? (
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border px-3 py-1.5 text-base font-bold focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  ) : (
                    <h2
                      className="text-lg sm:text-xl font-bold m-0 leading-snug script-safe"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {activeReview.title}
                    </h2>
                  )}

                  <div
                    className="flex flex-wrap items-center gap-2 text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span
                      className="px-2 py-0.5 rounded-full font-medium"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      納入 {activeReview.selectedDocIds.length} 篇文獻
                    </span>
                    <span>
                      {ORG_OPTIONS.find((o) => o.id === activeReview.organizationMode)?.label}
                    </span>
                    <span>· {activeReview.model}</span>
                    <span>· {activeReview.updatedAt.slice(0, 10)}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {editing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>取消</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit()}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingEdit ? '儲存中…' : '儲存修改'}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleStartEdit}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                        title="手動修訂此篇文獻綜述"
                      >
                        <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        <span>編輯</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyMarkdown()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copied ? '已複製' : '複製'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveToStandaloneNotes()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                        title="複製一份至「我的筆記與書籤」資料夾並納入知識庫"
                      >
                        {savedToNotes ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <StickyNote className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        )}
                        <span>{savedToNotes ? '已存入筆記' : '存入筆記'}</span>
                      </button>
                      <a
                        href={getLiteratureReviewExportUrl(activeReview.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold no-underline hover:opacity-90"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>匯出 .md</span>
                      </a>
                    </>
                  )}
                </div>
              </div>

              {/* Collapsible Included Sources List */}
              {activeReview.selectedDocTitles.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowSourceList((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showSourceList ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>檢視納入綜述的 {activeReview.selectedDocTitles.length} 篇對應編號 [S1–S{activeReview.selectedDocTitles.length}]</span>
                  </button>
                  {showSourceList && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {activeReview.selectedDocTitles.map((title, idx) => {
                        const docId = activeReview.selectedDocIds[idx];
                        const exists = documents.some((d) => d.id === docId);
                        return (
                          <button
                            key={`${docId}-${idx}`}
                            type="button"
                            disabled={!exists}
                            onClick={() => exists && onOpenDocument(docId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] max-w-full cursor-pointer disabled:opacity-50 hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                            title={exists ? '點擊跳回閱讀器開啟此論文' : title}
                          >
                            <span className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                              [S{idx + 1}]
                            </span>
                            <span className="truncate max-w-[280px]">{title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Collapsible AI Thought Summary */}
          {displayedThought && (
            <div
              className="rounded-xl border px-3.5 py-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setShowThought((v) => !v)}
                className="flex items-center gap-1.5 font-medium cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showThought ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>檢視 Gemini 梳理考釋脈絡的思考摘要</span>
              </button>
              {showThought && (
                <div
                  className="mt-2 pt-2 border-t text-[11.5px] leading-relaxed whitespace-pre-wrap"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  {displayedThought}
                </div>
              )}
            </div>
          )}

          {/* Content Body or Editor */}
          {editing ? (
            <textarea
              rows={24}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full rounded-xl border p-4 text-sm leading-relaxed focus:outline-none script-safe font-mono"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          ) : displayedContent ? (
            <div className="reader-zh-text" style={{ color: 'var(--text-primary)' }}>
              <MarkdownRenderer content={displayedContent} />
            </div>
          ) : (
            <div className="py-20 text-center max-w-md mx-auto space-y-3">
              <BookMarked className="w-10 h-10 mx-auto opacity-50" style={{ color: 'var(--accent)' }} />
              <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                開始建立您的學術文獻綜述與考釋史
              </div>
              <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
                在左側自由勾選文章範圍（可按收藏夾快選），選擇「年代考釋史 ＋ 主題分類」與學科方向，點擊「生成文獻綜述」即可自動串連學術譜系、梳理各家核心觀點與批判焦點、評估證據強度與學界共識。
              </p>
            </div>
          )}

          {/* Grounded Search Citations */}
          {displayedCitations.length > 0 && !editing && (
            <div
              className="pt-4 border-t space-y-1.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                聯網核查參考來源
              </div>
              <div className="flex flex-wrap gap-1.5">
                {displayedCitations.map((c, idx) =>
                  c.url ? (
                    <a
                      key={`${c.url}-${idx}`}
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] no-underline hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span className="truncate max-w-[260px]">{c.title || c.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : null,
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
