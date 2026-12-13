import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileUp,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  applyBridgePasteApi,
  createBridgeTaskApi,
  deleteBridgeTaskApi,
  dispatchBridgeToAntigravityApi,
  fetchBridgeStatus,
} from '../api';
import type {
  BridgeCapabilities,
  BridgeTaskAction,
  BridgeTaskRecord,
  DocumentSummary,
} from '../types';

interface ZeroTokenBridgeModalProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentSummary[];
  activeDocId?: string | null;
  initialTask?: BridgeTaskRecord | null;
  onDocumentUpdated?: (docId: string) => void;
}

const PRESET_INSTRUCTIONS: Array<{ label: string; action: BridgeTaskAction; text: string }> = [
  {
    label: '全文逐段翻譯＋原頁碼＋腳註',
    action: 'full_translate',
    text: '完整逐段翻譯成繁體中文，保留全部梵文 IAST、藏文威利/Unicode 與西夏文，正文與腳註以 [^編號] 精確同步，每段標註原始頁碼，並優先遵循現行 HMST 規範。',
  },
  {
    label: '更新新版 HMST 並同步萃取規則',
    action: 'update_hmst',
    text: '完整更新全部頁面的中英對照翻譯、原始頁碼與腳註，保留原書籤與筆記，並從最新版 HMST 同步重新萃取 style_guide.json。',
  },
  {
    label: '依 HMST 精修格式／引文與參考文獻',
    action: 'custom_process',
    text: '依據現行 HMST 規範精修本文的梵藏轉寫、學派宗派命名、書名斜體、引著格式與參考文獻條目，保留所有原有段落結構與筆記。',
  },
  {
    label: '長篇文獻綜述（零 Token）',
    action: 'literature_review',
    text: '依照 HMST 體例與考釋史脈絡整理文獻綜述：外國學者採「中文通行譯名（外文原名）」，明確指出核心觀點、強調重點、批判對象與證據強度，文末附 HMST 格式參考文獻。',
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
  const [tab, setTab] = useState<'create' | 'queue'>('create');
  const [caps, setCaps] = useState<BridgeCapabilities | null>(null);
  const [tasks, setTasks] = useState<BridgeTaskRecord[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create form state
  const [sourceMode, setSourceMode] = useState<'doc' | 'file' | 'text'>('doc');
  const [targetDocId, setTargetDocId] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [action, setAction] = useState<BridgeTaskAction>('full_translate');
  const [instruction, setInstruction] = useState(PRESET_INSTRUCTIONS[0].text);
  const [startPage, setStartPage] = useState('');
  const [endPage, setEndPage] = useState('');
  const [pagesPerBatch, setPagesPerBatch] = useState(5);

  // Queue / Paste-back state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [activeBatchIdx, setActiveBatchIdx] = useState<number>(1);
  const [pasteText, setPasteText] = useState('');
  const [pasteMode, setPasteMode] = useState<'append' | 'replace'>('append');
  const [applyingPaste, setApplyingPaste] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadStatus = async (focusTaskId?: string) => {
    setLoading(true);
    try {
      const res = await fetchBridgeStatus();
      setCaps(res.capabilities);
      setTasks(res.tasks);
      if (focusTaskId) {
        setSelectedTaskId(focusTaskId);
        setTab('queue');
      } else if (!selectedTaskId && res.tasks.length > 0) {
        setSelectedTaskId(res.tasks[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法讀取零 Token 橋接狀態。');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (activeDocId && !targetDocId) setTargetDocId(activeDocId);
    if (initialTask) {
      loadStatus(initialTask.id);
    } else {
      loadStatus();
    }
  }, [open, initialTask?.id]);

  if (!open) return null;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const copyText = async (text: string, key: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      showToast(msg);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setError('瀏覽器剪貼簿權限受限，請手動選取複製。');
    }
  };

  const handleCreateTask = async () => {
    setCreating(true);
    setError(null);
    try {
      if (sourceMode === 'doc' && !targetDocId) {
        throw new Error('請先選擇一篇書庫文獻。');
      }
      if (sourceMode === 'file' && !uploadFile) {
        throw new Error('請先選擇要處理的 PDF / Word / Markdown / TXT 檔案。');
      }
      if (sourceMode === 'text' && !rawText.trim()) {
        throw new Error('請貼上欲處理的原文內容。');
      }

      const task = await createBridgeTaskApi({
        docId: sourceMode === 'doc' ? targetDocId : undefined,
        file: sourceMode === 'file' ? uploadFile || undefined : undefined,
        rawText: sourceMode === 'text' ? rawText : undefined,
        title: customTitle.trim() || undefined,
        action,
        instruction,
        startPage: startPage ? Number(startPage) : undefined,
        endPage: endPage ? Number(endPage) : undefined,
        pagesPerBatch,
      });

      setTasks((prev) => [task, ...prev.filter((t) => t.id !== task.id)]);
      setSelectedTaskId(task.id);
      setActiveBatchIdx(1);
      setTab('queue');
      showToast(`已於本機免費提取 ${task.totalPages || 0} 頁並建立零 Token 任務（消耗 0 API Token）！`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '建立零 Token 任務失敗。');
    } finally {
      setCreating(false);
    }
  };

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || tasks[0] || null;
  const currentBatch =
    selectedTask?.geminiWebBatches.find((b) => b.batchIndex === activeBatchIdx) ||
    selectedTask?.geminiWebBatches[0] ||
    null;

  const handleDispatchAntigravity = async (task: BridgeTaskRecord) => {
    setDispatching(true);
    setError(null);
    try {
      const res = await dispatchBridgeToAntigravityApi(task.id);
      setTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
      if (res.dispatched) {
        showToast(res.message);
      } else {
        await copyText(
          task.antigravityPrompt,
          `ag-${task.id}`,
          '已自動複製 Antigravity 專屬指令！請直接貼入 Antigravity 對話框即可零 Token 全自動處理並回寫書庫。',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '派發失敗。');
    } finally {
      setDispatching(false);
    }
  };

  const handleApplyPaste = async () => {
    if (!selectedTask || !pasteText.trim()) return;
    setApplyingPaste(true);
    setError(null);
    try {
      const res = await applyBridgePasteApi(selectedTask.id, {
        pastedContent: pasteText,
        mode: pasteMode,
        batchIndex: currentBatch?.batchIndex,
      });
      setTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
      setPasteText('');
      showToast(`成功解析並寫入 ${res.addedCount} 段雙語內容（消耗 0 API Token）！`);
      onDocumentUpdated?.(res.doc.id);
      // Advance to next unapplied batch automatically
      const nextUnapplied = res.task.geminiWebBatches.find((b) => !b.applied);
      if (nextUnapplied) setActiveBatchIdx(nextUnapplied.batchIndex);
    } catch (err) {
      setError(err instanceof Error ? err.message : '貼回解析失敗。');
    } finally {
      setApplyingPaste(false);
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deleteBridgeTaskApi(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (selectedTaskId === id) setSelectedTaskId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除失敗。');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#34d399',
                border: '1px solid rgba(16, 185, 129, 0.35)',
              }}
            >
              <Zap className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[15px] font-semibold tracking-tight">
                  零 Token 橋接中心（Antigravity × Gemini 網頁版）
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  $0 API 費用
                </span>
              </div>
              <p className="text-[12px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                本機免費提取 PDF/Word 原文，交由 Antigravity 全自動平行處理或 Gemini 網頁版貼回入庫
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs & Capabilities */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
        >
          <div className="flex items-center gap-1">
            <button
              onClick={() => setTab('create')}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors"
              style={
                tab === 'create'
                  ? {
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border-accent)',
                    }
                  : { color: 'var(--text-muted)', border: '1px solid transparent' }
              }
            >
              ＋ 建立零 Token 任務
            </button>
            <button
              onClick={() => setTab('queue')}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors"
              style={
                tab === 'queue'
                  ? {
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border-accent)',
                    }
                  : { color: 'var(--text-muted)', border: '1px solid transparent' }
              }
            >
              執行與貼回佇列 ({tasks.length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {caps?.localPdfExtractSupported && (
              <span className="px-2 py-0.5 rounded-md bg-white/5">✓ macOS PDFKit 本地零費提取</span>
            )}
            {caps?.skillInstalled && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300">
                ✓ Antigravity Skill 已安裝
              </span>
            )}
            <button
              onClick={() => loadStatus()}
              className="p-1 rounded-md hover:bg-white/10"
              title="刷新任務狀態"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="p-3 rounded-xl text-[12.5px] bg-red-500/10 border border-red-500/30 text-red-300">
              {error}
            </div>
          )}
          {toast && (
            <div className="p-3 rounded-xl text-[12.5px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              {toast}
            </div>
          )}

          {tab === 'create' ? (
            <div className="space-y-4">
              {/* Source selector */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'doc', label: '書庫現有文獻', desc: '直接提取已匯入的 PDF 或文章' },
                    { id: 'file', label: '上傳新檔案', desc: 'PDF / Word (.docx) / MD / TXT' },
                    { id: 'text', label: '貼上外語原文', desc: '直接分段打包給 Antigravity / Gemini' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setSourceMode(m.id)}
                    className="p-3 rounded-xl border text-left transition-all"
                    style={
                      sourceMode === m.id
                        ? {
                            background: 'var(--accent-soft)',
                            borderColor: 'var(--border-accent)',
                          }
                        : {
                            background: 'var(--bg-card)',
                            borderColor: 'var(--border-subtle)',
                          }
                    }
                  >
                    <div className="text-[12.5px] font-medium">{m.label}</div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>

              {sourceMode === 'doc' && (
                <div className="space-y-1.5">
                  <label className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    選擇書庫文獻
                  </label>
                  <select
                    value={targetDocId}
                    onChange={(e) => setTargetDocId(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-[13px] border bg-transparent outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="" style={{ background: '#111114' }}>
                      — 請選擇文獻 —
                    </option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id} style={{ background: '#111114' }}>
                        {d.title}
                        {d.pdfInfo ? ` (${d.pdfInfo.totalPages} 頁 PDF)` : ` (${d.paragraphCount} 段)`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {sourceMode === 'file' && (
                <div
                  className="p-4 rounded-xl border border-dashed flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02]"
                  style={{ borderColor: 'var(--border-strong)' }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="flex items-center gap-3">
                    <FileUp className="w-5 h-5" style={{ color: 'var(--accent)' }} />
                    <div>
                      <div className="text-[13px] font-medium">
                        {uploadFile ? uploadFile.name : '點擊選擇 PDF / Word / Markdown / TXT 檔案'}
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        僅於本機提取文字，絕不呼叫計費 API
                      </div>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.md,.txt"
                    className="hidden"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  />
                </div>
              )}

              {sourceMode === 'text' && (
                <div className="space-y-2">
                  <input
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="文獻標題（選填）"
                    className="w-full rounded-xl px-3 py-2 text-[13px] border bg-transparent outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={5}
                    placeholder="貼上外語論文、藏文/梵文/西夏文段落…"
                    className="w-full rounded-xl p-3 text-[12.5px] border bg-transparent outline-none resize-y"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              )}

              {/* Presets + custom instruction */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    處理要求（Antigravity 與 Gemini 網頁版皆會嚴格遵守）
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {PRESET_INSTRUCTIONS.map((p) => (
                      <button
                        key={p.label}
                        onClick={() => {
                          setAction(p.action);
                          setInstruction(p.text);
                        }}
                        className="px-2 py-0.5 rounded-md text-[11px] border hover:bg-white/5 transition-colors"
                        style={{
                          borderColor:
                            action === p.action ? 'var(--border-accent)' : 'var(--border-subtle)',
                          color: action === p.action ? 'var(--accent)' : 'var(--text-muted)',
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl p-3 text-[12.5px] border bg-transparent outline-none resize-y"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>

              {/* Optional page range & batch size */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[11.5px] block mb-1" style={{ color: 'var(--text-muted)' }}>
                    起始頁（留空＝從頭）
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={startPage}
                    onChange={(e) => setStartPage(e.target.value)}
                    placeholder="例：16"
                    className="w-full rounded-lg px-2.5 py-1.5 text-[12.5px] border bg-transparent outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="text-[11.5px] block mb-1" style={{ color: 'var(--text-muted)' }}>
                    結束頁（留空＝至末頁）
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={endPage}
                    onChange={(e) => setEndPage(e.target.value)}
                    placeholder="例：87"
                    className="w-full rounded-lg px-2.5 py-1.5 text-[12.5px] border bg-transparent outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="text-[11.5px] block mb-1" style={{ color: 'var(--text-muted)' }}>
                    Gemini 網頁版每批頁數
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={pagesPerBatch}
                    onChange={(e) => setPagesPerBatch(Number(e.target.value) || 5)}
                    className="w-full rounded-lg px-2.5 py-1.5 text-[12.5px] border bg-transparent outline-none"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <button
                onClick={handleCreateTask}
                disabled={creating}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold transition-all"
                style={{ background: 'var(--accent)', color: '#09090b' }}
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                本機免費提取原文並建立零 Token 任務
              </button>
            </div>
          ) : tasks.length === 0 ? (
            <div className="py-12 text-center space-y-2" style={{ color: 'var(--text-muted)' }}>
              <p className="text-[13px]">目前尚無零 Token 處理任務。</p>
              <button
                onClick={() => setTab('create')}
                className="px-3 py-1.5 rounded-lg text-[12px] border"
                style={{ borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
              >
                立即建立第一個任務
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Task list */}
              <div className="md:col-span-4 space-y-2">
                {tasks.map((t) => {
                  const active = selectedTask?.id === t.id;
                  return (
                    <div
                      key={t.id}
                      onClick={() => {
                        setSelectedTaskId(t.id);
                        setActiveBatchIdx(1);
                      }}
                      className="p-3 rounded-xl border cursor-pointer transition-all"
                      style={
                        active
                          ? {
                              background: 'var(--accent-soft)',
                              borderColor: 'var(--border-accent)',
                            }
                          : {
                              background: 'var(--bg-card)',
                              borderColor: 'var(--border-subtle)',
                            }
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[12.5px] font-medium line-clamp-2">{t.title}</div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTask(t.id);
                          }}
                          className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-300 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span
                          className="px-1.5 py-0.5 rounded"
                          style={{
                            background:
                              t.status === 'completed'
                                ? 'rgba(16,185,129,0.18)'
                                : 'rgba(231,201,138,0.14)',
                            color: t.status === 'completed' ? '#34d399' : 'var(--accent)',
                          }}
                        >
                          {t.status === 'completed'
                            ? '已完成'
                            : t.status === 'in_progress'
                              ? '進行中'
                              : '待處理'}
                        </span>
                        {t.pageRange && <span>{t.pageRange}</span>}
                      </div>
                      {t.resultSummary && (
                        <div className="text-[11px] mt-1 text-emerald-300/90 line-clamp-2">
                          {t.resultSummary}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Selected task execution panel */}
              {selectedTask && (
                <div className="md:col-span-8 space-y-4">
                  {/* Channel 1: Antigravity */}
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{
                      background: 'var(--bg-card)',
                      borderColor: 'var(--border-accent)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                        <h3 className="text-[13px] font-semibold">
                          通道 A：Antigravity 全自動平行處理（最推薦長文／整本 PDF）
                        </h3>
                      </div>
                    </div>
                    <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Antigravity 會直接讀取已提取的本機頁面檔案、平行處理全文並自動回寫進您的 Vyutpatti 書庫與 HMST 規範庫——
                      <strong style={{ color: 'var(--text-primary)' }}>完全不消耗 Gemini API Token</strong>。
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {caps?.antigravityApiReachable && (
                        <button
                          onClick={() => handleDispatchAntigravity(selectedTask)}
                          disabled={dispatching}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold"
                          style={{ background: 'var(--accent)', color: '#09090b' }}
                        >
                          {dispatching ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          直接派發至 Antigravity 執行
                        </button>
                      )}
                      <button
                        onClick={() =>
                          copyText(
                            selectedTask.antigravityPrompt,
                            `ag-${selectedTask.id}`,
                            '已複製 Antigravity 任務指令！請貼到您的 Antigravity 對話框即可自動處理並寫回書庫。',
                          )
                        }
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-medium border transition-colors"
                        style={
                          caps?.antigravityApiReachable
                            ? { borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                            : { background: 'var(--accent)', color: '#09090b', borderColor: 'transparent' }
                        }
                      >
                        {copiedId === `ag-${selectedTask.id}` ? (
                          <ClipboardCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        一鍵複製 Antigravity 任務指令
                      </button>
                    </div>
                  </div>

                  {/* Channel 2: Gemini Web */}
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{
                      background: 'var(--bg-card)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-[13px] font-semibold">
                        通道 B：Gemini 網頁版零 Token 橋接（複製提示詞 → 貼回自動入庫）
                      </h3>
                      <a
                        href="https://gemini.google.com/app"
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[11.5px] hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        開啟 gemini.google.com <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    {selectedTask.geminiWebBatches.length > 0 && (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedTask.geminiWebBatches.map((b) => (
                            <button
                              key={b.batchIndex}
                              onClick={() => setActiveBatchIdx(b.batchIndex)}
                              className="px-2.5 py-1 rounded-lg text-[11.5px] border transition-colors"
                              style={
                                currentBatch?.batchIndex === b.batchIndex
                                  ? {
                                      background: 'var(--accent-soft)',
                                      borderColor: 'var(--border-accent)',
                                      color: 'var(--accent)',
                                    }
                                  : b.applied
                                    ? {
                                        background: 'rgba(16,185,129,0.12)',
                                        borderColor: 'rgba(16,185,129,0.3)',
                                        color: '#34d399',
                                      }
                                    : {
                                        background: 'var(--bg-subtle)',
                                        borderColor: 'var(--border-subtle)',
                                        color: 'var(--text-muted)',
                                      }
                              }
                            >
                              {b.applied ? '✓ ' : ''}#{b.batchIndex} {b.label}
                            </button>
                          ))}
                        </div>

                        {currentBatch && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() =>
                                copyText(
                                  currentBatch.prompt,
                                  `gem-${selectedTask.id}-${currentBatch.batchIndex}`,
                                  `已複製 #${currentBatch.batchIndex}（${currentBatch.label}）完整提示詞（含 HMST 規則），請貼入 Gemini 網頁版！`,
                                )
                              }
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium border hover:bg-white/5"
                              style={{ borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
                            >
                              {copiedId === `gem-${selectedTask.id}-${currentBatch.batchIndex}` ? (
                                <ClipboardCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              複製本批提示詞（{(currentBatch.charCount / 1000).toFixed(1)}K 字元）
                            </button>
                            <button
                              onClick={async () => {
                                await copyText(
                                  currentBatch.prompt,
                                  `gem-${selectedTask.id}-${currentBatch.batchIndex}`,
                                  '已複製提示詞並為您開啟 Gemini 網頁版！',
                                );
                                window.open('https://gemini.google.com/app', '_blank', 'noopener');
                              }}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] border hover:bg-white/5"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> 複製並開啟 Gemini
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {/* Paste back area */}
                    <div className="space-y-2 pt-1">
                      <textarea
                        value={pasteText}
                        onChange={(e) => setPasteText(e.target.value)}
                        rows={5}
                        placeholder="將 Gemini 網頁版回覆的 <<<PAIR ...>>>（或中英交替 Markdown / JSON）完整貼回此處…"
                        className="w-full rounded-xl p-2.5 text-[12px] font-mono border bg-transparent outline-none resize-y"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      />
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-3 text-[12px]">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={pasteMode === 'append'}
                              onChange={() => setPasteMode('append')}
                            />
                            附加到文檔後方
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={pasteMode === 'replace'}
                              onChange={() => setPasteMode('replace')}
                            />
                            覆蓋整個文檔段落
                          </label>
                        </div>
                        <button
                          onClick={handleApplyPaste}
                          disabled={applyingPaste || !pasteText.trim()}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-semibold disabled:opacity-40"
                          style={{ background: '#10b981', color: '#052e16' }}
                        >
                          {applyingPaste ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          解析並零 Token 寫入閱讀器
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
