import { classifyExampleProvenance } from '../../../shared/provenanceAndCitation';
import { TangutCorpusTierBadge } from '../components/TangutCorpusTierBadge';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { useI18n } from '../i18n';
import { classifyTangutCorpusTier, type TangutCorpusTier } from '../utils/tangutCorpusTier';
import { StaticGlossExportBar } from './StaticGlossExportBar';
import { StaticCafaRubbingViewer, type JuyongguanParallelUnit } from './StaticJuyongguanParallel';

export interface StaticAncientBookEntry {
  key: string;
  status?: string;
  engine?: string;
  textSnippet: string;
  sentences?: Array<{
    num?: string;
    ex: string;
    tokens?: Array<{ gla: string; glb: string; glc: string }>;
    ft?: string;
  }>;
}

export interface JuyongguanJson {
  title: string;
  titleEn?: string;
  citation?: string;
  gloss: Array<{
    n: string;
    ex: string;
    t: Array<[string, string, string]>;
    ft: string;
    ftEn?: string;
    p?: Array<[string, string, string]>;
  }>;
  parallel?: JuyongguanParallelUnit[];
}

export interface TinbreakerJson {
  title: string;
  titleEn?: string;
  citation?: string;
  sources: Array<{ id: string; zh: string; en: string; count: number }>;
  items: Array<{
    g: string;
    n: string;
    ex: string;
    t: Array<[string, string, string]>;
    ft?: string;
    st?: string;
    p?: Array<[string, string, string]>;
  }>;
}

export function StaticAncientEntryCard({ entry }: { entry: StaticAncientBookEntry }) {
  return (
    <div className="rounded-xl p-3.5 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
      {(entry.sentences || []).map((sent, sIdx) => {
        const tuples: Array<[string, string, string]> = (sent.tokens || []).map((tk) => [tk.gla, tk.glb, tk.glc]);
        return (
          <div key={sIdx} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono" style={{ color: 'var(--accent)' }}>{sent.num || `#${sIdx + 1}`}</span>
              <TangutSpeakButton text={sent.ex} compact />
            </div>
            <div className="text-base script-safe font-medium">{sent.ex}</div>
            {tuples.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tuples.map(([gla, glb, glc], tIdx) => (
                  <div key={tIdx} className="inline-flex flex-col px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <span className="script-safe font-medium">{gla}</span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
                  </div>
                ))}
              </div>
            )}
            {sent.ft && <div className="text-xs" style={{ color: 'var(--text-primary)' }}>{sent.ft}</div>}
            <StaticGlossExportBar gloss={{ num: sent.num, ex: sent.ex, tokens: tuples, ft: sent.ft || '' }} />
          </div>
        );
      })}
    </div>
  );
}

export function StaticJuyongguanList({
  doc,
  items,
  limit,
  onShowMore,
}: {
  doc: JuyongguanJson;
  items: JuyongguanJson['gloss'];
  limit: number;
  onShowMore: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <div className="space-y-3">
      <div className="rounded-xl p-3 border text-xs space-y-1" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-sm">{lang === 'en' ? doc.titleEn || doc.title : doc.title}</span>
          <TangutCorpusTierBadge tier={3} compact />
        </div>
        {doc.citation && <div style={{ color: 'var(--text-muted)' }}>{doc.citation}</div>}
      </div>
      <StaticCafaRubbingViewer />
      {items.slice(0, limit).map((item) => {
        const ft = lang === 'en' ? item.ftEn || item.ft : item.ft;
        return (
          <div key={item.n} className="rounded-xl p-3.5 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>#{item.n}</span>
                <TangutCorpusTierBadge tier={3} compact />
              </div>
              <TangutSpeakButton text={item.ex} compact />
            </div>
            <div className="text-base script-safe font-medium">{item.ex}</div>
            <div className="flex flex-wrap gap-2">
              {item.t.map(([gla, glb, glc], idx) => (
                <div key={idx} className="inline-flex flex-col px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                  <span className="script-safe font-medium">{gla}</span>
                  <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                  <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
                </div>
              ))}
            </div>
            <div className="text-xs" style={{ color: 'var(--text-primary)' }}>{ft}</div>
            {item.p && item.p.length > 0 && (
              <div className="pt-1.5 border-t space-y-1 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                {item.p.map(([, label, text], pIdx) => (
                  <div key={pIdx} className="script-safe" style={{ color: 'var(--text-secondary)' }}>
                    <span className="font-medium mr-1.5" style={{ color: 'var(--text-muted)' }}>{label}:</span>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            )}
            <StaticGlossExportBar gloss={{ num: `#${item.n}`, ex: item.ex, tokens: item.t, ft }} />
          </div>
        );
      })}
      {items.length > limit && (
        <button type="button" onClick={onShowMore} className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
          {t(`載入更多（尚餘 ${items.length - limit} 條）`, `Load more (${items.length - limit} remaining)`)}
        </button>
      )}
    </div>
  );
}

export function StaticTinbreakerList({
  doc,
  items,
  sourceFilter,
  tierFilter,
  limit,
  onSelectSource,
  onSelectTier,
  onShowMore,
}: {
  doc: TinbreakerJson;
  items: TinbreakerJson['items'];
  sourceFilter: string;
  tierFilter: TangutCorpusTier | 'all';
  limit: number;
  onSelectSource: (source: string) => void;
  onSelectTier: (tier: TangutCorpusTier | 'all') => void;
  onShowMore: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onSelectSource('all')} className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer" style={{ backgroundColor: sourceFilter === 'all' ? 'var(--accent-soft)' : 'var(--bg-card)', borderColor: sourceFilter === 'all' ? 'var(--border-accent)' : 'var(--border-hairline)', color: sourceFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)' }}>
          {t(`全部來源 (${doc.items.length.toLocaleString()})`, `All (${doc.items.length.toLocaleString()})`)}
        </button>
        {doc.sources.map((s) => (
          <button key={s.id} type="button" onClick={() => onSelectSource(s.id)} className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer" style={{ backgroundColor: sourceFilter === s.id ? 'var(--accent-soft)' : 'var(--bg-card)', borderColor: sourceFilter === s.id ? 'var(--border-accent)' : 'var(--border-hairline)', color: sourceFilter === s.id ? 'var(--accent)' : 'var(--text-secondary)' }}>
            {lang === 'en' ? s.en : s.zh} ({s.count})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span style={{ color: 'var(--text-muted)' }}>{t('語料可靠度分級：', 'Reliability Tier:')}</span>
        {([
          { id: 'all', zh: '全部層級', en: 'All Tiers' },
          { id: 3, zh: 'Tier 3 平行對照', en: 'Tier 3 Parallel' },
          { id: 2, zh: 'Tier 2 近平行', en: 'Tier 2 Near-Parallel' },
          { id: 1, zh: 'Tier 1 原生文獻', en: 'Tier 1 Native' },
        ] as const).map((tr) => (
          <button
            key={String(tr.id)}
            type="button"
            onClick={() => onSelectTier(tr.id)}
            className="px-2 py-0.5 rounded-md border cursor-pointer"
            style={{
              backgroundColor: tierFilter === tr.id ? 'var(--accent-soft)' : 'var(--bg-card)',
              borderColor: tierFilter === tr.id ? 'var(--border-accent)' : 'var(--border-hairline)',
              color: tierFilter === tr.id ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {t(tr.zh, tr.en)}
          </button>
        ))}
      </div>

      {items.slice(0, limit).map((it, idx) => {
        const prov = classifyExampleProvenance({ status: it.st || 'imported' });
        const tier = classifyTangutCorpusTier({ bookId: it.g, sourceDoc: it.n, hasParallels: Boolean(it.p && it.p.length > 0) });
        return (
          <div key={`${it.g}-${idx}`} className="rounded-xl p-3.5 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>{it.n}</span>
                <TangutCorpusTierBadge tier={tier} compact />
                <span className="px-1.5 py-0.5 rounded text-[10px]" style={prov.tier === 'verified' ? { backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' } : prov.tier === 'scholar-cited' ? { backgroundColor: 'rgba(96, 165, 250, 0.14)', color: '#93c5fd' } : { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }}>
                  {lang === 'en' ? prov.labelEn : prov.labelZh}
                </span>
              </div>
              <TangutSpeakButton text={it.ex} compact />
            </div>
            <div className="text-base script-safe font-medium">{it.ex}</div>
            {it.t && it.t.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {it.t.map(([gla, glb, glc], tIdx) => (
                  <div key={tIdx} className="inline-flex flex-col px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <span className="script-safe font-medium">{gla}</span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
                  </div>
                ))}
              </div>
            )}
            {it.ft && <div className="text-xs" style={{ color: 'var(--text-primary)' }}>{it.ft}</div>}
            {it.p && it.p.length > 0 && (
              <div className="pt-1.5 border-t space-y-1 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                {it.p.map(([, label, text], pIdx) => (
                  <div key={pIdx} className="script-safe" style={{ color: 'var(--text-secondary)' }}>
                    <span className="font-medium mr-1.5" style={{ color: 'var(--text-muted)' }}>{label}:</span>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            )}
            <StaticGlossExportBar gloss={{ num: it.n, ex: it.ex, tokens: it.t || [], ft: it.ft || '' }} />
          </div>
        );
      })}
      {items.length > limit && (
        <button type="button" onClick={onShowMore} className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
          {t(`載入更多（尚餘 ${items.length - limit} 條）`, `Load more (${items.length - limit} remaining)`)}
        </button>
      )}
    </div>
  );
}
