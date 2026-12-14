import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Languages,
  Library,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { fetchGlossCorpus, fetchGrammarKb } from '../api';
import type { GlossCorpusResponse, GrammarKbRecord } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface TangutCorpusViewProps {
  onOpenTangutGloss: (prefillText?: string) => void;
}

const GRAMMAR_CATEGORY_LABELS: Record<string, string> = {
  all: '全部類別',
  directional_prefix: '趨向前綴',
  verb_stem: '動詞詞幹交替',
  person_agreement: '人稱一致',
  case_marker: '格標記',
  converb: '連動詞與從句',
  negation_modality: '否定與情態',
  nominalization: '名物化',
  syntax: '句法與虛詞',
  lexicon: '詞彙與語素',
};

export function TangutCorpusView({ onOpenTangutGloss }: TangutCorpusViewProps) {
  const [subTab, setSubTab] = useState<'corpus' | 'grammar'>('corpus');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [limit, setLimit] = useState(30);

  const [corpus, setCorpus] = useState<GlossCorpusResponse | null>(null);
  const [grammarKb, setGrammarKb] = useState<GrammarKbRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [c, kb] = await Promise.all([
        fetchGlossCorpus({
          lang: 'tangut',
          q: debouncedQuery,
          source: selectedSource,
          limit,
        }),
        fetchGrammarKb(),
      ]);
      setCorpus(c);
      setGrammarKb(kb);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [debouncedQuery, selectedSource, limit]);

  const tangutRules = useMemo(() => {
    const all = (grammarKb?.rules || []).filter((r) => r.language === 'tangut');
    return all.filter((r) => {
      if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;
      if (!debouncedQuery) return true;
      const q = debouncedQuery.toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.rule.toLowerCase().includes(q) ||
        (r.glossTag || '').toLowerCase().includes(q) ||
        (r.source || '').toLowerCase().includes(q) ||
        (r.patterns || []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [grammarKb, selectedCategory, debouncedQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const r of (grammarKb?.rules || []).filter((x) => x.language === 'tangut')) {
      counts.all += 1;
      counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return counts;
  }, [grammarKb]);

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-12">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Library className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              西夏語語料庫與內建語法知識庫
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              GX2024.11 · 0 Token
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            彙整論文與參考語法中之對齊西夏文萊比錫例句（{corpus?.totalSentences || 0} 句）與結構化語法規則（{categoryCounts.all} 條），支援西夏字元、擬音、語法標籤與譯文檢索。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenTangutGloss()}
            className="soft-cta inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>新增西夏語 Gloss</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="ghost-btn p-1.5 cursor-pointer"
            title="重新整理語料庫"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-navigation Segmented Control + Search Input */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="apple-segmented inline-flex items-center text-[12px] shrink-0">
          <button
            type="button"
            data-active={subTab === 'corpus'}
            onClick={() => setSubTab('corpus')}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1.5 font-medium cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>對齊例句語料 ({corpus?.totalSentences || 0})</span>
          </button>
          <button
            type="button"
            data-active={subTab === 'grammar'}
            onClick={() => setSubTab('grammar')}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1.5 font-medium cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>西夏語語法知識庫 ({categoryCounts.all})</span>
          </button>
        </div>

        <div
          className="flex-1 min-w-[220px] flex items-center gap-2 rounded-lg px-3 py-1.5"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.035)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="輸入西夏字（如 𗫂 𘂆）、擬音（如 nio̱w¹ ŋwu²）、標籤（PFV / ERG / CVB）或中文關鍵字…"
            className="w-full bg-transparent text-[12.5px] outline-none script-safe"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
      </div>

      {subTab === 'corpus' ? (
        <div className="space-y-4">
          {/* Source Document Filter Pills */}
          {corpus && corpus.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedSource('all')}
                className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                style={
                  selectedSource === 'all'
                    ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                    : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                }
              >
                全部來源 ({corpus.totalEntries})
              </button>
              {corpus.sources.map((src) => {
                const active = selectedSource === src.name;
                return (
                  <button
                    key={src.name}
                    type="button"
                    onClick={() => setSelectedSource(src.name)}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                    style={
                      active
                        ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                        : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                    }
                  >
                    {src.name} ({src.count})
                  </button>
                );
              })}
            </div>
          )}

          {loading && !corpus ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>載入西夏語語料庫…</span>
            </div>
          ) : !corpus || corpus.entries.length === 0 ? (
            <div
              className="rounded-xl p-10 text-center text-xs"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              找不到符合「{query}」的西夏語料條目。
            </div>
          ) : (
            <>
              <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                顯示 {corpus.entries.length} / {corpus.filteredEntries} 條語料紀錄（每條皆支援一鍵複製為 Obsidian / LaTeX ExPex / Typst）
              </div>
              <div className="space-y-4">
                {corpus.entries.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl p-4 space-y-2.5"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.025)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium" style={{ color: 'var(--accent)' }}>
                        {entry.sourceDoc || '工作台即時標註'}
                      </span>
                      <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                        {entry.sentences.length} 句
                      </span>
                    </div>
                    <MarkdownRenderer content={entry.markdown} />
                  </div>
                ))}
              </div>

              {corpus.entries.length < corpus.filteredEntries && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setLimit((prev) => prev + 30)}
                    className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
                  >
                    載入更多語料（尚餘 {corpus.filteredEntries - corpus.entries.length} 條）
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(GRAMMAR_CATEGORY_LABELS).map(([catId, label]) => {
              const cnt = categoryCounts[catId] || 0;
              if (catId !== 'all' && cnt === 0) return null;
              const active = selectedCategory === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setSelectedCategory(catId)}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                  style={
                    active
                      ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                      : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                  }
                >
                  {label} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tangutRules.map((rule) => (
              <div
                key={rule.id}
                className="rounded-xl p-4 space-y-2"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[13.5px] font-semibold m-0 script-safe" style={{ color: 'var(--text-primary)' }}>
                    {rule.title}
                  </h3>
                  {rule.glossTag && (
                    <span
                      className="px-1.5 py-0.5 rounded font-mono text-[10.5px] shrink-0"
                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                    >
                      {rule.glossTag}
                    </span>
                  )}
                </div>

                {rule.patterns && rule.patterns.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {rule.patterns.slice(0, 12).map((p, idx) => (
                      <span
                        key={`${rule.id}-p-${idx}`}
                        className="px-1.5 py-0.5 rounded text-[13px] script-safe"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.05)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-[12px] leading-relaxed m-0 script-safe" style={{ color: 'var(--text-secondary)' }}>
                  {rule.rule}
                </p>

                <div
                  className="flex items-center justify-between pt-2 border-t text-[10.5px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  <span>{GRAMMAR_CATEGORY_LABELS[rule.category] || rule.category}</span>
                  <span className="truncate max-w-[240px]">{rule.source}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
