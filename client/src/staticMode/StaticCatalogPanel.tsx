import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { CopyCitationButton } from '../components/CopyCitationButton';
import { PROJECT_STATS, webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';

interface CatalogJson {
  collections: string[];
  sections: string[];
  // [collectionIdx, sectionIdx, callNumber, title, volumePage, catalogPage]
  entries: Array<[number, number, string, string, string, number]>;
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

let cachedCatalog: CatalogJson | null = null;

export function StaticCatalogPanel() {
  const { t } = useI18n();
  const [data, setData] = useState<CatalogJson | null>(cachedCatalog);
  const [query, setQuery] = useState('TK106');

  useEffect(() => {
    if (cachedCatalog) return;
    let alive = true;
    void fetch(webdataUrl('tangut_catalog_2024.json'))
      .then((r) => r.json() as Promise<CatalogJson>)
      .then((d) => {
        cachedCatalog = d;
        if (alive) setData(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const matches = useMemo(() => {
    if (!data) return [];
    const nq = normCatalog(query);
    if (!nq) return data.entries.slice(0, 40);
    const out: CatalogJson['entries'] = [];
    for (const row of data.entries) {
      const colName = data.collections[row[0]] || '';
      const blob = normCatalog(`${row[2]} ${row[3]} ${colName} ${row[4]}`);
      if (blob.includes(nq)) {
        out.push(row);
        if (out.length >= 60) break;
      }
    }
    return out;
  }, [data, query]);

  if (!data) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入存世西夏文獻總目録中…', 'Loading extant Tangut manuscript catalog…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('存世西夏文獻目錄檢索（純靜態）', 'Extant Tangut Manuscript Search (Zero-Backend)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              `收錄 ${data.entries.length.toLocaleString()} 條基礎編目（支援西里爾↔拉丁同形字自動互通，如 TK106 ↔ ТК106）`,
              `${data.entries.length.toLocaleString()} core shelfmarks with automatic Cyrillic↔Latin normalization (e.g. TK106 ↔ ТК106)`,
            )}
          </p>
        </div>
        <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          {matches.length} {t('筆結果', 'matches')}
        </span>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('輸入館藏號、西里爾編號或題名（如 TK106、Inv.5522、妙法蓮華經）…', 'Search shelfmark or title (e.g. TK106, Inv.5522, Lotus)…')}
          className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        />
      </div>

      <div className="space-y-2">
        {matches.map((row, idx) => {
          const colName = data.collections[row[0]] || '';
          const secName = data.sections[row[1]] || '';
          return (
            <div
              key={`${row[2]}-${idx}`}
              className="rounded-xl p-3 border flex flex-wrap items-start justify-between gap-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    {row[2]}
                  </span>
                  <span className="text-sm font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
                    {row[3].includes('□')
                      ? row[3].split(/(□+)/g).map((part, pIdx) =>
                          part.startsWith('□') ? (
                            <span
                              key={pIdx}
                              className="cat-lacuna"
                              title={t(
                                '原目錄文獻殘缺／未釋字記號（非字體缺字）',
                                'Editorial lacuna / unidentified character in source catalog (not a missing font)',
                              )}
                            >
                              {part}
                            </span>
                          ) : (
                            part
                          ),
                        )
                      : row[3]}
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {colName}
                  {secName ? ` · ${secName}` : ''}
                  {row[4] ? ` · ${row[4]}` : ''}
                  {row[5] ? ` · p. ${row[5]}` : ''}
                </div>
              </div>
              <CopyCitationButton
                kind="catalog"
                entryId={row[2]}
                title={row[3]}
                page={row[5] ? String(row[5]) : row[4]}
                sourceLabel={colName}
                datasetVersion={PROJECT_STATS.versions.catalogExtra || `v${PROJECT_STATS.appVersion}`}
                compact
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
