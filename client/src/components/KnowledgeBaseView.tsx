import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  Folder,
  Globe,
  Loader2,
  MessageSquareText,
  Plus,
  Search,
  Send,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  askKnowledgeBase,
  deleteKbSession,
  fetchKbSessions,
  searchKnowledgeBaseApi,
  syncKnowledgeBaseCloud,
} from '../api';
import { useI18n } from '../i18n';
import type {
  AppSettings,
  CitationItem,
  DocumentSummary,
  FolderRecord,
  KbSession,
  LibrarySearchHit,
} from '../types';
import { resolveViewModelOptions } from '../utils/aiProviderModels';
import { MarkdownRenderer } from './MarkdownRenderer';

interface KnowledgeBaseViewProps {
  documents: DocumentSummary[];
  folders: FolderRecord[];
  settings: AppSettings;
  standaloneNotesCount: number;
  onJumpToHit: (docId: string, paragraphId?: string) => void;
  onOpenNotesHub: () => void;
  onLibraryChanged: () => void;
  onOpenSettings: () => void;
}

const STUDIO_PRESETS = [
  {
    label: '跨文獻綜述',
    prompt:
      '請綜合目前勾選的所有知識庫文獻，撰寫一篇結構嚴謹的跨文獻綜述（Literature Review），梳理核心論點、方法論異同與思想譜系，每項論斷務必標註來源與段落（如 [S1 §4]）。',
  },
  {
    label: '梵/藏/西夏術語對照表',
    prompt:
      '請提取目前勾選文獻中所有關鍵的佛教研究與語言學專有名詞（梵文 IAST/天城體、藏文 Unicode/威利、西夏文、繁體中文），整理成 Markdown 表格，並簡述各篇文獻對這些術語的詮釋重點與出處 [S# §#]。',
  },
  {
    label: '論點分歧與批判對比',
    prompt:
      '請比較目前勾選文獻之間在核心教理、語文學考證或文本解讀上的觀點差異、張力與互補關係，並提出批判性評價，標註具體來源段落 [S# §#]。',
  },
  {
    label: '研究空白與選題建議',
    prompt:
      '基於目前勾選的文獻與筆記，指出尚未充分解決的語文學或教理研究空白（Research Gaps），並提出 3–5 個具備頂刊發表潛力的深入研究選題與切入方向。',
  },
];

export function KnowledgeBaseView({
  documents,
  folders,
  settings,
  standaloneNotesCount,
  onJumpToHit,
  onOpenNotesHub,
  onLibraryChanged,
  onOpenSettings,
}: KnowledgeBaseViewProps) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'chat' | 'search'>('chat');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() => [
    '__standalone_notes__',
    ...documents.filter((d) => d.paragraphCount > 0).map((d) => d.id),
  ]);

  // Sessions & Chat
  const [sessions, setSessions] = useState<KbSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const modelConfig = resolveViewModelOptions(
    settings,
    (settings.models || []).map((m) => ({ id: m.id, label: m.label })),
    settings.defaultModel || 'gemini-4-neon',
  );
  const modelOptionIdsKey = modelConfig.options.map((o) => o.id).join('|');
  const [model, setModel] = useState(modelConfig.defaultModel);

  useEffect(() => {
    const validIds = new Set(modelOptionIdsKey.split('|'));
    setModel((prev) => (validIds.has(prev) ? prev : modelConfig.defaultModel));
  }, [modelConfig.providerId, modelConfig.defaultModel, modelOptionIdsKey]);
  const [thinkingLevel, setThinkingLevel] = useState<'minimal' | 'low' | 'medium' | 'high'>(
    settings.defaultThinkingLevel || 'medium',
  );
  const [useCloudStore, setUseCloudStore] = useState(Boolean(settings.cloudFileSearchStoreName));
  const [useGoogleSearch, setUseGoogleSearch] = useState(false);

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamQuestion, setStreamQuestion] = useState('');
  const [streamText, setStreamText] = useState('');
  const [streamThought, setStreamThought] = useState('');
  const [streamCitations, setStreamCitations] = useState<CitationItem[]>([]);
  const [chatError, setChatError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});

  // Full-Text Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<LibrarySearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Cloud Sync
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudMessage, setCloudMessage] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void fetchKbSessions()
      .then((list) => {
        setSessions(list);
        if (list[0]) setActiveSessionId(list[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setSelectedDocIds((prev) => {
      const validIds = new Set(['__standalone_notes__', ...documents.map((d) => d.id)]);
      const kept = prev.filter((id) => validIds.has(id));
      return kept.length > 0
        ? kept
        : ['__standalone_notes__', ...documents.filter((d) => d.paragraphCount > 0).map((d) => d.id)];
    });
  }, [documents]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [streamText, streamThought, activeSessionId, sessions.length]);

  // Debounced live full-text search
  useEffect(() => {
    if (subTab !== 'search') return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      void searchKnowledgeBaseApi(q, selectedDocIds.length > 0 ? selectedDocIds : undefined)
        .then((res) => setSearchHits(res.hits))
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedDocIds, subTab]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectFolderDocs = (folderId: string) => {
    const ids = documents.filter((d) => d.folderId === folderId && d.paragraphCount > 0).map((d) => d.id);
    if (ids.length === 0) return;
    const allSelected = ids.every((id) => selectedDocIds.includes(id));
    if (allSelected) {
      setSelectedDocIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedDocIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleSyncCloud = async () => {
    setSyncingCloud(true);
    setCloudMessage('');
    try {
      const res = await syncKnowledgeBaseCloud(
        selectedDocIds.length > 0 ? selectedDocIds : undefined,
      );
      setCloudMessage(
        `✓ 已同步 ${res.syncedCount} 篇至 Google 雲端索引（略過已同步 ${res.skippedCount} 篇）`,
      );
      setUseCloudStore(true);
      onLibraryChanged();
    } catch (err) {
      setCloudMessage(err instanceof Error ? err.message : '雲端同步失敗。');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleSend = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || streaming) return;
    setChatError('');
    setStreaming(true);
    setStreamQuestion(q);
    setStreamText('');
    setStreamThought('');
    setStreamCitations([]);
    setInput('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await askKnowledgeBase(
        {
          sessionId: activeSessionId || undefined,
          question: q,
          selectedDocIds,
          model,
          thinkingLevel,
          useCloudStore,
          useGoogleSearch,
        },
        (eventName, data) => {
          const payload = data as Record<string, unknown>;
          if (eventName === 'delta' && typeof payload.text === 'string') {
            setStreamText((prev) => prev + payload.text);
          } else if (eventName === 'thought' && typeof payload.text === 'string') {
            setStreamThought((prev) => prev + payload.text);
          } else if (eventName === 'citations' && Array.isArray(payload.citations)) {
            setStreamCitations(payload.citations as CitationItem[]);
          } else if (eventName === 'done' && payload.session && Array.isArray(payload.sessions)) {
            const nextSessions = payload.sessions as KbSession[];
            const nextActive = payload.session as KbSession;
            setSessions(nextSessions);
            setActiveSessionId(nextActive.id);
          } else if (eventName === 'error' && typeof payload.error === 'string') {
            setChatError(payload.error);
          }
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setChatError(err instanceof Error ? err.message : '知識庫問答失敗。');
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
      setStreamQuestion('');
      setStreamText('');
      setStreamThought('');
      setStreamCitations([]);
    }
  };

  const handleDeleteSession = async (id: string) => {
    const next = await deleteKbSession(id);
    setSessions(next);
    if (activeSessionId === id) {
      setActiveSessionId(next[0]?.id || null);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const syncedDocCount = documents.filter((d) => Boolean(d.cloudSyncedAt)).length;

  return (
    <div className="max-w-7xl mx-auto h-full flex flex-col lg:flex-row gap-5 pb-6 min-h-[calc(100vh-7.5rem)]">
      {/* Left Column: Citation-Grounded Source Checkboxes & Google Cloud Sync */}
      <section
        className="glass-panel rounded-2xl border p-4 flex flex-col w-full lg:w-[310px] shrink-0 max-h-[420px] lg:max-h-[calc(100vh-7rem)]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold m-0" style={{ color: 'var(--text-primary)' }}>
              {t(`知識庫來源 (${selectedDocIds.length}/${documents.length})`, `KB Sources (${selectedDocIds.length}/${documents.length})`)}
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              setSelectedDocIds(
                selectedDocIds.length === documents.length
                  ? []
                  : documents.filter((d) => d.paragraphCount > 0).map((d) => d.id),
              )
            }
            className="text-[11px] font-medium cursor-pointer hover:opacity-80"
            style={{ color: 'var(--accent)' }}
          >
            {selectedDocIds.length === documents.length ? t('全不選', 'Clear') : t('全選', 'Select All')}
          </button>
        </div>

        {/* Folder Quick-Select Chips */}
        {folders.length > 0 && (
          <div className="flex flex-wrap gap-1.5 py-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            {folders.map((f) => {
              const count = documents.filter((d) => d.folderId === f.id && d.paragraphCount > 0).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => selectFolderDocs(f.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] cursor-pointer hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Folder className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  <span>{f.name}</span>
                  <span className="opacity-70">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Source Checkboxes List */}
        <div className="flex-1 overflow-y-auto py-2.5 space-y-1.5">
          {/* Pinned Personal Standalone Notes & Bookmarks as First-Class KB Source */}
          <label
            className="flex items-start gap-2.5 p-2 rounded-xl border cursor-pointer transition"
            style={{
              backgroundColor: selectedDocIds.includes('__standalone_notes__')
                ? 'var(--accent-soft)'
                : 'transparent',
              borderColor: selectedDocIds.includes('__standalone_notes__')
                ? 'rgba(231, 201, 138, 0.42)'
                : 'var(--border-subtle)',
            }}
          >
            <input
              type="checkbox"
              checked={selectedDocIds.includes('__standalone_notes__')}
              onChange={() => toggleDoc('__standalone_notes__')}
              className="mt-0.5 accent-[#e7c98a] cursor-pointer"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                <StickyNote className="w-3.5 h-3.5 shrink-0" />
                <span>我的獨立筆記與書籤</span>
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {standaloneNotesCount} 篇獨立筆記（段落筆記會隨對應論文自動帶入）
              </div>
            </div>
          </label>

          {documents.map((doc) => {
            const checked = selectedDocIds.includes(doc.id);
            return (
              <label
                key={doc.id}
                className="flex items-start gap-2.5 p-2 rounded-xl border cursor-pointer transition"
                style={{
                  backgroundColor: checked ? 'var(--bg-active)' : 'transparent',
                  borderColor: checked ? 'rgba(231, 201, 138, 0.32)' : 'var(--border-subtle)',
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDoc(doc.id)}
                  className="mt-0.5 accent-[#e7c98a] cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-medium leading-snug line-clamp-2 script-safe"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {doc.title}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    <span>{doc.paragraphCount} 段</span>
                    {doc.noteCount > 0 && <span>· {doc.noteCount} 筆記</span>}
                    {doc.cloudSyncedAt && (
                      <span className="inline-flex items-center gap-0.5" style={{ color: 'var(--emerald)' }}>
                        <Cloud className="w-2.5 h-2.5" />
                        雲端
                      </span>
                    )}
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        {/* Google Cloud Gemini File Search Store Sync Card */}
        <div
          className="pt-3 mt-1 border-t space-y-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
              <Cloud className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              Google 雲端語義索引
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              已同步 {syncedDocCount}/{documents.length}
            </span>
          </div>
          <button
            type="button"
            disabled={syncingCloud}
            onClick={() => void handleSyncCloud()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'rgba(231, 201, 138, 0.32)',
              color: 'var(--accent)',
            }}
          >
            {syncingCloud ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            <span>{syncingCloud ? '上傳並建立雲端向量中…' : '同步勾選文獻至 Google 雲端'}</span>
          </button>
          {cloudMessage && (
            <p className="text-[11px] leading-snug m-0" style={{ color: 'var(--gold)' }}>
              {cloudMessage}
            </p>
          )}
        </div>
      </section>

      {/* Right Column: Cross-Document Q&A OR Instant Multi-Doc Search */}
      <section
        className="glass-panel flex-1 rounded-2xl border flex flex-col min-w-0 max-h-[calc(100vh-7rem)] overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        {/* Top Bar */}
        <div
          className="px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="inline-flex p-0.5 rounded-full border text-xs"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setSubTab('chat')}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium cursor-pointer"
                style={{
                  backgroundColor: subTab === 'chat' ? 'var(--cta-bg)' : 'transparent',
                  color: subTab === 'chat' ? 'var(--cta-fg)' : 'var(--text-muted)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>跨文獻溯源問答</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('search')}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium cursor-pointer"
                style={{
                  backgroundColor: subTab === 'search' ? 'var(--cta-bg)' : 'transparent',
                  color: subTab === 'search' ? 'var(--cta-fg)' : 'var(--text-muted)',
                }}
              >
                <Search className="w-3.5 h-3.5" />
                <span>全書庫精準檢索</span>
              </button>
            </div>
          </div>

          {subTab === 'chat' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="text-[11px] rounded-full border px-2.5 py-1 cursor-pointer focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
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

              <select
                value={thinkingLevel}
                onChange={(e) =>
                  setThinkingLevel(e.target.value as 'minimal' | 'low' | 'medium' | 'high')
                }
                className="text-[11px] rounded-full border px-2.5 py-1 cursor-pointer focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="low">思考：快速</option>
                <option value="medium">思考：標準</option>
                <option value="high">思考：深度</option>
              </select>

              {settings.cloudFileSearchStoreName && (
                <button
                  type="button"
                  onClick={() => setUseCloudStore((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer"
                  style={{
                    backgroundColor: useCloudStore ? 'rgba(52, 211, 153, 0.14)' : 'var(--bg-surface)',
                    borderColor: useCloudStore ? 'rgba(52, 211, 153, 0.35)' : 'var(--border-strong)',
                    color: useCloudStore ? 'var(--emerald)' : 'var(--text-secondary)',
                  }}
                  title="透過 Google 雲端 File Search Store 檢索全庫語義向量"
                >
                  <Cloud className="w-3 h-3" />
                  <span>雲端檢索 {useCloudStore ? '開' : '關'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setUseGoogleSearch((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer"
                style={{
                  backgroundColor: useGoogleSearch ? 'var(--gold-soft)' : 'var(--bg-surface)',
                  borderColor: useGoogleSearch ? 'var(--gold)' : 'var(--border-strong)',
                  color: useGoogleSearch ? 'var(--gold)' : 'var(--text-secondary)',
                }}
              >
                <Globe className="w-3 h-3" />
                <span>聯網 {useGoogleSearch ? '開' : '關'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSessionId(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Plus className="w-3 h-3" />
                <span>新對話</span>
              </button>
            </div>
          )}
        </div>

        {/* API Key notice */}
        {settings.hasApiKey === false && subTab === 'chat' && (
          <div
            className="px-4 py-2.5 text-xs flex items-center justify-between gap-2 border-b"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            <span>請先設定 Gemini API Key 以啟用跨文獻溯源問答與 Google 雲端索引。</span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1 rounded-full font-semibold shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              前往設定
            </button>
          </div>
        )}

        {subTab === 'search' ? (
          /* Full-Text Multi-Document Search Panel */
          <div className="flex-1 flex flex-col min-h-0 p-4 sm:p-5 space-y-4">
            <div
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-full border"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="輸入梵文 IAST、藏文 Unicode、西夏文、學者名或中文概念，即時檢索全部文獻與筆記…"
                className="flex-1 bg-transparent text-sm focus:outline-none script-safe"
                style={{ color: 'var(--text-primary)' }}
              />
              {searching && <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5">
              {!searchQuery.trim() ? (
                <div className="text-center py-12 space-y-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <CheckSquare className="w-7 h-7 mx-auto opacity-50" />
                  <p className="m-0">
                    將在左側已勾選的 <strong>{selectedDocIds.length} 篇文獻</strong>（原文、繁體中文譯文與 Gemini 研讀筆記）中即時精準檢索。
                  </p>
                </div>
              ) : searchHits.length === 0 && !searching ? (
                <div className="text-center py-12 text-xs" style={{ color: 'var(--text-muted)' }}>
                  在目前已勾選的文獻中找不到「{searchQuery}」。
                </div>
              ) : (
                searchHits.map((hit, idx) => (
                  <button
                    key={`${hit.docId}-${hit.paragraphId}-${hit.matchIn}-${idx}`}
                    type="button"
                    onClick={() =>
                      hit.docId === '__standalone_notes__'
                        ? onOpenNotesHub()
                        : onJumpToHit(hit.docId, hit.paragraphId)
                    }
                    className="w-full text-left rounded-xl border p-3.5 transition hover:border-[rgba(231,201,138,0.4)] cursor-pointer space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span
                        className="font-semibold truncate max-w-[75%] script-safe"
                        style={{ color: 'var(--accent)' }}
                      >
                        {hit.docTitle}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {hit.docId !== '__standalone_notes__' && (
                          <span
                            className="px-1.5 py-0.5 rounded font-mono"
                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                          >
                            §{hit.paragraphIndex + 1}
                          </span>
                        )}
                        <span
                          className="px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              hit.matchIn === 'user_note' || hit.matchIn === 'standalone_note'
                                ? 'var(--gold-soft)'
                                : hit.matchIn === 'note'
                                  ? 'rgba(52, 211, 153, 0.14)'
                                  : 'var(--accent-soft)',
                            color:
                              hit.matchIn === 'user_note' || hit.matchIn === 'standalone_note'
                                ? 'var(--gold)'
                                : hit.matchIn === 'note'
                                  ? 'var(--emerald)'
                                  : 'var(--accent)',
                          }}
                        >
                          {hit.matchIn === 'source'
                            ? '原文'
                            : hit.matchIn === 'translation'
                              ? '譯文'
                              : hit.matchIn === 'user_note'
                                ? '我的筆記'
                                : hit.matchIn === 'standalone_note'
                                  ? '獨立筆記'
                                  : 'Gemini筆記'}
                        </span>
                      </div>
                    </div>
                    <p
                      className="text-xs leading-relaxed m-0 script-safe"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {hit.snippet}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          /* Citation-Grounded Multi-Document Synthesis Chat */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Saved Sessions Strip */}
            {sessions.length > 0 && (
              <div
                className="px-4 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <span className="text-[11px] shrink-0 mr-1" style={{ color: 'var(--text-muted)' }}>
                  歷史對話：
                </span>
                {sessions.slice(0, 10).map((s) => {
                  const active = s.id === activeSessionId;
                  return (
                    <div
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1.5 py-0.5 text-[11px] shrink-0"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(s.id);
                          if (s.selectedDocIds.length > 0) setSelectedDocIds(s.selectedDocIds);
                        }}
                        className="truncate max-w-[140px] cursor-pointer"
                      >
                        {s.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(s.id)}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                        title="刪除此對話"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
              {(!activeSession || activeSession.messages.length === 0) && !streaming && (
                <div className="max-w-2xl mx-auto py-4 space-y-4">
                  <div className="text-center space-y-1.5">
                    <h3
                      className="text-xl font-semibold m-0 vyutpatti-hero-title"
                      style={{ fontFamily: 'var(--font-editorial)' }}
                    >
                      Vyutpatti Knowledge Base · 跨文獻研究工作台
                    </h3>
                    <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
                      已選取 <strong>{selectedDocIds.length} 篇文獻</strong>。您可以跨論文、筆記與 DW&apos;s Blogs 綜合提問，所有論點皆附段落來源編號（如 <code>[S1 §4]</code>）方便一鍵跳轉核對。
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {STUDIO_PRESETS.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handleSend(preset.prompt)}
                        className="text-left p-3.5 rounded-xl border transition hover:border-[rgba(231,201,138,0.4)] cursor-pointer space-y-1"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{preset.label}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed m-0 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                          {preset.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(activeSession?.messages || []).map((msg) => {
                const isUser = msg.role === 'user';
                const thoughtOpen = Boolean(openThoughts[msg.id]);
                return (
                  <div key={msg.id} className={isUser ? 'flex justify-end' : ''}>
                    {isUser ? (
                      <div
                        className="max-w-[85%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs sm:text-sm leading-relaxed border"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'rgba(231, 201, 138, 0.28)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                      </div>
                    ) : (
                      <div
                        className="rounded-2xl rounded-tl-sm border p-4 space-y-3 text-sm leading-relaxed"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <div className="flex items-center gap-2">
                            <MessageSquareText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                            <span>{msg.model || 'Gemini'}</span>
                            {msg.usedCloudStore && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px]"
                                style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
                              >
                                <Cloud className="w-2.5 h-2.5" />
                                Google 雲端檢索
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.content)}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            title="複製 Markdown"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        {msg.thoughtSummary && (
                          <div
                            className="rounded-xl border overflow-hidden text-xs"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-subtle)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenThoughts((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                              }
                              className="w-full flex items-center justify-between px-3 py-1.5 font-medium cursor-pointer"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <Brain className="w-3.5 h-3.5" style={{ color: 'var(--gold)' }} />
                                跨文獻推理脈絡
                              </span>
                              {thoughtOpen ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {thoughtOpen && (
                              <div className="px-3 pb-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                                <MarkdownRenderer content={msg.thoughtSummary} />
                              </div>
                            )}
                          </div>
                        )}

                        <MarkdownRenderer content={msg.content} />

                        {/* Clickable Grounded Library Sources ([S1], [S2], ...) */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div
                            className="pt-2.5 border-t space-y-1.5"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                              本次參考書庫來源（點擊跳轉閱讀）：
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src) => (
                                <button
                                  key={src.docId}
                                  type="button"
                                  onClick={() =>
                                    src.docId === '__standalone_notes__'
                                      ? onOpenNotesHub()
                                      : onJumpToHit(src.docId)
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] hover:opacity-85 cursor-pointer max-w-[280px]"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-strong)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  <span className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                                    S{src.sourceIndex}
                                  </span>
                                  <BookOpen className="w-3 h-3 shrink-0 opacity-70" />
                                  <span className="truncate">{src.docTitle}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2 border-t flex flex-wrap gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                            {msg.citations.map((c, idx) => (
                              <a
                                key={idx}
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] no-underline"
                                style={{ borderColor: 'var(--border-strong)', color: 'var(--gold)' }}
                              >
                                <Globe className="w-3 h-3" />
                                <span className="truncate max-w-[200px]">{c.title || c.url}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {streaming && (
                <div className="space-y-3">
                  {streamQuestion && (
                    <div className="flex justify-end">
                      <div
                        className="max-w-[85%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs sm:text-sm border"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'rgba(231, 201, 138, 0.28)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {streamQuestion}
                      </div>
                    </div>
                  )}
                  <div
                    className="rounded-2xl rounded-tl-sm border p-4 space-y-2.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
                  >
                    <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent)' }}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>正在跨文獻檢索與深度整合…</span>
                    </div>
                    {streamThought && (
                      <div
                        className="rounded-xl p-2.5 text-xs whitespace-pre-wrap"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                      >
                        {streamThought}
                      </div>
                    )}
                    {streamText && <MarkdownRenderer content={streamText} />}
                    {streamCitations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {streamCitations.map((c, idx) => (
                          <span key={idx} className="text-[11px]" style={{ color: 'var(--gold)' }}>
                            • {c.title || c.url}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {chatError && (
                <div
                  className="rounded-xl border px-4 py-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  {chatError}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            <div
              className="p-3.5 border-t shrink-0"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
            >
              <div
                className="flex items-end gap-2 rounded-2xl border px-3 py-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend(input);
                    }
                  }}
                  rows={2}
                  placeholder={`針對已勾選的 ${selectedDocIds.length} 篇文獻提問（例如：比較各篇對某梵／藏術語的考證與論點差異）…`}
                  className="flex-1 resize-none bg-transparent text-xs sm:text-sm leading-relaxed focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                {streaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="p-2 rounded-full shrink-0 cursor-pointer"
                    style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    title="停止生成"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend(input)}
                    className="p-2 rounded-full shrink-0 cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    title="送出跨文獻提問 (Enter)"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
