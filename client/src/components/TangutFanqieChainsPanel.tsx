import { useEffect, useMemo } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import { ChevronDown, ChevronRight, ExternalLink, Filter, Link2, Loader2, Search } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  chainsOf,
  classEvidence,
  junctionLines,
  loadTangutCharMeta,
  loadWenhaiChains,
  memberChars,
  nodeChar,
  type TangutCharMeta,
  type WenhaiChainsIndex,
  type WenhaiChainWithGraph,
} from '../utils/mkpoliData';

interface TangutFanqieChainsPanelProps {
  externalQuery?: string;
  externalQueryNonce?: number;
  onSelectChar: (ch: string) => void;
}

type ReadingKey = 'gx' | 'ghc' | 'mb';

export function TangutFanqieChainsPanel({
  externalQuery,
  externalQueryNonce,
  onSelectChar,
}: TangutFanqieChainsPanelProps) {
  const { t } = useI18n();
  const [st, setters] = useFieldState(() => ({
    index: null as WenhaiChainsIndex | null, charMeta: new Map<string, TangutCharMeta>(),
    loading: true, error: null as string | null, graph: 'initial' as 'initial' | 'rhyme',
    query: '', onlyCross: false, readingKey: 'gx' as ReadingKey, openId: null as string | null,
    showAllLinks: {} as Record<string, boolean>,
  }));
  const { index, charMeta, loading, error, graph, query, onlyCross, readingKey, openId, showAllLinks } = st;
  const { setIndex, setCharMeta, setLoading, setError, setGraph, setQuery, setOnlyCross, setReadingKey, setOpenId, setShowAllLinks } = setters;

  useEffect(() => {
    let alive = true;
    Promise.all([loadWenhaiChains(), loadTangutCharMeta()])
      .then(([wh, cm]) => {
        if (!alive) return;
        setIndex(wh);
        setCharMeta(cm);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Failed to load Wenhai chains');
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [setCharMeta, setError, setIndex, setLoading]);

  useEffect(() => {
    if (!externalQuery) return;
    setQuery(externalQuery);
    setOnlyCross(false);
    setOpenId(null);
  }, [externalQuery, externalQueryNonce, setOnlyCross, setOpenId, setQuery]);

  const typedTangut = useMemo(
    () => [...query].filter((ch) => (ch.codePointAt(0) ?? 0) >= 0x17000),
    [query],
  );

  const ownChains = useMemo(() => {
    if (!index || typedTangut.length !== 1) return { initial: [] as WenhaiChainWithGraph[], rhyme: [] as WenhaiChainWithGraph[] };
    return chainsOf(index, typedTangut[0]);
  }, [index, typedTangut]);

  const allGraphChains = useMemo(() => {
    if (!index) return [] as WenhaiChainWithGraph[];
    return [...index.chains.values()].filter((c) => c.graph === graph);
  }, [index, graph]);

  const filteredChains = useMemo(() => {
    const q = query.trim();
    let list = allGraphChains;
    if (q) {
      if (typedTangut.length) {
        const target = typedTangut[0];
        list = list.filter((c) => c.members.some((m) => nodeChar(m) === target));
      } else {
        const up = q.toUpperCase();
        list = list.filter(
          (c) =>
            c.id.toUpperCase().startsWith(up) ||
            (c.ty && c.ty.toUpperCase().includes(up)) ||
            (c.level && c.level.some((r) => r.includes(q))),
        );
      }
    }
    if (onlyCross) list = list.filter((c) => c.cross);
    return list;
  }, [allGraphChains, query, typedTangut, onlyCross]);

  const getReading = (ch: string): string => {
    if (readingKey === 'mb') {
      const h = index?.heads.get(ch)?.[0];
      return h?.mb || charMeta.get(ch)?.gx || '';
    }
    const m = charMeta.get(ch);
    if (!m) return index?.heads.get(ch)?.[0]?.mb || '';
    return readingKey === 'gx' ? m.gx || m.ghc : m.ghc || m.gx;
  };

  const getGloss = (ch: string): string => {
    const m = charMeta.get(ch);
    if (!m) return '';
    return [m.zh, m.en].filter(Boolean).join(' · ');
  };

  const jumpToChain = (chain: WenhaiChainWithGraph) => {
    setGraph(chain.graph);
    setOnlyCross(false);
    setQuery(chain.id);
    setOpenId(chain.id);
  };

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{t('正在載入《數位文海》反切鏈資料…', 'Loading Digital Wenhai fanqie chains…')}</span>
      </div>
    );
  }

  if (error || !index) {
    return (
      <div className="py-8 text-center text-[12.5px] text-rose-300">
        {t(`載入《文海》反切鏈失敗：${error || '未知錯誤'}`, `Failed to load fanqie chains: ${error || 'unknown error'}`)}
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="apple-segmented inline-flex items-center text-[11.5px]">
          <button
            type="button"
            data-active={graph === 'initial'}
            onClick={() => {
              setGraph('initial');
              setOpenId(null);
            }}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1 font-medium cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{t('聲母反切鏈', 'Initial Chains')}</span>
            <span className="font-mono text-[10.5px] opacity-75">{index.doc.stats.initial}</span>
          </button>
          <button
            type="button"
            data-active={graph === 'rhyme'}
            onClick={() => {
              setGraph('rhyme');
              setOpenId(null);
            }}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1 font-medium cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{t('韻母反切鏈', 'Rhyme Chains')}</span>
            <span className="font-mono text-[10.5px] opacity-75">{index.doc.stats.rhyme}</span>
          </button>
        </div>

        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg flex-1 min-w-[200px] max-w-[340px]"
          style={{
            backgroundColor: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpenId(null);
            }}
            placeholder={t('輸入西夏字、鏈號（I-01 / R-001）或韻目（1.49）…', 'Tangut char, chain ID (I-01 / R-001), or rhyme (1.49)…')}
            className="w-full bg-transparent outline-none text-[12.5px]"
            style={{ color: 'var(--text-primary)', fontFamily: "'TangutN4694', inherit" }}
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlyCross((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
          style={
            onlyCross
              ? {
                  backgroundColor: 'rgba(245, 158, 11, 0.16)',
                  color: '#fcd34d',
                  border: '1px solid rgba(245, 158, 11, 0.36)',
                }
              : {
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-hairline)',
                }
          }
        >
          <Filter className="w-3.5 h-3.5" />
          <span>
            {graph === 'initial'
              ? t(`僅看跨聲類 (${index.doc.stats.initialCross})`, `Cross-class only (${index.doc.stats.initialCross})`)
              : t(`僅看跨韻目 (${index.doc.stats.rhymeCross})`, `Cross-rhyme only (${index.doc.stats.rhymeCross})`)}
          </span>
        </button>

        <select
          value={readingKey}
          onChange={(e) => setReadingKey(e.target.value as ReadingKey)}
          className="ml-auto px-2.5 py-1 rounded-lg text-[11.5px] outline-none cursor-pointer"
          style={{
            backgroundColor: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-secondary)',
          }}
          aria-label={t('擬音體系', 'Reconstruction system')}
        >
          <option value="gx">GX2024.11 (龔勳)</option>
          <option value="ghc">GHC (龔煌城)</option>
          <option value="mb">MB (Beaudouin)</option>
        </select>
      </div>

      {/* Own chains quick-jump banner when a single Tangut character is entered */}
      {typedTangut.length === 1 && (ownChains.initial.length > 0 || ownChains.rhyme.length > 0) && (
        <div
          className="rounded-xl px-3 py-2 flex flex-wrap items-center gap-2 text-[12px]"
          style={{
            backgroundColor: 'rgba(231, 201, 138, 0.08)',
            border: '1px solid rgba(231, 201, 138, 0.25)',
          }}
        >
          <span
            className="text-[22px] leading-none"
            style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
          >
            {typedTangut[0]}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>{t('所屬反切鏈：', 'Belongs to chains:')}</span>
          {[...ownChains.initial, ...ownChains.rhyme].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => jumpToChain(c)}
              className="px-2 py-0.5 rounded-md font-mono text-[11.5px] cursor-pointer transition hover:opacity-90"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.18)',
                color: 'var(--accent)',
                border: '1px solid rgba(231, 201, 138, 0.35)',
              }}
            >
              {c.id} ({c.graph === 'initial' ? c.ty || '—' : c.level?.join('·') || '—'})
            </button>
          ))}
        </div>
      )}

      {/* Summary count */}
      <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
        <span>
          {t(
            `共 ${filteredChains.length} 條反切鏈（《數位文海》收錄 ${index.doc.stats.heads} 字頭 · ${index.doc.stats.characters} 字形）`,
            `${filteredChains.length} chains shown (${index.doc.stats.heads} heads · ${index.doc.stats.characters} distinct glyphs)`,
          )}
        </span>
        <span>{t('點擊成員字形即刻跳轉辭書查詢', 'Click any member glyph to lookup in lexicon')}</span>
      </div>

      {/* Chains Accordion List */}
      {filteredChains.length === 0 ? (
        <div
          className="rounded-xl py-8 text-center text-[12px]"
          style={{
            backgroundColor: 'rgba(255,255,255,0.02)',
            border: '1px dashed var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          {t('查無符合條件的反切鏈。', 'No matching fanqie chains found.')}
        </div>
      ) : (
        <div
          className="rounded-xl overflow-hidden max-h-[540px] overflow-y-auto divide-y"
          style={{
            border: '1px solid var(--border-hairline)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {filteredChains.map((chain) => {
            const isOpen = openId === chain.id;
            const chars = memberChars(chain);
            const links = index.doc.links[chain.graph][chain.id] ?? [];
            const linksExpanded = showAllLinks[chain.id] || links.length <= 24;
            const shownLinks = linksExpanded ? links : links.slice(0, 24);
            const evRows = chain.graph === 'initial' ? classEvidence(chain.evidence) : [];
            const jLines = junctionLines(chain.junctions);

            return (
              <div
                key={chain.id}
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: isOpen ? 'rgba(231, 201, 138, 0.045)' : 'transparent',
                }}
              >
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : chain.id)}
                  className="w-full px-3 py-2 flex items-center gap-3 text-left cursor-pointer hover:bg-white/[0.03] transition"
                >
                  <span className="shrink-0 w-[108px] flex items-baseline gap-1.5 min-w-0">
                    <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                      {chain.id}
                    </span>
                    <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {chain.graph === 'initial' ? chain.ty || '—' : chain.level?.join(' · ') || '—'}
                    </span>
                  </span>

                  <span
                    className="shrink-0 text-[22px] leading-none"
                    style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
                  >
                    {chain.anchor}
                  </span>

                  <span
                    className="flex-1 min-w-0 truncate text-[17px] opacity-80"
                    style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-secondary)' }}
                  >
                    {chars
                      .filter((m) => m !== chain.anchor)
                      .slice(0, 12)
                      .join('')}
                    {chars.length > 13 ? '…' : ''}
                  </span>

                  {chain.cross && (
                    <span
                      className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium"
                      style={{
                        backgroundColor: 'rgba(245, 158, 11, 0.16)',
                        color: '#fcd34d',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                      }}
                    >
                      {chain.graph === 'initial' ? t('跨聲類', 'Cross-class') : t('跨韻目', 'Cross-rhyme')}
                    </span>
                  )}

                  <span className="shrink-0 font-mono text-[11px] w-8 text-right" style={{ color: 'var(--text-muted)' }}>
                    {chain.size}
                  </span>

                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  )}
                </button>

                {isOpen && (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3">
                    {/* Member Glyph Tiles */}
                    <div className="flex flex-wrap gap-1.5">
                      {chars.map((ch) => {
                        const rd = getReading(ch);
                        const gl = getGloss(ch);
                        return (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => onSelectChar(ch)}
                            title={`${ch}${rd ? ` [${rd}]` : ''}${gl ? ` — ${gl}` : ''}`}
                            className="px-2 py-1 rounded-lg flex flex-col items-center min-w-[46px] cursor-pointer transition hover:border-amber-400/50"
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.035)',
                              border: '1px solid var(--border-hairline)',
                            }}
                          >
                            <span
                              className="text-[21px] leading-tight"
                              style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
                            >
                              {ch}
                            </span>
                            {rd && (
                              <span className="text-[9.5px] font-mono leading-tight" style={{ color: 'var(--accent)' }}>
                                {rd}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Upper speller class evidence (Initial chains) */}
                    {chain.graph === 'initial' && chain.uppers && chain.uppers.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          {t('反切上字與《同音》聲類證據', 'Upper Spellers & Tongyin Class Evidence')}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {chain.uppers.map((u) => {
                            const ty = evRows.find((r) => r.char === u)?.ty;
                            return (
                              <button
                                key={u}
                                type="button"
                                onClick={() => onSelectChar(u)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-85"
                                style={{
                                  backgroundColor: 'rgba(255,255,255,0.04)',
                                  border: '1px solid var(--border-hairline)',
                                }}
                              >
                                <span
                                  className="text-[18px] leading-none"
                                  style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
                                >
                                  {u}
                                </span>
                                {ty && (
                                  <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>
                                    {ty}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Rhyme tags (Rhyme chains) */}
                    {chain.graph === 'rhyme' && ((chain.level?.length ?? 0) > 0 || (chain.other?.length ?? 0) > 0) && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          {t('關聯韻目', 'Associated Rhymes')}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(chain.level ?? []).map((r) => (
                            <span
                              key={`l-${r}`}
                              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
                              style={{
                                backgroundColor: 'rgba(231, 201, 138, 0.14)',
                                color: 'var(--accent)',
                                border: '1px solid rgba(231, 201, 138, 0.28)',
                              }}
                            >
                              {r}
                            </span>
                          ))}
                          {(chain.other ?? []).map((r) => (
                            <span
                              key={`o-${r}`}
                              className="px-2 py-0.5 rounded-md font-mono text-[11px] opacity-75"
                              style={{
                                backgroundColor: 'rgba(255,255,255,0.04)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-hairline)',
                              }}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Cross-class / Cross-rhyme junctions */}
                    {jLines.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium" style={{ color: '#fcd34d' }}>
                          {t('跨類／跨韻交會節點', 'Crossing Junctions')}
                        </div>
                        <ul className="space-y-0.5 text-[12px] list-disc pl-4" style={{ color: 'var(--text-secondary)', fontFamily: "'TangutN4694', inherit" }}>
                          {jLines.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Direct Fanqie Links */}
                    {links.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          {t(`直接反切聯結（${links.length} 條）`, `Direct Fanqie Links (${links.length})`)}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11.5px]">
                          {shownLinks.map(([a, b, rel, base, gov], idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-1.5 px-2 py-0.5 rounded"
                              style={{ backgroundColor: 'rgba(255,255,255,0.025)' }}
                            >
                              <button
                                type="button"
                                onClick={() => onSelectChar(nodeChar(a))}
                                className="text-[16px] leading-none cursor-pointer hover:underline"
                                style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                              >
                                {a}
                              </button>
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                              <button
                                type="button"
                                onClick={() => onSelectChar(nodeChar(b))}
                                className="text-[16px] leading-none cursor-pointer hover:underline"
                                style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                              >
                                {b}
                              </button>
                              <span className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {rel === 'co-governed'
                                  ? t(`同為小韻 ${base} 所轄`, `co-governed at ${base}`)
                                  : rel === 'upper speller'
                                    ? t(`作 ${base} 反切上字`, `upper speller at ${base}`)
                                    : t(`作 ${base} 反切下字`, `lower speller at ${base}`)}
                                {gov ? ` (${gov})` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                        {!linksExpanded && (
                          <button
                            type="button"
                            onClick={() => setShowAllLinks((prev) => ({ ...prev, [chain.id]: true }))}
                            className="text-[11px] cursor-pointer hover:underline"
                            style={{ color: 'var(--accent)' }}
                          >
                            {t(`展開全部 ${links.length} 條聯結…`, `Show all ${links.length} links…`)}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unresolved Sets */}
      {index.doc.unresolved.length > 0 && (
        <details
          className="rounded-xl px-3.5 py-2.5 text-[12px]"
          style={{
            backgroundColor: 'rgba(255,255,255,0.02)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <summary className="cursor-pointer font-medium select-none" style={{ color: 'var(--text-secondary)' }}>
            {t(
              `未定歸類反切組（${index.doc.unresolved.length} 組：反切殘缺致無法繫聯至已知聲類或韻部）`,
              `Unresolved Fanqie Sets (${index.doc.unresolved.length})`,
            )}
          </summary>
          <div className="mt-2.5 space-y-2">
            {index.doc.unresolved.map((u) => (
              <div
                key={`${u.graph}-${u.base}`}
                className="flex flex-wrap items-baseline gap-2 pb-2 border-b last:border-b-0 last:pb-0"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                  {u.graph === 'Initial' ? t('聲母', 'Initial') : t('韻母', 'Rhyme')} · {u.base}
                </span>
                <span
                  className="text-[18px] leading-none"
                  style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                >
                  {u.fanqie}
                </span>
                <span className="flex flex-wrap gap-1">
                  {u.members.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onSelectChar(m)}
                      className="text-[17px] leading-none px-1 rounded hover:bg-white/10 cursor-pointer"
                      style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                    >
                      {m}
                    </button>
                  ))}
                </span>
                <div className="w-full text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {u.status}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Attribution */}
      <div
        className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{ borderTop: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <span>
          {t(
            '資料源自 The Digital Wenhai（Beaudouin 2026，CC BY 4.0）與 mkpoli/tangut-input（MIT）。',
            'Data from The Digital Wenhai (Beaudouin 2026, CC BY 4.0) via mkpoli/tangut-input (MIT).',
          )}
        </span>
        <a
          href="https://tangut.mkpo.li/chains"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          <span>tangut.mkpo.li/chains</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
