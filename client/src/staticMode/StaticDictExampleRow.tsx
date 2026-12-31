import { Sparkles } from 'lucide-react';
import type { DictExampleRecord, PreglossTuple } from '../../../shared/contracts/philologyAdapter';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { useI18n } from '../i18n';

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
  return (
    <div
      className="rounded-lg p-2.5 border text-xs space-y-1.5"
      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
    >
      {et && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm script-safe font-medium" style={{ color: 'var(--text-primary)' }}>
            {et}
          </span>
          <div className="flex items-center gap-1.5">
            <TangutSpeakButton text={et} compact />
            {pregloss === undefined && (
              <button
                type="button"
                onClick={() => onLoadPregloss(et)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
              >
                <Sparkles className="w-3 h-3" />
                {t('逐詞釋讀', 'Gloss')}
              </button>
            )}
          </div>
        </div>
      )}
      {ex.ez && <div style={{ color: 'var(--text-secondary)' }}>{ex.ez}</div>}
      {ex.citation && (
        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {ex.book ? `${ex.book} · ` : ''}
          {ex.citation}
        </div>
      )}
      {pregloss && pregloss[0]?.length > 0 && (
        <div className="pt-1.5 border-t space-y-1" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex flex-wrap gap-2">
            {pregloss[0].map(([gla, glb, glc], idx) => (
              <div key={idx} className="inline-flex flex-col px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5">
                <span className="script-safe text-xs font-medium">{gla}</span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
              </div>
            ))}
          </div>
          {pregloss[1] && (
            <div className="text-[11px] italic" style={{ color: 'var(--text-secondary)' }}>
              {pregloss[1]}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
