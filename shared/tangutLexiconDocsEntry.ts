import {
  filterAndRankBuddhistEntries,
  filterAndRankVerbEntries,
  LEXICON_STATUS_META,
  normalizeAsciiPhon,
  normalizeChineseQuery,
  SIMP_TO_TRAD,
} from './tangutLexiconCore';

const api = {
  LEXICON_STATUS_META,
  SIMP_TO_TRAD,
  normalizeChineseQuery,
  normalizeAsciiPhon,
  filterAndRankBuddhistEntries,
  filterAndRankVerbEntries,
};

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).VyutpattiLexiconCore = api;
}

export default api;
