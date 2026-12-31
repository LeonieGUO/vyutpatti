import { useEffect, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { askGeminiOnParagraph, clearParagraphNotes, deleteNoteMessage } from '../api';
import { useI18n } from '../i18n';
import {
  TUTOR_MODES,
  type AppSettings,
  type CitationItem,
  type NoteMessage,
  type ParagraphItem,
  type ParagraphNotes,
  type TutorMode,
} from '../types';
import { resolveViewModelOptions } from '../utils/aiProviderModels';
import { MarkdownRenderer } from './MarkdownRenderer';

interface GeminiPanelProps {
  docId: string;
  paragraph: ParagraphItem | null;
  thread: ParagraphNotes | undefined;
  settings: AppSettings;
  pendingRequest: {
    mode: TutorMode;
    selectedText?: string;
    autoPrompt?: string;
    nonce: number;
  } | null;
  onClose: () => void;
  onThreadUpdated: (paragraphId: string, thread: ParagraphNotes | undefined) => void;
  onOpenSettings: () => void;
}

export function GeminiPanel({
  docId,
  paragraph,
  thread,
  settings,
  pendingRequest,
  onClose,
  onThreadUpdated,
  onOpenSettings,
}: GeminiPanelProps) {
  const { t } = useI18n();
  const modelConfig = resolveViewModelOptions(
    settings,
    (settings.models || []).map((m) => ({ id: m.id, label: m.label })),
    settings.defaultModel || 'gemini-4-neon',
  );
  const [st, setters] = useFieldState(() => ({
    mode: 'quick' as TutorMode, model: modelConfig.defaultModel,
    thinkingLevel: (settings.defaultThinkingLevel || 'medium') as 'minimal' | 'low' | 'medium' | 'high',
    useGoogleSearch: false, selectedText: '', input: '', showRef: true, streaming: false,
    streamQuestion: '', streamText: '', streamThought: '', streamCitations: [] as CitationItem[],
    errorMsg: '', copiedId: null as string | null, openThoughts: {} as Record<string, boolean>,
  }));
  const { mode, model, thinkingLevel, useGoogleSearch, selectedText, input, showRef, streaming, streamQuestion, streamText, streamThought, streamCitations, errorMsg, copiedId, openThoughts } = st;
  const { setMode, setModel, setThinkingLevel, setUseGoogleSearch, setSelectedText, setInput, setShowRef, setStreaming, setStreamQuestion, setStreamText, setStreamThought, setStreamCitations, setErrorMsg, setCopiedId, setOpenThoughts } = setters;

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const lastNonceRef = useRef<number>(0);
  const pendingRequestRef = useRef(pendingRequest);
  pendingRequestRef.current = pendingRequest;
  const useGoogleSearchRef = useRef(useGoogleSearch);
  useGoogleSearchRef.current = useGoogleSearch;
  const sendQuestionRef = useRef<
    | ((
        rawQuestion: string,
        overrideMode?: TutorMode,
        overrideSelected?: string,
        overrideSearch?: boolean,
      ) => Promise<void>)
    | null
  >(null);

  const modelOptionIdsKey = modelConfig.options.map((o) => o.id).join('|');
  useEffect(() => {
    const validIds = new Set(modelOptionIdsKey.split('|'));
    setModel((prev) => (validIds.has(prev) ? prev : modelConfig.defaultModel));
    setThinkingLevel(settings.defaultThinkingLevel || 'medium');
  }, [modelConfig.providerId, modelConfig.defaultModel, modelOptionIdsKey, settings.defaultThinkingLevel, setModel, setThinkingLevel]);

  // Reset transient state when switching paragraph
  useEffect(() => {
    setErrorMsg('');
    if (!pendingRequestRef.current) {
      setSelectedText('');
    }
  }, [paragraph?.id, setErrorMsg, setSelectedText]);

  // Handle incoming quick-ask request from floating text selection popover
  useEffect(() => {
    if (!pendingRequest || !paragraph) return;
    if (pendingRequest.nonce === lastNonceRef.current) return;
    lastNonceRef.current = pendingRequest.nonce;

    setMode(pendingRequest.mode);
    if (pendingRequest.mode === 'sourcing') {
      setUseGoogleSearch(true);
    }
    if (pendingRequest.selectedText) {
      setSelectedText(pendingRequest.selectedText);
    }
    if (pendingRequest.autoPrompt) {
      void sendQuestionRef.current?.(
        pendingRequest.autoPrompt,
        pendingRequest.mode,
        pendingRequest.selectedText || '',
        pendingRequest.mode === 'sourcing' ? true : useGoogleSearchRef.current,
      );
    }
  }, [pendingRequest, paragraph, setMode, setSelectedText, setUseGoogleSearch]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread?.messages.length, streamText, streamThought]);

  const activeModeMeta = TUTOR_MODES.find((m) => m.id === mode) || TUTOR_MODES[0];

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const sendQuestion = async (
    rawQuestion: string,
    overrideMode?: TutorMode,
    overrideSelected?: string,
    overrideSearch?: boolean,
  ) => {
    if (!paragraph || streaming) return;
    const targetMode = overrideMode || mode;
    const modeObj = TUTOR_MODES.find((m) => m.id === targetMode) || TUTOR_MODES[0];
    const q = rawQuestion.trim() || modeObj.defaultPrompt;
    const sel = overrideSelected !== undefined ? overrideSelected : selectedText;
    const searchFlag =
      overrideSearch !== undefined ? overrideSearch : useGoogleSearch || Boolean(modeObj.autoSearch);

    setErrorMsg('');
    setStreaming(true);
    setStreamQuestion(q);
    setStreamText('');
    setStreamThought('');
    setStreamCitations([]);
    setInput('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await askGeminiOnParagraph(
        docId,
        paragraph.id,
        {
          question: q,
          mode: targetMode,
          model,
          thinkingLevel: targetMode === 'deep_seminar' ? 'high' : thinkingLevel,
          useGoogleSearch: searchFlag,
          selectedText: sel || undefined,
        },
        (eventName, data) => {
          const payload = data as Record<string, unknown>;
          if (eventName === 'delta' && typeof payload.text === 'string') {
            setStreamText((prev) => prev + payload.text);
          } else if (eventName === 'thought' && typeof payload.text === 'string') {
            setStreamThought((prev) => prev + payload.text);
          } else if (eventName === 'citations' && Array.isArray(payload.citations)) {
            setStreamCitations(payload.citations as CitationItem[]);
          } else if (eventName === 'done' && payload.thread) {
            onThreadUpdated(paragraph.id, payload.thread as ParagraphNotes);
            setSelectedText('');
          } else if (eventName === 'error' && typeof payload.error === 'string') {
            setErrorMsg(payload.error);
          }
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : '提問失敗。');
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

  sendQuestionRef.current = sendQuestion;

  const handleClearThread = async () => {
    if (!paragraph) return;
    await clearParagraphNotes(docId, paragraph.id);
    onThreadUpdated(paragraph.id, undefined);
  };

  const handleDeleteMsg = async (msgId: string) => {
    if (!paragraph || !thread) return;
    await deleteNoteMessage(docId, paragraph.id, msgId);
    const remaining = thread.messages.filter((m) => m.id !== msgId);
    onThreadUpdated(
      paragraph.id,
      remaining.length > 0 ? { ...thread, messages: remaining } : undefined,
    );
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  if (!paragraph) return null;

  const messages: NoteMessage[] = thread?.messages || [];

  return (
    <aside
      className="glass-panel fixed inset-y-0 top-14 right-0 z-30 lg:static lg:inset-auto lg:z-auto flex flex-col h-[calc(100vh-3.5rem)] lg:h-full border-l w-full max-w-[460px] lg:w-[430px] xl:w-[490px] shrink-0 shadow-2xl lg:shadow-none"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {t(`Gemini 學術助教 · §${paragraph.index + 1}`, `Gemini Academic Tutor · §${paragraph.index + 1}`)}
            </h2>
            <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {t('自動帶入本段與前後文脈絡 · 問答即時存檔', 'Contextualized with surrounding paragraphs · Auto-saved')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearThread}
              className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              title="清空此段對話紀錄並重開新討論串"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            title="收合 Gemini 側欄"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* API Key warning banner */}
      {settings.hasApiKey === false && (
        <div
          className="px-4 py-2.5 text-xs flex items-center justify-between gap-2 border-b"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--accent)',
          }}
        >
          <span>尚未設定 Gemini API Key，請先配置後再提問。</span>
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

      {/* Anchored Paragraph Preview (Collapsible) */}
      <div
        className="border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
      >
        <button
          type="button"
          onClick={() => setShowRef((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-2 text-xs font-medium cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            聚焦段落 §{paragraph.index + 1} 摘要
          </span>
          {showRef ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        {showRef && (
          <div className="px-4 pb-3 space-y-1.5 max-h-32 overflow-y-auto text-xs">
            {paragraph.source && (
              <div
                className="line-clamp-3 leading-relaxed"
                style={{ fontFamily: 'var(--font-source-stack)', color: 'var(--text-primary)' }}
              >
                <MarkdownRenderer content={paragraph.source} />
              </div>
            )}
            {paragraph.translation && (
              <div
                className="line-clamp-2 leading-relaxed"
                style={{ fontFamily: 'var(--font-zh-stack)', color: 'var(--text-secondary)' }}
              >
                <MarkdownRenderer content={paragraph.translation} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mode Tabs + Model & Grounding Controls */}
      <div
        className="px-3.5 py-2.5 border-b space-y-2 shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
      >
        <div className="grid grid-cols-5 gap-1">
          {TUTOR_MODES.map((m) => {
            const active = m.id === mode;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if (m.autoSearch) setUseGoogleSearch(true);
                }}
                className="px-1.5 py-1.5 rounded-full text-xs font-medium transition text-center cursor-pointer border"
                style={{
                  backgroundColor: active ? 'var(--cta-bg)' : 'var(--bg-subtle)',
                  color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                  borderColor: active ? 'var(--cta-bg)' : 'var(--border-subtle)',
                }}
                title={m.description}
              >
                {m.shortLabel}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] leading-snug m-0" style={{ color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--text-secondary)' }}>{activeModeMeta.label}：</strong>
          {activeModeMeta.description}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="text-[11px] rounded-md border px-2 py-1 focus:outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            title={`選擇 ${modelConfig.providerLabel} 模型`}
          >
            {modelConfig.options.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={mode === 'deep_seminar' ? 'high' : thinkingLevel}
            disabled={mode === 'deep_seminar'}
            onChange={(e) =>
              setThinkingLevel(e.target.value as 'minimal' | 'low' | 'medium' | 'high')
            }
            className="text-[11px] rounded-md border px-2 py-1 focus:outline-none cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            title="思考深度 (Thinking Level)"
          >
            <option value="low">思考：快速</option>
            <option value="medium">思考：標準</option>
            <option value="high">思考：深度</option>
          </select>

          <button
            type="button"
            onClick={() => setUseGoogleSearch((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer"
            style={{
              backgroundColor:
                useGoogleSearch || mode === 'sourcing' ? 'var(--gold-soft)' : 'var(--bg-surface)',
              borderColor:
                useGoogleSearch || mode === 'sourcing' ? 'var(--gold)' : 'var(--border-strong)',
              color:
                useGoogleSearch || mode === 'sourcing' ? 'var(--gold)' : 'var(--text-secondary)',
            }}
            title="啟用 Google Search 聯網檢索學術文獻，減少幻覺"
          >
            <Globe className="w-3 h-3" />
            <span>聯網溯源 {useGoogleSearch || mode === 'sourcing' ? '開' : '關'}</span>
          </button>
        </div>
      </div>

      {/* Conversation Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && !streaming && (
          <div className="space-y-3 py-2">
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              點選快捷學術指令立即分析本段，或在下方自由提問：
            </p>
            <div className="space-y-2">
              {activeModeMeta.quickPrompts.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void sendQuestion(qp)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl border text-xs leading-relaxed transition hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span style={{ color: 'var(--accent)' }} className="mr-1.5">
                    →
                  </span>
                  {qp}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const modeLabel = TUTOR_MODES.find((m) => m.id === msg.mode)?.shortLabel;
          const thoughtOpen = Boolean(openThoughts[msg.id]);

          return (
            <div key={msg.id} className={isUser ? 'flex justify-end' : ''}>
              {isUser ? (
                <div
                  className="max-w-[90%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs leading-relaxed space-y-1.5 border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'rgba(231, 201, 138, 0.28)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-85">
                    <span>{modeLabel ? `【${modeLabel}】` : '提問'}</span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMsg(msg.id)}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                      title="刪除此訊息"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  {msg.selectedText && (
                    <div className="px-2 py-1 rounded bg-black/15 text-[11px] italic">
                      圈選：「{msg.selectedText}」
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                </div>
              ) : (
                <div
                  className="rounded-2xl rounded-tl-sm border p-3.5 space-y-2.5 text-[13.5px] leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div
                    className="flex items-center justify-between text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                      <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {msg.model || 'Gemini'}
                      </span>
                      {modeLabel && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                        >
                          {modeLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        className="p-1 rounded hover:opacity-80 cursor-pointer"
                        title="複製回答 Markdown"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMsg(msg.id)}
                        className="p-1 rounded hover:opacity-80 cursor-pointer"
                        title="刪除此筆筆記"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Thinking Summary */}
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
                          推理脈絡摘要
                        </span>
                        {thoughtOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {thoughtOpen && (
                        <div
                          className="px-3 pb-2.5 text-[12px] leading-relaxed border-t pt-2"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <MarkdownRenderer content={msg.thoughtSummary} />
                        </div>
                      )}
                    </div>
                  )}

                  <MarkdownRenderer content={msg.content} />

                  {/* Grounded Citations */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div
                      className="pt-2.5 mt-2 border-t space-y-1.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div
                        className="text-[11px] font-medium flex items-center gap-1"
                        style={{ color: 'var(--gold)' }}
                      >
                        <Globe className="w-3 h-3" />
                        <span>聯網學術溯源 ({msg.citations.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.map((c, idx) => (
                          <a
                            key={idx}
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] hover:opacity-80 transition max-w-full"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span className="truncate max-w-[200px]">
                              {c.title || c.url}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Active Streaming Turn */}
        {streaming && (
          <div className="space-y-3">
            {streamQuestion && (
              <div className="flex justify-end">
                <div
                  className="max-w-[90%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs leading-relaxed border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'rgba(231, 201, 138, 0.28)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {selectedText && (
                    <div className="px-2 py-1 mb-1 rounded bg-black/15 text-[11px] italic">
                      圈選：「{selectedText}」
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{streamQuestion}</div>
                </div>
              </div>
            )}

            <div
              className="rounded-2xl rounded-tl-sm border p-3.5 space-y-2.5 text-[13.5px] leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--accent)',
              }}
            >
              <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent)' }}>
                <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: 'var(--accent)' }} />
                <span>Gemini ({model}) 正在深度思考與撰寫…</span>
              </div>

              {streamThought && (
                <div
                  className="rounded-xl p-2.5 text-xs leading-relaxed"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <div className="font-medium mb-1 flex items-center gap-1" style={{ color: 'var(--gold)' }}>
                    <Brain className="w-3.5 h-3.5" />
                    思考中…
                  </div>
                  <div className="whitespace-pre-wrap">{streamThought}</div>
                </div>
              )}

              {streamText && <MarkdownRenderer content={streamText} />}

              {streamCitations.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {streamCitations.map((c, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px]"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                    >
                      <Globe className="w-3 h-3" />
                      {c.title || c.url}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            {errorMsg}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div
        className="p-3 border-t space-y-2 shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
      >
        {selectedText && (
          <div
            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs"
            style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
          >
            <span className="truncate">
              圈選詞句：「<strong>{selectedText}</strong>」
            </span>
            <button
              type="button"
              onClick={() => setSelectedText('')}
              className="shrink-0 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div
          className="flex items-end gap-2 rounded-xl border p-2"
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
                void sendQuestion(input);
              }
            }}
            rows={2}
            placeholder={`針對 §${paragraph.index + 1} 提問（留空直接按送出，將執行「${activeModeMeta.label}」）…`}
            className="flex-1 resize-none bg-transparent text-xs sm:text-sm leading-relaxed focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="p-2 rounded-full shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              title="停止生成"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void sendQuestion(input)}
              className="p-2 rounded-full shrink-0 transition hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              title="送出提問 (Enter)"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
