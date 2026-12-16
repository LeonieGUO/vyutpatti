import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  Loader2,
  MessageSquareQuote,
} from 'lucide-react';
import { fetchMorphemeConcordanceApi } from '../api';
import type { InterpretationStance, MorphemeConcordanceResponse } from '../types';

const STANCE_LABELS: Record<InterpretationStance, { label: string; color: string; bg: string }> = {
  consensus: { label: '學界通說', color: '#6ee7b7', bg: 'rgba(52, 211, 153, 0.12)' },
  alternative: { label: '異說並陳', color: '#7dd3fc', bg: 'rgba(56, 189, 248, 0.12)' },
  critique: { label: '批判存疑', color: '#fca5a5', bg: 'rgba(248, 113, 113, 0.12)' },
  personal: { label: '個人按語', color: '#fcd34d', bg: 'rgba(245, 158, 11, 0.12)' },
};

interface TangutConcordancePanelProps {
  query: string;
  onJumpToCorpusSearch: (headword: string) => void;
}

export function TangutConcordancePanel({
  query,
  onJumpToCorpusSearch,
}: TangutConcordancePanelProps) {
  const [divergentOnly, setDivergentOnly] = useState(false);
  const [limit, setLimit] = useState(25);
  const [data, setData] = useState<MorphemeConcordanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedHeadwords, setExpandedHeadwords] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchMorphemeConcordanceApi({
      lang: 'tangut',
      q: query,
      divergentOnly,
      limit,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, divergentOnly, limit]);

  const toggleExpand = (hw: string) => {
    setExpandedHeadwords((prev) => ({ ...prev, [hw]: !prev[hw] }));
  };

  return (
    <div className="space-y-4">
      {/* Concordance Filter & Info Bar */}
      <div
        className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[11.5px]"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.024)',
          border: '1px solid var(--border-hairline)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDivergentOnly((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg cursor-pointer transition"
            style={
              divergentOnly
                ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-secondary)' }
            }
            title="僅篩選在多部文獻中有不同標註分歧，或附有學者考異按語的語素詞頭"
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>僅看跨文獻分歧／含考異詞條</span>
          </button>
          {data && (
            <span className="font-mono text-[11px]">
              收錄 {data.totalHeadwords.toLocaleString()} 個詞頭 · {data.totalTokensIndexed.toLocaleString()} 個已核查詞例
            </span>
          )}
        </div>
        <span className="text-[11px]">
          仿 Nathan Hill 詞典索引：自動聚合跨專著構擬、異譯分歧與學者考異（排除未校對 AI 草稿）
        </span>
      </div>

      {loading && !data ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>建構西夏語跨文獻語素索引…</span>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center text-xs"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          找不到符合條件的語素詞頭。
        </div>
      ) : (
        <>
          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            顯示 {data.items.length} / {data.filteredHeadwords.toLocaleString()} 個西夏語詞頭（依出現頻次排序）
          </div>

          <div className="space-y-3">
            {data.items.map((item) => {
              const isExpanded = Boolean(expandedHeadwords[item.headword]);
              const hasDivergence = item.sourceCount >= 2 && item.glossDistribution.length >= 2;

              return (
                <div
                  key={item.headword}
                  className="rounded-xl p-4 space-y-3"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {/* Headword Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-baseline gap-3 min-w-0">
                      <span
                        className="text-2xl leading-none font-normal script-safe"
                        style={{
                          fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                          color: 'var(--text-primary)',
                        }}
                      >
                        {item.headword}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-mono">
                        {item.readings.slice(0, 3).map((r) => (
                          <span
                            key={r.glb}
                            className="px-1.5 py-0.5 rounded script-safe"
                            style={{
                              backgroundColor: 'rgba(255, 255, 255, 0.04)',
                              color: 'var(--accent)',
                            }}
                          >
                            {r.glb}
                            {item.readings.length > 1 && (
                              <span className="opacity-55 ml-1 text-[10px]">×{r.count}</span>
                            )}
                          </span>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        共 {item.totalOccurrences} 例 · 跨 {item.sourceCount} 部文獻
                        {item.verifiedOccurrences > 0 && ` · ${item.verifiedOccurrences} 人工審定`}
                      </span>
                      {hasDivergence && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px]"
                          style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#fcd34d' }}
                        >
                          <GitCompareArrows className="w-3 h-3" />
                          <span>多見解分歧</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onJumpToCorpusSearch(item.headword)}
                        className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                        title="跳轉至對齊例句語料庫檢視所有完整萊比錫例句"
                      >
                        <span>全文例句</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleExpand(item.headword)}
                        className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>{isExpanded ? '收合語境' : `展開例證 (${item.examples.length})`}</span>
                      </button>
                    </div>
                  </div>

                  {/* Competing Gloss Distribution */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.glossDistribution.map((g) => (
                      <span
                        key={g.glc}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] script-safe"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.045)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span>{g.glc}</span>
                        <span className="font-mono text-[10px] opacity-60">{g.count}</span>
                      </span>
                    ))}
                  </div>

                  {/* Source Distribution */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {item.sources.map((s) => (
                      <span
                        key={s.name}
                        className="px-2 py-0.5 rounded"
                        style={{ backgroundColor: 'rgba(255, 255, 255, 0.025)' }}
                      >
                        {s.name} ({s.count})
                      </span>
                    ))}
                  </div>

                  {/* Linked Scholarly Apparatus Notes */}
                  {item.apparatusNotes.length > 0 && (
                    <div
                      className="rounded-lg p-3 space-y-2"
                      style={{
                        backgroundColor: 'rgba(231, 201, 138, 0.05)',
                        border: '1px solid rgba(231, 201, 138, 0.16)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                        <MessageSquareQuote className="w-3.5 h-3.5" />
                        <span>關聯學者考異與按語（{item.apparatusNotes.length}）</span>
                      </div>
                      {item.apparatusNotes.map((note, idx) => {
                        const st = STANCE_LABELS[note.stance] || STANCE_LABELS.alternative;
                        return (
                          <div key={`${note.entryKey}-${idx}`} className="text-[11.5px] space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                                style={{ backgroundColor: st.bg, color: st.color }}
                              >
                                {st.label}
                              </span>
                              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {note.scholar}
                              </span>
                              {note.citation && (
                                <span style={{ color: 'var(--text-muted)' }}>· {note.citation}</span>
                              )}
                              {note.reading && (
                                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                                  [{note.reading}]
                                </span>
                              )}
                            </div>
                            <p className="m-0 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {note.commentary}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* KWIC Context Examples */}
                  {isExpanded && item.examples.length > 0 && (
                    <div
                      className="pt-2.5 border-t space-y-2"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      {item.examples.map((ex) => (
                        <div
                          key={`${ex.entryKey}-${ex.glc}`}
                          className="rounded-lg px-3 py-2 text-[12px] space-y-1"
                          style={{ backgroundColor: 'rgba(0, 0, 0, 0.22)' }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                            <span style={{ color: 'var(--accent)' }}>{ex.sourceDoc}</span>
                            <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                              {ex.glb} → {ex.glc}
                            </span>
                          </div>
                          <div
                            className="text-[15px] script-safe leading-snug"
                            style={{
                              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                              color: 'var(--text-primary)',
                            }}
                          >
                            {ex.ex}
                          </div>
                          {ex.ft && (
                            <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                              {ex.ft}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {data.items.length < data.filteredHeadwords && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setLimit((prev) => prev + 25)}
                className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
              >
                載入更多詞頭（尚餘 {(data.filteredHeadwords - data.items.length).toLocaleString()} 個）
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
