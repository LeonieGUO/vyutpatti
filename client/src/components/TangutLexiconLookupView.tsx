import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileImage,
  Languages,
  Loader2,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getLiFanwenPageUrl,
  lookupTangutLexiconApi,
  updateGlossCorpusEntryApi,
} from '../api';
import type { TangutLexiconLookupResult } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

const GRAMMAR_CATEGORY_LABELS: Record<string, string> = {
  directional_prefix: '趨向前綴',
  verb_stem: '動詞詞幹交替',
  person_agreement: '人稱一致',
  case_marker: '格標記／助詞',
  converb: '連動詞／從句',
  negation_modality: '否定與情態',
  nominalization: '名物化',
  syntax: '句法與虛詞',
  lexicon: '詞彙與語素',
};

const QUICK_EXAMPLES = [
  { label: '𗫂（主題/屬格）', q: '𗫂' },
  { label: '𘂆（趨向前綴 PFV）', q: '𘂆' },
  { label: '𗤓（否定詞 NEG）', q: '𗤓' },
  { label: '𗗙（屬格/受格）', q: '𗗙' },
  { label: '𗏁𗴮（五界）', q: '𗏁𗴮' },
  { label: 'do（模糊擬音）', q: 'do' },
];

function stepLiPage(pageId: string, delta: number, maxPage = 729): string | null {
  const m = pageId.toUpperCase().match(/^JXH(\d+)$/);
  if (!m) return null;
  const num = Number(m[1]) + delta;
  if (num < 0 || num > maxPage) return null;
  return `JXH${String(num).padStart(3, '0')}`;
}

interface TangutLexiconLookupViewProps {
  onSendToGloss: (tangutText: string) => void;
}

export function TangutLexiconLookupView({ onSendToGloss }: TangutLexiconLookupViewProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [fuzzy, setFuzzy] = useState(true);
  const [result, setResult] = useState<TangutLexiconLookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeLiPage, setActiveLiPage] = useState<string | null>(null);
  const [showDraftExamples, setShowDraftExamples] = useState(true);
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 240);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, fuzzy]);

  const handleVerifyDraft = async (key: string) => {
    setVerifyingKey(key);
    try {
      await updateGlossCorpusEntryApi(key, { status: 'verified' });
      const refreshed = await lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 });
      setResult(refreshed);
    } finally {
      setVerifyingKey(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              西夏語辭書與語法功能綜合查詢
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              SQLite FTS5 · 0 Token
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            一站整合讀音擬音（GX2024.11／龔／韓）、韓小忙《西夏文詞典》、李範文《簡明夏漢字典》原書頁、語法助詞功能規則，以及全語料庫對齊例句。
          </p>
        </div>
      </div>

      {/* Search Box + Fuzzy Toggle */}
      <div
        className="rounded-2xl p-4 space-y-3"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.028)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex-1 min-w-[240px] flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.28)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="輸入西夏字／複詞（如 𗫂、𗏁𗴮）、模糊擬音（如 do、ngwu、kji）、漢語釋義、四角號碼或 K/L/S 編號…"
              className="w-full bg-transparent text-[14px] outline-none script-safe"
              style={{ color: 'var(--text-primary)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="ghost-btn p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFuzzy((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-[12px] font-medium cursor-pointer transition"
            style={
              fuzzy
                ? {
                    backgroundColor: 'rgba(231, 201, 138, 0.14)',
                    color: 'var(--accent)',
                    border: '1px solid rgba(231, 201, 138, 0.28)',
                  }
                : {
                    backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    color: 'var(--text-muted)',
                    border: '1px solid var(--border-hairline)',
                  }
            }
            title="開啟模糊查詢：自動忽略聲調與 IPA 附加符號（如 ngwu → ŋwu̱²），並對多字詞自動拆字檢索"
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: fuzzy ? 'var(--accent)' : '#71717a' }}
            />
            <span>模糊查詢：{fuzzy ? '開' : '關'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          <span style={{ color: 'var(--text-muted)' }}>快速檢索範例：</span>
          {QUICK_EXAMPLES.map((ex) => (
            <button
              key={ex.q}
              type="button"
              onClick={() => setQuery(ex.q)}
              className="px-2.5 py-1 rounded-lg cursor-pointer transition hover:opacity-90 script-safe"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                color: 'var(--text-secondary)',
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>檢索詞典、語法知識庫與 16,900+ 條全語料庫…</span>
        </div>
      )}

      {!loading && !result && (
        <div
          className="rounded-2xl p-10 text-center space-y-2 text-xs"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.018)',
            border: '1px dashed var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            輸入任意西夏字、詞語、模糊讀音或漢語關鍵字開始查詢
          </div>
          <p className="m-0">
            系統會同時呈現：① 語法助詞與語言學現象偵測 ② 韓小忙／李範文詞典釋義與原書掃描頁 ③ 全語料庫已審定與預標註萊比錫例句。
          </p>
        </div>
      )}

      {!loading && result && (
        <div className="space-y-6">
          {/* Section 1: Grammar & Linguistic Phenomena Detection */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4" style={{ color: '#f59e0b' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  語法功能與語言學現象（{result.grammarRules.length} 條相關規則）
                </h2>
              </div>
              {result.corpusGlossDistribution.length > 0 && (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  語料庫常見標註功能：
                </span>
              )}
            </div>

            {result.corpusGlossDistribution.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.corpusGlossDistribution.map((g) => (
                  <span
                    key={g.glc}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono script-safe"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.12)',
                      color: '#fcd34d',
                    }}
                  >
                    <span>{g.glc}</span>
                    <span className="opacity-65 text-[10px]">×{g.count}</span>
                  </span>
                ))}
              </div>
            )}

            {result.grammarRules.length === 0 ? (
              <div
                className="rounded-xl px-4 py-3 text-[12px]"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                內建西夏語語法知識庫中未偵測到該詞條作為專用虛詞／形態標記之規則（多屬實詞，請參考下方詞典釋義與語料例句）。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.grammarRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-xl p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.05)',
                      border: '1px solid rgba(245, 158, 11, 0.2)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-semibold script-safe" style={{ color: 'var(--text-primary)' }}>
                        {rule.title}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}
                        >
                          {GRAMMAR_CATEGORY_LABELS[rule.category] || rule.category}
                        </span>
                        {rule.glossTag && (
                          <span
                            className="px-1.5 py-0.5 rounded font-mono text-[10.5px]"
                            style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                          >
                            {rule.glossTag}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-[12px] leading-relaxed m-0 script-safe" style={{ color: 'var(--text-secondary)' }}>
                      {rule.rule}
                    </p>
                    {rule.source && (
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        來源：{rule.source}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Dictionary Definitions, Readings & Li Fanwen Original Scan */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  辭書讀音與釋義（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》）
                </h2>
              </div>
              {result.directLiPages.length > 0 && (
                <div className="flex items-center gap-1.5">
                  {result.directLiPages.map((p) => (
                    <button
                      key={p.pageId}
                      type="button"
                      onClick={() => setActiveLiPage(p.pageId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer"
                      style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
                    >
                      <FileImage className="w-3 h-3" />
                      <span>李範文原書頁 {p.pageId}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {result.entries.length === 0 ? (
              <div
                className="rounded-xl px-4 py-4 text-xs"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                詞典中未找到「{result.query}」的直接詞條。
              </div>
            ) : (
              <div className="space-y-3">
                {result.entries.map((e) => (
                  <div
                    key={e.id}
                    className="rounded-xl p-4 space-y-2.5"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.025)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span
                          className="text-3xl leading-none script-safe"
                          style={{
                            fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                            color: 'var(--text-primary)',
                          }}
                        >
                          {e.headword}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10.5px]"
                          style={{
                            backgroundColor:
                              e.entryType === 'head'
                                ? 'rgba(231, 201, 138, 0.14)'
                                : 'rgba(129, 140, 248, 0.14)',
                            color: e.entryType === 'head' ? 'var(--accent)' : '#a5b4fc',
                          }}
                        >
                          {e.entryType === 'head' ? '單字' : '複詞'}
                        </span>
                        {e.gongReading && (
                          <span className="font-mono text-[13px] font-medium" style={{ color: 'var(--accent)' }}>
                            擬音表：{e.gongReading}
                          </span>
                        )}
                        {e.reading && e.reading !== e.gongReading && (
                          <span className="font-mono text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                            韓：{e.reading}
                          </span>
                        )}
                        {e.rhyme && (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            韻 {e.rhyme}
                          </span>
                        )}
                        {e.klsCode && (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            K/L/S: {e.klsCode}
                          </span>
                        )}
                        {e.fourCorner && (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            四角 {e.fourCorner}
                          </span>
                        )}
                        {e.chineseTrans && (
                          <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                            漢字對音「{e.chineseTrans}」
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {e.liPages.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setActiveLiPage(pid)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono cursor-pointer"
                            style={{ backgroundColor: 'rgba(56, 189, 248, 0.12)', color: '#7dd3fc' }}
                          >
                            <FileImage className="w-3 h-3" />
                            <span>李範文 {pid}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {e.glossSummary && (
                      <div className="text-[13.5px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {e.glossSummary}
                      </div>
                    )}

                    {(e.shapeNote || e.phonNote) && (
                      <div className="space-y-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {e.shapeNote && (
                          <div>
                            <span className="font-medium mr-1" style={{ color: 'var(--accent)' }}>〔形〕</span>
                            <span className="script-safe">{e.shapeNote}</span>
                          </div>
                        )}
                        {e.phonNote && (
                          <div>
                            <span className="font-medium mr-1" style={{ color: 'var(--accent)' }}>〔音〕</span>
                            <span className="script-safe">{e.phonNote}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Related Compounds Family */}
            {result.relatedCompounds.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  關聯構詞與複詞詞條（點擊可切換查詢）：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.relatedCompounds.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setQuery(c.headword)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] cursor-pointer transition hover:opacity-85 script-safe"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '15px' }}>
                        {c.headword}
                      </span>
                      {c.glossSummary && (
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {c.glossSummary.slice(0, 14)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Whole-Corpus Aligned Leipzig Examples (Trusted Gold/Monograph vs. Draft) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  全語料庫對齊例句（黃金／專著 {result.corpusTrustedTotal} 條 · 詞典預標註草稿 {result.corpusDraftTotal} 條）
                </h2>
              </div>
            </div>

            {result.corpusTrustedExamples.length > 0 && (
              <div className="space-y-3">
                <div className="text-[11.5px] font-medium" style={{ color: '#6ee7b7' }}>
                  已審定與學界專著語料（顯示 {result.corpusTrustedExamples.length} / {result.corpusTrustedTotal}）
                </div>
                {result.corpusTrustedExamples.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl p-4 space-y-2"
                    style={{
                      backgroundColor: 'rgba(52, 211, 153, 0.03)',
                      border: '1px solid rgba(52, 211, 153, 0.16)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium" style={{ color: 'var(--accent)' }}>
                        {entry.sourceDoc}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded font-medium"
                        style={
                          entry.status === 'verified'
                            ? { backgroundColor: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }
                            : { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
                        }
                      >
                        {entry.status === 'verified' ? '已審定 Verified' : '文獻摘錄 Imported'}
                      </span>
                    </div>
                    <MarkdownRenderer content={entry.markdown} />
                  </div>
                ))}
              </div>
            )}

            {result.corpusDraftExamples.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium" style={{ color: '#fcd34d' }}>
                    詞典 AI 預標註草稿例句（顯示 {result.corpusDraftExamples.length} / {result.corpusDraftTotal}，未審定前已隔離）
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDraftExamples((v) => !v)}
                    className="ghost-btn px-2 py-0.5 text-[11px] cursor-pointer"
                  >
                    {showDraftExamples ? '收合草稿例句' : '展開草稿例句'}
                  </button>
                </div>

                {showDraftExamples &&
                  result.corpusDraftExamples.map((entry) => (
                    <div
                      key={entry.key}
                      className="rounded-xl p-4 space-y-2"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.022)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="px-1.5 py-0.5 rounded text-[10.5px]"
                            style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }}
                          >
                            未校對 Draft
                          </span>
                          <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                            {entry.reviewerNote || entry.sourceDoc}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={verifyingKey === entry.key}
                            onClick={() => void handleVerifyDraft(entry.key)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: '#6ee7b7' }}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>標記已審定</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToGloss(entry.sentences[0]?.ex || entry.textSnippet)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>重標</span>
                          </button>
                        </div>
                      </div>
                      <MarkdownRenderer content={entry.markdown} />
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Li Fanwen Original Scanned Page Lightbox */}
      {activeLiPage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
          style={{ backgroundColor: 'rgba(8, 8, 12, 0.84)' }}
          onClick={() => setActiveLiPage(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs">
                <FileImage className="w-4 h-4" style={{ color: '#7dd3fc' }} />
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  李範文《簡明夏漢字典》（2012）
                </span>
                <span
                  className="font-mono px-2 py-0.5 rounded"
                  style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--accent)' }}
                >
                  {activeLiPage}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const prev = stepLiPage(activeLiPage, -1);
                    if (prev) setActiveLiPage(prev);
                  }}
                  className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>上一頁</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = stepLiPage(activeLiPage, 1);
                    if (next) setActiveLiPage(next);
                  }}
                  className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                >
                  <span>下一頁</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLiPage(null)}
                  className="ghost-btn p-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 flex items-center justify-center bg-[#f8f6f0]">
              {result?.liPagesAvailable ? (
                <img
                  src={getLiFanwenPageUrl(activeLiPage)}
                  alt={`李範文《簡明夏漢字典》${activeLiPage}`}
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
    </div>
  );
}
