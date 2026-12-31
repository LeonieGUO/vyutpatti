import type { LexiconVerificationStatus } from '../../../shared/tangutLexiconCore';

export interface LexiconStatusBadgeStyle {
  zh: string;
  en: string;
  fg: string;
  bg: string;
  border: string;
}

export const LEXICON_STATUS_BADGE_META: Record<LexiconVerificationStatus, LexiconStatusBadgeStyle> = {
  verified: {
    zh: '已審定',
    en: 'Verified',
    fg: 'var(--status-verified-fg)',
    bg: 'var(--status-verified-bg)',
    border: 'var(--status-verified-border)',
  },
  scholarly: {
    zh: '文獻引證',
    en: 'Scholarly',
    fg: 'var(--status-info-fg)',
    bg: 'var(--status-info-bg)',
    border: 'var(--status-info-border)',
  },
  draft: {
    zh: '待核初稿',
    en: 'Draft',
    fg: 'var(--status-warn-fg)',
    bg: 'var(--status-warn-bg)',
    border: 'var(--status-warn-border)',
  },
};
