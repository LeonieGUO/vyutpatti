import { createPortal } from 'react-dom';
import { Check, Copy, Download, FileCode2, FileText, Loader2, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { TexPreviewConfig, TexPreviewState } from './types';

interface CollationTexExportModalProps {
  texPreview: TexPreviewState;
  folioCount: number;
  exportingTex: boolean;
  copiedTex: boolean;
  downloadedTex: boolean;
  compilingPdf: boolean;
  pdfCompileStatus: { ok: boolean; message: string } | null;
  onClose: () => void;
  onUpdateConfig: (patch: Partial<TexPreviewConfig> & { format?: 'tex' | 'txt' }) => void;
  onCopy: () => void;
  onCompilePdf: () => void;
  onDownload: (filename: string, content: string) => void;
}

export function CollationTexExportModal({
  texPreview,
  folioCount,
  exportingTex,
  copiedTex,
  downloadedTex,
  compilingPdf,
  pdfCompileStatus,
  onClose,
  onUpdateConfig,
  onCopy,
  onCompilePdf,
  onDownload,
}: CollationTexExportModalProps) {
  const { t } = useI18n();

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.68)',
        backdropFilter: 'blur(6px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {texPreview.format === 'txt' ? (
                <FileText className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <FileCode2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              )}
              <h2 className="text-sm font-bold m-0">{texPreview.label}</h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/10">
                {texPreview.filename}
              </span>
              {exportingTex && <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent)' }} />}
            </div>
            <p className="text-[11px] m-0 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {texPreview.format === 'txt'
                ? t(
                    '依西夏文全形（2 欄）、東亞漢字（2 欄）與 GX2024.11 組合附加符號（0 欄）精確計算字寬並以空格對齊：一行西夏原文、一行分詞、一行 IPA、一行字義。',
                    'Exact visual-width space alignment (Tangut/CJK=2, combining marks=0, IPA/Latin=1): raw text, segmented tokens, IPA, and gloss.',
                  )
                : t(
                    '含西夏文 / 藏文 / CJK / IPA 字體自動回退、自動適配頁寬防溢出與萊比錫對齊轉義；可即時切換排版參數，或直接於本機 XeLaTeX 編譯為 PDF。',
                    'Auto Tangut/Tibetan/CJK/IPA font fallbacks, auto-fit width, and brace-safe Leipzig glossing. Tweak options live or compile directly to PDF.',
                  )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title={t('關閉 (Esc)', 'Close (Esc)')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Configuration Toolbar (for Folio / Book scopes) */}
        {(texPreview.config.scope === 'folio' || texPreview.config.scope === 'book') && (
          <div
            className="px-5 py-2.5 border-b flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px]"
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'rgba(255,255,255,0.025)' }}
          >
            {/* Output Format (.txt / .tex) */}
            <div className="inline-flex items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>{t('格式', 'Format')}</span>
              <div
                className="inline-flex rounded-lg p-0.5 border"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {(
                  [
                    { id: 'txt', label: '對齊 .txt' },
                    { id: 'tex', label: 'XeLaTeX .tex' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={exportingTex}
                    onClick={() => onUpdateConfig({ format: opt.id })}
                    className="px-2 py-0.5 rounded-md cursor-pointer transition font-mono"
                    style={
                      texPreview.format === opt.id
                        ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scope */}
            <div className="inline-flex items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>{t('範圍', 'Scope')}</span>
              <div
                className="inline-flex rounded-lg p-0.5 border"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {(
                  [
                    { id: 'folio', zh: '本葉', en: 'Folio' },
                    { id: 'book', zh: `全書 (${folioCount}葉)`, en: `All (${folioCount})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={exportingTex}
                    onClick={() => onUpdateConfig({ scope: opt.id })}
                    className="px-2 py-0.5 rounded-md cursor-pointer transition"
                    style={
                      texPreview.config.scope === opt.id
                        ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    {t(opt.zh, opt.en)}
                  </button>
                ))}
              </div>
            </div>

            {texPreview.format === 'txt' ? (
              <>
                {/* Column Gap */}
                <div className="inline-flex items-center gap-1.5">
                  <span style={{ color: 'var(--text-muted)' }}>{t('欄間空格', 'Gap')}</span>
                  <div
                    className="inline-flex rounded-lg p-0.5 border"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {([2, 3, 4] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        disabled={exportingTex}
                        onClick={() => onUpdateConfig({ columnGap: g })}
                        className="px-2 py-0.5 rounded-md font-mono cursor-pointer transition"
                        style={
                          texPreview.config.columnGap === g
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                            : { color: 'var(--text-secondary)' }
                        }
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={texPreview.config.showExampleHeader}
                    disabled={exportingTex}
                    onChange={(e) => onUpdateConfig({ showExampleHeader: e.target.checked })}
                  />
                  <span>{t('含行號標題', 'Line ID')}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={texPreview.config.includeFolioHeaders}
                    disabled={exportingTex}
                    onChange={(e) => onUpdateConfig({ includeFolioHeaders: e.target.checked })}
                  />
                  <span>{t('含葉次標題', 'Folio Headers')}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={texPreview.config.includeTranslation}
                    disabled={exportingTex}
                    onChange={(e) => onUpdateConfig({ includeTranslation: e.target.checked })}
                  />
                  <span>{t('含譯文 (\\ft)', 'Translation')}</span>
                </label>
              </>
            ) : (
              <>
                {/* Layout Style */}
                <div className="inline-flex items-center gap-1.5">
                  <span style={{ color: 'var(--text-muted)' }}>{t('版式', 'Layout')}</span>
                  <div
                    className="inline-flex rounded-lg p-0.5 border"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {(
                      [
                        { id: 'leipzig', zh: '純萊比錫標註', en: 'Leipzig Only' },
                        { id: 'woodblock', zh: '古籍版心', en: 'Woodblock' },
                        { id: 'table', zh: '學術表格', en: 'Table' },
                        { id: 'horizontal', zh: '橫排校錄', en: 'Horizontal' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={exportingTex}
                        onClick={() => onUpdateConfig({ layoutStyle: opt.id })}
                        className="px-2 py-0.5 rounded-md cursor-pointer transition"
                        style={
                          texPreview.config.layoutStyle === opt.id
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                            : { color: 'var(--text-secondary)' }
                        }
                      >
                        {t(opt.zh, opt.en)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Border Theme (woodblock only) */}
                {texPreview.config.layoutStyle === 'woodblock' && (
                  <div className="inline-flex items-center gap-1.5">
                    <span style={{ color: 'var(--text-muted)' }}>{t('欄色', 'Ruling')}</span>
                    <div
                      className="inline-flex rounded-lg p-0.5 border"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      {(
                        [
                          { id: 'black', zh: '烏絲欄', en: 'Ink' },
                          { id: 'red', zh: '硃絲欄', en: 'Vermilion' },
                          { id: 'bamboo', zh: '竹青欄', en: 'Bamboo' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={exportingTex}
                          onClick={() => onUpdateConfig({ borderTheme: opt.id })}
                          className="px-2 py-0.5 rounded-md cursor-pointer transition"
                          style={
                            texPreview.config.borderTheme === opt.id
                              ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                              : { color: 'var(--text-secondary)' }
                          }
                        >
                          {t(opt.zh, opt.en)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Font Preset */}
                <label className="inline-flex items-center gap-1.5">
                  <span style={{ color: 'var(--text-muted)' }}>{t('字體', 'Fonts')}</span>
                  <select
                    value={texPreview.config.fontPreset}
                    disabled={exportingTex}
                    onChange={(e) =>
                      onUpdateConfig({
                        fontPreset: e.target.value as 'auto' | 'macos' | 'overleaf' | 'babelstone',
                      })
                    }
                    className="rounded-md px-2 py-0.5 border text-[11px] cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="auto">{t('自動回退 (通用)', 'Auto Fallback')}</option>
                    <option value="macos">{t('macOS (Noto西夏 + 宋體)', 'macOS (Noto Tangut + Songti)')}</option>
                    <option value="overleaf">{t('Overleaf / TeX Live', 'Overleaf / TeX Live')}</option>
                    <option value="babelstone">{t('BabelStone 專業字體', 'BabelStone Tangut')}</option>
                  </select>
                </label>

                {/* Gloss Package */}
                <div className="inline-flex items-center gap-1.5">
                  <span style={{ color: 'var(--text-muted)' }}>{t('標註', 'Gloss')}</span>
                  <div
                    className="inline-flex rounded-lg p-0.5 border"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {(['expex', 'gb4e'] as const).map((pkg) => (
                      <button
                        key={pkg}
                        type="button"
                        disabled={exportingTex}
                        onClick={() => onUpdateConfig({ glossPkg: pkg })}
                        className="px-2 py-0.5 rounded-md font-mono cursor-pointer transition"
                        style={
                          texPreview.config.glossPkg === pkg
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                            : { color: 'var(--text-secondary)' }
                        }
                      >
                        {pkg}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Toggles */}
                {texPreview.config.layoutStyle !== 'leipzig' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={texPreview.config.includeGlosses}
                      disabled={exportingTex}
                      onChange={(e) => onUpdateConfig({ includeGlosses: e.target.checked })}
                    />
                    <span>{t('附萊比錫標註', 'Include Glosses')}</span>
                  </label>
                )}
                {(texPreview.config.layoutStyle === 'leipzig' || texPreview.config.includeGlosses) && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={texPreview.config.showExampleHeader}
                      disabled={exportingTex}
                      onChange={(e) => onUpdateConfig({ showExampleHeader: e.target.checked })}
                    />
                    <span>{t('含行號原句', 'Line Header')}</span>
                  </label>
                )}
                {texPreview.config.layoutStyle !== 'leipzig' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={texPreview.config.includeSubText}
                      disabled={exportingTex}
                      onChange={(e) => onUpdateConfig({ includeSubText: e.target.checked })}
                    />
                    <span>{t('含小字夾註', 'Sub-notes')}</span>
                  </label>
                )}
                {texPreview.config.scope === 'book' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={texPreview.config.pageBreakPerFolio}
                      disabled={exportingTex}
                      onChange={(e) => onUpdateConfig({ pageBreakPerFolio: e.target.checked })}
                    />
                    <span>{t('每葉換頁', 'Pagebreak/Folio')}</span>
                  </label>
                )}
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={texPreview.config.standalone}
                    disabled={exportingTex}
                    onChange={(e) => onUpdateConfig({ standalone: e.target.checked })}
                  />
                  <span>{t('完整獨立文檔', 'Standalone')}</span>
                </label>
              </>
            )}
          </div>
        )}

        {/* Stats & PDF Compile Feedback Bar */}
        {(texPreview.stats || pdfCompileStatus) && (
          <div
            className="px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[11px]"
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'rgba(0,0,0,0.14)' }}
          >
            {texPreview.stats && (
              <div className="flex flex-wrap items-center gap-3 font-mono" style={{ color: 'var(--text-secondary)' }}>
                <span>{texPreview.stats.folioCount} {t('葉', 'folios')}</span>
                <span>{texPreview.stats.columnCount} {t('列', 'cols')}</span>
                <span>{texPreview.stats.tangutChars} {t('西夏字', 'Tangut')}</span>
                <span>{texPreview.stats.glossCount} {t('條標註', 'glosses')}</span>
                <span>{texPreview.stats.lineCount} {t('行', 'lines')}</span>
                <span>{(texPreview.stats.byteLength / 1024).toFixed(1)} KB</span>
              </div>
            )}
            <div className="text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
              {texPreview.format === 'txt'
                ? `UTF-8 Monospace · ${texPreview.filename}`
                : texPreview.config.standalone
                  ? `xelatex ${texPreview.filename}`
                  : `\\input{${texPreview.filename.replace(/\.tex$/, '')}}`}
            </div>
          </div>
        )}

        {pdfCompileStatus && (
          <div
            className="px-5 py-2 border-b text-xs whitespace-pre-wrap max-h-32 overflow-y-auto"
            style={
              pdfCompileStatus.ok
                ? {
                    borderColor: 'rgba(16, 185, 129, 0.3)',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    color: '#6ee7b7',
                  }
                : {
                    borderColor: 'rgba(239, 68, 68, 0.3)',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    color: '#fca5a5',
                  }
            }
          >
            {pdfCompileStatus.message}
          </div>
        )}

        {/* Code Preview */}
        <div className="flex-1 overflow-auto p-4" style={{ backgroundColor: 'rgba(0,0,0,0.24)' }}>
          <pre
            className={
              texPreview.format === 'txt'
                ? 'text-[12.5px] leading-relaxed font-mono whitespace-pre m-0'
                : 'text-[12px] leading-relaxed font-mono whitespace-pre-wrap break-words m-0'
            }
            style={{ color: 'var(--text-primary)' }}
          >
            {texPreview.tex}
          </pre>
        </div>

        {/* Footer Actions */}
        <div
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {texPreview.format === 'txt'
              ? t('建議以等寬字體（如 Sarasa Mono / Noto Sans Mono + Noto Serif Tangut）開啟檢視最佳空格對齊效果。', 'Open with a monospace + Tangut font (e.g. Sarasa Mono / Noto Serif Tangut) for exact column alignment.')
              : texPreview.xelatexAvailable
                ? t('已偵測到本機 XeLaTeX，支援一鍵即時編譯 PDF。', 'Local XeLaTeX detected — one-click PDF compilation ready.')
                : t('下載 .tex 後可上傳 Overleaf（選擇 XeLaTeX 編譯器）或於本機編譯。', 'Upload .tex to Overleaf (XeLaTeX compiler) or compile locally.')}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCopy}
              className="ghost-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
            >
              {copiedTex ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copiedTex
                  ? t('已複製', 'Copied')
                  : texPreview.format === 'txt'
                    ? t('複製對齊純文字', 'Copy Aligned Text')
                    : t('複製原始碼', 'Copy Source')}
              </span>
            </button>

            {texPreview.format === 'tex' && texPreview.xelatexAvailable && (
              <button
                type="button"
                disabled={compilingPdf || exportingTex || !texPreview.config.standalone}
                onClick={onCompilePdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold cursor-pointer disabled:opacity-45 hover:opacity-90"
                style={{
                  backgroundColor: 'rgba(231, 201, 138, 0.16)',
                  borderColor: 'var(--border-accent)',
                  color: 'var(--accent)',
                }}
                title={
                  texPreview.config.standalone
                    ? t('使用本機 XeLaTeX 安全編譯並下載 PDF', 'Compile locally with XeLaTeX and download PDF')
                    : t('請先勾選「完整獨立文檔」', 'Enable Standalone mode first')
                }
              >
                {compilingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                <span>{compilingPdf ? t('XeLaTeX 編譯中…', 'Compiling PDF…') : t('編譯並下載 PDF', 'Compile PDF')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDownload(texPreview.filename, texPreview.tex)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {downloadedTex ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>
                {downloadedTex
                  ? t(texPreview.format === 'txt' ? '已下載 .txt' : '已下載 .tex', 'Downloaded')
                  : t(texPreview.format === 'txt' ? '下載 .txt 檔案' : '下載 .tex 檔案', texPreview.format === 'txt' ? 'Download .txt' : 'Download .tex')}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
