import { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert, ShieldCheck, Layers } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  getTangutTierMeta,
  TANGUT_TIER_ORDER,
  type TangutCorpusTier,
} from '../utils/tangutCorpusTier';

interface TangutCorpusTierBadgeProps {
  tier: TangutCorpusTier;
  compact?: boolean;
  showPriorityHint?: boolean;
}

export function TangutCorpusTierBadge({
  tier,
  compact = false,
  showPriorityHint = false,
}: TangutCorpusTierBadgeProps) {
  const { t } = useI18n();
  const meta = getTangutTierMeta(tier);
  const label = compact
    ? t(meta.rankLabelZh, meta.rankLabelEn)
    : t(meta.shortLabelZh, meta.shortLabelEn);
  const tooltip = t(
    `${meta.fullLabelZh}\n${meta.descZh}\n提示：${meta.cautionZh}`,
    `${meta.fullLabelEn}\n${meta.descEn}\nNote: ${meta.cautionEn}`,
  );

  return (
    <span
      className="inline-flex items-center gap-1 rounded-md font-medium shrink-0 select-none"
      style={{
        backgroundColor: meta.bg,
        color: meta.fg,
        border: `1px solid ${meta.border}`,
        padding: compact ? '1px 6px' : '2px 7px',
        fontSize: compact ? '10px' : '11px',
        lineHeight: 1.35,
      }}
      title={tooltip}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dot }}
      />
      <span>{label}</span>
      {showPriorityHint && (
        <span className="opacity-80 font-normal hidden sm:inline">
          · {t(meta.priorityZh, meta.priorityEn)}
        </span>
      )}
    </span>
  );
}

interface TangutCorpusTierNoticeProps {
  tier: TangutCorpusTier;
  sourceName?: string;
}

export function TangutCorpusTierNotice({ tier, sourceName }: TangutCorpusTierNoticeProps) {
  const { t } = useI18n();
  const meta = getTangutTierMeta(tier);
  const Icon = tier === 3 ? ShieldCheck : ShieldAlert;

  return (
    <div
      className="rounded-xl px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] leading-relaxed"
      style={{
        backgroundColor: meta.bg,
        border: `1px solid ${meta.border}`,
        color: 'var(--text-secondary)',
      }}
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" style={{ color: meta.fg }} />
      <div className="space-y-0.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold" style={{ color: meta.fg }}>
            {t(meta.fullLabelZh, meta.fullLabelEn)}
          </span>
          {sourceName && (
            <span className="text-[11px] opacity-80 truncate" style={{ color: 'var(--text-primary)' }}>
              — {sourceName}
            </span>
          )}
        </div>
        <div style={{ color: 'var(--text-secondary)' }}>
          {t(meta.cautionZh, meta.cautionEn)}
        </div>
      </div>
    </div>
  );
}

interface TangutCorpusTierGuideProps {
  defaultOpen?: boolean;
}

export function TangutCorpusTierGuide({ defaultOpen = false }: TangutCorpusTierGuideProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.024)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer transition hover:bg-white/[0.02]"
      >
        <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
          <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {t('黨項語語料可驗性三級分層告知', 'Tangut Corpus 3-Tier Verifiability Hierarchy')}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t('（數字愈高，詞彙與語法考證優先級愈高：', '(Higher tier = higher evidential priority: ')}
          </span>
          <span className="inline-flex flex-wrap items-center gap-1">
            <TangutCorpusTierBadge tier={3} compact />
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>&gt;</span>
            <TangutCorpusTierBadge tier={2} compact />
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>&gt;</span>
            <TangutCorpusTierBadge tier={1} compact />
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t('）', ')')}
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 text-[11px] shrink-0"
          style={{ color: 'var(--accent)' }}
        >
          <span>{open ? t('收起說明', 'Hide') : t('展開方法論說明', 'Methodology')}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {open && (
        <div
          className="px-3.5 pb-3.5 pt-2.5 border-t space-y-2.5 text-[11.5px] leading-relaxed"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <p className="m-0" style={{ color: 'var(--text-secondary)' }}>
            {t(
              '本語料庫與詞典例句均標註文獻「可驗性等級」，提醒讀者在考證西夏語詞彙（尤其是雙音節詞、疊詞）與語法範疇時區分證據權重：前人對單音節語素已多有覆蓋，而雙音節詞與句法規律唯有透過三類平行佛典語料方具最高可證偽性。',
              'Every corpus source and dictionary citation is tagged by evidential verifiability tier so readers can weigh lexical (especially disyllabic/reduplicated) and grammatical evidence accurately: Tier 3 Buddhist parallel texts provide the primary falsifiable benchmark.',
            )}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {TANGUT_TIER_ORDER.map((tierNum) => {
              const m = getTangutTierMeta(tierNum);
              return (
                <div
                  key={tierNum}
                  className="rounded-lg p-2.5 space-y-1"
                  style={{
                    backgroundColor: m.bg,
                    border: `1px solid ${m.border}`,
                  }}
                >
                  <div className="font-semibold text-[12px]" style={{ color: m.fg }}>
                    {t(m.fullLabelZh, m.fullLabelEn)}
                  </div>
                  <div className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    {t(m.priorityZh, m.priorityEn)}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {t(m.descZh, m.descEn)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
