import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { CopyCitationButton } from '../components/CopyCitationButton';
import { PROJECT_STATS, webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { readGzJson } from '../utils/mkpoliData';

interface CatalogBaseJson {
  collections: string[];
  sections: string[];
  entries: Array<[number, number, string, string, string, number]>;
}

interface CatalogExtraJson {
  rows: Array<Array<string | number>>;
}

interface UnifiedCatalogEntry {
  sourceKey: string;
  sourceLabel: string;
  zhangColIdx?: number;
  callNumber: string;
  title: string;
  tangutTitle?: string;
  section: string;
  volumePage: string;
  pageNum: string;
  note?: string;
  url?: string;
  searchNorm: string;
}

const CYR_TO_LAT: Record<string, string> = {
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X',
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', х: 'x',
};

function normCatalog(raw: string): string {
  const s = raw
    .replace(/(?:Инв|Inv)\.?\s*(?:No\.?|№)?\s*/gi, 'Inv.No.')
    .replace(/(?:ТАНГ|Танг|Tang)\.?\s*(?=\d)/gi, 'Tang.')
    .replace(/ТК/gi, 'TK');
  let out = '';
  for (const ch of s) out += CYR_TO_LAT[ch] || ch;
  return out.replace(/\s+/g, ' ').trim().toLowerCase();
}

const EXTRA_SOURCE_LABELS: Record<string, string> = {
  gk1963: '戈—克 1963',
  grinstead1971: '葛林斯泰 1971',
  nishida1977: '西田 1977',
  kychanov1999: '克恰諾夫 1999',
  jieti2015: '惠—段 2015',
  iom_pressmarks: 'BabelStone IOM',
  iom_inv: 'IOM Inv.Nos',
  eap140: 'BL EAP140',
  titles: 'Tangut Titles',
};

interface CatalogCache {
  entries: UnifiedCatalogEntry[];
  sources: Array<{ key: string; label: string; count: number }>;
  zhangHoldings: Array<{ idx: number; label: string; full: string; count: number }>;
}

let cachedCatalog: CatalogCache | null = null;

async function loadAllCatalogs(): Promise<CatalogCache> {
  if (cachedCatalog) return cachedCatalog;
  const [base, extra] = await Promise.all([
    fetch(webdataUrl('tangut_catalog_2024.json')).then((r) => r.json() as Promise<CatalogBaseJson>),
    readGzJson<CatalogExtraJson>(webdataUrl('tangut_catalog_extra.json.gz')),
  ]);
  const out: UnifiedCatalogEntry[] = [];
  const counts = new Map<string, { label: string; count: number }>();
  const zhangCounts = Array.from({ length: base.collections.length }, () => 0);

  for (const row of base.entries) {
    const colIdx = row[0];
    zhangCounts[colIdx] = (zhangCounts[colIdx] || 0) + 1;
    const colName = base.collections[colIdx] || '張恩輔 2024';
    const secName = base.sections[row[1]] || '';
    const callNumber = String(row[2] || '');
    const title = String(row[3] || '');
    const volumePage = String(row[4] || '');
    const pageNum = row[5] ? String(row[5]) : '';
    out.push({
      sourceKey: 'zhang2024',
      sourceLabel: `張恩輔 2024 · ${colName}`,
      zhangColIdx: colIdx,
      callNumber,
      title,
      section: secName,
      volumePage,
      pageNum,
      searchNorm: normCatalog(`${callNumber} ${title} ${colName} ${volumePage}`),
    });
  }
  counts.set('zhang2024', { label: '張恩輔 2024', count: base.entries.length });

  for (const row of extra.rows || []) {
    const sk = String(row[0] || 'extra');
    const label = EXTRA_SOURCE_LABELS[sk] || sk;
    const section = String(row[2] || '');
    const callNumber = String(row[3] || '');
    const title = String(row[4] || '');
    const tangutTitle = String(row[5] || '');
    const volumePage = String(row[6] || '');
    const pageNum = row[7] ? String(row[7]) : '';
    const note = [String(row[8] || ''), String(row[9] || '')].filter(Boolean).join(' · ');
    const url = String(row[10] || '');
    out.push({
      sourceKey: sk,
      sourceLabel: label,
      callNumber,
      title,
      tangutTitle: tangutTitle || undefined,
      section,
      volumePage,
      pageNum,
      note: note || undefined,
      url: url.startsWith('http') ? url : undefined,
      searchNorm: normCatalog(`${callNumber} ${title} ${tangutTitle} ${label} ${note}`),
    });
    const cur = counts.get(sk) || { label, count: 0 };
    cur.count += 1;
    counts.set(sk, cur);
  }

  const zhangHoldings = base.collections.map((full, idx) => ({
    idx,
    full,
    label: full
      .replace(/總目録$/, '')
      .replace(/^Tibetan Texts from Khara-khoto in The Stein Collection of the British Library\s*/, ''),
    count: zhangCounts[idx] || 0,
  }));

  cachedCatalog = {
    entries: out,
    sources: Array.from(counts.entries()).map(([key, v]) => ({ key, ...v })),
    zhangHoldings,
  };
  return cachedCatalog;
}

export function StaticCatalogPanel() {
  const { t } = useI18n();
  const [data, setData] = useState<CatalogCache | null>(cachedCatalog);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [zhangCol, setZhangCol] = useState<number>(-1);
  const [query, setQuery] = useState('TK106');

  useEffect(() => {
    if (cachedCatalog) return;
    let alive = true;
    void loadAllCatalogs()
      .then((res) => {
        if (alive) setData(res);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const matches = useMemo(() => {
    if (!data) return [];
    const nq = normCatalog(query);
    const out: UnifiedCatalogEntry[] = [];
    for (const item of data.entries) {
      if (sourceFilter !== 'all' && item.sourceKey !== sourceFilter) continue;
      if (sourceFilter === 'zhang2024' && zhangCol >= 0 && item.zhangColIdx !== zhangCol) continue;
      if (nq && !item.searchNorm.includes(nq)) continue;
      out.push(item);
      if (out.length >= 60) break;
    }
    return out;
  }, [data, query, sourceFilter, zhangCol]);

  if (!data) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入 11 大存世西夏文獻總目録（28,045 條）中…', 'Loading 11 extant Tangut catalogs (28,045 entries)…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('存世西夏文獻目錄檢索（11 大編目 · 21 子館藏）', 'Extant Tangut Manuscript Search (11 Catalogs · 21 Holdings)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              `統合 ${data.entries.length.toLocaleString()} 條中外館藏編目（點選「張恩輔 2024」可展開 21 子館藏細篩；支援西里爾↔拉丁同形字互通）`,
              `${data.entries.length.toLocaleString()} unified shelfmarks across 11 catalogs (select Zhang 2024 for 21 holdings; Cyrillic↔Latin normalized)`,
            )}
          </p>
        </div>
        <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          {matches.length} {t('筆顯示', 'shown')}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSourceFilter('all');
            setZhangCol(-1);
          }}
          className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer"
          style={{
            backgroundColor: sourceFilter === 'all' ? 'var(--accent-soft)' : 'var(--bg-card)',
            borderColor: sourceFilter === 'all' ? 'var(--border-accent)' : 'var(--border-hairline)',
            color: sourceFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          {t(`全部 (${data.entries.length.toLocaleString()})`, `All (${data.entries.length.toLocaleString()})`)}
        </button>
        {data.sources.map((s) => (
          <button
            key={s.key}
            type="button"
            data-cat-source={s.key}
            onClick={() => {
              setSourceFilter(s.key);
              setZhangCol(-1);
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer"
            style={{
              backgroundColor: sourceFilter === s.key ? 'var(--accent-soft)' : 'var(--bg-card)',
              borderColor: sourceFilter === s.key ? 'var(--border-accent)' : 'var(--border-hairline)',
              color: sourceFilter === s.key ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {s.label} ({s.count.toLocaleString()})
          </button>
        ))}
      </div>

      {/* Sub-holding pills when Zhang 2024 is selected */}
      {sourceFilter === 'zhang2024' && (
        <div className="rounded-xl p-2.5 border flex flex-wrap gap-1.5" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            onClick={() => setZhangCol(-1)}
            className="px-2 py-0.5 rounded-md text-[11px] border cursor-pointer"
            style={{
              backgroundColor: zhangCol === -1 ? 'var(--accent-soft)' : 'var(--bg-card)',
              borderColor: zhangCol === -1 ? 'var(--border-accent)' : 'var(--border-hairline)',
              color: zhangCol === -1 ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {t(`張恩輔 2024 全部 ${data.zhangHoldings.length} 館藏`, `All ${data.zhangHoldings.length} Holdings`)}
          </button>
          {data.zhangHoldings.map((h) => (
            <button
              key={h.idx}
              type="button"
              title={h.full}
              onClick={() => setZhangCol(h.idx)}
              className="px-2 py-0.5 rounded-md text-[11px] border cursor-pointer"
              style={{
                backgroundColor: zhangCol === h.idx ? 'var(--accent-soft)' : 'var(--bg-card)',
                borderColor: zhangCol === h.idx ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: zhangCol === h.idx ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {h.label} ({h.count.toLocaleString()})
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('輸入館藏號、西里爾編號或題名（如 TK106、Tang. 165、Inv.5522、妙法蓮華經）…', 'Search shelfmark or title (e.g. TK106, Tang. 165, Inv.5522)…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: 'var(--text-muted)' }}>{t('常用範例：', 'Examples:')}</span>
          {['TK106', 'Tang. 165', 'Inv.5522', '妙法蓮華經', '金剛經'].map((chip) => (
            <button key={chip} type="button" onClick={() => setQuery(chip)} className="px-2 py-0.5 rounded-md border cursor-pointer" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
              {chip}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {matches.map((item, idx) => (
          <div key={`${item.sourceKey}-${item.callNumber}-${idx}`} className="rounded-xl p-3 border flex flex-wrap items-start justify-between gap-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>{item.callNumber}</span>
                <span className="text-sm font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
                  {item.title.includes('□')
                    ? item.title.split(/(□+)/g).map((part, pIdx) =>
                        part.startsWith('□') ? <span key={pIdx} className="cat-lacuna" title={t('原目錄殘缺字記號', 'Source catalog lacuna')}>{part}</span> : part,
                      )
                    : item.title}
                </span>
                {item.tangutTitle && <span className="text-sm script-safe" style={{ color: 'var(--accent)' }}>{item.tangutTitle}</span>}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {item.sourceLabel}{item.section ? ` · ${item.section}` : ''}{item.volumePage ? ` · ${item.volumePage}` : ''}{item.pageNum ? ` · p. ${item.pageNum}` : ''}
              </div>
              {item.note && <div className="text-[11px] script-safe" style={{ color: 'var(--text-secondary)' }}>{item.note}</div>}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {item.url && (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg border" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }} title={t('開啟原始編目連結', 'Open upstream catalog reference')}>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <CopyCitationButton kind="catalog" entryId={item.callNumber} title={item.title} page={item.pageNum || item.volumePage} sourceLabel={item.sourceLabel} datasetVersion={PROJECT_STATS.versions.catalogExtra || `v${PROJECT_STATS.appVersion}`} compact />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
