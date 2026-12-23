import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileImage,
  Loader2,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import {
  batchGlossTangutDictDraftsApi,
  fetchTangutDictMetaApi,
  getLiFanwenPageUrl,
  searchTangutDictEntriesApi,
  searchTangutDictExamplesApi,
  updateGlossCorpusEntryApi,
} from '../api';
import type { TangutDictEntry, TangutDictExample, TangutDictMeta } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface TangutDictionaryPanelProps {
  query: string;
  onSetQuery: (q: string) => void;
  onSendToGloss: (tangutText: string) => void;
  onOpenDraftsTab: () => void;
}

function stepLiPage(pageId: string, delta: number, maxPage = 729): string | null {
  const m = pageId.toUpperCase().match(/^JXH(\d+)$/);
  if (!m) return null;
  const num = Number(m[1]) + delta;
  if (num < 0 || num > maxPage) return null;
  return `JXH${String(num).padStart(3, '0')}`;
}

export function TangutDictionaryPanel({
  query,
  onSetQuery,
  onSendToGloss,
  onOpenDraftsTab,
}: TangutDictionaryPanelProps) {
  const [mode, setMode] = useState<'examples' | 'entries'>('examples');
  const [dictSource, setDictSource] = useState<'all' | 'han' | 'li'>('all');
  const [meta, setMeta] = useState<TangutDictMeta | null>(null);
  const [selectedBook, setSelectedBook] = useState('all');
  const [entryType, setEntryType] = useState<'all' | 'head' | 'word'>('all');
  const [limit, setLimit] = useState(30);

  const [examples, setExamples] = useState<TangutDictExample[]>([]);
  const [filteredExamples, setFilteredExamples] = useState(0);
  const [entries, setEntries] = useState<TangutDictEntry[]>([]);
  const [filteredEntries, setFilteredEntries] = useState(0);
  const [directLiPages, setDirectLiPages] = useState<Array<{ key: string; pageId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeLiPage, setActiveLiPage] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchStatus, setBatchStatus] = useState('');
  const [batchError, setBatchError] = useState('');
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);

  useEffect(() => {
    void fetchTangutDictMetaApi()
      .then(setMeta)
      .catch(() => null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    if (mode === 'examples') {
      void searchTangutDictExamplesApi({ q: query, book: selectedBook, dictSource, limit })
        .then((res) => {
          if (cancelled) return;
          setExamples(res.examples);
          setFilteredExamples(res.filteredExamples);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      void searchTangutDictEntriesApi({ q: query, type: entryType, limit })
        .then((res) => {
          if (cancelled) return;
          setEntries(res.entries);
          setFilteredEntries(res.filteredEntries);
          setDirectLiPages(res.directLiPages);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [mode, query, selectedBook, dictSource, entryType, limit]);

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleVerifyInline = async (ex: TangutDictExample) => {
    if (!ex.glossedKey || verifyingKey) return;
    setVerifyingKey(ex.glossedKey);
    try {
      await updateGlossCorpusEntryApi(ex.glossedKey, { status: 'verified' });
      setExamples((prev) =>
        prev.map((item) =>
          item.id === ex.id ? { ...item, glossedStatus: 'verified' } : item,
        ),
      );
    } finally {
      setVerifyingKey(null);
    }
  };

  const handleBatchGlossToDrafts = async (count: number) => {
    if (batchRunning) return;
    setBatchRunning(true);
    setBatchError('');
    setBatchStatus(`正在呼叫本地 MLX 模型預標註 ${count} 條例句（0 Token，約需 ${Math.ceil(count * 4 / 60)} 分鐘）…`);
    try {
      const res = await batchGlossTangutDictDraftsApi({
        book: selectedBook,
        q: query,
        limit: count,
      });
      setBatchStatus(`✓ 已將 ${res.addedCount} 條對齊例句寫入「未校對 Draft」分頁（0 Token）`);
    } catch (err) {
      setBatchStatus('');
      setBatchError(err instanceof Error ? err.message : '批次預標註失敗。');
    } finally {
      setBatchRunning(false);
    }
  };

  if (meta && !meta.available) {
    return (
      <div
        className="rounded-xl p-10 text-center space-y-2 text-xs"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid var(--border-hairline)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="font-medium text-sm" style={{ color: 'var(--text-primary)' }}>
          尚未在本機偵測到西夏詞典索引庫（tangut_dict_text.sqlite）
        </div>
        <p className="m-0">
          詞典屬個人私有語文資源，不會隨公開倉庫分發。請執行本機匯入腳本建置後重新整理即可使用。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Mode Switcher + Summary Strip */}
      <div
        className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11.5px]"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.024)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="apple-segmented inline-flex items-center text-[11.5px]">
            <button
              type="button"
              data-active={mode === 'examples'}
              onClick={() => {
                setMode('examples');
                setLimit(30);
              }}
              className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>
                雙詞典原典例句 ({((meta?.hanExamples || 0) + (meta?.liOcrExamples || 0)).toLocaleString()})
              </span>
            </button>
            <button
              type="button"
              data-active={mode === 'entries'}
              onClick={() => {
                setMode('entries');
                setLimit(24);
              }}
              className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                字頭複詞 ({((meta?.hanHeads || 0) + (meta?.hanWords || 0)).toLocaleString()}) ＋ 李範文原頁
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'examples' && (
            <button
              type="button"
              disabled={batchRunning}
              onClick={() => void handleBatchGlossToDrafts(15)}
              className="soft-cta inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-medium cursor-pointer disabled:opacity-50"
              title="使用本機 tangut-glosser v2 MLX 模型（0 Token）將目前篩選之 15 條詞典例句自動轉為萊比錫對齊語料，嚴格放入「未校對 Draft」分頁待您審核"
            >
              {batchRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {batchRunning ? 'MLX 批次預標註中…' : '本地 MLX 預標註 15 句入草稿 (0 Token)'}
              </span>
            </button>
          )}
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            與人工審定的語料物理隔離；預標註結果強制寫入「未校對 Draft」
          </span>
        </div>
      </div>

      {(batchStatus || batchError) && (
        <div
          className="rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
          style={{
            backgroundColor: batchError ? 'rgba(239, 68, 68, 0.1)' : 'rgba(52, 211, 153, 0.1)',
            border: `1px solid ${batchError ? 'rgba(239, 68, 68, 0.3)' : 'rgba(52, 211, 153, 0.25)'}`,
            color: batchError ? '#fca5a5' : '#6ee7b7',
          }}
        >
          <span>{batchError || batchStatus}</span>
          {!batchError && !batchRunning && (
            <button
              type="button"
              onClick={onOpenDraftsTab}
              className="underline font-medium cursor-pointer"
            >
              前往「未校對 Draft」校對審定 →
            </button>
          )}
        </div>
      )}

      {/* Mode 1: Han Xiaomang + Li Fanwen (FlagRain OCR) Primary-Source Example Sentences */}
      {mode === 'examples' ? (
        <div className="space-y-3.5">
          {/* Dictionary source selector (All / Han Xiaomang / Li Fanwen FlagRain OCR) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'all' as const,
                    label: `全部詞典 (${((meta?.hanExamples || 0) + (meta?.liOcrExamples || 0)).toLocaleString()})`,
                  },
                  {
                    id: 'han' as const,
                    label: `韓小忙《西夏文詞典》(${(meta?.hanExamples || 0).toLocaleString()})`,
                  },
                  {
                    id: 'li' as const,
                    label: `李範文《簡明夏漢字典》FlagRain OCR (${(meta?.liOcrExamples || 0).toLocaleString()})`,
                  },
                ]
              ).map((src) => {
                const active = dictSource === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      setDictSource(src.id);
                      setSelectedBook('all');
                      setLimit(30);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                    style={
                      active
                        ? {
                            backgroundColor:
                              src.id === 'li'
                                ? 'rgba(56, 189, 248, 0.16)'
                                : 'rgba(231, 201, 138, 0.16)',
                            color: src.id === 'li' ? '#7dd3fc' : 'var(--accent)',
                          }
                        : {
                            backgroundColor: 'rgba(255, 255, 255, 0.03)',
                            color: 'var(--text-muted)',
                          }
                    }
                  >
                    {src.label}
                  </button>
                );
              })}
            </div>
            {meta?.liOcrModel && (
              <span className="text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                FlagRain {meta.liOcrModel}
              </span>
            )}
          </div>

          {meta && meta.books.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBook('all')}
                className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                style={
                  selectedBook === 'all'
                    ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                    : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                }
              >
                全部典籍 ({meta.hanExamples.toLocaleString()})
              </button>
              {meta.books.slice(0, 22).map((b) => {
                const active = selectedBook === b.name;
                return (
                  <button
                    key={b.name}
                    type="button"
                    onClick={() => setSelectedBook(b.name)}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                    style={
                      active
                        ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                        : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                    }
                  >
                    {b.name} ({b.count.toLocaleString()})
                  </button>
                );
              })}
            </div>
          )}

          {loading && examples.length === 0 ? (
            <div className="py-14 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>檢索韓小忙《西夏文詞典》原典例句…</span>
            </div>
          ) : examples.length === 0 ? (
            <div
              className="rounded-xl p-10 text-center text-xs"
              style={{
                backgroundColor: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              找不到符合「{query}」的詞典例句。
            </div>
          ) : (
            <>
              <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                顯示 {examples.length} / {filteredExamples.toLocaleString()} 條去重西夏文原典例句
              </div>
              <div className="space-y-3">
                {examples.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl p-4 space-y-2"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.025)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded font-medium"
                          style={
                            ex.dictSource === 'li'
                              ? { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
                              : { backgroundColor: 'rgba(231, 201, 138, 0.12)', color: 'var(--accent)' }
                          }
                        >
                          {ex.dictSource === 'li' ? '李範文 · ' : ''}
                          {ex.citation || ex.citationBook || (ex.dictSource === 'li' ? '簡明夏漢字典' : '韓小忙《西夏文詞典》')}
                        </span>
                        {ex.pageId && (
                          <button
                            type="button"
                            onClick={() => setActiveLiPage(ex.pageId!)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10.5px] cursor-pointer transition hover:opacity-90"
                            style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
                            title={`查看李範文《簡明夏漢字典》原書掃描頁 ${ex.pageId}`}
                          >
                            <FileImage className="w-3 h-3" />
                            <span>李範文原頁 {ex.pageId}</span>
                          </button>
                        )}
                        {ex.headwords.slice(0, 6).map((hw) => (
                          <button
                            key={hw}
                            type="button"
                            onClick={() => {
                              onSetQuery(hw);
                              setMode('entries');
                            }}
                            className="px-1.5 py-0.5 rounded text-[13px] cursor-pointer hover:opacity-80 script-safe"
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.05)',
                              color: 'var(--text-primary)',
                              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                            }}
                            title={`查看字頭／詞條「${hw}」與李範文原書頁`}
                          >
                            {hw}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {ex.glossedStatus && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium"
                            style={
                              ex.glossedStatus === 'verified'
                                ? { backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }
                                : ex.glossedStatus === 'imported'
                                  ? { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
                                  : { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }
                            }
                          >
                            {ex.glossedStatus === 'verified'
                              ? '已審定 Verified'
                              : ex.glossedStatus === 'imported'
                                ? '文獻摘錄'
                                : '已對齊・未校對 Draft'}
                          </span>
                        )}
                        {ex.glossedKey && ex.glossedStatus === 'draft' && (
                          <button
                            type="button"
                            disabled={verifyingKey === ex.glossedKey}
                            onClick={() => void handleVerifyInline(ex)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer disabled:opacity-40"
                            style={{ color: '#6ee7b7' }}
                            title="確認此萊比錫預標註正確，升級為人工審定"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>標記已審定</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopy(`ex-${ex.id}`, ex.exTangut)}
                          className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                          title="複製西夏文原句"
                        >
                          {copiedId === `ex-${ex.id}` ? (
                            <Check className="w-3 h-3" style={{ color: 'var(--emerald)' }} />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === `ex-${ex.id}` ? '已複製' : '複製'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToGloss(ex.exTangut)}
                          className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer"
                          style={{ color: 'var(--accent)' }}
                          title="帶入西夏語自動萊比錫標註工作台微調或重新生成"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{ex.glossedMarkdown ? '重標 Gloss' : '送入自動 Gloss'}</span>
                        </button>
                      </div>
                    </div>

                    {ex.glossedMarkdown ? (
                      <MarkdownRenderer content={ex.glossedMarkdown} />
                    ) : (
                      <>
                        <div
                          className="text-[20px] leading-snug script-safe"
                          style={{
                            fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                            color: 'var(--text-primary)',
                          }}
                        >
                          {ex.exTangut}
                        </div>

                        <div className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {ex.exChinese}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              {examples.length < filteredExamples && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setLimit((prev) => prev + 30)}
                    className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
                  >
                    載入更多例句（尚餘 {(filteredExamples - examples.length).toLocaleString()} 條）
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* Mode 2: Han Xiaomang Headwords/Compounds + Li Fanwen Original Scan Viewer */
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `全部詞條 (${((meta?.hanHeads || 0) + (meta?.hanWords || 0)).toLocaleString()})` },
                  { id: 'head', label: `單字字頭 (${(meta?.hanHeads || 0).toLocaleString()})` },
                  { id: 'word', label: `複詞詞條 (${(meta?.hanWords || 0).toLocaleString()})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEntryType(t.id)}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                  style={
                    entryType === t.id
                      ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                      : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                  }
                >
                  {t.label}
                </button>
              ))}
            </div>

            {directLiPages.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <span style={{ color: 'var(--text-muted)' }}>李範文《簡明夏漢字典》命中：</span>
                {directLiPages.map((p) => (
                  <button
                    key={`${p.key}-${p.pageId}`}
                    type="button"
                    onClick={() => setActiveLiPage(p.pageId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono cursor-pointer"
                    style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
                  >
                    <FileImage className="w-3 h-3" />
                    <span>{p.pageId}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading && entries.length === 0 ? (
            <div className="py-14 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>查詢韓小忙與李範文西夏詞典…</span>
            </div>
          ) : entries.length === 0 ? (
            <div
              className="rounded-xl p-10 text-center text-xs"
              style={{
                backgroundColor: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              找不到符合「{query}」的詞典字頭或複詞（支援西夏字、擬音、四角號碼、K/L/S 編號與中文釋義）。
            </div>
          ) : (
            <>
              <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                顯示 {entries.length} / {filteredEntries.toLocaleString()} 筆詞典條目（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》頁碼連動）
              </div>
              <div className="space-y-3">
                {entries.map((e) => (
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
                          className="text-2xl leading-none script-safe"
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
                        {(e.gongReading || e.reading) && (
                          <span className="font-mono text-[12px]" style={{ color: 'var(--accent)' }}>
                            {e.gongReading || e.reading}
                          </span>
                        )}
                        {e.rhyme && (
                          <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            韻 {e.rhyme}
                          </span>
                        )}
                        {e.klsCode && (
                          <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            K/L/S: {e.klsCode}
                          </span>
                        )}
                        {e.fourCorner && (
                          <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            四角 {e.fourCorner}
                          </span>
                        )}
                        {e.chineseTrans && (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            對音「{e.chineseTrans}」
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {e.liPages.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setActiveLiPage(pid)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
                            style={{
                              backgroundColor: 'rgba(56, 189, 248, 0.12)',
                              color: '#7dd3fc',
                            }}
                            title={
                              meta?.liPagesAvailable
                                ? `查看李範文《簡明夏漢字典》原書掃描頁 ${pid}`
                                : `李範文《簡明夏漢字典》頁碼 ${pid}（原圖僅存本機 Mac）`
                            }
                          >
                            <FileImage className="w-3 h-3" />
                            <span>李範文 {pid}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {e.glossSummary && (
                      <div className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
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

                    {e.examples.length > 0 && (
                      <div
                        className="pt-2 border-t space-y-1.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {e.examples.slice(0, 5).map((ex, idx) => (
                          <div
                            key={`${e.id}-ex-${idx}`}
                            className="rounded-lg px-3 py-2 flex flex-wrap items-start justify-between gap-2"
                            style={{ backgroundColor: 'rgba(0, 0, 0, 0.22)' }}
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div
                                className="text-[16px] script-safe leading-snug"
                                style={{
                                  fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                                  color: 'var(--text-primary)',
                                }}
                              >
                                {ex.et}
                              </div>
                              <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                                {ex.ez}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSendToGloss(ex.et)}
                              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[10.5px] cursor-pointer shrink-0"
                              style={{ color: 'var(--accent)' }}
                              title="送入西夏語自動萊比錫標註"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Gloss</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {entries.length < filteredEntries && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setLimit((prev) => prev + 24)}
                    className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
                  >
                    載入更多詞條（尚餘 {(filteredEntries - entries.length).toLocaleString()} 筆）
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Li Fanwen Original Scanned Page Lightbox Modal */}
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
                <span className="font-mono px-2 py-0.5 rounded" style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--accent)' }}>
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
              {meta?.liPagesAvailable ? (
                <img
                  src={getLiFanwenPageUrl(activeLiPage)}
                  alt={`李範文《簡明夏漢字典》${activeLiPage}`}
                  className="max-w-full h-auto rounded shadow"
                />
              ) : (
                <div className="py-16 text-center text-xs text-zinc-700 space-y-2">
                  <div className="font-semibold">此為雲端模式，李範文 730 頁原圖庫（136 MB）目前僅存於您的本機 Mac</div>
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
