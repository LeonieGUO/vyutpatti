import { ChevronLeft, ChevronRight, FileImage, X } from 'lucide-react';
import { getHanXiaomangPageUrl, getLiFanwenPageUrl } from '../../api';
import { formatHanPageCode, type ActiveScanState } from './lexiconShared';

export interface LexiconScanLightboxProps {
  activeScan: ActiveScanState | null;
  steppingPage: boolean;
  hanPagesAvailable: boolean;
  liPagesAvailable: boolean;
  onClose: () => void;
  onSelectScan: (scan: ActiveScanState) => void;
  onStepScan: (delta: -1 | 1) => void | Promise<void>;
}

export function LexiconScanLightbox({
  activeScan,
  steppingPage,
  hanPagesAvailable,
  liPagesAvailable,
  onClose,
  onSelectScan,
  onStepScan,
}: LexiconScanLightboxProps) {
  if (!activeScan) return null;
  return (
    <>
      {/* Unified Original Scanned Page Lightbox (Han Xiaomang 4,872 pp. + Li Fanwen 730 pp.) */}
      {activeScan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
          style={{ backgroundColor: 'rgba(8, 8, 12, 0.84)' }}
          onClick={() => onClose()}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <FileImage
                  className="w-4 h-4"
                  style={{ color: activeScan.dict === 'han' ? 'var(--accent)' : '#7dd3fc' }}
                />
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {activeScan.dict === 'han'
                    ? '韓小忙《西夏文詞典》（全 8 冊原書掃描頁）'
                    : '李範文《簡明夏漢字典》（2012）'}
                </span>
                <span
                  className="font-mono px-2 py-0.5 rounded"
                  style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--accent)' }}
                >
                  {activeScan.label || activeScan.pageId} ({activeScan.pageId})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={steppingPage}
                  onClick={() => void onStepScan(-1)}
                  className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>上一頁</span>
                </button>
                <button
                  type="button"
                  disabled={steppingPage}
                  onClick={() => void onStepScan(1)}
                  className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40"
                >
                  <span>下一頁</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onClose()}
                  className="ghost-btn p-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Multi-page quick jump pills when a Han Xiaomang headword spans 2–5 pages */}
            {activeScan.dict === 'han' &&
              activeScan.siblingPages &&
              activeScan.siblingPages.length > 1 && (
                <div
                  className="px-4 py-2 border-b flex flex-wrap items-center gap-1.5 text-[11px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>本字條跨頁跳轉：</span>
                  {activeScan.siblingPages.map((sp, idx) => {
                    const isCur = sp.pageId === activeScan.pageId;
                    return (
                      <button
                        key={sp.pageId}
                        type="button"
                        onClick={() =>
                          onSelectScan({
                            ...activeScan,
                            pageId: sp.pageId,
                            label: idx === 0 ? sp.label : formatHanPageCode(sp.pageId),
                          })
                        }
                        className="px-2 py-0.5 rounded font-mono cursor-pointer transition"
                        style={
                          isCur
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }
                            : { backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--text-secondary)' }
                        }
                      >
                        第 {idx + 1} 頁 ({sp.pageId})
                      </button>
                    );
                  })}
                </div>
              )}

            <div className="flex-1 overflow-y-auto p-4 flex items-center justify-center bg-[#f8f6f0]">
              {activeScan.dict === 'han' ? (
                hanPagesAvailable ? (
                  <img
                    src={getHanXiaomangPageUrl(activeScan.pageId)}
                    alt={`韓小忙《西夏文詞典》${activeScan.pageId}`}
                    className="max-w-full h-auto rounded shadow"
                  />
                ) : (
                  <div className="py-16 text-center text-xs text-zinc-700 space-y-2">
                    <div className="font-semibold">韓小忙《西夏文詞典》4,872 頁高清原圖庫（388 MB）目前僅存於您的本機 Mac</div>
                    <div>請於本機 Mac 打開 Vyutpatti（localhost:3188）即可毫秒級瀏覽高清原書掃描頁。</div>
                  </div>
                )
              ) : liPagesAvailable ? (
                <img
                  src={getLiFanwenPageUrl(activeScan.pageId)}
                  alt={`李範文《簡明夏漢字典》${activeScan.pageId}`}
                  className="max-w-full h-auto rounded shadow"
                />
              ) : (
                <div className="py-16 text-center text-xs text-zinc-700 space-y-2">
                  <div className="font-semibold">李範文 730 頁原圖庫（136 MB）目前僅存於您的本機 Mac</div>
                  <div>請於本機 Mac 打開 Vyutpatti（localhost:3188）即可毫秒級瀏覽高清原書掃描頁。</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
