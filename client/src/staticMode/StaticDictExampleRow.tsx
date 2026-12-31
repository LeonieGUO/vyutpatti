import type { DictExampleRecord, PreglossTuple } from '../../../shared/contracts/philologyAdapter';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { useI18n } from '../i18n';
import { StaticGlossExportBar } from './StaticGlossExportBar';

export function StaticDictExampleRow({
  ex,
  pregloss,
  onLoadPregloss,
}: {
  ex: DictExampleRecord;
  pregloss: PreglossTuple | null | undefined;
  onLoadPregloss: (et: string) => void;
}) {
  const { t } = useI18n();
  const et = (ex.et || ex.tangut || '').trim();
  if (!et) return null;

  return (
    <div
      className="rounded-lg p-2.5 text-xs space-y-1.5"
      style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-hairline)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm script-safe font-medium">{et}</span>
        <div className="flex items-center gap-1.5">
          <TangutSpeakButton text={et} compact />
          {pregloss === undefined && (
            <button
              type="button"
              onClick={() => onLoadPregloss(et)}
              className="px-2 py-0.5 rounded border text-[11px] cursor-pointer"
              style={{ borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
            >
              {t('載入萊比錫標註', 'Load Leipzig Gloss')}
            </button>
          )}
        </div>
      </div>
      {ex.ez && (
        <div style={{ color: 'var(--text-secondary)' }}>
          {ex.ez}
          {ex.book || ex.citation ? `（${ex.book || ex.citation}）` : ''}
        </div>
      )}
      {pregloss && (
        <div className="pt-1.5 border-t space-y-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex flex-wrap gap-2">
            {pregloss[0].map(([gla, glb, glc], idx) => (
              <div
                key={idx}
                className="inline-flex flex-col px-1.5 py-0.5 rounded"
                style={{ backgroundColor: 'var(--bg-card)' }}
              >
                <span className="script-safe font-medium">{gla}</span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
              </div>
            ))}
          </div>
          {pregloss[1] && <div style={{ color: 'var(--text-primary)' }}>{pregloss[1]}</div>}
          <StaticGlossExportBar gloss={{ ex: et, tokens: pregloss[0], ft: pregloss[1] || ex.ez || '' }} />
        </div>
      )}
      {pregloss === null && (
        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {t('此例句尚無預標註分片', 'No pre-computed gloss shard for this example')}
        </div>
      )}
    </div>
  );
}
