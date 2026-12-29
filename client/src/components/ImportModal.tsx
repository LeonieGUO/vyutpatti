import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Globe,
  Languages,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  createTextTranslationDocument,
  formatHmstPreview,
  importMarkdownDocument,
  importUrlDocument,
  previewMarkdownImport,
  uploadPdfDocument,
  uploadWordDocument,
} from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import { useI18n } from '../i18n';
import {
  DOMAIN_OPTIONS,
  type AppSettings,
  type DocumentRecord,
  type DomainFocus,
  type FolderRecord,
  type ParagraphItem,
} from '../types';

interface ImportModalProps {
  open: boolean;
  settings: AppSettings;
  folders: FolderRecord[];
  defaultFolderId?: string;
  droppedFile?: File | null;
  onDroppedFileConsumed?: () => void;
  onSendFileToConverter?: (file: File) => void;
  onClose: () => void;
  onDocumentImported: (doc: DocumentRecord, autoTranslateFirstBatch?: boolean) => void;
}

type ImportTab = 'markdown' | 'pdf' | 'word' | 'text' | 'url';

export function ImportModal({
  open,
  settings,
  folders,
  defaultFolderId,
  droppedFile,
  onDroppedFileConsumed,
  onSendFileToConverter,
  onClose,
  onDocumentImported,
}: ImportModalProps) {
  const { t, isEn } = useI18n();
  const [tab, setTab] = useState<ImportTab>('markdown');
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [domain, setDomain] = useState<DomainFocus>('buddhist_philology');
  const [folderId, setFolderId] = useState<string>(defaultFolderId || '');
  const [autoHmst, setAutoHmst] = useState(true);
  const [generatingHmst, setGeneratingHmst] = useState(false);

  // Markdown tab state
  const [markdownText, setMarkdownText] = useState('');
  const [mdFileName, setMdFileName] = useState('');
  const [mdPreview, setMdPreview] = useState<{
    totalParagraphs: number;
    preview: ParagraphItem[];
  } | null>(null);

  // PDF tab state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pagesPerBatch, setPagesPerBatch] = useState(5);

  // Word tab state
  const [wordFile, setWordFile] = useState<File | null>(null);
  const [wordMode, setWordMode] = useState<'auto' | 'translate' | 'bilingual'>('auto');

  // Raw Text tab state
  const [rawText, setRawText] = useState('');
  const [maxCharsPerSection, setMaxCharsPerSection] = useState(4200);

  // URL tab state
  const [articleUrl, setArticleUrl] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draggingOverModal, setDraggingOverModal] = useState(false);

  const mdInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const wordInputRef = useRef<HTMLInputElement | null>(null);
  const modalDragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetForm = useCallback(() => {
    setTitle('');
    setAuthors('');
    setMarkdownText('');
    setMdFileName('');
    setMdPreview(null);
    setPdfFile(null);
    setWordFile(null);
    setWordMode('auto');
    setRawText('');
    setArticleUrl('');
    setError('');
    setDraggingOverModal(false);
    if (mdInputRef.current) mdInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
    if (wordInputRef.current) wordInputRef.current.value = '';
    if (modalDragTimerRef.current) {
      clearTimeout(modalDragTimerRef.current);
      modalDragTimerRef.current = null;
    }
  }, []);

  // Automatically clear all stale state whenever modal closes!
  useEffect(() => {
    if (!open) {
      resetForm();
    } else {
      setFolderId(defaultFolderId || '');
    }
  }, [open, defaultFolderId, resetForm]);

  const loadMarkdownFile = useCallback(async (file: File) => {
    const content = await file.text();
    setMarkdownText(content);
    setMdFileName(file.name);
    setMdPreview(null);
    try {
      const preview = await previewMarkdownImport(content);
      setMdPreview({ totalParagraphs: preview.totalParagraphs, preview: preview.preview });
      if (preview.authors) setAuthors(preview.authors);
    } catch {
      // ignore preview error
    }
  }, []);

  const handleIncomingFile = useCallback(
    async (file: File) => {
      // Always wipe previous file/markdown/title state first so old content never sticks!
      resetForm();
      const lower = file.name.toLowerCase();

      if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        setTab('pdf');
        setPdfFile(file);
        return;
      }

      if (
        lower.endsWith('.docx') ||
        lower.endsWith('.doc') ||
        file.type ===
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        file.type === 'application/msword'
      ) {
        setTab('word');
        setWordFile(file);
        return;
      }

      if (
        lower.endsWith('.md') ||
        lower.endsWith('.markdown') ||
        lower.endsWith('.txt') ||
        file.type.startsWith('text/')
      ) {
        const content = await file.text();
        const hasChinese = /[\u4E00-\u9FFF]{8,}/.test(content);
        const hasForeign = /[A-Za-z]{12,}|[\u0F00-\u0FFF]{6,}|[\u0900-\u097F]{6,}/.test(content);
        if (hasChinese && hasForeign) {
          setTab('markdown');
          await loadMarkdownFile(file);
        } else if (!hasChinese) {
          setTab('text');
          setRawText(content);
        } else {
          setTab('markdown');
          await loadMarkdownFile(file);
        }
        return;
      }

      setError('目前支援拖拽匯入 PDF（.pdf）、Word（.docx / .doc）、Markdown（.md）或純文字（.txt）。');
    },
    [loadMarkdownFile, resetForm],
  );

  useEffect(() => {
    if (open && droppedFile) {
      void handleIncomingFile(droppedFile).finally(() => {
        onDroppedFileConsumed?.();
      });
    }
  }, [open, droppedFile, handleIncomingFile, onDroppedFileConsumed]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  useModalEscape(open, handleClose);

  if (!open) return null;

  const handlePreviewMd = async () => {
    if (!markdownText.trim()) return;
    setError('');
    try {
      const preview = await previewMarkdownImport(markdownText);
      setMdPreview({ totalParagraphs: preview.totalParagraphs, preview: preview.preview });
      if (preview.authors && !authors) setAuthors(preview.authors);
    } catch (err) {
      setError(err instanceof Error ? err.message : '預覽失敗');
    }
  };

  const handleSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      if (tab === 'markdown') {
        if (!markdownText.trim()) {
          throw new Error('請貼上或拖拽雙語 Markdown 內容。');
        }
        const doc = await importMarkdownDocument({
          markdown: markdownText,
          title: title || undefined,
          authors: authors || undefined,
          domain,
          folderId: folderId || undefined,
          autoHmst,
        });
        resetForm();
        onDocumentImported(doc, false);
        onClose();
      } else if (tab === 'pdf') {
        if (!pdfFile) {
          throw new Error('請先選擇或拖拽要上傳的 PDF 論文檔案。');
        }
        const doc = await uploadPdfDocument({
          file: pdfFile,
          title: title || undefined,
          authors: authors || undefined,
          domain,
          folderId: folderId || undefined,
          pagesPerBatch,
          autoHmst,
        });
        resetForm();
        onDocumentImported(doc, Boolean(settings.hasApiKey));
        onClose();
      } else if (tab === 'word') {
        if (!wordFile) {
          throw new Error('請先選擇或拖拽 Word 檔案（.docx / .doc）。');
        }
        const res = await uploadWordDocument({
          file: wordFile,
          title: title || undefined,
          authors: authors || undefined,
          domain,
          folderId: folderId || undefined,
          mode: wordMode,
          autoHmst,
        });
        resetForm();
        onDocumentImported(res.document, res.needsTranslation && Boolean(settings.hasApiKey));
        onClose();
      } else if (tab === 'text') {
        if (!rawText.trim()) {
          throw new Error('請貼上外語論文原文內容。');
        }
        const doc = await createTextTranslationDocument({
          text: rawText,
          title: title || undefined,
          authors: authors || undefined,
          domain,
          folderId: folderId || undefined,
          maxCharsPerSection,
          autoHmst,
        });
        resetForm();
        onDocumentImported(doc, Boolean(settings.hasApiKey));
        onClose();
      } else {
        if (!articleUrl.trim()) {
          throw new Error('請貼上博客或學術網頁的文章網址。');
        }
        const normalizedUrl = /^https?:\/\//i.test(articleUrl.trim())
          ? articleUrl.trim()
          : `https://${articleUrl.trim()}`;
        const doc = await importUrlDocument({
          url: normalizedUrl,
          title: title || undefined,
          domain,
          folderId: folderId || undefined,
          autoHmst,
        });
        resetForm();
        onDocumentImported(doc, Boolean(settings.hasApiKey));
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯入失敗');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border overflow-hidden relative"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: draggingOverModal ? 'var(--accent)' : 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'copy';
          setDraggingOverModal(true);
          if (modalDragTimerRef.current) clearTimeout(modalDragTimerRef.current);
          modalDragTimerRef.current = setTimeout(() => {
            setDraggingOverModal(false);
            modalDragTimerRef.current = null;
          }, 300);
        }}
        onDrop={(e) => {
          if (modalDragTimerRef.current) {
            clearTimeout(modalDragTimerRef.current);
            modalDragTimerRef.current = null;
          }
          setDraggingOverModal(false);
          if (!e.dataTransfer?.files?.length) return;
          e.preventDefault();
          e.stopPropagation();
          const f = e.dataTransfer.files[0];
          if (f) void handleIncomingFile(f);
        }}
      >
        {draggingOverModal && (
          <div
            onClick={() => setDraggingOverModal(false)}
            className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 backdrop-blur-md border-2 border-dashed rounded-2xl"
            style={{
              backgroundColor: 'rgba(9, 9, 11, 0.86)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <FileUp className="w-10 h-10 pointer-events-none" />
            <div className="text-base font-bold pointer-events-none">
              {t('放開滑鼠，載入 PDF / Word (.docx) / Markdown', 'Drop file to load PDF / Word (.docx) / Markdown')}
            </div>
            <div className="text-xs opacity-80 pointer-events-none">
              {t('系統將自動清空舊內容並切換至對應匯入分頁', 'Automatically clears stale content and switches to the matching import tab')}
            </div>
          </div>
        )}

        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3">
            <img
              src="/vyutpatti-cover.jpg"
              alt="Vyutpatti"
              className="w-9 h-9 rounded-xl object-cover border"
              style={{ borderColor: 'rgba(231, 201, 138, 0.35)' }}
            />
            <div>
              <h2 className="text-base font-bold m-0" style={{ color: 'var(--text-primary)' }}>
                {t('Vyutpatti · 論文匯入與雙語轉譯工作台', 'Vyutpatti · Paper Import & Translation Workbench')}
              </h2>
              <p className="text-xs mt-0.5 m-0" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '支援直接拖拽 PDF、Word（.docx / .doc）、雙語 Markdown 或外語文本（目前翻譯目標：中文）',
                  'Drag & drop PDF, Word (.docx / .doc), bilingual Markdown, or source texts (Active translation target: Scholarly English)',
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 px-5 py-3 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          {[
            { id: 'markdown', label: t('雙語 .md', 'Bilingual .md'), icon: FileCode2, sub: t('已有原文/譯文', 'Pre-aligned pairs') },
            { id: 'pdf', label: t('PDF 轉譯', 'PDF Import'), icon: FileUp, sub: t('分頁批次雙語', 'Page-by-page') },
            { id: 'word', label: t('Word 文檔', 'Word Doc'), icon: FileSpreadsheet, sub: '.docx / .doc' },
            { id: 'text', label: t('外語文本', 'Raw Text'), icon: Languages, sub: t('貼上自動分節', 'Auto-segmented') },
            { id: 'url', label: t('博客網頁', 'Web / Blog'), icon: Globe, sub: t('網址擷取翻譯', 'Fetch from URL') },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as ImportTab);
                  setError('');
                }}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div className="text-[10px] opacity-75 truncate">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Shared Metadata + HMST Controls */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t(
                    '文獻標題（留空將由 AI 自動按 HMST 藏學引著格式生成）',
                    'Document Title (leave blank for automatic HMST citation formatting)',
                  )}
                </label>
                <button
                  type="button"
                  disabled={
                    generatingHmst ||
                    (!markdownText.trim() && !rawText.trim() && !articleUrl.trim())
                  }
                  onClick={async () => {
                    setGeneratingHmst(true);
                    setError('');
                    try {
                      const res = await formatHmstPreview({
                        rawText:
                          (tab === 'markdown' ? markdownText : rawText).slice(0, 3800) ||
                          undefined,
                        fallbackTitle: title || undefined,
                        sourceUrl: tab === 'url' ? articleUrl : undefined,
                      });
                      setTitle(res.hmstTitle);
                      if (res.authors) setAuthors(res.authors);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'HMST 標題生成失敗');
                    } finally {
                      setGeneratingHmst(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {generatingHmst ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{t('AI 生成 HMST 標題', 'Generate HMST Title')}</span>
                </button>
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例：Dorji Wangchuk, Hamburg Manual of Style for Tibetology (HMST), version of November 3, 2026 (Hamburg: Universität Hamburg, 2026)."
                className="w-full rounded-lg border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
              <label
                className="inline-flex items-center gap-2 mt-1.5 text-[11px] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <input
                  type="checkbox"
                  checked={autoHmst}
                  onChange={(e) => setAutoHmst(e.target.checked)}
                  className="accent-[#e7c98a]"
                />
                <span>
                  {isEn
                    ? 'Auto-format citation title via HMST (Hamburg Manual of Style for Tibetology) on import'
                    : '匯入時自動由 AI 按 HMST（Hamburg Manual of Style for Tibetology）規範設定標題'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  {t('研究領域', 'Research Domain')}
                </label>
                <select
                  value={domain}
                  onChange={(e) => setDomain(e.target.value as DomainFocus)}
                  className="w-full rounded-lg border px-3 py-2 text-xs focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {DOMAIN_OPTIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  {t('歸類收藏夾', 'Folder')}
                </label>
                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="">未分類</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      📁 {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {tab === 'markdown' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  雙語 Markdown 內容{mdFileName ? `（已載入：${mdFileName}）` : '（可直接拖拽 .md 至此）'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={mdInputRef}
                    type="file"
                    accept=".md,.markdown,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setTitle('');
                        void loadMarkdownFile(f);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => mdInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    選擇 .md 檔
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePreviewMd()}
                    className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--accent)',
                      backgroundColor: 'var(--accent-soft)',
                    }}
                  >
                    預覽分段對齊
                  </button>
                </div>
              </div>

              <textarea
                value={markdownText}
                onChange={(e) => {
                  setMarkdownText(e.target.value);
                  setMdPreview(null);
                }}
                rows={7}
                placeholder={`可直接拖拽 .md 檔案或貼上「一段原文、一段繁體中文」的雙語 Markdown（支援標題、引文與 \`\`\`gloss 區塊）…`}
                className="w-full rounded-xl border p-3 text-xs leading-relaxed focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-mono)',
                }}
              />

              {mdPreview && (
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--gold)' }}>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      偵測到 {mdPreview.totalParagraphs} 個雙語對齊單元（預覽前 {mdPreview.preview.length} 段）：
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto text-[11px]">
                    {mdPreview.preview.map((p) => (
                      <div
                        key={p.id}
                        className="p-2 rounded-lg border"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                          原文：{p.source || '（無）'}
                        </div>
                        <div className="truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          譯文：{p.translation || '（無）'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'pdf' && (
            <div className="space-y-4">
              <div
                onClick={() => pdfInputRef.current?.click()}
                className="rounded-2xl border-2 border-dashed p-7 text-center cursor-pointer transition hover:opacity-85"
                style={{
                  borderColor: pdfFile ? 'var(--accent)' : 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPdfFile(f);
                    e.target.value = '';
                  }}
                />
                <FileText
                  className="w-8 h-8 mx-auto mb-2"
                  style={{ color: pdfFile ? 'var(--accent)' : 'var(--text-muted)' }}
                />
                {pdfFile ? (
                  <div>
                    <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {pdfFile.name}
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      {(pdfFile.size / 1024 / 1024).toFixed(2)} MB · 點擊或再拖入新檔即可更換
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      點擊選擇或直接拖拽學術論文 PDF 至此
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      上傳後將自動切片並由 Gemini 原生解析，逐段輸出「一段原文、一段繁中」
                    </div>
                  </div>
                )}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    內部自動分批大小（背景自動續譯全文）
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    建議每批 5 頁以確保零遺漏；系統會自動連續譯完所有頁數，無需手動點擊下一批（可隨時暫停）
                  </div>
                </div>
                <select
                  value={pagesPerBatch}
                  onChange={(e) => setPagesPerBatch(Number(e.target.value))}
                  className="rounded-lg border px-3 py-1.5 text-xs cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {[2, 3, 5, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      每次 {n} 頁
                    </option>
                  ))}
                </select>
              </div>

              {pdfFile && onSendFileToConverter && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.06)',
                    borderColor: 'rgba(231, 201, 138, 0.25)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>
                    只想把此 PDF 裡的舊西夏字體轉為 Unicode 並輸出（不匯入論文）？
                  </span>
                  <button
                    type="button"
                    onClick={() => onSendFileToConverter(pdfFile)}
                    className="px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'rgba(231, 201, 138, 0.16)',
                      color: 'var(--accent)',
                    }}
                  >
                    送往西夏字體轉換器 →
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'word' && (
            <div className="space-y-4">
              <div
                onClick={() => wordInputRef.current?.click()}
                className="rounded-2xl border-2 border-dashed p-7 text-center cursor-pointer transition hover:opacity-85"
                style={{
                  borderColor: wordFile ? 'var(--accent)' : 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <input
                  ref={wordInputRef}
                  type="file"
                  accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setWordFile(f);
                    e.target.value = '';
                  }}
                />
                <FileSpreadsheet
                  className="w-8 h-8 mx-auto mb-2"
                  style={{ color: wordFile ? 'var(--accent)' : 'var(--text-muted)' }}
                />
                {wordFile ? (
                  <div>
                    <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {wordFile.name}
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      {(wordFile.size / 1024).toFixed(1)} KB · 完整保留標題、斜體 IAST、藏文／西夏文 Unicode
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      點擊選擇或直接拖拽 Word 文檔（.docx / .doc）至此
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      自動提取結構化段落與斜體轉寫；純外語稿件自動由 Gemini 分節翻譯，已有雙語稿件則直接對齊匯入
                    </div>
                  </div>
                )}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    Word 內容處理方式
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    預設自動偵測文檔是否已經包含中譯；您也可手動指定
                  </div>
                </div>
                <select
                  value={wordMode}
                  onChange={(e) =>
                    setWordMode(e.target.value as 'auto' | 'translate' | 'bilingual')
                  }
                  className="rounded-lg border px-3 py-1.5 text-xs cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="auto">自動偵測（推薦）</option>
                  <option value="translate">純外語論文 → 自動翻譯成繁中</option>
                  <option value="bilingual">已有雙語對照 → 直接匯入閱讀</option>
                </select>
              </div>

              {wordFile && onSendFileToConverter && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.06)',
                    borderColor: 'rgba(231, 201, 138, 0.25)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>
                    只想把整份 Word 的西夏舊字體轉成 Unicode 並輸出新 .docx？
                  </span>
                  <button
                    type="button"
                    onClick={() => onSendFileToConverter(wordFile)}
                    className="px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'rgba(231, 201, 138, 0.16)',
                      color: 'var(--accent)',
                    }}
                  >
                    直接轉送至西夏字體轉換器 →
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'text' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  貼上外語原文／OCR 文本（自動分章節翻譯為一段原文、一段繁體中文）
                </label>
                <select
                  value={maxCharsPerSection}
                  onChange={(e) => setMaxCharsPerSection(Number(e.target.value))}
                  className="rounded-md border px-2 py-1 text-[11px] cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value={3000}>精細分節（約 3000 字元/節）</option>
                  <option value={4200}>標準分節（約 4200 字元/節）</option>
                  <option value={6500}>長節模式（約 6500 字元/節）</option>
                </select>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={8}
                placeholder="貼上英文、德文、法文、日文、梵語、藏語或西夏語學術論文原文，系統會自動修復 PDF 斷行並按章節分批翻譯…"
                className="w-full rounded-xl border p-3 text-xs leading-relaxed focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-source-stack)',
                }}
              />
            </div>
          )}

          {tab === 'url' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  貼上博客單篇文章網址（自動擷取正文並交由 Gemini 逐段雙語轉譯）
                </label>
                <input
                  type="url"
                  value={articleUrl}
                  onChange={(e) => setArticleUrl(e.target.value)}
                  placeholder="貼上學術博客、期刊網頁或開放取用文章網址（https://...）"
                  className="w-full rounded-xl border px-3.5 py-2.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                  }}
                />
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div className="font-medium" style={{ color: 'var(--accent)' }}>
                  支援自動擷取學術網頁與博客全文
                </div>
                <p className="leading-relaxed">
                  貼上任意公開學術博客、開放期刊文章或研究專欄網址後，系統將自動清理版面雜訊、保留梵／藏／西夏原文轉寫並切段供雙語精讀。
                </p>
              </div>
            </div>
          )}

          {!settings.hasApiKey && tab !== 'markdown' && (
            <div
              className="rounded-xl px-3.5 py-2.5 text-xs"
              style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
            >
              提醒：您尚未設定 Gemini API Key，建立文獻後請於右上角「設定」填入 API Key 即可開始自動轉譯。
            </div>
          )}

          {error && (
            <div
              className="rounded-xl px-3.5 py-2.5 text-xs"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-2 px-5 py-3.5 border-t shrink-0"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            title="清空目前表單與已載入檔案"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>清空內容</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-full border text-xs cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {tab === 'markdown'
                  ? '匯入並開始對讀'
                  : tab === 'pdf'
                    ? '上傳 PDF 並翻譯首批頁面'
                    : tab === 'word'
                      ? '解析 Word 並匯入／翻譯'
                      : tab === 'url'
                        ? '擷取文章並開始雙語翻譯'
                        : '建立分節並開始翻譯第 1 節'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
