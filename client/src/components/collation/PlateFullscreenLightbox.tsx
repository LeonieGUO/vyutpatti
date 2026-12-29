import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { ChevronLeft, ChevronRight, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { ManuscriptPlateEntry } from '../../types';

interface PlateFullscreenLightboxProps {
  bookTitle?: string;
  plate: ManuscriptPlateEntry;
  clampedFolioIdx: number;
  totalFolios: number;
  zoomMode: 'fit' | 'manual';
  zoomScale: number;
  pan: { x: number; y: number };
  isPanning: boolean;
  plateFilterCss: string;
  onGoToFolio: (idx: number) => void;
  onAdjustZoom: (delta: number) => void;
  onResetZoomFit: () => void;
  onSetZoomActual: () => void;
  onClose: () => void;
  onWheel: (e: ReactWheelEvent<HTMLDivElement>) => void;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

export function PlateFullscreenLightbox({
  bookTitle,
  plate,
  clampedFolioIdx,
  totalFolios,
  zoomMode,
  zoomScale,
  pan,
  isPanning,
  plateFilterCss,
  onGoToFolio,
  onAdjustZoom,
  onResetZoomFit,
  onSetZoomActual,
  onClose,
  onWheel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: PlateFullscreenLightboxProps) {
  const { t } = useI18n();

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'rgba(10, 11, 14, 0.94)', backdropFilter: 'blur(8px)' }}
    >
      <div
        className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0"
        style={{ borderColor: 'rgba(255,255,255,0.1)', color: '#f4f4f5' }}
      >
        <div className="flex items-center gap-3 min-w-0 text-[12.5px]">
          <span className="font-semibold truncate">{bookTitle}</span>
          <span className="font-mono text-[11.5px] opacity-75">
            {plate.plateCode || plate.filename}
            {plate.label ? ` · ${plate.label}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={clampedFolioIdx <= 0}
            onClick={() => onGoToFolio(clampedFolioIdx - 1)}
            className="px-2 py-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer inline-flex items-center gap-1 text-xs"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t('上一葉', 'Prev')}</span>
          </button>
          <span className="font-mono text-xs px-1">
            {clampedFolioIdx + 1} / {totalFolios}
          </span>
          <button
            type="button"
            disabled={clampedFolioIdx >= totalFolios - 1}
            onClick={() => onGoToFolio(clampedFolioIdx + 1)}
            className="px-2 py-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer inline-flex items-center gap-1 text-xs"
          >
            <span>{t('下一葉', 'Next')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-white/15 mx-1" />
          <button
            type="button"
            onClick={() => onAdjustZoom(-0.2)}
            className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetZoomFit}
            className="px-2 py-1 rounded hover:bg-white/10 text-xs font-mono cursor-pointer"
          >
            {zoomMode === 'fit' ? 'Fit' : `${Math.round(zoomScale * 100)}%`}
          </button>
          <button
            type="button"
            onClick={() => onAdjustZoom(0.2)}
            className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-2 p-1.5 rounded hover:bg-white/10 cursor-pointer"
            title={t('退出全螢幕（Esc）', 'Exit fullscreen (Esc)')}
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={() => (zoomMode === 'fit' ? onSetZoomActual() : onResetZoomFit())}
        className="flex-1 overflow-hidden flex items-center justify-center select-none"
        style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
      >
        <img
          src={plate.url}
          alt={plate.plateCode || 'Original Plate'}
          draggable={false}
          style={{
            maxWidth: zoomMode === 'fit' ? '94vw' : 'none',
            maxHeight: zoomMode === 'fit' ? '88vh' : 'none',
            objectFit: 'contain',
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomMode === 'fit' ? 1 : zoomScale})`,
            filter: plateFilterCss || undefined,
          }}
        />
      </div>
    </div>
  );
}
