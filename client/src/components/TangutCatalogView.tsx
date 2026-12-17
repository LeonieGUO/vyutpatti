import { useEffect, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { fetchTangutCatalogMetaApi, searchTangutCatalogApi } from '../api';
import { useI18n } from '../i18n';
import type { TangutCatalogEntry, TangutCatalogMeta } from '../types';

export function TangutCatalogView() {
  const { t } = useI18n();
  const [meta, setMeta] = useState<TangutCatalogMeta | null>(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('all');
  const [limit, setLimit] = useState(50);

  const [entries, setEntries] = useState<TangutCatalogEntry[]>([]);
  const [filteredEntries, setFilteredEntries] = useState(0);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    void fetchTangutCatalogMetaApi()
      .then(setMeta)
      .catch(() => null);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void searchTangutCatalogApi({
      q: debouncedQuery,
      collection: selectedCollection,
      limit,
    })
      .then((res) => {
        if (cancelled) return;
        setEntries(res.entries);
        setFilteredEntries(res.filteredEntries);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, selectedCollection, limit]);

  const handleCopyCall = async (entry: TangutCatalogEntry) => {
    const text = entry.callNumber
      ? `${entry.callNumber} ${entry.title}（${entry.collection}${entry.volumePage ? `, p. ${entry.volumePage}` : ''}；《存世西夏及黑水城文獻總目録》2024版 p. ${entry.catalogPage}）`
      : `${entry.title}（${entry.collection}；《總目録》2024版 p. ${entry.catalogPage}）`;
    await navigator.clipboard.writeText(text);
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Archive className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              {t('存世西夏及黑水城文獻總目録（2024 年版）', 'General Catalog of Extant Tangut & Khara-Khoto Manuscripts (2024)')}
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              {t(
                `${(meta?.totalEntries || 19974).toLocaleString()} 條目 · ${meta?.totalPages || 815} 頁`,
                `${(meta?.totalEntries || 19974).toLocaleString()} entries · ${meta?.totalPages || 815} pp.`,
              )}
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              `編者：${meta?.editor || '張恩輔 (Zhang Enfu)'} · 國際黑水城項目（International Khara-Khoto Project）。支援西里爾／拉丁字母自動互換檢索（如 TK106、Inv.5522、Dx11504、Or.12380 或經名）。`,
              `Editor: ${meta?.editor || 'Zhang Enfu (張恩輔)'} · International Khara-Khoto Project. Supports automatic Cyrillic↔Latin shelfmark normalization (e.g., TK106, Inv.5522, Dx11504, Or.12380, or text titles).`,
            )}
          </p>
        </div>

        <a
          href={
            meta?.academiaUrl ||
            'https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium no-underline shrink-0"
          style={{ color: 'var(--accent)' }}
        >
          <span>{t('Academia.edu 原書頁面', 'Academia.edu Edition')}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Search Bar */}
      <div
        className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.035)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="檢索藏品編號（如 TK106、Inv.No.5522、Or.12380、Dx11504、M1·1995）、經名（如 妙法蓮華經、華嚴經、陀羅尼）或典藏機構…"
          className="w-full bg-transparent text-[13.5px] outline-none script-safe"
          style={{ color: 'var(--text-primary)' }}
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} className="ghost-btn p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 21 Major Collection Filter Pills */}
      {meta && meta.collections.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCollection('all')}
            className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
            style={
              selectedCollection === 'all'
                ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
            }
          >
            全部 21 種書目 ({meta.totalEntries.toLocaleString()})
          </button>
          {meta.collections.map((col) => {
            const active = selectedCollection === col.name;
            const shortName = col.name
              .replace(/總目録$/, '')
              .replace(/^Tibetan Texts from Khara-khoto in The Stein Collection of the British Library\s*/, '');
            return (
              <button
                key={col.name}
                type="button"
                onClick={() => setSelectedCollection(col.name)}
                className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                style={
                  active
                    ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                    : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                }
                title={`${col.name}（始於第 ${col.startPage} 頁）`}
              >
                {shortName} ({col.count.toLocaleString()})
              </button>
            );
          })}
        </div>
      )}

      {/* Results List */}
      {loading && entries.length === 0 ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>檢索《存世西夏及黑水城文獻總目録》…</span>
        </div>
      ) : !meta?.available && entries.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center text-xs"
          style={{
            backgroundColor: 'rgba(255,255,255,0.02)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          尚未偵測到《總目録》SQLite 檢索庫（tangut_catalog_2024.sqlite）。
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
          找不到符合「{query}」的文獻目錄條目。
        </div>
      ) : (
        <>
          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            顯示 {entries.length} / {filteredEntries.toLocaleString()} 條文獻目錄紀錄（點擊右側按鈕可一鍵複製帶出處頁碼的引文）
          </div>

          <div className="space-y-2">
            {entries.map((e) => (
              <div
                key={e.id}
                className="rounded-xl px-4 py-3 flex flex-wrap items-start justify-between gap-3"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.024)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {e.callNumber && (
                      <span
                        className="px-2 py-0.5 rounded font-mono text-[12px] font-semibold shrink-0"
                        style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                      >
                        {e.callNumber}
                      </span>
                    )}
                    <span className="text-[13.5px] font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
                      {e.title}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>{e.collection}</span>
                    {e.section && (
                      <>
                        <span className="opacity-40">·</span>
                        <span>{e.section}</span>
                      </>
                    )}
                    {e.volumePage && (
                      <>
                        <span className="opacity-40">·</span>
                        <span className="font-mono">原冊頁碼 {e.volumePage}</span>
                      </>
                    )}
                    <span className="opacity-40">·</span>
                    <span className="font-mono">總目録 p.{e.catalogPage} (PDF p.{e.pdfPage})</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyCall(e)}
                  className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer shrink-0"
                  title="複製編號、題名與出處頁碼"
                >
                  {copiedId === e.id ? (
                    <Check className="w-3 h-3" style={{ color: 'var(--emerald)' }} />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === e.id ? '已複製' : '複製引著'}</span>
                </button>
              </div>
            ))}
          </div>

          {entries.length < filteredEntries && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setLimit((prev) => prev + 50)}
                className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
              >
                載入更多目錄（尚餘 {(filteredEntries - entries.length).toLocaleString()} 條）
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
