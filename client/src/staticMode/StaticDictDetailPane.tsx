import { useEffect, useState } from 'react';
import { BookOpen, Loader2, ScrollText } from 'lucide-react';
import type { DictShardPayload, HanIndexRow, PreglossTuple } from '../../../shared/contracts/philologyAdapter';
import { CopyCitationButton } from '../components/CopyCitationButton';
import { TangutPhilologyExtCard } from '../components/TangutPhilologyExtCard';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { loadTangutPhilologyExt, type TangutPhilologyExtStore } from '../utils/tangutPhilologyExt';
import { StaticDictExampleRow } from './StaticDictExampleRow';
import { StaticDictKwicPanel } from './StaticDictKwicPanel';
import { StaticDictLinkedCards } from './StaticDictLinkedCards';

export function StaticDictDetailPane({
  selected,
  shard,
  loadingShard,
  error,
  preglossMap,
  onLoadPregloss,
  onLookupQuery,
  onFindSimilar,
  onOpenWenhai,
  onOpenBuddhist,
  onOpenVerbs,
}: {
  selected: HanIndexRow | null;
  shard: DictShardPayload | null;
  loadingShard: boolean;
  error: string | null;
  preglossMap: Record<string, PreglossTuple | null>;
  onLoadPregloss: (et: string) => void;
  onLookupQuery: (q: string) => void;
  onFindSimilar?: (ch: string) => void;
  onOpenWenhai?: (ch: string) => void;
  onOpenBuddhist?: (q: string) => void;
  onOpenVerbs?: (q: string) => void;
}) {
  const { t } = useI18n();
  const [section, setSection] = useState<'dict' | 'corpus'>('dict');
  const [extStore, setExtStore] = useState<TangutPhilologyExtStore | null>(null);

  useEffect(() => {
    let alive = true;
    void loadTangutPhilologyExt()
      .then((store) => {
        if (alive && store) setExtStore(store);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const hw = selected?.[0] || '';
  const singleGlyph = Array.from(hw).length === 1 ? hw : '';
  const extEntry = singleGlyph && extStore ? extStore.byChar.get(singleGlyph) || null : null;
  const hanEntries = (hw && shard?.h?.[hw]) || [];
  const liEntries = (hw && shard?.l?.[hw]) || [];

  return (
    <div
      className="lg:col-span-8 rounded-2xl border p-4 space-y-4 min-h-[280px]"
      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
    >
      {error && <div className="text-xs text-red-500">{error}</div>}
      {loadingShard && (
        <div className="py-10 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>{t('載入詞典分片…', 'Loading dictionary shard…')}</span>
        </div>
      )}
      {!loadingShard && selected && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center gap-3">
              <span className="text-3xl script-safe font-bold">{hw}</span>
              <div>
                <div className="font-mono text-sm font-medium" style={{ color: 'var(--accent)' }}>
                  {selected[3] || selected[2]}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {selected[4] ? `K/L/S ${selected[4]}` : ''}
                  {selected[5] ? ` · 四角 ${selected[5]}` : ''}
                  {selected[6] ? ` · ${selected[6]} 畫` : ''}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <TangutSpeakButton text={hw} reading={selected[3] || selected[2]} />
              {singleGlyph && onFindSimilar && (
                <button type="button" onClick={() => onFindSimilar(singleGlyph)} className="px-2 py-1 rounded-lg text-[11px] border cursor-pointer" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
                  {t('形近字', 'Similar')}
                </button>
              )}
              {singleGlyph && onOpenWenhai && (
                <button type="button" onClick={() => onOpenWenhai(singleGlyph)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border cursor-pointer" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-accent)', color: 'var(--accent)' }}>
                  <ScrollText className="w-3 h-3" />
                  <span>{t('《文海》定位', 'Wenhai')}</span>
                </button>
              )}
              <CopyCitationButton
                kind="han"
                headword={hw}
                entryId={hw}
                title={`${hw} (${selected[3] || selected[2]})`}
                sourceLabel="韓小忙《西夏文詞典》/ 李范文《夏漢字典》"
                datasetVersion={`v${PROJECT_STATS.appVersion}`}
                compact
              />
            </div>
          </div>

          {/* Dict vs Cross-Corpus KWIC section tabs */}
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              data-lex-sec="dict"
              onClick={() => setSection('dict')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: section === 'dict' ? 'var(--accent-soft)' : 'transparent',
                borderColor: section === 'dict' ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: section === 'dict' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{t('辭書讀音與釋義', 'Dictionary & Phonology')}</span>
            </button>
            <button
              type="button"
              data-lex-sec="corpus"
              onClick={() => setSection('corpus')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: section === 'corpus' ? 'var(--accent-soft)' : 'transparent',
                borderColor: section === 'corpus' ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: section === 'corpus' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <span>{t('跨語料 KWIC 例句', 'Cross-Corpus KWIC')}</span>
            </button>
          </div>

          {section === 'corpus' ? (
            <StaticDictKwicPanel headword={hw} />
          ) : (
            <>
              {extEntry && extStore && (
                <TangutPhilologyExtCard entry={extEntry} store={extStore} onSelectChar={onLookupQuery} anchorPrefix="lex-ext" />
              )}

              {hw && (
                <StaticDictLinkedCards
                  headword={hw}
                  onSelectQuery={onLookupQuery}
                  onOpenBuddhist={onOpenBuddhist}
                  onOpenVerbs={onOpenVerbs}
                />
              )}

              {hanEntries.map((rec, idx) => {
                const metaItems = [
                  rec.d?.ic ? { k: t('聲類·序號', 'Initial/No.'), v: rec.d.ic } : null,
                  rec.rh ? { k: t('韻', 'Rhyme'), v: rec.rh } : null,
                  rec.ct ? { k: t('漢字對音', 'Chin. Transcr.'), v: rec.ct } : null,
                  rec.st ? { k: t('筆畫', 'Strokes'), v: rec.st } : null,
                  rec.fc ? { k: t('四角', '4C'), v: rec.fc } : null,
                  rec.d?.rad ? { k: t('偏旁', 'Radicals'), v: String(rec.d.rad).replace(/\?(?=[左右上下中全])/g, ' · ') } : null,
                ].filter((x): x is { k: string; v: string } => Boolean(x));

                return (
                  <div key={idx} className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                        {t('韓小忙《西夏文詞典》', 'Han Xiaomang Tangut Dictionary')} {rec.sp ? `· ${rec.sp}` : ''}
                      </span>
                      {rec.d?.vb && rec.d.vb.length > 0 && (
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgba(192,132,252,0.14)', color: '#c084fc' }}>
                          {rec.d.vb.join(' · ')}
                        </span>
                      )}
                    </div>

                    {metaItems.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
                        {metaItems.map((m) => (
                          <div key={m.k} className="rounded-lg px-2 py-1 border" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
                            <span style={{ color: 'var(--text-muted)' }}>{m.k}: </span>
                            <span className="script-safe font-medium" style={{ color: 'var(--text-primary)' }}>{m.v}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {rec.gs && <p className="text-sm m-0">{rec.gs}</p>}
                    {rec.sh && <div className="text-xs script-safe" style={{ color: 'var(--text-secondary)' }}><strong>{t('字形：', 'Glyph: ')}</strong>{rec.sh}</div>}
                    {rec.ph && <div className="text-xs script-safe" style={{ color: 'var(--text-secondary)' }}><strong>{t('音韻：', 'Phonology: ')}</strong>{rec.ph}</div>}

                    {(rec.d?.sn || []).map((sn, sIdx) => (
                      <div key={sIdx} className="space-y-1.5 pl-2 border-l-2" style={{ borderColor: 'var(--border-accent)' }}>
                        <div className="text-xs font-medium">{sn.num ? `${sn.num} ` : ''}{sn.text}</div>
                        {(sn.examples || []).slice(0, 4).map((ex, eIdx) => {
                          const et = (ex.et || ex.tangut || '').trim();
                          return <StaticDictExampleRow key={eIdx} ex={ex} pregloss={et ? preglossMap[et] : undefined} onLoadPregloss={onLoadPregloss} />;
                        })}
                      </div>
                    ))}

                    {rec.d?.cp && rec.d.cp.length > 0 && (
                      <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                        <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                          {t(`韓小忙詞條內複詞（${rec.d.cp.length} 條）`, `Han Dictionary Sub-Compounds (${rec.d.cp.length})`)}
                        </div>
                        {rec.d.cp.slice(0, 12).map((cp, cIdx) => {
                          const cpHw = cp.head || '';
                          const cpExamples = [...(cp.examples || []), ...(cp.senses || []).flatMap((s) => s.examples || [])];
                          return (
                            <div key={cIdx} className="rounded-xl p-2.5 border space-y-1.5" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
                              <div className="flex items-center justify-between gap-2">
                                {cpHw && (
                                  <button type="button" onClick={() => onLookupQuery(cpHw)} className="text-base script-safe font-semibold bg-transparent border-0 p-0 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                                    {cpHw}
                                  </button>
                                )}
                                {cpHw && <TangutSpeakButton text={cpHw} compact />}
                              </div>
                              {cp.text && <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>{cp.text}</div>}
                              {(cp.senses || []).map((s, si) => (
                                <div key={si} className="text-xs" style={{ color: 'var(--text-secondary)' }}>• {s.text}</div>
                              ))}
                              {cpExamples.slice(0, 2).map((ex, eIdx) => {
                                const et = (ex.et || ex.tangut || '').trim();
                                return <StaticDictExampleRow key={eIdx} ex={ex} pregloss={et ? preglossMap[et] : undefined} onLoadPregloss={onLoadPregloss} />;
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {liEntries.length > 0 && (
                <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                    {t('李范文《夏漢字典》', 'Li Fanwen Tangut–Chinese Dictionary')}
                  </div>
                  {liEntries.map((li, idx) => (
                    <div key={idx} className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap gap-2 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {li.ln && <span>LFW {li.ln}</span>}
                        {li.fc && <span>四角 {li.fc}</span>}
                        {li.pg && <span>p. {li.pg}</span>}
                        {li.ph && <span style={{ color: 'var(--accent)' }}>{li.ph}</span>}
                      </div>
                      {li.cn && <div>{li.cn}</div>}
                      {li.en && <div className="italic" style={{ color: 'var(--text-secondary)' }}>{li.en}</div>}
                      {(li.ex || []).slice(0, 3).map((ex, eIdx) => {
                        const et = (ex.et || ex.tangut || '').trim();
                        return <StaticDictExampleRow key={eIdx} ex={ex} pregloss={et ? preglossMap[et] : undefined} onLoadPregloss={onLoadPregloss} />;
                      })}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
