import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  FileUp,
  Loader2,
  RefreshCw,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import {
  convertTangutFileApi,
  convertTangutTextApi,
  fetchTangutConverterMeta,
  type TangutConverterMeta,
  type TangutFileConvertResult,
  type TangutFontOverrideScheme,
  type TangutFontScheme,
  type TangutTextConvertResult,
} from '../api';
import { useI18n } from '../i18n';

interface TangutConverterViewProps {
  droppedFile?: File | null;
  onDroppedFileConsumed?: () => void;
  onSendToGloss?: (tangutText: string) => void;
}

const DEFAULT_SCHEMES: Array<{ id: TangutFontScheme; label: string; desc: string }> = [
  { id: 'auto', label: '自動偵測 (Auto)', desc: 'Word / PDF 依字體名稱辨識不誤傷中文' },
  { id: 'unicode', label: 'Unicode 標準西夏文 (Tangut N4694 / Noto Serif Tangut)', desc: 'U+17000–U+18D7F 標準碼位' },
  { id: 'jys', label: '景永時西夏字體 (西夏字体)', desc: '大陸學界常見 Word 舊字體' },
  { id: 'tw_tangut', label: '台灣 tangut 字體 (TW)', desc: '台灣學界常見 CJK 映射字體' },
  { id: 'tw_xmxh', label: '台灣新明細黑西夏字體 (PUA)', desc: '私用區碼位映射字體' },
  { id: 'lid', label: '李範文《夏漢字典》編號 (L08-xxxx)', desc: '夏漢字典 2008 序號' },
];

const SCHEME_SHORT_LABEL: Record<TangutFontScheme, string> = {
  auto: '自動偵測',
  unicode: 'Unicode 標準西夏文',
  jys: '景永時字體',
  tw_tangut: '台灣 tangut 字體',
  tw_xmxh: '台灣新明細黑',
  lid: '李範文序號 (L08)',
};

const WORD_FONT_STORAGE_KEY = 'vyutpatti.converter.outputWordFont';

const WORD_UNICODE_FONTS = [
  { value: 'Tangut N4694', label: 'Tangut N4694（預設推薦）' },
  { value: 'Noto Serif Tangut', label: 'Noto Serif Tangut（思源西夏宋體）' },
  { value: 'BabelStone Tangut', label: 'BabelStone Tangut' },
  { value: 'Tangut Yinchuan', label: 'Tangut Yinchuan（銀川體）' },
];

export function TangutConverterView({
  droppedFile,
  onDroppedFileConsumed,
  onSendToGloss,
}: TangutConverterViewProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'text' | 'file'>('text');
  const [meta, setMeta] = useState<TangutConverterMeta | null>(null);
  const [sourceFont, setSourceFont] = useState<TangutFontScheme>('auto');
  const [targetFont, setTargetFont] = useState<Exclude<TangutFontScheme, 'auto'>>('unicode');

  // Text mode states
  const [inputText, setInputText] = useState('');
  const [textResult, setTextResult] = useState<TangutTextConvertResult | null>(null);
  const [textLoading, setTextLoading] = useState(false);

  // File mode states
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileResult, setFileResult] = useState<TangutFileConvertResult | null>(null);
  const [fontOverrides, setFontOverrides] = useState<Record<string, TangutFontOverrideScheme>>({});
  const [outputWordFont, setOutputWordFont] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(WORD_FONT_STORAGE_KEY);
      if (saved && WORD_UNICODE_FONTS.some((f) => f.value === saved)) return saved;
    } catch {
      // ignore
    }
    return 'Tangut N4694';
  });
  const [showFontInventory, setShowFontInventory] = useState(false);
  const [renderJysGlyphs, setRenderJysGlyphs] = useState(true);
  const [fileLoading, setFileLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchTangutConverterMeta()
      .then((m) => setMeta(m))
      .catch(() => null);
  }, []);

  const schemes = meta?.schemes || DEFAULT_SCHEMES;
  const targetSchemes = schemes.filter((s) => s.id !== 'auto') as Array<{
    id: Exclude<TangutFontScheme, 'auto'>;
    label: string;
    desc: string;
  }>;

  const runTextConvert = useCallback(
    async (text: string, src: TangutFontScheme, tgt: Exclude<TangutFontScheme, 'auto'>) => {
      if (!text.trim()) {
        setTextResult(null);
        setError(null);
        return;
      }
      setTextLoading(true);
      setError(null);
      try {
        const res = await convertTangutTextApi({ text, sourceFont: src, targetFont: tgt });
        setTextResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : '轉換失敗');
      } finally {
        setTextLoading(false);
      }
    },
    [],
  );

  // Live debounced conversion in text mode
  useEffect(() => {
    if (mode !== 'text') return;
    const timer = window.setTimeout(() => {
      void runTextConvert(inputText, sourceFont, targetFont);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [inputText, sourceFont, targetFont, mode, runTextConvert]);

  const runFileConvert = useCallback(
    async (
      file: File,
      src: TangutFontScheme,
      tgt: Exclude<TangutFontScheme, 'auto'>,
      overrides: Record<string, TangutFontOverrideScheme>,
      wordFont: string,
    ) => {
      setSelectedFile(file);
      setFileLoading(true);
      setError(null);
      try {
        const res = await convertTangutFileApi({
          file,
          sourceFont: src,
          targetFont: tgt,
          fontOverrides: overrides,
          outputWordFont: tgt === 'unicode' ? wordFont : undefined,
        });
        setFileResult(res);
        // Auto-expand the per-font mapping inspector when 0 chars were auto-converted so user can pick their custom font immediately
        if (res.convertedCount === 0 && res.allFontsInDoc && res.allFontsInDoc.length > 0) {
          setShowFontInventory(true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '檔案轉換失敗');
      } finally {
        setFileLoading(false);
      }
    },
    [],
  );

  // Consume files dropped anywhere on the window while in converter view (or forwarded from ImportModal)
  useEffect(() => {
    if (!droppedFile) return;
    setMode('file');
    setFontOverrides({});
    setFileResult(null);
    setShowFontInventory(false);
    void runFileConvert(droppedFile, sourceFont, targetFont, {}, outputWordFont);
    onDroppedFileConsumed?.();
  }, [droppedFile, onDroppedFileConsumed, runFileConvert, sourceFont, targetFont, outputWordFont]);

  const handleSwapDirection = () => {
    const resolvedSrc =
      sourceFont === 'auto'
        ? textResult?.detectedSource || fileResult?.detectedSource || 'jys'
        : sourceFont;
    if (resolvedSrc === targetFont) return;
    setSourceFont(targetFont);
    setTargetFont(resolvedSrc);
    if (mode === 'text' && textResult?.output) {
      setInputText(textResult.output);
    } else if (mode === 'file' && selectedFile) {
      setFontOverrides({});
      void runFileConvert(selectedFile, targetFont, resolvedSrc, {}, outputWordFont);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setMode('file');
      setFontOverrides({});
      setFileResult(null);
      setShowFontInventory(false);
      void runFileConvert(f, sourceFont, targetFont, {}, outputWordFont);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setMode('file');
      setFontOverrides({});
      setFileResult(null);
      setShowFontInventory(false);
      void runFileConvert(f, sourceFont, targetFont, {}, outputWordFont);
    }
    e.target.value = '';
  };

  const handleFontOverrideChange = (fontName: string, value: string) => {
    if (!selectedFile) return;
    const next = { ...fontOverrides };
    if (value === 'auto') {
      delete next[fontName];
    } else {
      next[fontName] = value as TangutFontOverrideScheme;
    }
    setFontOverrides(next);
    void runFileConvert(selectedFile, sourceFont, targetFont, next, outputWordFont);
  };

  const handleResetOverrides = () => {
    if (!selectedFile) return;
    setFontOverrides({});
    void runFileConvert(selectedFile, sourceFont, targetFont, {}, outputWordFont);
  };

  const handleDownloadFile = () => {
    if (!fileResult) return;
    const binStr = atob(fileResult.outputBase64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: fileResult.outputMime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileResult.outputFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyOutput = async (content: string) => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const clearFileState = () => {
    setSelectedFile(null);
    setFileResult(null);
    setFontOverrides({});
    setShowFontInventory(false);
    setError(null);
  };

  const activeOutput = mode === 'text' ? textResult?.output || '' : fileResult?.output || '';
  const activeStats = mode === 'text' ? textResult : fileResult;
  const overrideCount = Object.keys(fontOverrides).length;

  return (
    <div
      className="min-h-full max-w-6xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Shared hidden file input so picking Word / PDF works from BOTH Text and File tabs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.doc,.pdf,.txt,.md,.csv,.tsv,.html,.json"
        onChange={handleFilePick}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono tracking-wider uppercase mb-1.5" style={{ color: 'var(--accent)' }}>
            <Type className="w-3.5 h-3.5" />
            <span>Tangut Font Converter · V{meta?.version || '1.5'}</span>
            <span className="opacity-40">·</span>
            <span style={{ color: 'var(--text-muted)' }}>{t('0 Token 本機轉換引擎', '0-Token Offline Engine')}</span>
          </div>
          <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
            {t('西夏語字體轉換器', 'Tangut Font Converter')}
          </h1>
          <p className="text-[12.5px] mt-1 m-0" style={{ color: 'var(--text-secondary)' }}>
            {t(
              '支援景永時（西夏字体）、台灣 tangut、新明細黑、李範文《夏漢字典》編號與 Unicode 標準西夏文互轉；支援整份 Word (.docx/.doc) 保留排版輸出新 Word，以及字體感知 PDF 轉換。',
              'Convert between Jing Yongshi (JYS), Taiwan tangut, XMXH, Li Fanwen IDs, and Unicode Tangut—supports full Word (.docx/.doc) layout-preserving export and font-aware PDF conversion.',
            )}
          </p>
        </div>

        {/* Apple-style Segmented Control for Text vs File */}
        <div
          className="inline-flex items-center p-1 rounded-xl"
          style={{ backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setMode('text')}
            className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-all cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: mode === 'text' ? 'rgba(255,255,255,0.12)' : 'transparent',
              color: mode === 'text' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <Type className="w-3.5 h-3.5" />
            <span>{t('貼上文字轉換', 'Text Converter')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('file')}
            className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-all cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: mode === 'file' ? 'rgba(231, 201, 138, 0.18)' : 'transparent',
              color: mode === 'file' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>{t('整份 Word / PDF 轉換輸出', 'Word / PDF Batch Convert')}</span>
          </button>
        </div>
      </div>

      {/* Direction & Scheme Bar */}
      <div
        className="rounded-2xl p-4 flex flex-wrap items-center gap-3"
        style={{
          backgroundColor: 'rgba(255,255,255,0.03)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
            來源字體 / 編碼
          </label>
          <select
            value={sourceFont}
            onChange={(e) => {
              const next = e.target.value as TangutFontScheme;
              setSourceFont(next);
              if (mode === 'file' && selectedFile) {
                void runFileConvert(selectedFile, next, targetFont, fontOverrides, outputWordFont);
              }
            }}
            className="w-full rounded-lg px-3 py-2 text-[13px] outline-none cursor-pointer"
            style={{
              backgroundColor: 'rgba(255,255,255,0.06)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {schemes.map((s) => (
              <option key={s.id} value={s.id} style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleSwapDirection}
          title="對調來源與目標字體"
          className="mt-4 w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0"
          style={{
            backgroundColor: 'rgba(255,255,255,0.06)',
            color: 'var(--accent)',
          }}
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
            目標字體 / 編碼
          </label>
          <select
            value={targetFont}
            onChange={(e) => {
              const next = e.target.value as Exclude<TangutFontScheme, 'auto'>;
              setTargetFont(next);
              if (mode === 'file' && selectedFile) {
                void runFileConvert(selectedFile, sourceFont, next, fontOverrides, outputWordFont);
              }
            }}
            className="w-full rounded-lg px-3 py-2 text-[13px] outline-none cursor-pointer"
            style={{
              backgroundColor: 'rgba(255,255,255,0.06)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {targetSchemes.map((s) => (
              <option key={s.id} value={s.id} style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Preset Chips + Quick Word/PDF Upload Button */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11.5px]" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>常用預設：</span>
            {[
              { label: 'Word 智慧偵測 → Unicode', src: 'auto' as const, tgt: 'unicode' as const },
              { label: '景永時 → Unicode', src: 'jys' as const, tgt: 'unicode' as const },
              { label: '台灣 tangut → Unicode', src: 'tw_tangut' as const, tgt: 'unicode' as const },
              { label: '新明細黑 → Unicode', src: 'tw_xmxh' as const, tgt: 'unicode' as const },
              { label: 'Unicode → 景永時', src: 'unicode' as const, tgt: 'jys' as const },
              { label: 'Unicode → 李範文編號', src: 'unicode' as const, tgt: 'lid' as const },
            ].map((preset) => {
              const active = sourceFont === preset.src && targetFont === preset.tgt;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSourceFont(preset.src);
                    setTargetFont(preset.tgt);
                    if (mode === 'file' && selectedFile) {
                      void runFileConvert(selectedFile, preset.src, preset.tgt, fontOverrides, outputWordFont);
                    }
                  }}
                  className="px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'rgba(231, 201, 138, 0.16)' : 'rgba(255,255,255,0.04)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
            style={{
              backgroundColor: 'rgba(231, 201, 138, 0.14)',
              color: 'var(--accent)',
              border: '1px solid rgba(231, 201, 138, 0.28)',
            }}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>選擇 Word / PDF 整份轉 Unicode</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl px-4 py-3 text-[12.5px] flex items-center gap-2"
          style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)', color: '#fca5a5' }}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Mode 1: Text Workspace */}
      {mode === 'text' && (
        <div className="space-y-4">
          {/* Prominent quick-drop bar for Word/PDF right in Text mode */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors"
            style={{
              backgroundColor: isDragging ? 'rgba(231, 201, 138, 0.12)' : 'rgba(231, 201, 138, 0.05)',
              border: `1px dashed ${isDragging ? 'rgba(231, 201, 138, 0.65)' : 'rgba(231, 201, 138, 0.28)'}`,
            }}
          >
            <div className="flex items-center gap-2.5 text-[12.5px]">
              <FileUp className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span style={{ color: 'var(--text-primary)' }}>
                <strong>整份 Word (.docx / .doc) 或 PDF 西夏字體轉 Unicode？</strong>
                <span className="ml-1.5" style={{ color: 'var(--text-secondary)' }}>
                  直接把檔案拖進此視窗任何位置，或點此選擇檔案（僅轉西夏字體、100% 保留原有中文排版與表格並輸出新 Word）。
                </span>
              </span>
            </div>
            <span
              className="px-2.5 py-1 rounded-md text-[11.5px] font-medium shrink-0"
              style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
            >
              點此上傳 Word / PDF
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Input Pane */}
            <div
              className="rounded-2xl p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'rgba(255,255,255,0.025)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  原始西夏文字（貼上或拖入檔案）
                </span>
                <div className="flex items-center gap-2">
                  {(sourceFont === 'jys' ||
                    (sourceFont === 'auto' && textResult?.detectedSource === 'jys') ||
                    targetFont === 'jys') && (
                    <button
                      type="button"
                      onClick={() => setRenderJysGlyphs((v) => !v)}
                      title="切換以景永時 XXZT 字體渲染西夏字形，或顯示底層原始漢字編碼"
                      className="ghost-btn px-2 py-1 text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        color: renderJysGlyphs ? 'var(--accent)' : 'var(--text-muted)',
                        backgroundColor: renderJysGlyphs ? 'rgba(231, 201, 138, 0.14)' : 'transparent',
                      }}
                    >
                      <span>{renderJysGlyphs ? 'XXZT 字形預覽：開' : 'XXZT 字形預覽：關'}</span>
                    </button>
                  )}
                  {inputText && (
                    <button
                      type="button"
                      onClick={() => {
                        setInputText('');
                        setTextResult(null);
                      }}
                      className="ghost-btn px-2 py-1 text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>清空</span>
                    </button>
                  )}
                </div>
              </div>
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="貼上景永時（如 癅癆癇）、台灣 tangut（如 黟齕觟）、新明細黑、L08-1 編號，或 Unicode 西夏文（如 𘞗𘟇𘞼）…&#10;&#10;也可直接將 .docx / .doc / .pdf / .txt 檔案拖曳到此視窗進行整份文檔轉換。"
                rows={13}
                className={`w-full rounded-xl p-3.5 text-[16px] leading-relaxed outline-none resize-y script-safe ${
                  renderJysGlyphs &&
                  inputText.trim() &&
                  (sourceFont === 'jys' || (sourceFont === 'auto' && textResult?.detectedSource === 'jys'))
                    ? 'font-tangut-jys text-[20px]'
                    : ''
                }`}
                style={{
                  backgroundColor: 'rgba(0,0,0,0.22)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-hairline)',
                }}
              />
            </div>

            {/* Output Pane */}
            <div
              className="rounded-2xl p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'rgba(255,255,255,0.025)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    轉換結果（{SCHEME_SHORT_LABEL[targetFont]}）
                  </span>
                  {textLoading && <Loader2 className="w-3.5 h-3.5 animate-spin opacity-60" />}
                </div>
                <div className="flex items-center gap-1.5">
                  {activeOutput && targetFont === 'unicode' && onSendToGloss && (
                    <button
                      type="button"
                      onClick={() => onSendToGloss(activeOutput)}
                      className="ghost-btn px-2.5 py-1 text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                      <span>送往萊比錫標註</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!activeOutput}
                    onClick={() => void handleCopyOutput(activeOutput)}
                    className="ghost-btn px-2.5 py-1 text-[11.5px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-35"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? '已複製' : '複製結果'}</span>
                  </button>
                </div>
              </div>

              <div
                className={`w-full rounded-xl p-3.5 min-h-[290px] max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words text-[18px] leading-relaxed script-safe ${
                  renderJysGlyphs && activeOutput && targetFont === 'jys' ? 'font-tangut-jys text-[22px]' : ''
                }`}
                style={{
                  backgroundColor: 'rgba(0,0,0,0.22)',
                  color: activeOutput ? 'var(--text-primary)' : 'var(--text-muted)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {activeOutput || '轉換後的西夏文將即時顯示於此…'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Drag & Drop File Workspace */}
      {mode === 'file' && (
        <div className="space-y-4">
          {/* Word Export Font Option Bar */}
          {targetFont === 'unicode' && (
            <div
              className="rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px]"
              style={{
                backgroundColor: 'rgba(255,255,255,0.025)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div>
                <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                  輸出 Word (.docx) 內嵌西夏 Unicode 字體名稱
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  已轉換為 Unicode 的西夏文字段將自動套用此字體名稱，以確保在 Microsoft Word 立即正確顯示（不影響原本中英文字體）。
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {WORD_UNICODE_FONTS.map((f) => {
                  const active = outputWordFont === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      disabled={fileLoading}
                      onClick={() => {
                        setOutputWordFont(f.value);
                        try {
                          window.localStorage.setItem(WORD_FONT_STORAGE_KEY, f.value);
                        } catch {
                          // ignore
                        }
                        if (selectedFile) {
                          void runFileConvert(selectedFile, sourceFont, targetFont, fontOverrides, f.value);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'rgba(231, 201, 138, 0.20)' : 'rgba(255,255,255,0.05)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'rgba(231, 201, 138, 0.45)' : 'var(--border-hairline)'}`,
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-2xl p-7 sm:p-9 text-center transition-all cursor-pointer"
            style={{
              backgroundColor: isDragging ? 'rgba(231, 201, 138, 0.08)' : 'rgba(255,255,255,0.025)',
              border: `1.5px dashed ${isDragging ? 'rgba(231, 201, 138, 0.55)' : 'rgba(255,255,255,0.16)'}`,
            }}
          >
            <div className="flex flex-col items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{ backgroundColor: 'rgba(231, 201, 138, 0.10)', color: 'var(--accent)' }}
              >
                {fileLoading ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <FileUp className="w-6 h-6" />
                )}
              </div>
              <div>
                <p className="text-[14.5px] font-medium m-0" style={{ color: 'var(--text-primary)' }}>
                  {fileLoading
                    ? `正在解析並轉換 ${selectedFile?.name || '檔案'}…`
                    : selectedFile
                      ? `目前檔案：${selectedFile.name}（點擊或拖入新檔案替換）`
                      : '拖曳 Word (.docx / .doc)、PDF、Markdown 或文字檔至此處，或點擊選擇'}
                </p>
                <p className="text-[12px] mt-1.5 m-0" style={{ color: 'var(--text-muted)' }}>
                  Word 採用 XML 樣式繼承與逐字體區塊辨識（涵蓋正文、表格、腳註、尾註、批註、文字方塊）：僅轉換西夏字體，100% 保留原有排版與中英文正文，轉換後可直接下載新 Word 檔。
                </p>
              </div>
            </div>
          </div>

          {fileResult && (
            <div
              className="rounded-2xl p-5 space-y-4"
              style={{
                backgroundColor: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {/* Result Header + Primary Download Action */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor:
                        fileResult.convertedCount > 0
                          ? 'rgba(52, 211, 153, 0.12)'
                          : 'rgba(251, 191, 36, 0.12)',
                      color: fileResult.convertedCount > 0 ? '#34d399' : '#fbbf24',
                    }}
                  >
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium truncate flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <span className="truncate">{fileResult.outputFilename}</span>
                      {fileResult.convertedFromLegacyDoc && (
                        <span
                          className="text-[10.5px] px-1.5 py-0.5 rounded shrink-0"
                          style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                        >
                          已自舊版 .doc 升級為 .docx
                        </span>
                      )}
                    </div>
                    <div className="text-[11.5px] flex flex-wrap items-center gap-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      <span>來源檔案：{fileResult.filename}</span>
                      <span>·</span>
                      <span style={{ color: fileResult.convertedCount > 0 ? '#34d399' : '#fbbf24', fontWeight: 600 }}>
                        成功轉換 {fileResult.convertedCount.toLocaleString()} 字
                      </span>
                      {fileResult.partStats && fileResult.fileType === 'docx' && (
                        <>
                          <span>·</span>
                          <span>
                            {[
                              `正文 ${fileResult.partStats.body.toLocaleString()}`,
                              fileResult.partStats.footnotes > 0 ? `腳註 ${fileResult.partStats.footnotes.toLocaleString()}` : '',
                              fileResult.partStats.endnotes > 0 ? `尾註 ${fileResult.partStats.endnotes.toLocaleString()}` : '',
                              fileResult.partStats.headersFooters > 0 ? `頁首頁尾 ${fileResult.partStats.headersFooters.toLocaleString()}` : '',
                              fileResult.partStats.comments > 0 ? `批註 ${fileResult.partStats.comments.toLocaleString()}` : '',
                            ]
                              .filter(Boolean)
                              .join(' / ')}
                          </span>
                        </>
                      )}
                      {fileResult.outputWordFont && fileResult.fileType === 'docx' && (
                        <>
                          <span>·</span>
                          <span>目標字體：{fileResult.outputWordFont}</span>
                        </>
                      )}
                      {fileResult.pageCount && (
                        <>
                          <span>·</span>
                          <span>共 {fileResult.pageCount} 頁</span>
                        </>
                      )}
                      {fileResult.detectedFontsInDoc && Object.keys(fileResult.detectedFontsInDoc).length > 0 && (
                        <>
                          <span>·</span>
                          <span>
                            自動辨識西夏字體：
                            {Object.entries(fileResult.detectedFontsInDoc)
                              .map(([k, v]) => `${k} (${v} 段)`)
                              .join('、')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadFile}
                    className="px-4 py-2 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: '#111114',
                    }}
                  >
                    <Download className="w-4 h-4" />
                    <span>下載已轉換 {fileResult.fileType === 'docx' ? 'Word (.docx)' : '文字檔 (.txt)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyOutput(fileResult.output)}
                    className="ghost-btn px-3 py-2 text-[12px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? '已複製預覽' : '複製純文字'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearFileState}
                    className="ghost-btn px-2.5 py-2 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>清除</span>
                  </button>
                </div>
              </div>

              {/* Zero-converted guidance banner */}
              {fileResult.convertedCount === 0 && (
                <div
                  className="rounded-xl px-4 py-3 text-[12px] flex items-start gap-2.5"
                  style={{
                    backgroundColor: 'rgba(251, 191, 36, 0.10)',
                    border: '1px solid rgba(251, 191, 36, 0.28)',
                    color: '#fde68a',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium">尚未自動偵測到預設名稱的舊西夏字體（轉換數為 0）</div>
                    <div className="opacity-90 mt-0.5">
                      若您的文檔使用自訂名稱的西夏字體（或 PDF 已改寫內嵌字體名稱），請在下方「文檔字體偵測清單」中找到該字體，手動指定它為「景永時 / 台灣 tangut / 新明細黑」，系統就會立即重新轉換並保留其餘中文不動。
                    </div>
                  </div>
                </div>
              )}

              {/* Per-Font Inventory & Manual Override Inspector (for Word & PDF) */}
              {fileResult.allFontsInDoc && fileResult.allFontsInDoc.length > 0 && (
                <div
                  className="rounded-xl overflow-hidden"
                  style={{
                    backgroundColor: 'rgba(0,0,0,0.18)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setShowFontInventory((v) => !v)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-[12px] cursor-pointer transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        文檔字體偵測與指定轉換（共偵測到 {fileResult.allFontsInDoc.length} 種字體）
                      </span>
                      {overrideCount > 0 && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10.5px]"
                          style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                        >
                          已手動指定 {overrideCount} 項
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{showFontInventory ? '收起' : '展開逐字體精準控制'}</span>
                      {showFontInventory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </div>
                  </button>

                  {showFontInventory && (
                    <div className="border-t px-4 py-3 space-y-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span>
                          可針對文檔中的每種字體單獨指定其來源西夏編碼或設為「忽略不轉換」，更改後會即時重新生成下載檔。
                        </span>
                        {overrideCount > 0 && (
                          <button
                            type="button"
                            onClick={handleResetOverrides}
                            className="ghost-btn px-2 py-0.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>重設全部指定</span>
                          </button>
                        )}
                      </div>

                      <div className="max-h-[260px] overflow-y-auto divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                        {fileResult.allFontsInDoc.map((item) => {
                          const rawOverride = fontOverrides[item.name] as TangutFontOverrideScheme | undefined;
                          const currentOverride: TangutFontOverrideScheme | 'auto' = rawOverride ?? 'auto';
                          const isConverted = item.convertedCount > 0;
                          return (
                            <div
                              key={item.name}
                              className="py-2 flex flex-wrap items-center justify-between gap-3 text-[12px]"
                              style={{ borderColor: 'rgba(255,255,255,0.06)' }}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
                                    {item.name}
                                  </span>
                                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    {item.charCount.toLocaleString()} 字 · {item.runCount} 區塊
                                  </span>
                                  {item.locations && item.locations.length > 0 && (
                                    <span
                                      className="px-1.5 py-0.5 rounded text-[10px]"
                                      style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}
                                    >
                                      {item.locations.join(' · ')}
                                    </span>
                                  )}
                                  {isConverted && (
                                    <span
                                      className="px-1.5 py-0.5 rounded text-[10.5px] font-medium"
                                      style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#34d399' }}
                                    >
                                      已轉 {item.convertedCount.toLocaleString()} 字
                                    </span>
                                  )}
                                  {item.detectedScheme && (
                                    <span
                                      className="px-1.5 py-0.5 rounded text-[10.5px]"
                                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.12)', color: 'var(--accent)' }}
                                    >
                                      自動識別：{SCHEME_SHORT_LABEL[item.detectedScheme]}
                                    </span>
                                  )}
                                </div>
                                {item.sample && (
                                  <div
                                    className="text-[11px] truncate mt-0.5 script-safe"
                                    style={{ color: 'var(--text-muted)' }}
                                    title={item.sample}
                                  >
                                    樣本：{item.sample}
                                  </div>
                                )}
                              </div>

                              <select
                                value={currentOverride}
                                disabled={fileLoading}
                                onChange={(e) => handleFontOverrideChange(item.name, e.target.value)}
                                className="rounded-lg px-2.5 py-1 text-[11.5px] outline-none cursor-pointer shrink-0"
                                style={{
                                  backgroundColor:
                                    currentOverride !== 'auto'
                                      ? 'rgba(231, 201, 138, 0.15)'
                                      : 'rgba(255,255,255,0.06)',
                                  color: currentOverride !== 'auto' ? 'var(--accent)' : 'var(--text-primary)',
                                  border: '1px solid var(--border-hairline)',
                                }}
                              >
                                <option value="auto" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  自動判斷{item.detectedScheme ? `（${SCHEME_SHORT_LABEL[item.detectedScheme]}）` : '（保留不轉）'}
                                </option>
                                <option value="jys" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  視為景永時字體 (JYS) 轉換
                                </option>
                                <option value="tw_tangut" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  視為台灣 tangut 字體轉換
                                </option>
                                <option value="tw_xmxh" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  視為台灣新明細黑 (PUA) 轉換
                                </option>
                                <option value="unicode" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  視為 Unicode 西夏文轉換
                                </option>
                                <option value="lid" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  視為李範文序號 (L08) 轉換
                                </option>
                                <option value="ignore" style={{ backgroundColor: '#161619', color: '#f4f4f5' }}>
                                  忽略不轉換（保持原文）
                                </option>
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Preview Box */}
              <div>
                <div className="flex items-center justify-between mb-1.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span>轉換後文字預覽{fileResult.previewTruncated ? '（僅顯示前 40,000 字，下載檔案包含完整內容）' : ''}</span>
                  {fileResult.targetFont === 'unicode' && onSendToGloss && (
                    <button
                      type="button"
                      onClick={() => onSendToGloss(fileResult.output.slice(0, 1500))}
                      className="ghost-btn px-2 py-0.5 text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      <ScrollText className="w-3 h-3" />
                      <span>摘錄送往萊比錫標註</span>
                    </button>
                  )}
                </div>
                <div
                  className="rounded-xl p-4 max-h-[380px] overflow-y-auto whitespace-pre-wrap break-words text-[15px] leading-relaxed script-safe"
                  style={{
                    backgroundColor: 'rgba(0,0,0,0.22)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {fileResult.output}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer Conversion Telemetry */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[11.5px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>
              內建字表：景永時 {meta?.counts?.jysToUni ?? 5992} 字 · 台灣 tangut {meta?.counts?.twTangutToUni ?? 5735} 字 · 新明細黑 {meta?.counts?.twXmxhToUni ?? 5778} 字 · 李範文序號 {meta?.counts?.lidToUni ?? 6006} 條
            </span>
          </span>
        </div>
        {activeStats && (
          <div className="flex items-center gap-3 font-mono">
            <span>偵測來源：{SCHEME_SHORT_LABEL[activeStats.detectedSource]}</span>
            <span style={{ color: '#34d399' }}>已轉換 {activeStats.convertedCount} 字</span>
            {activeStats.unmappedChars.length > 0 && (
              <span style={{ color: '#fbbf24' }}>未對應 {activeStats.unmappedChars.length} 類</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
