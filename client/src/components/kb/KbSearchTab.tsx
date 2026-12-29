import { BookOpen, Loader2, Mic, MicOff, Search, StickyNote, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { LibrarySearchHit } from '../../types';
import type { AssistantTab } from './kbAssistantHelpers';

export interface KbSearchTabProps {
  searchQuery: string;
  searching: boolean;
  searchHits: LibrarySearchHit[];
  speechSupported: boolean;
  recording: boolean;
  recordingTarget: AssistantTab | null;
  onChangeQuery: (q: string) => void;
  onToggleRecord: (target: AssistantTab) => void;
  onAskSemantic: (prompt: string) => void;
  onJumpSource: (docId: string, paragraphId?: string) => void;
}

export function KbSearchTab({
  searchQuery,
  searching,
  searchHits,
  speechSupported,
  recording,
  recordingTarget,
  onChangeQuery,
  onToggleRecord,
  onAskSemantic,
  onJumpSource,
}: KbSearchTabProps) {
  const { t } = useI18n();
  const isRecordingHere = recording && recordingTarget === 'search';

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div
        className="p-2.5 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
      >
        <div
          className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: isRecordingHere ? '#dc2626' : 'var(--border-strong)',
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0 opacity-60" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder={t(
              '語音或輸入關鍵字秒搜全知識庫（0 API / 支援繁簡與梵文變音符）…',
              'Speak or type keywords for instant 0-API library search…',
            )}
            className="flex-1 bg-transparent text-xs focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeQuery('')}
              className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          {speechSupported && (
            <button
              type="button"
              onClick={() => onToggleRecord('search')}
              className="p-1.5 rounded-full cursor-pointer"
              style={{
                backgroundColor: isRecordingHere ? '#dc2626' : 'var(--bg-subtle)',
                color: isRecordingHere ? '#ffffff' : 'var(--text-primary)',
              }}
              title={t('語音輸入搜尋詞（免費 0 Token）', 'Voice search (0 Token)')}
            >
              {isRecordingHere ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {!searchQuery.trim() ? (
          <div
            className="rounded-xl border p-3.5 text-xs space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="font-medium flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
              <Search className="w-3.5 h-3.5" />
              <span>{t('完全離線 · 0 API 毫秒檢索', '100% Local · 0 API Instant Search')}</span>
            </div>
            <p className="text-[11.5px] leading-relaxed">
              {t(
                '跨所有原文、譯文、手寫筆記、獨立筆記與研讀記錄即時檢索；點擊任一命中條目直接跳轉至精確段落。',
                'Searches across all source texts, translations, user notes, and standalone notes; click any hit to jump to the exact paragraph.',
              )}
            </p>
          </div>
        ) : searching ? (
          <div
            className="py-8 flex items-center justify-center gap-2 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t('正在檢索書庫…', 'Searching…')}</span>
          </div>
        ) : searchHits.length === 0 ? (
          <div className="py-8 text-center text-xs space-y-2" style={{ color: 'var(--text-muted)' }}>
            <div>{t('未找到完全符合的段落。', 'No direct matches found.')}</div>
            <button
              type="button"
              onClick={() => {
                const q = searchQuery.trim();
                if (!q) return;
                onAskSemantic(`請幫我在知識庫中查找並解釋關於「${q}」的相關內容與出處。`);
              }}
              className="px-3 py-1.5 rounded-xl border text-[11px] cursor-pointer"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {t('改請 AI 語義問答查找', 'Ask AI semantically instead')}
            </button>
          </div>
        ) : (
          <>
            <div className="text-[11px] px-0.5 flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span>{t(`找到 ${searchHits.length} 筆精確命中`, `${searchHits.length} hits found`)}</span>
              <button
                type="button"
                onClick={() => {
                  const q = searchQuery.trim();
                  onAskSemantic(`請綜合知識庫中關於「${q}」的所有論述與出處 [S# §#]。`);
                }}
                className="cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {t('交給 AI 綜合總結 →', 'Summarize with AI →')}
              </button>
            </div>
            {searchHits.map((hit, idx) => (
              <button
                key={`${hit.docId}-${hit.paragraphId}-${idx}`}
                type="button"
                onClick={() =>
                  onJumpSource(
                    hit.docId,
                    hit.docId === '__standalone_notes__' ? undefined : hit.paragraphId,
                  )
                }
                className="w-full text-left rounded-xl border p-2.5 space-y-1 hover:opacity-90 cursor-pointer transition-opacity"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium truncate flex items-center gap-1" style={{ color: 'var(--accent)' }}>
                    {hit.docId === '__standalone_notes__' ? (
                      <StickyNote className="w-3 h-3 shrink-0" />
                    ) : (
                      <BookOpen className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate">{hit.docTitle}</span>
                  </span>
                  {hit.docId !== '__standalone_notes__' && (
                    <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                      §{hit.paragraphIndex + 1}
                    </span>
                  )}
                </div>
                <div
                  className="text-[11.5px] leading-relaxed line-clamp-3"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {hit.snippet}
                </div>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
