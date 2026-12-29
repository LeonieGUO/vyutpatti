import { BookOpenText, Globe, Languages, Loader2, Sparkles, X } from 'lucide-react';
import type { AppSettings, DocumentRecord, TutorMode } from '../../types';

interface ReaderStreamingStatusProps {
  activeDoc: DocumentRecord;
  settings: AppSettings;
  translating: boolean;
  translateStatus: string;
  translatePreview: string;
  translateError: string | null;
  hasRemainingPdf: boolean;
  hasRemainingText: boolean;
  remainingTextSections: number;
  onAbortTranslation: () => void;
  onOpenSettings: () => void;
  onResumeTranslation: () => void;
}

export function ReaderStreamingStatus({
  activeDoc,
  settings,
  translating,
  translateStatus,
  translatePreview,
  translateError,
  hasRemainingPdf,
  hasRemainingText,
  remainingTextSections,
  onAbortTranslation,
  onOpenSettings,
  onResumeTranslation,
}: ReaderStreamingStatusProps) {
  return (
    <>
      {/* Live Streaming Auto-Continue Translation Preview */}
      {translating && (
        <div
          className="rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{translateStatus || '正在內部自動分批轉譯全文（每批完成會立即儲存）…'}</span>
            </div>
            <button
              type="button"
              onClick={onAbortTranslation}
              className="px-2.5 py-1 rounded-full border text-xs cursor-pointer hover:opacity-80 shrink-0"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              暫停翻譯
            </button>
          </div>
          {(activeDoc.pdfInfo || activeDoc.textQueue) && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span>內部自動切片續譯中，無需手動點擊下一批</span>
                <span className="font-mono">
                  {activeDoc.pdfInfo
                    ? `${activeDoc.pdfInfo.translatedUntilPage} / ${activeDoc.pdfInfo.totalPages} 頁`
                    : `${activeDoc.textQueue?.translatedSections || 0} / ${activeDoc.textQueue?.totalSections || 0} 節`}
                </span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(
                      6,
                      activeDoc.pdfInfo
                        ? Math.round(
                            (activeDoc.pdfInfo.translatedUntilPage /
                              Math.max(1, activeDoc.pdfInfo.totalPages)) *
                              100,
                          )
                        : Math.round(
                            ((activeDoc.textQueue?.translatedSections || 0) /
                              Math.max(1, activeDoc.textQueue?.totalSections || 1)) *
                              100,
                          ),
                    )}%`,
                    background: 'linear-gradient(90deg, #e7c98a, #34d399)',
                  }}
                />
              </div>
            </div>
          )}
          {translatePreview && (
            <pre
              className="text-xs leading-relaxed max-h-56 overflow-y-auto whitespace-pre-wrap p-3 rounded-xl m-0"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {translatePreview.slice(-2400)}
            </pre>
          )}
        </div>
      )}

      {translateError && (
        <div
          className="rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          <span>{translateError}</span>
          {settings.hasApiKey === false && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1 rounded-lg text-white font-medium shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              設定 API Key
            </button>
          )}
        </div>
      )}

      {/* Resume Auto-Continue Card */}
      {(hasRemainingPdf || hasRemainingText) && !translating && (
        <div
          className="rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div>
            <h3 className="text-sm font-bold m-0" style={{ color: 'var(--text-primary)' }}>
              {hasRemainingPdf && activeDoc.pdfInfo
                ? `尚餘 ${activeDoc.pdfInfo.totalPages - activeDoc.pdfInfo.translatedUntilPage} 頁待翻譯（已譯完第 ${activeDoc.pdfInfo.translatedUntilPage} / ${activeDoc.pdfInfo.totalPages} 頁）`
                : `尚餘 ${remainingTextSections} 節待翻譯（已完成 ${activeDoc.textQueue?.translatedSections || 0} / ${activeDoc.textQueue?.totalSections || 0} 節）`}
            </h3>
            <p className="text-xs mt-1 m-0" style={{ color: 'var(--text-muted)' }}>
              點擊下方按鈕後，系統會在內部自動分批接續譯完剩餘全文並即時儲存，無需再次手動點擊。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onResumeTranslation}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {hasRemainingPdf && activeDoc.pdfInfo
                  ? `自動續譯剩餘全部 ${activeDoc.pdfInfo.totalPages - activeDoc.pdfInfo.translatedUntilPage} 頁`
                  : `自動續譯剩餘全部 ${remainingTextSections} 節`}
              </span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}

interface ReaderFloatingOverlaysProps {
  selectionPopover: { x: number; y: number; text: string; paragraphId: string } | null;
  restoredToast: { paragraphIndex: number } | null;
  showRestoredToast: boolean;
  onQuickAskFromSelection: (mode: TutorMode, prompt: string) => void;
  onGlossFromSelection: (paragraphId: string, text: string) => void;
  onJumpToStart: () => void;
  onDismissRestoredToast: () => void;
}

export function ReaderFloatingOverlays({
  selectionPopover,
  restoredToast,
  showRestoredToast,
  onQuickAskFromSelection,
  onGlossFromSelection,
  onJumpToStart,
  onDismissRestoredToast,
}: ReaderFloatingOverlaysProps) {
  return (
    <>
      {/* Floating Text-Selection Quick-Ask Popover */}
      {selectionPopover && (
        <div
          className="fixed z-50 -translate-x-1/2 -translate-y-full flex items-center gap-1 px-2 py-1.5 rounded-xl border"
          style={{
            left: `${selectionPopover.x}px`,
            top: `${selectionPopover.y}px`,
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onClick={() =>
              onQuickAskFromSelection(
                'etymology',
                `請從歷史比較語言學與語文學的角度，詳細剖析「${selectionPopover.text}」的構詞法、詞根詞源演變與在此語境下的精確含義。`,
              )
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles className="w-3 h-3" />
            詞源剖析
          </button>
          <button
            type="button"
            onClick={() => onGlossFromSelection(selectionPopover.paragraphId, selectionPopover.text)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            title="直接在段落下方產生省 Token 萊比錫逐詞標註並保存"
          >
            <Languages className="w-3 h-3" />
            萊比錫 Gloss
          </button>
          <button
            type="button"
            onClick={() =>
              onQuickAskFromSelection(
                'quick',
                `請結合本段上下文，深入淺出地解釋「${selectionPopover.text}」的意思與論證作用。`,
              )
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            快速解惑
          </button>
          <button
            type="button"
            onClick={() =>
              onQuickAskFromSelection(
                'sourcing',
                `請聯網溯源檢索關於「${selectionPopover.text}」的權威學術研究、頂刊文獻與主要學者觀點。`,
              )
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
          >
            <Globe className="w-3 h-3" />
            溯源
          </button>
        </div>
      )}

      {/* Reading Position Restored Toast */}
      {restoredToast && showRestoredToast && (
        <div
          className="glass-panel fixed bottom-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2 rounded-full border text-xs shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'rgba(231, 201, 138, 0.45)',
            boxShadow: 'var(--shadow-float)',
            color: 'var(--text-primary)',
          }}
        >
          <BookOpenText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>
            已自動回到上次閱讀位置：
            <strong className="font-mono" style={{ color: 'var(--accent)' }}>
              §{restoredToast.paragraphIndex + 1}
            </strong>
          </span>
          <button
            type="button"
            onClick={onJumpToStart}
            className="px-2 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer hover:opacity-85"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            回到開頭
          </button>
          <button
            type="button"
            onClick={onDismissRestoredToast}
            className="p-0.5 rounded hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
