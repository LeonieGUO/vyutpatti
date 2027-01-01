import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import type { HanIndexRow } from '../../../shared/contracts/philologyAdapter';
import { staticPhilologyAdapter } from '../adapters/staticAdapter';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { useI18n } from '../i18n';
import { loadTangutWords, type TangutWordTuple } from './StaticRadicalLookupPanel';

export function StaticChineseReversePanel({ onSelectGlyph }: { onSelectGlyph: (q: string) => void }) {
  const { t } = useI18n();
  const [hanIndex, setHanIndex] = useState<HanIndexRow[] | null>(null);
  const [words, setWords] = useState<TangutWordTuple[] | null>(null);
  const [query, setQuery] = useState('佛');

  useEffect(() => {
    let alive = true;
    void Promise.all([staticPhilologyAdapter.loadHanIndex(), loadTangutWords()])
      .then(([idx, w]) => {
        if (!alive) return;
        setHanIndex(idx);
        setWords(w);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const hitChars = useMemo(() => {
    if (!hanIndex || !q) return [];
    return hanIndex.filter((r) => r[1] === 0 && r[8].toLowerCase().includes(q)).slice(0, 48);
  }, [hanIndex, q]);

  const hitWords = useMemo(() => {
    if (!words || !q) return [];
    return words.filter((w) => w[4].toLowerCase().includes(q) || w[3].toLowerCase().includes(q)).slice(0, 48);
  }, [words, q]);

  if (!hanIndex || !words) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入 19,849 條西夏複音詞與單字釋義庫中…', 'Loading 19,849 Tangut compounds & glyph glosses…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('輸入中文或英文詞義反查單字與 19,849 複音詞（如 佛、智慧、口訣、water）…', 'Reverse-search by Chinese or English gloss across glyphs & 19,849 compounds…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {['佛', '智慧', '口訣', '勝幢', '法華', '天', '王', '善'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setQuery(sample)}
              className="px-2 py-1 rounded-lg border text-xs cursor-pointer"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {hitChars.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            {t(`對應西夏單字（韓小忙詞典 · ${hitChars.length} 筆）`, `Matching Tangut Glyphs (${hitChars.length})`)}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {hitChars.map((row) => (
              <button
                key={`${row[0]}-${row[4]}`}
                type="button"
                onClick={() => onSelectGlyph(row[0])}
                className="text-left rounded-xl p-2.5 border space-y-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-2xl script-safe">{row[0]}</span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>{row[3] || row[2]}</span>
                </div>
                <div className="text-[11px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{row[8]}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {hitWords.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            {t(`對應西夏複音詞（tangut_words · ${hitWords.length} 筆）`, `Matching Tangut Compounds (${hitWords.length})`)}
          </div>
          <div className="space-y-1.5">
            {hitWords.map(([word, gx, ghc, en, cn], idx) => (
              <div
                key={`${word}-${idx}`}
                className="rounded-xl p-2.5 border flex flex-wrap items-center justify-between gap-2"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectGlyph(word)}
                    className="text-xl script-safe font-medium bg-transparent border-0 p-0 cursor-pointer shrink-0"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {word}
                  </button>
                  <div className="min-w-0 text-xs">
                    <div className="font-mono" style={{ color: 'var(--accent)' }}>
                      {gx || '—'}{ghc ? ` · GHC ${ghc}` : ''}
                    </div>
                    <div className="truncate" style={{ color: 'var(--text-secondary)' }}>
                      {cn}{cn && en ? ' · ' : ''}<span className="italic">{en}</span>
                    </div>
                  </div>
                </div>
                <TangutSpeakButton text={word} reading={gx} compact />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
