import type { HanScanPageRef } from '../../types';

export const GRAMMAR_CATEGORY_LABELS: Record<string, string> = {
  directional_prefix: '趨向前綴',
  verb_stem: '動詞詞幹交替',
  person_agreement: '人稱一致',
  case_marker: '格標記／助詞',
  converb: '連動詞／從句',
  negation_modality: '否定與情態',
  nominalization: '名物化',
  syntax: '句法與虛詞',
  lexicon: '詞彙與語素',
};

export const QUICK_EXAMPLES = [
  { label: '𗫂（TOP）', q: '𗫂' },
  { label: '𘂆（FOC/-2DU/-CONC）', q: '𘂆' },
  { label: '𗗙（AntiERG）', q: '𗗙' },
  { label: '𗏁𗴮（五界）', q: '𗏁𗴮' },
  { label: 'do（模糊擬音）', q: 'do' },
];

export function stepLiPage(pageId: string, delta: number, maxPage = 729): string | null {
  const m = pageId.toUpperCase().match(/^JXH(\d+)$/);
  if (!m) return null;
  const num = Number(m[1]) + delta;
  if (num < 0 || num > maxPage) return null;
  return `JXH${String(num).padStart(3, '0')}`;
}

export function formatHanPageCode(pageId: string): string {
  const m = pageId.match(/^v(\d+)_0*(\d+)$/i);
  if (!m) return pageId;
  return `第${m[1]}冊·圖${m[2]}`;
}

export interface ActiveScanState {
  dict: 'han' | 'li';
  pageId: string;
  label?: string;
  siblingPages?: HanScanPageRef[];
}
