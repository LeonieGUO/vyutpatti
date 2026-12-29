import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileUp,
  Loader2,
  LogIn,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  applyBridgePasteApi,
  autoRunBridgeTaskStream,
  createBridgeTaskApi,
  deleteBridgeTaskApi,
  fetchBridgeStatus,
  launchGeminiAccountLoginApi,
  updateGeminiAccountConfigApi,
} from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import type {
  BridgeCapabilities,
  BridgeTaskAction,
  BridgeTaskRecord,
  DocumentSummary,
  GeminiAccountStatus,
} from '../types';

interface ZeroTokenBridgeModalProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentSummary[];
  activeDocId?: string | null;
  initialTask?: BridgeTaskRecord | null;
  onDocumentUpdated?: (docId: string) => void;
}

const QUICK_COMMANDS: Array<{
  id: string;
  label: string;
  action: BridgeTaskAction;
  prompt: string;
}> = [
  {
    id: 'translate',
    label: '全文處理＋頁碼腳註',
    action: 'full_translate',
    prompt:
      '外語文獻逐段翻譯成中文；凡原文已是中文（無論簡體或繁體）一律原樣保留不作簡繁轉換。完整保留梵文 IAST、藏文威利/Unicode 與西夏文，正文與腳註以 [^編號] 精確同步，每段標註原始頁碼，並優先遵循現行 HMST 規範。',
  },
  {
    id: 'gloss',
    label: '梵藏西夏萊比錫 Gloss',
    action: 'leipzig_gloss',
    prompt:
      '自動偵測文中所有梵語、古典藏語（Unicode 或 Wylie）與西夏語原典段落，嚴格依萊比錫標注規則生成可複製至 LaTeX / Obsidian / Typst 的 ```gloss 逐詞對照。',
  },
  {
    id: 'hmst_polish',
    label: '依 HMST 精修引文',
    action: 'custom_process',
    prompt:
      '依據現行 HMST（Hamburg Manual of Style for Tibetology）規範精修本文的梵藏轉寫、書名斜體、引著格式與參考文獻條目，保留所有原有筆記與書籤。',
  },
  {
    id: 'hmst_update',
    label: '更新 HMST 規範',
    action: 'update_hmst',
    prompt:
      '完整更新全部頁面的中英對照翻譯、原始頁碼與腳註，保留原書籤與筆記，並同步整理最新 HMST 體例規則。',
  },
];

export const ZeroTokenBridgeModal: React.FC<ZeroTokenBridgeModalProps> = ({
  open,
  onClose,
  documents,
  activeDocId,
  initialTask,
  onDocumentUpdated,
}) => {
  const [account, setAccount] = useState<GeminiAccountStatus | null>(null);
  const [, setCaps] = useState<BridgeCapabilities | null>(null);
  const [tasks, setTasks] = useState<BridgeTaskRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Engine, Model & Thinking Mode selectors (defaults to Antigravity $0 quota — zero API billing!)
  const [emailInput, setEmailInput] = useState('');
  const [selectedEngine, setSelectedEngine] = useState<'gemini-api' | 'agy-cli' | 'gemini-cli'>(() => {
    const saved = window.localStorage.getItem('vyutpatti_at_engine_v2');
    if (saved === 'agy-cli' || saved === 'gemini-cli' || saved === 'gemini-api') return saved;
    return 'agy-cli';
  });
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    return window.localStorage.getItem('vyutpatti_at_model') || 'gemini-4-neon';
  });
  const [thinkingMode, setThinkingMode] = useState<'auto' | 'low' | 'medium' | 'high'>(() => {
    const saved = window.localStorage.getItem('vyutpatti_at_thinking');
    if (saved === 'low' || saved === 'medium' || saved === 'high' || saved === 'auto') return saved;
    return 'auto';
  });
  const [allowApiFallback, setAllowApiFallback] = useState(false);
  const [loginLaunching, setLoginLaunching] = useState(false);
  const [loginCmd, setLoginCmd] = useState<string | null>(null);

  const handleEngineChange = (eng: 'gemini-api' | 'agy-cli' | 'gemini-cli') => {
    setSelectedEngine(eng);
    window.localStorage.setItem('vyutpatti_at_engine_v2', eng);
    if (eng === 'agy-cli' && selectedModel === 'gemini-3.5-flash-lite') {
      setSelectedModel('gemini-4-neon');
      window.localStorage.setItem('vyutpatti_at_model', 'gemini-4-neon');
    }
  };

  const handleModelChange = (m: string) => {
    setSelectedModel(m);
    window.localStorage.setItem('vyutpatti_at_model', m);
  };

  const handleThinkingChange = (mode: 'auto' | 'low' | 'medium' | 'high') => {
    setThinkingMode(mode);
    window.localStorage.setItem('vyutpatti_at_thinking', mode);
  };

  // @Gemini direct command state
  const [sourceMode, setSourceMode] = useState<'doc' | 'file' | 'text'>('doc');
  const [targetDocId, setTargetDocId] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [action, setAction] = useState<BridgeTaskAction>('full_translate');
  const [instruction, setInstruction] = useState(QUICK_COMMANDS[0].prompt);
  const [startPage, setStartPage] = useState('');
  const [endPage, setEndPage] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);

  // Running / streaming state
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState('');
  const [runProgress, setRunProgress] = useState<{ current: number; total: number } | null>(null);
  const [streamPreview, setStreamPreview] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  // Feedback & fallback state
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fallbackTaskId, setFallbackTaskId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [applyingPaste, setApplyingPaste] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadStatus = async (focusTaskId?: string) => {
    setLoading(true);
    try {
      const res = await fetchBridgeStatus();
      setCaps(res.capabilities);
      if (res.geminiAccount) {
        setAccount(res.geminiAccount);
        if (res.geminiAccount.accountEmail) {
          setEmailInput((prev) => prev || res.geminiAccount.accountEmail);
        }
      } else {
        setError('本機後端尚未重啟至最新版本，請重新開啟 Vyutpatti.app 後再試。');
      }
      setTasks(res.tasks || []);
      if (focusTaskId) {
        setFallbackTaskId(focusTaskId);
      } else if (!fallbackTaskId && (res.tasks?.length || 0) > 0) {
        setFallbackTaskId(res.tasks[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法讀取 @Gemini 連線狀態。');
    } finally {
      setLoading(false);
    }
  };

  const loadStatusRef = useRef(loadStatus);
  loadStatusRef.current = loadStatus;

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (activeDocId) setTargetDocId(activeDocId);
    void loadStatusRef.current(initialTask?.id);
  }, [open, activeDocId, initialTask?.id]);

  useModalEscape(open, onClose);

  if (!open) return null;

  const isAccountReady = Boolean(account && (account.geminiCliLoggedIn || account.agyCliLoggedIn));
  const isSelectedEngineReady =
    selectedEngine === 'gemini-api'
      ? Boolean(account?.hasApiKey)
      : selectedEngine === 'agy-cli'
        ? Boolean(account?.agyCliLoggedIn)
        : Boolean(account?.geminiCliLoggedIn);
  const canAutoRun = isSelectedEngineReady || Boolean(account?.hasApiKey) || isAccountReady;

  const copyText = async (text: string, key: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(msg);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError('剪貼簿權限受限，請手動複製。');
    }
  };

  const handleSaveEmail = async () => {
    const clean = emailInput.trim();
    try {
      const res = await updateGeminiAccountConfigApi({
        geminiAccountEmail: clean,
        preferGeminiAccountCli: true,
      });
      setAccount(res.status);
      showToast(clean ? `已設定優先使用 Gemini 帳號：${clean}` : '已更新帳號偏好設定。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存帳號失敗。');
    }
  };

  const handleLaunchLogin = async () => {
    setLoginLaunching(true);
    setError(null);
    try {
      const res = await launchGeminiAccountLoginApi({
        email: emailInput.trim() || account?.accountEmail || undefined,
        provider: 'agy-cli',
      });
      setAccount(res.status);
      setLoginCmd(res.launched ? null : res.command);
      showToast(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : '啟動 Google 帳號登入失敗。');
    } finally {
      setLoginLaunching(false);
    }
  };

  const executeTaskAuto = async (task: BridgeTaskRecord, mode: 'append' | 'replace' = 'append') => {
    if (runningTaskId) return;
    setError(null);
    setRunningTaskId(task.id);
    setRunStatus(`正在呼叫 @Gemini 自動處理《${task.title}》…`);
    setRunProgress(null);
    setStreamPreview('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await autoRunBridgeTaskStream(
        task.id,
        {
          preferredEngine: selectedEngine,
          allowApiFallback,
          geminiCliModel: selectedModel,
          apiModel: selectedModel,
          thinkingMode,
          mode,
        },
        (eventName, data) => {
          const payload = data as Record<string, unknown>;
          if (eventName === 'status') {
            if (typeof payload.message === 'string') setRunStatus(payload.message);
            if (payload.progress && typeof payload.progress === 'object') {
              const pr = payload.progress as { current?: number; total?: number };
              if (typeof pr.current === 'number' && typeof pr.total === 'number') {
                setRunProgress({ current: pr.current, total: pr.total });
              }
            }
          } else if (eventName === 'delta' && typeof payload.text === 'string') {
            setStreamPreview((prev) => (prev + payload.text).slice(-2400));
          } else if (eventName === 'batch_done') {
            const docId = typeof payload.docId === 'string' ? payload.docId : '';
            if (docId) onDocumentUpdated?.(docId);
          } else if (eventName === 'done') {
            const updatedTask = payload.task as BridgeTaskRecord | undefined;
            if (updatedTask) {
              setTasks((prev) => [updatedTask, ...prev.filter((t) => t.id !== updatedTask.id)]);
            }
            const docId = typeof payload.docId === 'string' ? payload.docId : '';
            if (docId) onDocumentUpdated?.(docId);
            const count = typeof payload.processedCount === 'number' ? payload.processedCount : 0;
            const eng = typeof payload.engineUsed === 'string' ? payload.engineUsed : 'gemini';
            showToast(`@Gemini（${eng}）自動處理完成，共寫入 ${count} 項結果並同步書庫！`);
            setRunStatus('');
            setRunProgress(null);
            setStreamPreview('');
          } else if (eventName === 'error' && typeof payload.error === 'string') {
            setError(payload.error);
          }
        },
        controller.signal,
      );
      await loadStatus(task.id);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : '@Gemini 自動執行失敗。');
      }
      await loadStatus(task.id);
    } finally {
      abortRef.current = null;
      setRunningTaskId(null);
      setRunStatus('');
    }
  };

  const handleInstantAtGemini = async () => {
    if (runningTaskId) return;
    setError(null);

    try {
      if (sourceMode === 'doc' && !targetDocId) {
        throw new Error('請先選擇一篇要交給 @Gemini 處理的書庫文獻。');
      }
      if (sourceMode === 'file' && !uploadFile) {
        throw new Error('請先選擇 PDF / Word / Markdown 檔案。');
      }
      if (sourceMode === 'text' && !rawText.trim()) {
        throw new Error('請先貼上要交給 @Gemini 處理的原文內容。');
      }

      setRunStatus('正在本機免費提取原文並建立 @Gemini 任務…');
      const task = await createBridgeTaskApi({
        docId: sourceMode === 'doc' ? targetDocId : undefined,
        file: sourceMode === 'file' ? uploadFile || undefined : undefined,
        rawText: sourceMode === 'text' ? rawText : undefined,
        action,
        instruction: instruction.trim() || QUICK_COMMANDS[0].prompt,
        startPage: startPage ? Number(startPage) : undefined,
        endPage: endPage ? Number(endPage) : undefined,
        pagesPerBatch: 5,
      });

      setTasks((prev) => [task, ...prev.filter((t) => t.id !== task.id)]);
      setFallbackTaskId(task.id);

      await executeTaskAuto(task, replaceExisting ? 'replace' : 'append');
    } catch (err) {
      setRunStatus('');
      setError(err instanceof Error ? err.message : '建立並執行 @Gemini 任務失敗。');
    }
  };

  const handleAbort = () => {
    abortRef.current?.abort();
    setRunningTaskId(null);
    setRunStatus('');
    setRunProgress(null);
    showToast('已中止 @Gemini 處理，已完成之批次皆已安全寫入書庫。');
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deleteBridgeTaskApi(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (fallbackTaskId === id) setFallbackTaskId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除任務失敗。');
    }
  };

  const fallbackTask = tasks.find((t) => t.id === fallbackTaskId) || tasks[0] || null;

  const handleApplyFallbackPaste = async () => {
    if (!fallbackTask || !pasteText.trim()) return;
    setApplyingPaste(true);
    setError(null);
    try {
      const res = await applyBridgePasteApi(fallbackTask.id, {
        pastedContent: pasteText,
        mode: 'append',
      });
      setTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
      setPasteText('');
      showToast(`已解析並寫入 ${res.addedCount} 段雙語內容。`);
      onDocumentUpdated?.(res.doc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : '貼回解析失敗。');
    } finally {
      setApplyingPaste(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimalist Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#34d399',
              }}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[14.5px] font-semibold tracking-tight m-0">
                  @Gemini 帳號直連自動處理
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-500/12 text-emerald-300">
                  優先調用 Gemini
                </span>
              </div>
              <p className="text-[11.5px] mt-0.5 m-0 truncate" style={{ color: 'var(--text-muted)' }}>
                直連您的 Google / Gemini 帳號自動翻譯、生成萊比錫 Gloss 並寫回書庫，無需手動複製貼上
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ghost-btn p-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* 1. Autonomous Engine, Model & Mode Control Panel */}
          <div
            className="rounded-xl p-3.5 space-y-3"
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {/* Row 1: Autonomous Engine Switcher (User chooses Gemini API vs Antigravity vs Gemini CLI) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  調用引擎
                </span>
                <div
                  className="inline-flex items-center p-0.5 rounded-lg gap-0.5"
                  style={{ background: 'rgba(255,255,255,0.04)' }}
                >
                  {(
                    [
                      {
                        id: 'agy-cli',
                        label: 'Antigravity App（Gemini 4 · $0 API費）',
                        ready: Boolean(account?.agyCliLoggedIn),
                      },
                      {
                        id: 'gemini-api',
                        label: 'Gemini API（計費通道）',
                        ready: Boolean(account?.hasApiKey),
                      },
                      {
                        id: 'gemini-cli',
                        label: 'Gemini CLI (GCP)',
                        ready: Boolean(account?.geminiCliLoggedIn),
                      },
                    ] as const
                  ).map((opt) => {
                    const active = selectedEngine === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleEngineChange(opt.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium cursor-pointer transition"
                        style={
                          active
                            ? {
                                background: 'rgba(255,255,255,0.12)',
                                color: 'var(--text-primary)',
                              }
                            : { color: 'var(--text-muted)' }
                        }
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            opt.ready ? 'bg-emerald-400' : 'bg-zinc-600'
                          }`}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {selectedEngine !== 'gemini-api' && (
                  <button
                    type="button"
                    onClick={() => void handleLaunchLogin()}
                    disabled={loginLaunching}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition"
                    style={
                      isAccountReady
                        ? { background: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }
                        : { background: 'var(--accent)', color: '#09090b' }
                    }
                  >
                    {loginLaunching ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isAccountReady ? (
                      <UserCheck className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <LogIn className="w-3 h-3" />
                    )}
                    <span>{isAccountReady ? '切換帳號' : '登入帳號'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadStatus()}
                  className="ghost-btn p-1.5 cursor-pointer"
                  title="刷新引擎與額度狀態"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Row 2: Model + Thinking Mode + Live Status */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedModel}
                onChange={(e) => handleModelChange(e.target.value)}
                className="flex-1 min-w-[190px] rounded-lg px-2.5 py-1.5 text-[11.5px] bg-black/25 outline-none cursor-pointer"
                style={{
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
                title="選擇要調用的 Gemini 模型"
              >
                <option value="gemini-4-neon" style={{ background: '#111114' }}>
                  Gemini 4 Neon（主力首選）
                </option>
                <option value="gemini-4-hydrogen" style={{ background: '#111114' }}>
                  Gemini 4 Hydrogen（輕量高速）
                </option>
                <option value="gemini-4-carbon" style={{ background: '#111114' }}>
                  Gemini 4 Carbon（頂級深推理）
                </option>
                {selectedEngine === 'gemini-api' && (
                  <option value="gemini-3.5-flash-lite" style={{ background: '#111114' }}>
                    Gemini 3.5 Flash-Lite（極致省 Token）
                  </option>
                )}
              </select>

              <select
                value={thinkingMode}
                onChange={(e) =>
                  handleThinkingChange(e.target.value as 'auto' | 'low' | 'medium' | 'high')
                }
                className="rounded-lg px-2.5 py-1.5 text-[11.5px] bg-black/25 outline-none cursor-pointer"
                style={{
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
                title="選擇思考強度模式"
              >
                <option value="auto" style={{ background: '#111114' }}>
                  思考模式：自動自適應（低/中/高）
                </option>
                <option value="low" style={{ background: '#111114' }}>
                  思考模式：Low（極速省額度）
                </option>
                <option value="medium" style={{ background: '#111114' }}>
                  思考模式：Medium（語文學主力）
                </option>
                <option value="high" style={{ background: '#111114' }}>
                  思考模式：High（深層考釋/西夏文）
                </option>
              </select>

              <label
                className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none px-1"
                style={{ color: 'var(--text-muted)' }}
                title="若當前所選引擎暫時不可用，自動切換備援通道"
              >
                <input
                  type="checkbox"
                  checked={allowApiFallback}
                  onChange={(e) => setAllowApiFallback(e.target.checked)}
                  className="accent-[#e7c98a]"
                />
                <span>自動備援</span>
              </label>
            </div>

            {/* Compact Live Status Line */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSelectedEngineReady ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span className="truncate">
                  {selectedEngine === 'gemini-api'
                    ? account?.hasApiKey
                      ? `就緒：直連官方 Gemini API（${selectedModel} · 思考 ${thinkingMode}）`
                      : '尚未設定 Gemini API Key，請先至「設定」填入，或切至 Antigravity（$0 額度）'
                    : account?.activeEngineLabel || '偵測本機帳號狀態中…'}
                </span>
              </div>
              {selectedEngine !== 'gemini-api' && (
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onBlur={() => void handleSaveEmail()}
                  placeholder="Google 帳號"
                  className="w-[210px] rounded-md px-2 py-0.5 text-[11px] bg-black/20 outline-none"
                  style={{
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                />
              )}
            </div>

            {loginCmd && (
              <div className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 bg-black/30 text-[11px] font-mono">
                <span className="truncate text-emerald-300">{loginCmd}</span>
                <button
                  type="button"
                  onClick={() => void copyText(loginCmd, 'login-cmd', '已複製登入指令，請貼入終端機執行。')}
                  className="ghost-btn px-2 py-0.5 shrink-0 cursor-pointer"
                >
                  複製指令
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl text-[12px] bg-red-500/10 border border-red-500/25 text-red-300">
              {error}
            </div>
          )}
          {toast && (
            <div className="p-3 rounded-xl text-[12px] bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {/* 2. Main @Gemini Command Composer */}
          <div
            className="rounded-xl p-4 space-y-3"
            style={{
              background: 'rgba(255, 255, 255, 0.025)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {/* Target picker row */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="segmented-control text-[11.5px]">
                {(
                  [
                    { id: 'doc', label: '書庫文獻' },
                    { id: 'file', label: '上傳檔案' },
                    { id: 'text', label: '貼上原文' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSourceMode(m.id)}
                    className={`segmented-item px-2.5 py-1 cursor-pointer ${
                      sourceMode === m.id ? 'active' : ''
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {sourceMode === 'doc' && (
                <select
                  value={targetDocId}
                  onChange={(e) => setTargetDocId(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg px-3 py-1.5 text-[12.5px] bg-black/20 outline-none"
                  style={{
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="" style={{ background: '#111114' }}>
                    — 選擇文獻 —
                  </option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id} style={{ background: '#111114' }}>
                      {d.title}
                      {d.pdfInfo
                        ? ` (${d.pdfInfo.translatedUntilPage}/${d.pdfInfo.totalPages} 頁)`
                        : ` (${d.paragraphCount} 段)`}
                    </option>
                  ))}
                </select>
              )}

              {sourceMode === 'file' && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 min-w-[200px] flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] bg-black/20 cursor-pointer hover:bg-white/[0.04]"
                  style={{ border: '1px dashed var(--border-strong)' }}
                >
                  <FileUp className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    {uploadFile ? uploadFile.name : '選擇 PDF / Word (.docx) / MD 檔案…'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.md,.txt"
                    className="hidden"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  />
                </button>
              )}
            </div>

            {sourceMode === 'text' && (
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={3}
                placeholder="貼上外語論文段落，或梵／藏／西夏原典引文…"
                className="w-full rounded-lg p-2.5 text-[12.5px] bg-black/20 outline-none resize-y script-safe"
                style={{ border: '1px solid var(--border-hairline)' }}
              />
            )}

            {/* Quick action chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_COMMANDS.map((cmd) => {
                const active = action === cmd.action;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      setAction(cmd.action);
                      setInstruction(cmd.prompt);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                    style={
                      active
                        ? {
                            background: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }
                        : {
                            background: 'rgba(255,255,255,0.04)',
                            color: 'var(--text-muted)',
                          }
                    }
                  >
                    {cmd.label}
                  </button>
                );
              })}
            </div>

            {/* @Gemini prompt box */}
            <div
              className="rounded-xl p-2.5 space-y-2"
              style={{
                background: 'rgba(0, 0, 0, 0.24)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-start gap-2">
                <span
                  className="px-2 py-0.5 rounded-md text-[11.5px] font-semibold shrink-0 mt-0.5"
                  style={{ background: 'rgba(52, 211, 153, 0.14)', color: '#34d399' }}
                >
                  @Gemini
                </span>
                <textarea
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  rows={2}
                  placeholder="直接對 @Gemini 下達處理指令（例如：翻譯第 1–10 頁並將文中所有藏文 Wylie 生成萊比錫 Gloss）…"
                  className="flex-1 bg-transparent text-[12.5px] leading-relaxed outline-none resize-y"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.05]">
                <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>頁碼範圍（選填）</span>
                  <input
                    type="number"
                    min={1}
                    value={startPage}
                    onChange={(e) => setStartPage(e.target.value)}
                    placeholder="起"
                    className="w-12 rounded px-1.5 py-0.5 text-center bg-white/[0.04] outline-none"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={1}
                    value={endPage}
                    onChange={(e) => setEndPage(e.target.value)}
                    placeholder="迄"
                    className="w-12 rounded px-1.5 py-0.5 text-center bg-white/[0.04] outline-none"
                  />
                  <label className="inline-flex items-center gap-1 ml-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceExisting}
                      onChange={(e) => setReplaceExisting(e.target.checked)}
                      className="accent-[#e7c98a]"
                    />
                    <span>覆蓋原段落</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {runningTaskId && (
                    <button
                      type="button"
                      onClick={handleAbort}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-red-500/15 text-red-300 cursor-pointer hover:bg-red-500/25"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>中止</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={Boolean(runningTaskId)}
                    onClick={() => void handleInstantAtGemini()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12.5px] font-semibold cursor-pointer disabled:opacity-50 transition"
                    style={{
                      background: canAutoRun ? 'var(--accent)' : 'rgba(231, 201, 138, 0.75)',
                      color: '#09090b',
                    }}
                  >
                    {runningTaskId ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{runningTaskId ? '自動處理中…' : '@Gemini 立即自動處理'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Progress Bar & Stream Log */}
            {(runningTaskId || runStatus) && (
              <div className="rounded-xl p-3 bg-emerald-500/[0.06] border border-emerald-500/20 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2 text-emerald-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>{runStatus || '正在透過您的 Gemini 帳號執行…'}</span>
                  </div>
                  {runProgress && (
                    <span className="font-mono text-[11px] text-emerald-300/80">
                      {runProgress.current} / {runProgress.total}
                    </span>
                  )}
                </div>
                {runProgress && runProgress.total > 0 && (
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((runProgress.current / runProgress.total) * 100))}%`,
                      }}
                    />
                  </div>
                )}
                {streamPreview && (
                  <pre
                    className="text-[11px] max-h-28 overflow-y-auto whitespace-pre-wrap break-words m-0 p-2 rounded-lg bg-black/30"
                    style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}
                  >
                    {streamPreview}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* 3. Compact Task Queue with 1-Click @Gemini Run */}
          {tasks.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  任務佇列（{tasks.length}）
                </span>
              </div>
              <div className="space-y-1.5">
                {tasks.map((t) => {
                  const isRunning = runningTaskId === t.id;
                  return (
                    <div
                      key={t.id}
                      onClick={() => setFallbackTaskId(t.id)}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
                      style={{
                        background:
                          fallbackTask?.id === t.id
                            ? 'rgba(255, 255, 255, 0.06)'
                            : 'rgba(255, 255, 255, 0.025)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[12.5px] font-medium truncate">{t.title}</span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] shrink-0"
                            style={{
                              background:
                                t.status === 'completed'
                                  ? 'rgba(16,185,129,0.15)'
                                  : t.status === 'failed'
                                    ? 'rgba(239,68,68,0.15)'
                                    : 'rgba(231,201,138,0.14)',
                              color:
                                t.status === 'completed'
                                  ? '#34d399'
                                  : t.status === 'failed'
                                    ? '#fca5a5'
                                    : 'var(--accent)',
                            }}
                          >
                            {t.status === 'completed'
                              ? '已完成'
                              : t.status === 'in_progress'
                                ? '執行中'
                                : t.status === 'failed'
                                  ? '中斷'
                                  : '待處理'}
                          </span>
                          {t.pageRange && (
                            <span className="text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {t.pageRange}
                            </span>
                          )}
                        </div>
                        {t.resultSummary && (
                          <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                            {t.resultSummary}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(runningTaskId)}
                          onClick={(e) => {
                            e.stopPropagation();
                            void executeTaskAuto(t, 'append');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer disabled:opacity-40 transition"
                          style={{
                            background: 'rgba(52, 211, 153, 0.14)',
                            color: '#34d399',
                          }}
                        >
                          {isRunning ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          <span>@Gemini 執行</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteTask(t.id);
                          }}
                          className="ghost-btn p-1.5 text-zinc-500 hover:text-red-300 cursor-pointer"
                          title="刪除任務"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Collapsible Manual Fallback (Antigravity / Gemini Web) */}
          {fallbackTask && (
            <details className="rounded-xl bg-white/[0.02] border border-white/[0.05] px-3.5 py-2.5">
              <summary
                className="flex items-center justify-between text-[11.5px] cursor-pointer select-none list-none"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>備用工具：複製給 Antigravity 或手動貼回 Gemini 網頁版回覆（{fallbackTask.title.slice(0, 26)}）</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </summary>
              <div className="mt-3 pt-3 border-t border-white/[0.05] space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        fallbackTask.antigravityPrompt,
                        `ag-${fallbackTask.id}`,
                        '已複製 Antigravity 任務指令。',
                      )
                    }
                    className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] cursor-pointer"
                  >
                    {copiedKey === `ag-${fallbackTask.id}` ? (
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>複製 Antigravity 指令</span>
                  </button>
                  <a
                    href="https://gemini.google.com/app"
                    target="_blank"
                    rel="noreferrer"
                    className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px]"
                  >
                    <span>開啟 gemini.google.com</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={3}
                  placeholder="若手動於 Gemini 網頁版取得回覆，可貼回此處自動解析入庫…"
                  className="w-full rounded-lg p-2.5 text-[12px] bg-black/20 outline-none resize-y"
                  style={{ border: '1px solid var(--border-hairline)' }}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={applyingPaste || !pasteText.trim()}
                    onClick={() => void handleApplyFallbackPaste()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11.5px] font-medium bg-emerald-500/20 text-emerald-300 disabled:opacity-40 cursor-pointer"
                  >
                    {applyingPaste ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                    <span>解析寫入閱讀器</span>
                  </button>
                </div>
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
};
