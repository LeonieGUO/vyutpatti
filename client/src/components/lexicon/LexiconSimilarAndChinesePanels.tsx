import type { Dispatch, SetStateAction } from 'react';
import { Languages, Loader2, Shapes, X } from 'lucide-react';
import type { ChineseMeaningMatch, SimilarGlyphMatch, TangutRadicalCharMatch } from '../../types';

interface LexiconSimilarGlyphsPanelProps {
  similarChar: string;
  setSimilarChar: Dispatch<SetStateAction<string>>;
  similarTargetInfo: TangutRadicalCharMatch | null;
  similarLoading: boolean;
  similarMatches: SimilarGlyphMatch[];
  onJumpToTangutEntry: (headword: string) => void;
}

export function LexiconSimilarGlyphsPanel({
  similarChar,
  setSimilarChar,
  similarTargetInfo,
  similarLoading,
  similarMatches,
  onJumpToTangutEntry,
}: LexiconSimilarGlyphsPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex-1 min-w-[220px] flex items-center gap-2.5 rounded-xl px-3.5 py-2"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Shapes className="w-4 h-4 shrink-0" style={{ color: '#c4b5fd' }} />
          <input
            type="text"
            value={similarChar}
            onChange={(e) => setSimilarChar(e.target.value)}
            placeholder="輸入一個西夏字（如 𘙩、𗍊、𗫂）檢索同部件／四角相近／易混形近字…"
            className="w-full bg-transparent text-[14px] outline-none script-safe"
            style={{ color: 'var(--text-primary)' }}
          />
          {similarChar && (
            <button type="button" onClick={() => setSimilarChar('')} className="ghost-btn p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {['𘙩', '𗍊', '𗫂', '𘂆', '𗗙'].map((ex) => (
          <button
            key={`sim-ex-${ex}`}
            type="button"
            onClick={() => setSimilarChar(ex)}
            className="px-2.5 py-1.5 rounded-lg cursor-pointer text-[16px]"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              color: 'var(--text-primary)',
            }}
          >
            {ex}
          </button>
        ))}
      </div>

      {similarTargetInfo && (
        <div
          className="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: 'rgba(167, 139, 250, 0.08)',
            border: '1px solid rgba(167, 139, 250, 0.25)',
          }}
        >
          <div className="flex items-center gap-3">
            <span
              className="text-3xl leading-none"
              style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
            >
              {similarTargetInfo.headword}
            </span>
            <div className="text-[12px] space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {similarTargetInfo.gongReading}
                </span>
                <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  四角 {similarTargetInfo.fourCorner} · {similarTargetInfo.strokes}畫 · {similarTargetInfo.radical}
                </span>
              </div>
              <div style={{ color: 'var(--text-secondary)' }}>{similarTargetInfo.glossSummary}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onJumpToTangutEntry(similarTargetInfo.headword)}
            className="soft-cta px-2.5 py-1 text-[11.5px] cursor-pointer"
          >
            開啟本字完整詞條 →
          </button>
        </div>
      )}

      {similarLoading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>比對偏旁部件、四角號碼與筆畫結構…</span>
        </div>
      ) : similarMatches.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {similarMatches.map((m) => (
            <button
              key={`sim-${m.headword}`}
              type="button"
              onClick={() => onJumpToTangutEntry(m.headword)}
              className="text-left rounded-xl p-3 space-y-1.5 cursor-pointer transition hover:opacity-90"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="text-3xl leading-none"
                    style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
                  >
                    {m.headword}
                  </span>
                  <div className="min-w-0">
                    <div className="font-mono text-[11.5px]" style={{ color: 'var(--accent)' }}>
                      {m.gongReading || '—'}
                    </div>
                    <div className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {m.fourCorner} · {m.strokes}畫
                    </div>
                  </div>
                </div>
                <span
                  className="px-1.5 py-0.5 rounded font-mono text-[10px]"
                  style={{ backgroundColor: 'rgba(167, 139, 250, 0.16)', color: '#c4b5fd' }}
                >
                  相似度 {m.score}
                </span>
              </div>
              <div className="text-[11.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
                {m.glossSummary || m.radical}
              </div>
              <div className="flex flex-wrap gap-1">
                {m.reasons.slice(0, 3).map((r) => (
                  <span
                    key={r}
                    className="px-1.5 py-0.5 rounded text-[10px] script-safe"
                    style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-muted)' }}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      ) : similarChar.trim() ? (
        <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
          未找到與「{similarChar.trim()}」高度相似的形近字。
        </div>
      ) : null}
    </div>
  );
}

interface LexiconChineseLookupPanelProps {
  chineseQuery: string;
  setChineseQuery: Dispatch<SetStateAction<string>>;
  chineseLoading: boolean;
  chineseTotal: number;
  chineseMatches: ChineseMeaningMatch[];
  onJumpToTangutEntry: (headword: string) => void;
}

export function LexiconChineseLookupPanel({
  chineseQuery,
  setChineseQuery,
  chineseLoading,
  chineseTotal,
  chineseMatches,
  onJumpToTangutEntry,
}: LexiconChineseLookupPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex-1 min-w-[220px] flex items-center gap-2.5 rounded-xl px-3.5 py-2"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Languages className="w-4 h-4 shrink-0" style={{ color: '#7dd3fc' }} />
          <input
            type="text"
            value={chineseQuery}
            onChange={(e) => setChineseQuery(e.target.value)}
            placeholder="輸入漢字、漢語詞或英文釋義（如 泣、哭泣、智慧、佛、水、王、weep），點擊結果直接跳轉西夏字詞條…"
            className="w-full bg-transparent text-[14px] outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {chineseQuery && (
            <button type="button" onClick={() => setChineseQuery('')} className="ghost-btn p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {['泣', '佛', '水', '王', '智慧', '慈悲'].map((w) => (
          <button
            key={`zh-ex-${w}`}
            type="button"
            onClick={() => setChineseQuery(w)}
            className="px-2.5 py-1.5 rounded-lg text-[12px] cursor-pointer"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
          >
            {w}
          </button>
        ))}
      </div>

      {chineseLoading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>檢索韓小忙〔义〕與李範文中英釋義…</span>
        </div>
      ) : chineseMatches.length > 0 ? (
        <div className="space-y-2">
          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            找到 {chineseTotal} 個與「{chineseQuery.trim()}」語義相近的西夏字（點擊任意字即跳轉完整詞條與例句）：
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {chineseMatches.map((m) => (
              <button
                key={`chm-${m.headword}`}
                type="button"
                onClick={() => onJumpToTangutEntry(m.headword)}
                className="text-left rounded-xl p-3 space-y-1 cursor-pointer transition hover:opacity-90"
                style={{
                  backgroundColor: 'rgba(56, 189, 248, 0.04)',
                  border: '1px solid rgba(56, 189, 248, 0.18)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="text-3xl leading-none"
                      style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
                    >
                      {m.headword}
                    </span>
                    <div>
                      <div className="font-mono text-[12px]" style={{ color: 'var(--accent)' }}>
                        {m.gongReading || '—'}
                      </div>
                      <div className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {m.fourCorner} {m.xhzdNo ? `· L${m.xhzdNo}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10.5px]" style={{ color: '#7dd3fc' }}>
                    查看詞條 →
                  </span>
                </div>
                <div className="text-[12px] leading-snug line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                  {m.matchedGloss}
                </div>
                {m.liEnglishGloss && (
                  <div className="text-[10.5px] italic truncate" style={{ color: 'var(--text-muted)' }}>
                    {m.liEnglishGloss}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      ) : chineseQuery.trim() ? (
        <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
          詞典中暫未找到與「{chineseQuery.trim()}」語義相近的西夏字。
        </div>
      ) : null}
    </div>
  );
}
