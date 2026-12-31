import type { Dispatch, PointerEvent as ReactPointerEvent, SetStateAction, WheelEvent as ReactWheelEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  FolderUp,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import type { ManuscriptPlateEntry } from '../../types';
import type { VerticalPaperTheme } from './types';

interface CollationPlateViewerPaneProps {
  splitRatio: number;
  paperTheme: VerticalPaperTheme;
  bookId: string;
  bookTitle: string;
  currentFolioPlates: ManuscriptPlateEntry[];
  activeSubPlateIdx: number;
  setActiveSubPlateIdx: Dispatch<SetStateAction<number>>;
  currentPlate: ManuscriptPlateEntry | null;
  zoomMode: 'fit' | 'manual';
  zoomScale: number;
  pan: { x: number; y: number };
  isPanning: boolean;
  plateFilterCss: string;
  uploadingPlates: boolean;
  clampedFolioIdx: number;
  foliosLength: number;
  highContrast: boolean;
  invertPlate: boolean;
  setHighContrast: Dispatch<SetStateAction<boolean>>;
  setInvertPlate: Dispatch<SetStateAction<boolean>>;
  setFullscreenPlate: Dispatch<SetStateAction<boolean>>;
  onWheel: (e: ReactWheelEvent<HTMLDivElement>) => void;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: () => void;
  onResetZoomFit: () => void;
  onSetZoomActual: () => void;
  onAdjustZoom: (delta: number) => void;
  onGoToFolio: (idx: number) => void;
  onTriggerPlateUpload: (bookId: string) => void;
}

export function CollationPlateViewerPane({
  splitRatio,
  paperTheme,
  bookId,
  bookTitle,
  currentFolioPlates,
  activeSubPlateIdx,
  setActiveSubPlateIdx,
  currentPlate,
  zoomMode,
  zoomScale,
  pan,
  isPanning,
  plateFilterCss,
  uploadingPlates,
  clampedFolioIdx,
  foliosLength,
  highContrast,
  invertPlate,
  setHighContrast,
  setInvertPlate,
  setFullscreenPlate,
  onWheel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onResetZoomFit,
  onSetZoomActual,
  onAdjustZoom,
  onGoToFolio,
  onTriggerPlateUpload,
}: CollationPlateViewerPaneProps) {
  const { t } = useI18n();

  return (
    <section
      className="flex flex-col min-w-0 min-h-0 relative"
      style={{
        width: `${splitRatio}%`,
        backgroundColor: paperTheme === 'dark' ? '#131418' : '#efeae0',
      }}
    >
      {currentFolioPlates.length > 1 && (
        <div
          className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
          style={{
            borderColor: 'rgba(128,128,128,0.2)',
            backgroundColor: paperTheme === 'dark' ? 'rgba(20,21,26,0.9)' : 'rgba(246,242,233,0.92)',
          }}
        >
          <span
            className="text-[10.5px] font-medium shrink-0 mr-1"
            style={{ color: paperTheme === 'dark' ? '#a1a1aa' : '#6b5f4f' }}
          >
            {t('本葉附圖版：', 'Sub-plates:')}
          </span>
          {currentFolioPlates.map((pl, idx) => {
            const active = idx === activeSubPlateIdx;
            return (
              <button
                key={pl.filename}
                type="button"
                onClick={() => {
                  setActiveSubPlateIdx(idx);
                  onResetZoomFit();
                }}
                className="px-2 py-0.5 rounded-md text-[11px] shrink-0 cursor-pointer transition"
                style={
                  active
                    ? {
                        backgroundColor: paperTheme === 'dark' ? 'rgba(231,201,138,0.22)' : '#8a5a2b',
                        color: paperTheme === 'dark' ? '#e7c98a' : '#fffaf0',
                        fontWeight: 600,
                      }
                    : {
                        backgroundColor: paperTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                        color: paperTheme === 'dark' ? '#d4d4d8' : '#4a4033',
                      }
                }
              >
                {pl.label || pl.plateCode || `#${idx + 1}`}
              </button>
            );
          })}
        </div>
      )}

      <div
        onWheel={onWheel}
        onPointerDown={currentPlate ? onPointerDown : undefined}
        onPointerMove={currentPlate ? onPointerMove : undefined}
        onPointerUp={currentPlate ? onPointerUp : undefined}
        onDoubleClick={() => (zoomMode === 'fit' ? onSetZoomActual() : onResetZoomFit())}
        className="flex-1 overflow-hidden relative flex items-center justify-center select-none"
        style={{ cursor: currentPlate ? (isPanning ? 'grabbing' : 'grab') : 'default' }}
      >
        {currentPlate ? (
          <>
            <div
              className="absolute top-2.5 left-3 z-10 px-2.5 py-1 rounded-md text-[10.5px] font-mono pointer-events-none"
              style={{
                backgroundColor: 'rgba(18, 18, 22, 0.72)',
                color: '#f4efe4',
                backdropFilter: 'blur(6px)',
              }}
            >
              {currentPlate.plateCode || currentPlate.filename}
              {currentPlate.label ? ` · ${currentPlate.label}` : ''}
            </div>
            <img
              src={currentPlate.url}
              alt={currentPlate.plateCode || bookTitle}
              draggable={false}
              className="transition-transform duration-75 rounded-sm shadow-lg"
              style={{
                maxWidth: zoomMode === 'fit' ? '95%' : 'none',
                maxHeight: zoomMode === 'fit' ? '94%' : 'none',
                width: zoomMode === 'fit' ? 'auto' : undefined,
                height: zoomMode === 'fit' ? 'auto' : undefined,
                objectFit: 'contain',
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomMode === 'fit' ? 1 : zoomScale})`,
                filter: plateFilterCss || undefined,
              }}
            />
          </>
        ) : (
          <div className="p-8 text-center max-w-sm space-y-3">
            <div
              className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
              style={{ backgroundColor: 'rgba(138, 90, 43, 0.14)', color: '#9a6b38' }}
            >
              <ImageIcon className="w-6 h-6" />
            </div>
            <div
              className="text-[13px] font-semibold"
              style={{ color: paperTheme === 'dark' ? '#f4f4f5' : '#2d241b' }}
            >
              {t('本典籍尚未綁定原件圖版', 'No Original Plates Bound Yet')}
            </div>
            <p
              className="text-[11.5px] leading-relaxed m-0"
              style={{ color: paperTheme === 'dark' ? '#a1a1aa' : '#5e5243' }}
            >
              {t(
                '可直接上傳本機 PDF（將自動轉為高解析圖版）或選取多張掃描圖檔，與右側 Vyutpatti 豎排逐葉對應校勘。',
                'Upload a local PDF or scanned plate images to align folio-by-folio with Vyutpatti vertical text.',
              )}
            </p>
            <button
              type="button"
              disabled={uploadingPlates}
              onClick={() => onTriggerPlateUpload(bookId)}
              className="soft-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              {uploadingPlates ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderUp className="w-3.5 h-3.5" />}
              <span>{t('匯入圖版 PDF / 圖片', 'Import Plates (PDF / Images)')}</span>
            </button>
          </div>
        )}
      </div>

      <div
        className="h-11 px-3 border-t flex items-center justify-between gap-2 shrink-0 text-[12px]"
        style={{
          borderColor: 'rgba(128,128,128,0.22)',
          backgroundColor: paperTheme === 'dark' ? '#191a1f' : '#f7f4ee',
          color: paperTheme === 'dark' ? '#d4d4d8' : '#3d342a',
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={clampedFolioIdx <= 0}
            onClick={() => onGoToFolio(clampedFolioIdx - 1)}
            className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
            title={t('上一葉（←）', 'Previous folio (←)')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-[12px] px-1 tabular-nums">
            {clampedFolioIdx + 1} / {foliosLength}
          </span>
          <button
            type="button"
            disabled={clampedFolioIdx >= foliosLength - 1}
            onClick={() => onGoToFolio(clampedFolioIdx + 1)}
            className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
            title={t('下一葉（→）', 'Next folio (→)')}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!currentPlate}
            onClick={() => onAdjustZoom(-0.15)}
            className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
            title={t('縮小圖版', 'Zoom out')}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11.5px] min-w-[44px] text-center tabular-nums">
            {zoomMode === 'fit' ? t('適應', 'Fit') : `${Math.round(zoomScale * 100)}%`}
          </span>
          <button
            type="button"
            disabled={!currentPlate}
            onClick={() => onAdjustZoom(0.15)}
            className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
            title={t('放大圖版', 'Zoom in')}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-current opacity-15 mx-1" />

          <button
            type="button"
            disabled={!currentPlate}
            onClick={() => (zoomMode === 'fit' ? onSetZoomActual() : onResetZoomFit())}
            className="px-1.5 py-0.5 rounded border text-[10.5px] font-mono hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
            style={{ borderColor: 'rgba(128,128,128,0.35)' }}
            title={t('切換 1:1 放大檢視 / 適應視窗（亦可雙擊圖版）', 'Toggle 1:1 / Fit (or double-click)')}
          >
            {zoomMode === 'fit' ? '1:1' : <RotateCcw className="w-3 h-3" />}
          </button>

          <button
            type="button"
            disabled={!currentPlate}
            onClick={() => setHighContrast((v) => !v)}
            className="px-1.5 py-1 rounded-md text-[10.5px] inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-30"
            style={
              highContrast
                ? { backgroundColor: 'rgba(217, 119, 6, 0.22)', color: '#d97706', fontWeight: 600 }
                : undefined
            }
            title={t('增強墨跡對比度（便於辨識漫漶筆畫）', 'Boost ink contrast for faded strokes')}
          >
            <Contrast className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t('增強', 'Ink')}</span>
          </button>

          <button
            type="button"
            disabled={!currentPlate}
            onClick={() => setInvertPlate((v) => !v)}
            className="px-1.5 py-1 rounded-md text-[10.5px] cursor-pointer transition disabled:opacity-30"
            style={
              invertPlate
                ? { backgroundColor: 'rgba(99, 102, 241, 0.22)', color: '#818cf8', fontWeight: 600 }
                : undefined
            }
            title={t('反相檢視（黑底白字）', 'Invert colors')}
          >
            {t('反相', 'Inv')}
          </button>

          <button
            type="button"
            disabled={!currentPlate}
            onClick={() => setFullscreenPlate(true)}
            className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
            title={t('全螢幕檢視原件圖版', 'Fullscreen plate viewer')}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
