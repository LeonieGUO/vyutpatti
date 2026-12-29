import { useState } from 'react';
import { Check, Quote } from 'lucide-react';
import {
  buildEntryCitation,
  type EntryCitationInput,
} from '../../../shared/provenanceAndCitation';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';

export interface CopyCitationButtonProps extends Omit<EntryCitationInput, 'appVersion'> {
  compact?: boolean;
  className?: string;
}

export function CopyCitationButton({
  compact = false,
  className = '',
  datasetVersion,
  ...citationInput
}: CopyCitationButtonProps) {
  const { lang, t } = useI18n();
  const [copied, setCopied] = useState(false);

  const citation = buildEntryCitation({
    ...citationInput,
    appVersion: PROJECT_STATS.appVersion,
    datasetVersion: datasetVersion || `v${PROJECT_STATS.appVersion}`,
  });

  const handleCopy = async () => {
    const text = lang === 'en' ? citation.plainTextEn : citation.plainTextZh;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1700);
    } catch {
      // Fallback for non-secure contexts
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 1700);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className={`inline-flex items-center gap-1 rounded-lg cursor-pointer transition hover:opacity-90 ${
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11px]'
      } ${className}`}
      style={{
        backgroundColor: copied ? 'var(--status-verified-bg)' : 'rgba(255, 255, 255, 0.05)',
        border: `1px solid ${copied ? 'var(--status-verified-border)' : 'var(--border-hairline)'}`,
        color: copied ? 'var(--status-verified-fg)' : 'var(--text-secondary)',
      }}
      title={`${t('複製條目引文', 'Copy entry citation')} · ${citation.stableId}`}
    >
      {copied ? <Check className="w-3 h-3" /> : <Quote className="w-3 h-3" />}
      <span>{copied ? t('已複製引文', 'Cited') : t('複製引文', 'Cite')}</span>
    </button>
  );
}
