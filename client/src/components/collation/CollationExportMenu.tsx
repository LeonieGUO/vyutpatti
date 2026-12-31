import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Download, FileCode2, Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { AncientBookEdition, DualCollateResult } from '../../types';

export interface CollationTexExportPreset {
  layoutStyle?: 'woodblock' | 'table' | 'horizontal' | 'leipzig';
  includeGlosses?: boolean;
  glossPkg?: 'expex' | 'gb4e';
  showExampleHeader?: boolean;
  pageBreakPerFolio?: boolean;
  directDownload?: boolean;
}

export interface CollationTxtExportPreset {
  showExampleHeader?: boolean;
  includeTranslation?: boolean;
  includeFolioHeaders?: boolean;
  columnGap?: number;
  directDownload?: boolean;
}

interface CollationExportMenuProps {
  book: AncientBookEdition | null;
  orderedBookEntryCount: number;
  dualOcrResult: DualCollateResult | null;
  exportingTex: boolean;
  texMenuOpen: boolean;
  texMenuPos: { top: number; left: number; maxHeight: number } | null;
  texTriggerRef: RefObject<HTMLButtonElement | null>;
  texMenuRef: RefObject<HTMLDivElement | null>;
  onToggleMenu: () => void;
  onExportTxt: (scope: 'folio' | 'book', opts: CollationTxtExportPreset) => void;
  onExportTex: (
    mode: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute',
    opts?: CollationTexExportPreset,
  ) => void;
}

export function CollationExportMenu({
  book,
  orderedBookEntryCount,
  dualOcrResult,
  exportingTex,
  texMenuOpen,
  texMenuPos,
  texTriggerRef,
  texMenuRef,
  onToggleMenu,
  onExportTxt,
  onExportTex,
}: CollationExportMenuProps) {
  const { t } = useI18n();

  const renderExportMenuItem = (
    item: {
      key: string;
      title: string;
      badge?: string;
      desc: string;
      run: (directDownload: boolean) => void;
    },
    badgeBg: string,
    badgeColor: string,
    downloadTitle: string,
  ) => (
    <div key={item.key} className="flex items-stretch gap-1 rounded-lg hover:bg-white/10 transition-colors">
      <button
        type="button"
        role="menuitem"
        onClick={() => item.run(false)}
        className="flex-1 min-w-0 text-left px-2.5 py-2 cursor-pointer flex flex-col gap-0.5"
      >
        <span className="font-medium flex items-center gap-1.5">
          <span className="truncate">{item.title}</span>
          {item.badge && (
            <span
              className="text-[9.5px] px-1.5 py-0.5 rounded font-semibold shrink-0"
              style={{ backgroundColor: badgeBg, color: badgeColor }}
            >
              {item.badge}
            </span>
          )}
        </span>
        <span className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
          {item.desc}
        </span>
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          item.run(true);
        }}
        className="px-2 my-1 mr-1 rounded-md hover:bg-white/15 cursor-pointer flex items-center justify-center shrink-0"
        style={{ color: 'var(--text-secondary)' }}
        title={downloadTitle}
      >
        <Download className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <div className="relative">
      <button
        ref={texTriggerRef}
        type="button"
        disabled={!book || exportingTex}
        aria-expanded={texMenuOpen}
        aria-haspopup="menu"
        onClick={onToggleMenu}
        className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-40"
        style={
          texMenuOpen
            ? {
                borderColor: 'var(--border-accent)',
                backgroundColor: 'rgba(231, 201, 138, 0.14)',
                color: 'var(--accent)',
              }
            : undefined
        }
        title={t(
          '匯出對齊純文字 (.txt) 或可編譯 XeLaTeX (.tex)',
          'Export Space-Aligned Text (.txt) or Standalone XeLaTeX (.tex)',
        )}
      >
        {exportingTex ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCode2 className="w-3.5 h-3.5" />}
        <span>{exportingTex ? t('匯出中…', 'Exporting…') : t('匯出 .tex / .txt', 'Export')}</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${texMenuOpen ? 'rotate-180' : ''}`} />
      </button>

      {texMenuOpen &&
        texMenuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={texMenuRef}
            role="menu"
            className="fixed w-[336px] rounded-xl border p-1.5 space-y-0.5 text-xs overflow-y-auto"
            style={{
              top: `${texMenuPos.top}px`,
              left: `${texMenuPos.left}px`,
              maxHeight: `${texMenuPos.maxHeight}px`,
              zIndex: 9999,
              backgroundColor: 'var(--bg-surface, #161821)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
              boxShadow: '0 22px 54px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(255, 255, 255, 0.05)',
            }}
          >
            <div
              className="px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{t('空格對齊純文字匯出 (.txt)', 'Space-Aligned Plain Text (.txt)')}</span>
              <span className="font-mono opacity-80">{t('預覽 / 直下', 'Preview / DL')}</span>
            </div>

            {[
              {
                key: 'book-aligned-txt',
                title: t('全書所有行 · 空格對齊純文字 (.txt)', 'Full Manuscript · Aligned Text (.txt)'),
                desc: t(
                  `原文／分詞／IPA／字義逐欄空格對齊（全本 ${book?.folios.length || 0} 葉 · ${orderedBookEntryCount || '全部'} 條）`,
                  `Space-aligned raw / tokens / IPA / gloss (${book?.folios.length || 0} folios)`,
                ),
                badge: 'TXT',
                run: (directDownload: boolean) =>
                  onExportTxt('book', {
                    showExampleHeader: true,
                    includeTranslation: true,
                    includeFolioHeaders: true,
                    columnGap: 2,
                    directDownload,
                  }),
              },
              {
                key: 'folio-aligned-txt',
                title: t('本葉 · 空格對齊純文字 (.txt)', 'Current Folio · Aligned Text (.txt)'),
                desc: t(
                  '僅匯出目前葉次之原文／分詞／IPA／字義對齊文本',
                  'Export space-aligned 4-tier text for current folio',
                ),
                run: (directDownload: boolean) =>
                  onExportTxt('folio', {
                    showExampleHeader: true,
                    includeTranslation: true,
                    includeFolioHeaders: true,
                    columnGap: 2,
                    directDownload,
                  }),
              },
            ].map((item) =>
              renderExportMenuItem(
                item,
                'rgba(16, 185, 129, 0.18)',
                '#6ee7b7',
                t('直接下載 .txt 檔案', 'Download .txt immediately'),
              ),
            )}

            <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />

            <div
              className="px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{t('可編譯 XeLaTeX 排版匯出', 'Compilable XeLaTeX Export')}</span>
              <span className="font-mono opacity-80">{t('預覽 / 直下', 'Preview / DL')}</span>
            </div>

            {[
              {
                key: 'book-all-leipzig-expex',
                title: t('全書所有行 · 萊比錫標註 (.tex)', 'Full Manuscript · All Leipzig Glosses'),
                desc: t(
                  `依葉次匯出全本 ${book?.folios.length || 0} 葉 · ${orderedBookEntryCount || '全部'} 條萊比錫逐詞標註`,
                  `Export all ${book?.folios.length || 0} folios · ${orderedBookEntryCount || 'all'} Leipzig glosses in reading order`,
                ),
                badge: t('全書標註', 'Full Gloss'),
                run: (directDownload: boolean) =>
                  onExportTex('book', {
                    layoutStyle: 'leipzig',
                    includeGlosses: true,
                    glossPkg: 'expex',
                    showExampleHeader: true,
                    pageBreakPerFolio: false,
                    directDownload,
                  }),
              },
              {
                key: 'folio-woodblock-expex',
                title: t('本葉古籍版心豎排 + expex (.tex)', 'Folio Woodblock Spread + expex'),
                desc: t('四周雙邊・魚尾版心・對齊萊比錫標註', 'Double border, banxin spine & Leipzig glosses'),
                badge: t('版心', 'Spread'),
                run: (directDownload: boolean) =>
                  onExportTex('folio', {
                    layoutStyle: 'woodblock',
                    includeGlosses: true,
                    glossPkg: 'expex',
                    directDownload,
                  }),
              },
              {
                key: 'folio-woodblock-gb4e',
                title: t('本葉豎排 + 萊比錫 gb4e (.tex)', 'Folio Vertical + gb4e (.tex)'),
                desc: t('自動於導言區末載入 gb4e + \\noautomath', 'Safe gb4e + \\noautomath preamble order'),
                run: (directDownload: boolean) =>
                  onExportTex('folio', {
                    layoutStyle: 'woodblock',
                    includeGlosses: true,
                    glossPkg: 'gb4e',
                    directDownload,
                  }),
              },
              {
                key: 'folio-horizontal',
                title: t('本葉橫排逐列校錄 (.tex)', 'Folio Horizontal Critical Edition'),
                desc: t('論文引文適用 · longtable 逐列編號錄文', 'Numbered longtable lines for papers & theses'),
                run: (directDownload: boolean) =>
                  onExportTex('folio', {
                    layoutStyle: 'horizontal',
                    includeGlosses: true,
                    glossPkg: 'expex',
                    directDownload,
                  }),
              },
              {
                key: 'book-woodblock',
                title: t('全書古籍版心豎排 (.tex)', 'Full Edition Woodblock (.tex)'),
                desc: t(
                  `匯出全本 ${book?.folios.length || 0} 葉右起古籍版心豎排`,
                  `Export all ${book?.folios.length || 0} folios RTL woodblock`,
                ),
                run: (directDownload: boolean) =>
                  onExportTex('book', {
                    layoutStyle: 'woodblock',
                    includeGlosses: false,
                    directDownload,
                  }),
              },
            ].map((item) =>
              renderExportMenuItem(
                item,
                'rgba(231, 201, 138, 0.18)',
                'var(--accent)',
                t('直接下載 .tex 檔案', 'Download .tex immediately'),
              ),
            )}

            <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />

            <button
              type="button"
              role="menuitem"
              disabled={!dualOcrResult}
              onClick={() => onExportTex('dual-ocr-flow')}
              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex flex-col gap-0.5"
            >
              <span className="font-medium">
                {t('雙引擎結果 · 結構化豎排 (.tex)', 'Dual-OCR · Structured Vertical (.tex)')}
              </span>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {dualOcrResult
                  ? t('由 Vyutpatti-Tangut-OCR v4.7 tex_exporter 生成', 'Generated by Vyutpatti-Tangut-OCR v4.7 tex_exporter')
                  : t('請先點擊左側「雙引擎對校本葉」', 'Run Dual-OCR on this plate first')}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!dualOcrResult}
              onClick={() => onExportTex('dual-ocr-absolute')}
              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex flex-col gap-0.5"
            >
              <span className="font-medium">
                {t('雙引擎結果 · 1:1 TikZ 座標版面 (.tex)', 'Dual-OCR · 1:1 TikZ Coordinate (.tex)')}
              </span>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {t('依原圖 bbox 座標 1:1 覆蓋排版', 'Exact pixel bbox positioning via TikZ overlay')}
              </span>
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
