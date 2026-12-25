import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  Filter,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  BUDDHIST_CATEGORY_META,
  BUDDHIST_STYLE_META,
  normalizeAsciiPhon,
  normalizeChineseQuery,
  type BuddhistCategory,
  type BuddhistStyle,
  type TangutBuddhistEntry,
  type TangutBuddhistStore,
} from '../utils/tangutBuddhistLexicon';
import { TangutSpeakButton } from './TangutSpeakButton';

interface TangutBuddhistLexiconPanelProps {
  store: TangutBuddhistStore | null;
  initialQuery?: string;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
}

const QUICK_BUDDHIST_SEARCHES = [
  { label: '出有壞 𗯵𘟣𗰛', q: '𗯵𘟣𗰛' },
  { label: '金剛 𗍥𘟙', q: '金剛' },
  { label: '比丘 𗩴𗄈', q: '比丘' },
  { label: '阿修羅', q: '阿修羅' },
  { label: '空行母', q: '空行' },
  { label: '秘密主', q: '秘密主' },
  { label: '正理 tshad ma', q: '正理' },
  { label: '明滿 𗭼𘏋', q: '明滿' },
];

export function TangutBuddhistEntryCard({
  entry,
  store,
  onSelectPair,
  onJumpToLexicon,
  onSendToGloss,
  compact = false,
}: {
  entry: TangutBuddhistEntry;
  store: TangutBuddhistStore | null;
  onSelectPair?: (tangut: string) => void;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const catMeta = BUDDHIST_CATEGORY_META[entry.cat] || BUDDHIST_CATEGORY_META.prajna;
  const styleMeta = BUDDHIST_STYLE_META[entry.st] || BUDDHIST_STYLE_META.general;
  const charLen = Array.from(entry.t).length;

  return (
    <div
      className="rounded-xl p-3.5 space-y-2.5 transition"
      style={{
        backgroundColor: entry.ma2022
          ? 'rgba(245, 158, 11, 0.045)'
          : 'rgba(255, 255, 255, 0.025)',
        border: entry.ma2022
          ? '1px solid rgba(245, 158, 11, 0.28)'
          : '1px solid var(--border-hairline)',
      }}
    >
      {/* Header Row: Tangut compound + Speak + Badges + Actions */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="leading-none script-safe"
            style={{
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              fontSize: compact ? '24px' : '28px',
              color: 'var(--text-primary)',
            }}
          >
            {entry.t}
          </span>
          <TangutSpeakButton text={entry.t} reading={entry.ghc || entry.gx} compact label="朗讀" />
          <div className="flex flex-wrap items-center gap-1.5">
            {!entry.inHan && (
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.16)',
                  color: '#6ee7b7',
                  border: '1px solid rgba(52, 211, 153, 0.28)',
                }}
                title={t('韓小忙《西夏文詞典》未單獨收錄此複詞，由佛教語料與閱讀器補錄', 'Not indexed as a standalone headword in Han Xiaomang')}
              >
                {t('補錄新詞', 'New Compound')}
              </span>
            )}
            {entry.ma2022 && (
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.18)',
                  color: '#fbbf24',
                }}
                title="收錄自麻曉芳（2022）〈漢藏佛教融合背景下西夏佛經的藏式特徵〉"
              >
                {t('麻曉芳 2022', 'Ma 2022')}
              </span>
            )}
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-medium"
              style={{ backgroundColor: styleMeta.bg, color: styleMeta.color }}
            >
              {t(styleMeta.zh, styleMeta.en)}
            </span>
            <span
              className="px-1.5 py-0.5 rounded text-[10px]"
              style={{ backgroundColor: catMeta.bg, color: catMeta.color }}
            >
              {t(catMeta.zh, catMeta.en)}
            </span>
            <span
              className="px-1.5 py-0.5 rounded font-mono text-[10px]"
              style={{ backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}
            >
              {charLen}音節
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onJumpToLexicon(entry.t)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
            style={{ color: 'var(--accent)' }}
            title={t('跳轉至綜合辭書檢索拆解單字與例句', 'Look up in full dictionary')}
          >
            <BookOpen className="w-3 h-3" />
            <span>{t('查辭書', 'Dict')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSendToGloss(entry.t)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
            style={{ color: '#93c5fd' }}
            title={t('送至自動萊比錫標註工作台', 'Send to Glosser')}
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('標註', 'Gloss')}</span>
          </button>
        </div>
      </div>

      {/* Readings Row: GX202411 + GHC */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-mono">
        {entry.gx && (
          <span>
            <span style={{ color: 'var(--text-muted)' }}>GX </span>
            <span style={{ color: 'var(--accent)' }}>{entry.gx}</span>
          </span>
        )}
        {entry.ghc && (
          <span>
            <span style={{ color: 'var(--text-muted)' }}>GHC </span>
            <span style={{ color: 'var(--text-secondary)' }}>{entry.ghc}</span>
          </span>
        )}
        {entry.lit && (
          <span className="font-sans text-[11.5px]" style={{ color: '#fde68a' }}>
            {t('字面：', 'Lit: ')}
            {entry.lit}
          </span>
        )}
      </div>

      {/* Meaning Row: Chinese + Tibetan + Sanskrit + English */}
      <div className="space-y-1.5">
        <div className="text-[13.5px] font-medium leading-relaxed script-safe" style={{ color: 'var(--text-primary)' }}>
          {entry.zh}
        </div>
        {(entry.tib || entry.skt || entry.en) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            {entry.tib && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.1)',
                  border: '1px solid rgba(52, 211, 153, 0.22)',
                  color: '#6ee7b7',
                }}
              >
                <span className="font-sans text-[10px] opacity-80">藏</span>
                <span>{entry.tib}</span>
              </span>
            )}
            {entry.skt && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md italic"
                style={{
                  backgroundColor: 'rgba(167, 139, 250, 0.1)',
                  border: '1px solid rgba(167, 139, 250, 0.22)',
                  color: '#c4b5fd',
                }}
              >
                <span className="not-italic text-[10px] opacity-80">梵</span>
                <span>{entry.skt}</span>
              </span>
            )}
            {entry.en && (
              <span className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                {entry.en}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Paired Sino-Tibetan Variant Links */}
      {entry.pair && entry.pair.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t text-[11.5px]"
          style={{ borderColor: 'rgba(255,255,255,0.06)' }}
        >
          <span className="inline-flex items-center gap-1" style={{ color: '#fbbf24' }}>
            <ArrowLeftRight className="w-3 h-3" />
            <span>{t('漢藏對照異譯：', 'Paired Variant:')}</span>
          </span>
          {entry.pair.map((pTangut) => {
            const pEntry = store?.byTangut.get(pTangut);
            return (
              <button
                key={pTangut}
                type="button"
                onClick={() => (onSelectPair ? onSelectPair(pTangut) : onJumpToLexicon(pTangut))}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.26)',
                  color: 'var(--text-primary)',
                }}
              >
                <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '15px' }}>
                  {pTangut}
                </span>
                {pEntry && (
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {pEntry.lit || pEntry.zh.split('；')[0]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Philological Note */}
      {!compact && entry.note && (
        <div
          className="rounded-lg px-2.5 py-1.5 text-[11.5px] leading-relaxed script-safe"
          style={{
            backgroundColor: 'rgba(231, 201, 138, 0.06)',
            border: '1px solid rgba(231, 201, 138, 0.16)',
            color: 'var(--text-secondary)',
          }}
        >
          {entry.note}
        </div>
      )}

      {/* Corpus Example */}
      {!compact && entry.ex && (
        <div
          className="rounded-lg px-2.5 py-2 space-y-1 text-[11.5px]"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.22)',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <div
            className="text-[14.5px] leading-relaxed script-safe"
            style={{
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              color: 'var(--text-primary)',
            }}
          >
            {entry.ex.tangut}
          </div>
          <div style={{ color: 'var(--text-secondary)' }}>{entry.ex.chinese}</div>
        </div>
      )}

      {/* Sources Footer */}
      {entry.src && entry.src.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
          <span>{t('出處：', 'Source:')}</span>
          {entry.src.slice(0, compact ? 2 : 4).map((s) => (
            <span
              key={s}
              className="px-1.5 py-0.5 rounded"
              style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function TangutBuddhistLexiconPanel({
  store,
  initialQuery = '',
  onJumpToLexicon,
  onSendToGloss,
}: TangutBuddhistLexiconPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [styleFilter, setStyleFilter] = useState<'all' | 'ma2022' | 'new' | BuddhistStyle>('all');
  const [catFilter, setCatFilter] = useState<'all' | BuddhistCategory>('all');
  const [lenFilter, setLenFilter] = useState<'all' | '2' | '3' | '4+'>('all');
  const [visibleCount, setVisibleCount] = useState(36);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setVisibleCount(36);
    }
  }, [initialQuery]);

  const filtered = useMemo(() => {
    if (!store) return [];
    const q = query.trim();
    const qZh = normalizeChineseQuery(q);
    const qPhon = normalizeAsciiPhon(q);
    const isTangut = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(q);

    const out: Array<{ entry: TangutBuddhistEntry; score: number }> = [];
    for (const item of store.searchIndex) {
      const e = item.entry;
      if (styleFilter === 'ma2022' && !e.ma2022) continue;
      if (styleFilter === 'new' && e.inHan) continue;
      if (
        styleFilter !== 'all' &&
        styleFilter !== 'ma2022' &&
        styleFilter !== 'new' &&
        e.st !== styleFilter
      ) {
        continue;
      }
      if (catFilter !== 'all' && e.cat !== catFilter) continue;

      const cLen = Array.from(e.t).length;
      if (lenFilter === '2' && cLen !== 2) continue;
      if (lenFilter === '3' && cLen !== 3) continue;
      if (lenFilter === '4+' && cLen < 4) continue;

      let score = 0;
      if (!q) {
        score = (e.ma2022 ? 500 : 0) + (!e.inHan ? 40 : 0) + Math.min(e.freq, 100);
      } else if (e.t === q) {
        score = 2000;
      } else if (isTangut && e.t.includes(q)) {
        score = 1200 + (e.t.startsWith(q) ? 100 : 0);
      } else if (isTangut && q.includes(e.t)) {
        score = 900;
      } else if (qZh && item.zhNorm.includes(qZh)) {
        const zhHead = normalizeChineseQuery(`${e.zh} ${e.lit || ''}`);
        score = zhHead.includes(qZh) ? 1000 : 600;
      } else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) {
        score = 700;
      } else {
        continue;
      }
      out.push({ entry: e, score });
    }
    if (q) {
      out.sort((a, b) => b.score - a.score);
    }
    return out.map((x) => x.entry);
  }, [store, query, styleFilter, catFilter, lenFilter]);

  if (!store) {
    return (
      <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {t('正在載入《西夏語佛教詞彙庫》…', 'Loading Tangut Buddhist Lexicon…')}
      </div>
    );
  }

  const visibleEntries = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-4">
      {/* Banner & Summary Metrics */}
      <div
        className="rounded-xl p-3.5 space-y-2.5"
        style={{
          backgroundColor: 'rgba(245, 158, 11, 0.05)',
          border: '1px solid rgba(245, 158, 11, 0.24)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-[14px] font-semibold" style={{ color: 'var(--accent)' }}>
              {t('《西夏語佛教詞彙庫》——佛教複合詞與漢藏雙軌術語專庫', 'Tangut Buddhist Lexicon — Polysyllabic Compounds & Sino-Tibetan Terminology')}
            </div>
            <p className="text-[11.5px] m-0 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t(
                '針對世俗文獻為主之傳統詞典的盲區，系統整理自閱讀器佛典文獻、平行對勘語料庫、語法知識庫及麻曉芳（2022）〈漢藏佛教融合背景下西夏佛經的藏式特徵〉，涵蓋藏式意譯詞、漢式音譯詞與量論／密教／般若多音節複合詞。',
                'Bridges the gap in secular-focused Tangut dictionaries by indexing polysyllabic Buddhist compounds from your Reader, parallel editions, grammar KB, and Ma Xiaofang (2022), comparing Tibetan-style calques vs. Sinitic-based loans.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono shrink-0">
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}>
              共 {store.meta.totalEntries} 詞條
            </span>
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}>
              補錄新詞 {store.meta.newNotInHan}
            </span>
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24' }}>
              麻曉芳 2022 · {store.meta.ma2022Entries}
            </span>
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(167, 139, 250, 0.14)', color: '#c4b5fd' }}>
              藏 {store.meta.withTibetan} · 梵 {store.meta.withSanskrit}
            </span>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(36);
            }}
            placeholder={t(
              '檢索西夏文佛教複合詞（如 𗯵𘟣𗰛、𗍥𘟙）、漢文術語（如 出有壞、空行母、秘密主）、藏文 Wylie（如 bcom ldan、rdo rje）、梵文（如 vajra、asura）或擬音…',
              'Search Tangut Buddhist compounds, Chinese terms, Tibetan Wylie (bcom ldan, rdo rje), Sanskrit (vajra, asura), or GX/GHC readings…',
            )}
            className="w-full bg-transparent text-[13.5px] outline-none script-safe"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="ghost-btn p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Examples */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: 'var(--text-muted)' }}>{t('常用檢索：', 'Quick:')}</span>
          {QUICK_BUDDHIST_SEARCHES.map((item) => (
            <button
              key={item.q}
              type="button"
              onClick={() => {
                setQuery(item.q);
                setStyleFilter('all');
                setCatFilter('all');
                setLenFilter('all');
              }}
              className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
              style={{
                backgroundColor: 'rgba(255,255,255,0.045)',
                color: 'var(--text-secondary)',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters: Translation Tradition + Semantic Category + Syllable Length */}
      <div className="space-y-2 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 mr-1" style={{ color: 'var(--text-muted)' }}>
            <Filter className="w-3 h-3" />
            <span>{t('譯經體系：', 'Tradition:')}</span>
          </span>
          {(
            [
              { id: 'all' as const, label: t(`全部 (${store.meta.totalEntries})`, `All (${store.meta.totalEntries})`) },
              { id: 'ma2022' as const, label: t(`麻曉芳 2022 專題 (${store.meta.ma2022Entries})`, `Ma 2022 (${store.meta.ma2022Entries})`) },
              { id: 'bilingual-pair' as const, label: t('漢藏雙譯對照', 'Sino-Tibetan Pairs') },
              { id: 'tibetan-calque' as const, label: t('藏式意譯詞', 'Tibetan Calques') },
              { id: 'sinitic-loan' as const, label: t('漢式音譯·直譯', 'Sinitic-Based') },
              { id: 'new' as const, label: t(`韓氏未收補錄 (${store.meta.newNotInHan})`, `New / Not in Han (${store.meta.newNotInHan})`) },
            ]
          ).map((f) => {
            const active = styleFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setStyleFilter(f.id);
                  setVisibleCount(36);
                }}
                className="px-2.5 py-1 rounded-lg cursor-pointer transition border"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>{t('佛學門類：', 'Domain:')}</span>
            <button
              type="button"
              onClick={() => {
                setCatFilter('all');
                setVisibleCount(36);
              }}
              className="px-2 py-0.5 rounded-md cursor-pointer transition border text-[11px]"
              style={{
                backgroundColor: catFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
                borderColor: catFilter === 'all' ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: catFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {t('全部門類', 'All Domains')}
            </button>
            {(Object.keys(BUDDHIST_CATEGORY_META) as BuddhistCategory[]).map((catKey) => {
              const meta = BUDDHIST_CATEGORY_META[catKey];
              const cnt = store.meta.categories[catKey] || 0;
              if (cnt === 0) return null;
              const active = catFilter === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => {
                    setCatFilter(catKey);
                    setVisibleCount(36);
                  }}
                  className="px-2 py-0.5 rounded-md cursor-pointer transition border text-[11px]"
                  style={{
                    backgroundColor: active ? meta.bg : 'transparent',
                    borderColor: active ? meta.color : 'var(--border-hairline)',
                    color: active ? meta.color : 'var(--text-secondary)',
                  }}
                >
                  {t(meta.zh, meta.en)} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 text-[11px]">
            <span style={{ color: 'var(--text-muted)' }}>{t('字長：', 'Len:')}</span>
            {(['all', '2', '3', '4+'] as const).map((lf) => (
              <button
                key={lf}
                type="button"
                onClick={() => {
                  setLenFilter(lf);
                  setVisibleCount(36);
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer border"
                style={{
                  backgroundColor: lenFilter === lf ? 'var(--accent-soft)' : 'transparent',
                  borderColor: lenFilter === lf ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: lenFilter === lf ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {lf === 'all' ? '全部' : lf === '4+' ? '4+字' : `${lf}字`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
        <span>
          {t(`符合條件的佛教詞條：${filtered.length} 條`, `Matching Buddhist entries: ${filtered.length}`)}
        </span>
        {(query || styleFilter !== 'all' || catFilter !== 'all' || lenFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStyleFilter('all');
              setCatFilter('all');
              setLenFilter('all');
            }}
            className="underline cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            {t('重設篩選', 'Reset filters')}
          </button>
        )}
      </div>

      {/* Entry Cards Grid */}
      {visibleEntries.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center text-xs"
          style={{
            backgroundColor: 'rgba(255,255,255,0.02)',
            border: '1px dashed var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          {t('查無符合條件的西夏語佛教詞條，請嘗試更換關鍵字或重設篩選。', 'No matching Buddhist entries found.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {visibleEntries.map((entry) => (
            <TangutBuddhistEntryCard
              key={entry.t}
              entry={entry}
              store={store}
              onSelectPair={(pairTangut) => {
                setQuery(pairTangut);
                setStyleFilter('all');
                setCatFilter('all');
                setLenFilter('all');
              }}
              onJumpToLexicon={onJumpToLexicon}
              onSendToGloss={onSendToGloss}
            />
          ))}
        </div>
      )}

      {/* Load More Button */}
      {filtered.length > visibleCount && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + 40)}
            className="ghost-btn inline-flex items-center gap-1.5 px-4 py-2 text-[12px] cursor-pointer border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent)',
            }}
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>
              {t(
                `載入更多佛教詞條（已顯示 ${visibleCount} / ${filtered.length}）`,
                `Load more (${visibleCount} / ${filtered.length})`,
              )}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
