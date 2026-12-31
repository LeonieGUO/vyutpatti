import { Loader2 } from 'lucide-react';
import type { DictShardPayload, HanIndexRow, PreglossTuple } from '../../../shared/contracts/philologyAdapter';
import { CopyCitationButton } from '../components/CopyCitationButton';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { StaticDictExampleRow } from './StaticDictExampleRow';
import { StaticDictLinkedCards } from './StaticDictLinkedCards';
import { StaticPhilologyCard } from './StaticPhilologyCard';

export function StaticDictDetailPane({
  selected,
  shard,
  loadingShard,
  error,
  preglossMap,
  onLoadPregloss,
  onLookupQuery,
  onFindSimilar,
  onOpenCangjie,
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
  onOpenCangjie?: (code: string) => void;
  onOpenBuddhist?: (q: string) => void;
  onOpenVerbs?: (q: string) => void;
}) {
  const { t } = useI18n();
  const hw = selected?.[0] || '';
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
            <div className="flex items-center gap-2">
              <TangutSpeakButton text={hw} reading={selected[3] || selected[2]} />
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

          {hw && (
            <StaticPhilologyCard
              headword={hw}
              onLookupGlyph={onLookupQuery}
              onFindSimilar={onFindSimilar}
              onOpenCangjie={onOpenCangjie}
            />
          )}

          {hw && (
            <StaticDictLinkedCards
              headword={hw}
              onSelectQuery={onLookupQuery}
              onOpenBuddhist={onOpenBuddhist}
              onOpenVerbs={onOpenVerbs}
            />
          )}

          {hanEntries.map((rec, idx) => (
            <div key={idx} className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                {t('韓小忙《西夏文詞典》', 'Han Xiaomang Tangut Dictionary')} {rec.sp ? `· ${rec.sp}` : ''}
              </div>
              {rec.gs && <p className="text-sm m-0">{rec.gs}</p>}
              {rec.sh && <div className="text-xs script-safe" style={{ color: 'var(--text-secondary)' }}><strong>{t('字形：', 'Glyph: ')}</strong>{rec.sh}</div>}
              {rec.ph && <div className="text-xs script-safe" style={{ color: 'var(--text-secondary)' }}><strong>{t('音韻：', 'Phonology: ')}</strong>{rec.ph}</div>}
              {(rec.d?.sn || []).map((sn, sIdx) => (
                <div key={sIdx} className="space-y-1.5 pl-2 border-l-2" style={{ borderColor: 'var(--border-accent)' }}>
                  <div className="text-xs font-medium">{sn.num ? `${sn.num} ` : ''}{sn.text}</div>
                  {(sn.examples || []).slice(0, 4).map((ex, eIdx) => {
                    const et = (ex.et || ex.tangut || '').trim();
                    return (
                      <StaticDictExampleRow
                        key={eIdx}
                        ex={ex}
                        pregloss={et ? preglossMap[et] : undefined}
                        onLoadPregloss={onLoadPregloss}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          ))}

          {liEntries.length > 0 && (
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                {t('李范文《夏漢字典》', 'Li Fanwen Tangut–Chinese Dictionary')}
              </div>
              {liEntries.map((li, idx) => (
                <div key={idx} className="space-y-1.5 text-xs">
                  {li.cn && <div>{li.cn}</div>}
                  {li.en && <div className="italic" style={{ color: 'var(--text-secondary)' }}>{li.en}</div>}
                  {(li.ex || []).slice(0, 3).map((ex, eIdx) => {
                    const et = (ex.et || ex.tangut || '').trim();
                    return (
                      <StaticDictExampleRow
                        key={eIdx}
                        ex={ex}
                        pregloss={et ? preglossMap[et] : undefined}
                        onLoadPregloss={onLoadPregloss}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
