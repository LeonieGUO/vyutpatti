import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import type { JuyongguanJson, TinbreakerJson } from './StaticClassicsSubpanels';
import { StaticGlossExportBar } from './StaticGlossExportBar';

interface KwicItem {
  id: string;
  source: string;
  ex: string;
  tokens: Array<[string, string, string]>;
  ft: string;
}

let cachedKwicPool: KwicItem[] | null = null;
let kwicPromise: Promise<KwicItem[]> | null = null;

function loadKwicPool(): Promise<KwicItem[]> {
  if (cachedKwicPool) return Promise.resolve(cachedKwicPool);
  if (!kwicPromise) {
    kwicPromise = Promise.all([
      fetch(webdataUrl('juyongguan_corpus.json')).then((r) => r.json() as Promise<JuyongguanJson>),
      fetch(webdataUrl('tinbreaker_corpus.json')).then((r) => r.json() as Promise<TinbreakerJson>),
    ]).then(([jyg, tb]) => {
      const out: KwicItem[] = [];
      for (const g of jyg.gloss || []) {
        out.push({ id: `jyg-${g.n}`, source: `居庸關 #${g.n}`, ex: g.ex, tokens: g.t || [], ft: g.ft || '' });
      }
      for (let i = 0; i < (tb.items || []).length; i += 1) {
        const it = tb.items[i];
        out.push({ id: `tb-${i}`, source: it.n, ex: it.ex, tokens: it.t || [], ft: it.ft || '' });
      }
      cachedKwicPool = out;
      return out;
    });
  }
  return kwicPromise;
}

export function StaticDictKwicPanel({ headword }: { headword: string }) {
  const { t } = useI18n();
  const [pool, setPool] = useState<KwicItem[] | null>(cachedKwicPool);

  useEffect(() => {
    if (cachedKwicPool) return;
    let alive = true;
    void loadKwicPool()
      .then((items) => {
        if (alive) setPool(items);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const hits = useMemo(() => {
    if (!pool || !headword) return [];
    return pool.filter((it) => it.ex.includes(headword)).slice(0, 30);
  }, [pool, headword]);

  if (!pool) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入跨語料庫 KWIC 例句索引中…', 'Loading cross-corpus KWIC index…')}</span>
      </div>
    );
  }

  if (!hits.length) {
    return (
      <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {t(`公開語料庫中暫無包含「${headword}」之實例`, `No occurrences of "${headword}" found in public corpora`)}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
        {t(`跨語料庫 KWIC 實例（居庸關 ＋ tinbreaker · 顯示前 ${hits.length} 條）`, `Cross-Corpus KWIC Concordance (${hits.length} shown)`)}
      </div>
      {hits.map((item) => (
        <div key={item.id} className="rounded-xl p-3 border space-y-1.5" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>{item.source}</span>
            <TangutSpeakButton text={item.ex} compact />
          </div>
          <div className="text-sm script-safe font-medium">{item.ex}</div>
          {item.tokens.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.tokens.map(([gla, glb, glc], idx) => (
                <div key={idx} className="inline-flex flex-col px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-card)' }}>
                  <span className="script-safe font-medium">{gla}</span>
                  <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                  <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
                </div>
              ))}
            </div>
          )}
          {item.ft && <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>{item.ft}</div>}
          <StaticGlossExportBar gloss={{ num: item.source, ex: item.ex, tokens: item.tokens, ft: item.ft }} />
        </div>
      ))}
    </div>
  );
}
