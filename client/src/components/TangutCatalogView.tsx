import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  ExternalLink,
  Image,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { fetchTangutCatalogMetaApi, searchTangutCatalogApi } from '../api';
import { useI18n } from '../i18n';
import type { TangutCatalogEntry, TangutCatalogMeta } from '../types';

interface SourceTabSpec {
  id: string;
  zh: string;
  en: string;
  shortZh: string;
  shortEn: string;
  badgeColor: string;
}

const SOURCE_TABS: readonly SourceTabSpec[] = [
  { id: 'all', zh: '全部目錄體系', en: 'All Catalogs', shortZh: '全部', shortEn: 'All', badgeColor: 'var(--accent)' },
  { id: 'zhang2024', zh: '張恩輔 2024《總目録》', en: 'Zhang Enfu 2024', shortZh: '張恩輔 2024', shortEn: 'Zhang 2024', badgeColor: '#f472b6' },
  { id: 'gorbacheva1963', zh: '戈・克 1963《寫本與刊本》', en: 'Gorbacheva & Kyčanov 1963', shortZh: '1963 俄目', shortEn: '1963 Cat.', badgeColor: '#38bdf8' },
  { id: 'grinstead1971', zh: '葛林斯泰 1971《西夏大藏經》', en: 'Grinstead 1971 Tripiṭaka', shortZh: '1971 大藏經', shortEn: 'Grinstead 1971', badgeColor: '#fb7185' },
  { id: 'nishida1977', zh: '西田 1977《西夏譯佛典目錄》', en: 'Nishida 1977', shortZh: '西田 1977', shortEn: 'Nishida 1977', badgeColor: '#a78bfa' },
  { id: 'kychanov1999', zh: '克氏 1999 書目總表（含梵藏題）', en: 'Kyčanov 1999 Titles (Skt/Tib)', shortZh: '克氏 1999 總表', shortEn: 'Kyčanov 1999', badgeColor: '#34d399' },
  { id: 'kychanov1999_entries', zh: '克氏 1999 逐條細目＋附錄', en: 'Kyčanov 1999 Entries (1–768)', shortZh: '1999 細目', shortEn: '1999 Entries', badgeColor: '#10b981' },
  { id: 'jieti2015', zh: '2015《西夏文獻解題目錄》', en: 'Hui & Duan 2015', shortZh: '2015 解題', shortEn: '2015 Annot.', badgeColor: '#fbbf24' },
  { id: 'iom_pressmarks', zh: '俄藏 ТАНГ/Tang. 特藏號', en: 'IOM Tang. Pressmarks', shortZh: 'Tang. 特藏號', shortEn: 'Tang. No.', badgeColor: '#60a5fa' },
  { id: 'iom_inv', zh: '俄藏 Инв./Inv. 登記號', en: 'IOM Inv. Nos.', shortZh: 'Inv. 登記號', shortEn: 'Inv. No.', badgeColor: '#2dd4bf' },
  { id: 'tangut_titles', zh: '西夏文書題總索引', en: 'Tangut Titles Index', shortZh: '西夏書題', shortEn: 'Tangut Titles', badgeColor: '#f59e0b' },
  { id: 'eap140', zh: '大英 EAP140 數位寫本', en: 'BL EAP140 Digitized', shortZh: 'EAP140', shortEn: 'EAP140', badgeColor: '#c084fc' },
];

const SOURCE_BADGE_MAP = new Map(SOURCE_TABS.map((s) => [s.id, s]));

const QUICK_CHIPS = [
  { label: 'Tang. 79', q: 'Tang. 79' },
  { label: 'ТАНГ 381（金剛經）', q: 'ТАНГ 381' },
  { label: 'Inv. 6806', q: 'Inv. 6806' },
  { label: 'Nishida 194', q: 'Nishida 194' },
  { label: 'EAP140/1/1', q: 'EAP140/1/1' },
  { label: '文海寶韻', q: '文海宝韵' },
  { label: '妙法蓮華經', q: '妙法蓮華經' },
  { label: '𗢳𘎪𘙲𗥼𗱔𗖰𗚩', q: '𗢳𘎪𘙲𗥼𗱔𗖰𗚩' },
];

const BABELSTONE_LINKS = [
  { labelZh: '克氏 1999 目錄', labelEn: '1999 Catalog', url: 'https://www.babelstone.co.uk/Tangut/1999_Catalog.html' },
  { labelZh: '1999 梵題索引', labelEn: '1999 Sanskrit', url: 'https://www.babelstone.co.uk/Tangut/1999_Sanskrit_index.html' },
  { labelZh: '1999 藏題索引', labelEn: '1999 Tibetan', url: 'https://www.babelstone.co.uk/Tangut/1999_Tibetan_index.html' },
  { labelZh: '西夏文大藏經 1971', labelEn: 'Tangut Tripiṭaka', url: 'https://www.babelstone.co.uk/Tangut/Tangut_Tripitaka.html' },
  { labelZh: '俄藏 Tang. 特藏號', labelEn: 'IOM Pressmarks', url: 'https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html' },
  { labelZh: '俄藏 Inv. 登記號', labelEn: 'IOM Inv. Nos.', url: 'https://www.babelstone.co.uk/Tangut/IOM_Inv_Nos.html' },
  { labelZh: '西夏書題總索引', labelEn: 'Tangut Titles', url: 'https://www.babelstone.co.uk/Tangut/TangutTitles.html' },
  { labelZh: 'EAP140 數位寫本', labelEn: 'EAP140', url: 'https://www.babelstone.co.uk/Tangut/EAP140.html' },
];

export function TangutCatalogView() {
  const { t, isEn } = useI18n();
  const [meta, setMeta] = useState<TangutCatalogMeta | null>(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('all');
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
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  const hasActiveCatalogQuery = Boolean(
    debouncedQuery || selectedSource !== 'all' || selectedCollection !== 'all',
  );

  useEffect(() => {
    if (!hasActiveCatalogQuery) {
      setEntries([]);
      setFilteredEntries(0);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void searchTangutCatalogApi({
      q: debouncedQuery,
      source: selectedSource,
      collection: selectedSource === 'zhang2024' ? selectedCollection : 'all',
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
  }, [hasActiveCatalogQuery, debouncedQuery, selectedSource, selectedCollection, limit]);

  const sourceCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of meta?.sources || []) m.set(s.id, s.count);
    return m;
  }, [meta]);

  const zhangCollections = useMemo(
    () => (meta?.collections || []).filter((c) => !c.source || c.source === 'zhang2024'),
    [meta],
  );

  const handleCopyCall = async (entry: TangutCatalogEntry) => {
    const parts: string[] = [];
    if (entry.callNumber) parts.push(entry.callNumber);
    if (entry.tangutTitle) parts.push(entry.tangutTitle);
    if (entry.title) parts.push(entry.title);
    const metaParts: string[] = [entry.collection];
    if (entry.volumePage) metaParts.push(entry.volumePage);
    if (entry.crossRefs) metaParts.push(entry.crossRefs);
    if (entry.catalogSource === 'zhang2024' && entry.catalogPage) {
      metaParts.push(`張恩輔《存世西夏及黑水城文獻總目録》2024版 p. ${entry.catalogPage}`);
    }
    const text = `${parts.join(' ')}（${metaParts.join('；')}）`;
    await navigator.clipboard.writeText(text);
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Archive className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              {t('存世西夏文獻檢索', 'Extant Tangut Manuscripts Search')}
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'var(--status-verified-bg)', color: 'var(--status-verified-fg)' }}
            >
              {t(
                `${(meta?.totalEntries || 28045).toLocaleString()} 條 · 11 大目錄`,
                `${(meta?.totalEntries || 28045).toLocaleString()} · 11 catalogs`,
              )}
            </span>
          </div>
          <details className="text-[11.5px]">
            <summary
              className="cursor-pointer select-none inline-flex items-center gap-1 transition hover:opacity-90"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{t('ⓘ 收錄 11 大目錄體系與魏安（BabelStone）全量線上對照說明 ▾', 'ⓘ 11 Catalog Systems & Full BabelStone Concordance Sources ▾')}</span>
            </summary>
            <div
              className="mt-2 rounded-xl p-3 space-y-2 leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <p className="m-0">
                {t(
                  '統合收錄：《存世西夏及黑水城文獻總目録（2024 年版）》（編者：張恩輔 · 19,974 條）、戈爾巴切娃・克恰諾夫 1963《西夏文寫本與刊本》（405 條，含世俗著作 № 1–60 俄文原書詳錄）、葛林斯泰 1971《西夏文大藏經》（185 條）、西田龍雄 1977《西夏譯佛典目錄》（314 條，含原書日文詳注、藏梵對勘、TT 校記與 27 條語文學腳註）、克恰諾夫 1999《西夏文佛典目錄》書目總表（370 條，附 26 類俄英分類、梵藏題名、圖版頁碼與考證註）與逐條細目＋附錄（768 條俄文原目詳錄與題記＋30 條未定卷，含裝幀、尺寸、葉數與 IDP/EAP 連結）、惠宏・段玉泉 2015《西夏文獻解題目錄》（727 條無截斷全本解題），以及魏安（Andrew West / BabelStone）全量特藏號（Tang. 471 條）、登記號（Inv. 4,097 條）、西夏書題總索引（491 條）與大英圖書館 EAP140（213 條）。支援西里爾／拉丁字母、Tang.／Inv.／西田號／大正藏號／東北目錄 Toh.／西夏文原題互通檢索。',
                  'Unified cross-catalog index integrating Zhang Enfu 2024 (19,974), Gorbacheva & Kyčanov 1963 (405, incl. full Russian descriptions for secular works № 1–60), Grinstead 1971 Tangut Tripiṭaka (185), Nishida 1977 (314, incl. full Japanese monograph annotations, Tibetan/Sanskrit/Taishō collations, references & 27 philological footnotes), Kyčanov 1999 Titles (370, enriched with 26 sections, Sanskrit/Tibetan Tohoku indexes, plates & notes) & Physical Entries + Appendix (798, incl. all 768 Russian codicological entries/colophons & IDP/EAP links), Hui & Duan 2015 (727 full untruncated entries), and Andrew West’s full BabelStone IOM Pressmarks (471), Inv. Nos. (4,097), Tangut Titles (491) & BL EAP140 (213).',
                )}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={
                    meta?.academiaUrl ||
                    'https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md no-underline hover:underline transition"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    border: '1px solid var(--border-accent)',
                  }}
                >
                  <span>{t('張恩輔 2024 原書頁', 'Zhang Enfu 2024')}</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-80" />
                </a>
                {BABELSTONE_LINKS.map((lk) => (
                  <a
                    key={lk.url}
                    href={lk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md no-underline hover:underline transition"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <span>{isEn ? lk.labelEn : lk.labelZh}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                  </a>
                ))}
              </div>
            </div>
          </details>
        </div>
      </div>

      {/* Search Bar */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--bg-inset)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              '檢索特藏號（Tang. 79 / ТАНГ 381）、入藏號（Inv. 6806 / Инв.5522）、西田號（Nishida 194）、EAP140、TK／Dx／Or.12380、西夏原題或漢藏梵經名…',
              'Search Tang. 79, Inv. 6806, Nishida 194, EAP140, TK/Dx/Or.12380, Tangut title, or Chinese/Sanskrit/Tibetan title…',
            )}
            className="w-full bg-transparent text-[13.5px] outline-none script-safe"
            style={{ color: 'var(--text-primary)', fontFamily: "'TangutN4694', inherit" }}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="ghost-btn p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Examples */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: 'var(--text-muted)' }}>{t('檢索範例：', 'Examples:')}</span>
          {QUICK_CHIPS.map((c) => (
            <button
              key={c.q}
              type="button"
              onClick={() => setQuery(c.q)}
              className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90"
              style={{
                backgroundColor: 'rgba(255,255,255,0.035)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
                fontFamily: "'TangutN4694', inherit",
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top-Level Catalog Source Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SOURCE_TABS.map((tab) => {
          const active = selectedSource === tab.id;
          const cnt =
            tab.id === 'all'
              ? meta?.totalEntries || 0
              : sourceCounts.get(tab.id) || 0;
          if (tab.id !== 'all' && meta?.available && cnt === 0) return null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedSource(tab.id);
                setSelectedCollection('all');
                setLimit(50);
              }}
              className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
              style={
                active
                  ? {
                      backgroundColor: 'rgba(231, 201, 138, 0.16)',
                      color: 'var(--accent)',
                      border: '1px solid rgba(231, 201, 138, 0.35)',
                    }
                  : {
                      backgroundColor: 'rgba(255,255,255,0.03)',
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border-hairline)',
                    }
              }
            >
              <span>{isEn ? tab.en : tab.zh}</span>
              {cnt > 0 && <span className="ml-1 font-mono text-[10.5px] opacity-80">({cnt.toLocaleString()})</span>}
            </button>
          );
        })}
      </div>

      {/* Sub-collection pills shown cleanly only when Zhang Enfu 2024 is active */}
      {selectedSource === 'zhang2024' && zhangCollections.length > 0 && (
        <div
          className="rounded-xl p-2.5 flex flex-wrap items-center gap-1.5"
          style={{
            backgroundColor: 'rgba(255,255,255,0.02)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedCollection('all')}
            className="px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition"
            style={
              selectedCollection === 'all'
                ? { backgroundColor: 'rgba(255,255,255,0.12)', color: 'var(--text-primary)' }
                : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
            }
          >
            {t(`張恩輔 2024 全部 21 館藏 (${(meta?.zhangEntries || 19974).toLocaleString()})`, `All 21 Holdings (${(meta?.zhangEntries || 19974).toLocaleString()})`)}
          </button>
          {zhangCollections.map((col) => {
            const active = selectedCollection === col.name;
            const shortName = col.name
              .replace(/總目録$/, '')
              .replace(/^Tibetan Texts from Khara-khoto in The Stein Collection of the British Library\s*/, '');
            return (
              <button
                key={col.name}
                type="button"
                onClick={() => setSelectedCollection(col.name)}
                className="px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition"
                style={
                  active
                    ? { backgroundColor: 'rgba(255,255,255,0.12)', color: 'var(--text-primary)' }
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

      {/* Results List — clean empty state until a query or catalog tab is chosen */}
      {!hasActiveCatalogQuery ? null : loading && entries.length === 0 ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t('檢索存世西夏文獻目錄…', 'Searching extant Tangut manuscript catalogs…')}</span>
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
          {t('尚未偵測到文獻目錄 SQLite 檢索庫（tangut_catalog_2024.sqlite）。', 'Tangut catalog SQLite database not found.')}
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
          {t(`找不到符合「${query}」的文獻目錄條目。`, `No matching catalog entries for "${query}".`)}
        </div>
      ) : (
        <>
          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            {t(
              `顯示 ${entries.length} / ${filteredEntries.toLocaleString()} 條跨目錄紀錄（點擊右側按鈕可複製帶出處引著，含 IDP／EAP／BabelStone 直連）`,
              `Showing ${entries.length} / ${filteredEntries.toLocaleString()} cross-catalog entries`,
            )}
          </div>

          <div className="space-y-2">
            {entries.map((e) => {
              const srcSpec = SOURCE_BADGE_MAP.get(e.catalogSource || 'zhang2024');
              return (
                <div
                  key={e.id}
                  className="rounded-xl px-4 py-3 flex flex-wrap items-start justify-between gap-3"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.024)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Row 1: Source badge + Call number + Tangut title + Display title */}
                    <div className="flex flex-wrap items-center gap-2">
                      {srcSpec && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0"
                          style={{
                            backgroundColor: 'rgba(255,255,255,0.06)',
                            color: srcSpec.badgeColor,
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          {isEn ? srcSpec.shortEn : srcSpec.shortZh}
                        </span>
                      )}
                      {e.callNumber && (
                        <span
                          className="px-2 py-0.5 rounded font-mono text-[12px] font-semibold shrink-0"
                          style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                        >
                          {e.callNumber}
                        </span>
                      )}
                      {e.tangutTitle && (
                        <span
                          className="text-[17px] leading-tight"
                          style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
                        >
                          {e.tangutTitle}
                        </span>
                      )}
                      <span className="text-[13.5px] font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
                        {e.title}
                      </span>
                    </div>

                    {/* Row 2: Cross-catalog concordance refs (Tang. / 1963 / 1999 / Nishida / Taishō / Holdings) */}
                    {e.crossRefs && (
                      <div
                        className="text-[11.5px] px-2.5 py-1 rounded-lg leading-snug"
                        style={{
                          backgroundColor: 'rgba(231, 201, 138, 0.06)',
                          border: '1px solid rgba(231, 201, 138, 0.16)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <span className="font-medium mr-1.5" style={{ color: 'var(--accent)' }}>
                          {t('跨目錄對照：', 'Cross-refs:')}
                        </span>
                        <span className="font-mono text-[11px]">{e.crossRefs}</span>
                      </div>
                    )}

                    {/* Row 3: Description / Bibliography (for 2015 Annotated Catalog / 1999 / 1963 / Nishida) */}
                    {e.description && (
                      <p className="text-[11.5px] m-0 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {e.description}
                      </p>
                    )}

                    {/* Row 4: Collection, section, volume page & outbound links */}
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
                          <span className="font-mono">{e.catalogSource === 'zhang2024' ? t(`原冊頁碼 ${e.volumePage}`, `Vol. p. ${e.volumePage}`) : e.volumePage}</span>
                        </>
                      )}
                      {e.catalogSource === 'zhang2024' && e.catalogPage > 0 && (
                        <>
                          <span className="opacity-40">·</span>
                          <span className="font-mono">
                            {t(`張恩輔 2024 p.${e.catalogPage}`, `Zhang 2024 p.${e.catalogPage}`)}
                          </span>
                        </>
                      )}
                      {e.idpUrl && (
                        <a
                          href={e.idpUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded no-underline hover:underline"
                          style={{ backgroundColor: 'rgba(56, 189, 248, 0.12)', color: '#7dd3fc' }}
                        >
                          <Image className="w-3 h-3" />
                          <span>IDP</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                      {e.eapUrl && (
                        <a
                          href={e.eapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded no-underline hover:underline"
                          style={{ backgroundColor: 'rgba(192, 132, 252, 0.14)', color: '#d8b4fe' }}
                        >
                          <Image className="w-3 h-3" />
                          <span>EAP140</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                      {e.externalUrl && (
                        <a
                          href={e.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded no-underline hover:underline"
                          style={{ backgroundColor: 'rgba(231, 201, 138, 0.1)', color: 'var(--accent)' }}
                        >
                          <span>BabelStone</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyCall(e)}
                    className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer shrink-0"
                    title={t('複製編號、題名與出處引著', 'Copy shelfmark, title & citation')}
                  >
                    {copiedId === e.id ? (
                      <Check className="w-3 h-3" style={{ color: 'var(--emerald)' }} />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === e.id ? t('已複製', 'Copied') : t('複製引著', 'Copy')}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {entries.length < filteredEntries && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setLimit((prev) => prev + 50)}
                className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
              >
                {t(
                  `載入更多目錄（尚餘 ${(filteredEntries - entries.length).toLocaleString()} 條）`,
                  `Load more (${(filteredEntries - entries.length).toLocaleString()} remaining)`,
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
