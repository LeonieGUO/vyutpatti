import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FileText,
  FileUp,
  Loader2,
  ScrollText,
  Sparkles,
  Trash2,
  Type,
  AlertCircle,
} from 'lucide-react';
import {
  convertTangutFileApi,
  convertTangutTextApi,
  fetchTangutConverterMeta,
  type TangutConverterMeta,
  type TangutFileConvertResult,
  type TangutFontScheme,
  type TangutTextConvertResult,
} from '../api';
import { useI18n } from '../i18n';

interface TangutConverterViewProps {
  onSendToGloss?: (tangutText: string) => void;
}

const DEFAULT_SCHEMES: Array<{ id: TangutFontScheme; label: string; desc: string }> = [
  { id: 'auto', label: '自動偵測 (Auto)', desc: 'Word 依字體名稱辨識不誤傷中文' },
  { id: 'unicode', label: 'Unicode 標準西夏文 (N4694 / 銀川體)', desc: 'U+17000–U+18D7F 標準碼位' },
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

export function TangutConverterView({ onSendToGloss }: TangutConverterViewProps) {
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
    }
  };

  const runFileConvert = useCallback(
    async (file: File, src: TangutFontScheme, tgt: Exclude<TangutFontScheme, 'auto'>) => {
      setSelectedFile(file);
      setFileLoading(true);
      setError(null);
      setFileResult(null);
      try {
        const res = await convertTangutFileApi({ file, sourceFont: src, targetFont: tgt });
        setFileResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : '檔案轉換失敗');
      } finally {
        setFileLoading(false);
      }
    },
    [],
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setMode('file');
      void runFileConvert(f, sourceFont, targetFont);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      void runFileConvert(f, sourceFont, targetFont);
    }
    e.target.value = '';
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
    setError(null);
  };

  const activeOutput = mode === 'text' ? textResult?.output || '' : fileResult?.output || '';
  const activeStats = mode === 'text' ? textResult : fileResult;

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
              '支援景永時（西夏字体）、台灣 tangut、新明細黑、李範文《夏漢字典》編號與 Unicode 標準西夏文互轉；支援直接貼文或拖拽 Word (.docx)／PDF 保留排版轉換。',
              'Convert between Jing Yongshi (JYS), Taiwan tangut, XMXH, Li Fanwen Xia-Han IDs, and standard Unicode Tangut—paste text or drop Word (.docx) / PDF files.',
            )}
          </p>
        </div>

        {/* Apple-style Segmented Control for Text vs File */}
        <div
          className="inline-flex items-center p-1 rounded-xl"
          style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}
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
              backgroundColor: mode === 'file' ? 'rgba(255,255,255,0.12)' : 'transparent',
              color: mode === 'file' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>拖拽 Word / PDF</span>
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
                void runFileConvert(selectedFile, next, targetFont);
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
                void runFileConvert(selectedFile, sourceFont, next);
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

        {/* Quick Preset Chips */}
        <div className="w-full flex flex-wrap items-center gap-1.5 pt-2 border-t text-[11.5px]" style={{ borderColor: 'var(--border-hairline)' }}>
          <span style={{ color: 'var(--text-muted)' }}>常用預設：</span>
          {[
            { label: '景永時 → Unicode', src: 'jys' as const, tgt: 'unicode' as const },
            { label: '台灣 tangut → Unicode', src: 'tw_tangut' as const, tgt: 'unicode' as const },
            { label: '新明細黑 → Unicode', src: 'tw_xmxh' as const, tgt: 'unicode' as const },
            { label: 'Unicode → 景永時', src: 'unicode' as const, tgt: 'jys' as const },
            { label: 'Unicode → 李範文編號', src: 'unicode' as const, tgt: 'lid' as const },
            { label: 'Word 智慧偵測 → Unicode', src: 'auto' as const, tgt: 'unicode' as const },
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
                    void runFileConvert(selectedFile, preset.src, preset.tgt);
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
              placeholder="貼上景永時（如 癅癆癇）、台灣 tangut（如 黟齕觟）、新明細黑、L08-1 編號，或 Unicode 西夏文（如 𘞗𘟇𘞼）…&#10;&#10;也可直接將 .docx / .pdf / .txt 檔案拖曳到此視窗進行整份文檔轉換。"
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
      )}

      {/* Mode 2: Drag & Drop File Workspace */}
      {mode === 'file' && (
        <div className="space-y-4">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-2xl p-8 sm:p-10 text-center transition-all cursor-pointer"
            style={{
              backgroundColor: isDragging ? 'rgba(231, 201, 138, 0.08)' : 'rgba(255,255,255,0.025)',
              border: `1.5px dashed ${isDragging ? 'rgba(231, 201, 138, 0.55)' : 'rgba(255,255,255,0.14)'}`,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.pdf,.txt,.md,.csv,.tsv,.html,.json"
              onChange={handleFilePick}
              className="hidden"
            />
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
                    : '拖曳 Word (.docx)、PDF、Markdown 或文字檔至此處，或點擊選擇'}
                </p>
                <p className="text-[12px] mt-1.5 m-0" style={{ color: 'var(--text-muted)' }}>
                  Word (.docx) 採用逐字體區塊（XML Run）辨識：僅轉換西夏字體段落與腳註，100% 保留原有表格、樣式與中英文正文，轉換後可直接下載新 Word 檔。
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: '#34d399' }}
                  >
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {fileResult.outputFilename}
                    </div>
                    <div className="text-[11.5px] flex flex-wrap items-center gap-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      <span>來源檔案：{fileResult.filename}</span>
                      <span>·</span>
                      <span style={{ color: '#34d399' }}>成功轉換 {fileResult.convertedCount.toLocaleString()} 字</span>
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
                            偵測字體：{Object.entries(fileResult.detectedFontsInDoc).map(([k, v]) => `${k} (${v})`).join(', ')}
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
                    className="px-3.5 py-2 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'rgba(231, 201, 138, 0.16)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Download className="w-4 h-4" />
                    <span>下載已轉換 {fileResult.fileType === 'docx' ? 'Word (.docx)' : '文字檔'}</span>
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
