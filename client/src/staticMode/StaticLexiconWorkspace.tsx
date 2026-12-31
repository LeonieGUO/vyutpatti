import { lazy, Suspense, useEffect, useState } from 'react';
import {
  BookOpen,
  GitBranch,
  Grid3X3,
  Languages,
  Layers,
  Loader2,
  PenTool,
  ScanSearch,
  ScrollText,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import {
  loadTangutBuddhistLexicon,
  type TangutBuddhistStore,
} from '../utils/tangutBuddhistLexicon';
import { tangutSynth, type TangutPhonSystem, type TangutSynthPrefs, type TangutVoiceGender } from '../utils/tangutSynth';
import { loadTangutVerbDict, type TangutVerbStore } from '../utils/tangutVerbDict';
import { StaticChineseReversePanel } from './StaticChineseReversePanel';
import { StaticRadicalLookupPanel } from './StaticRadicalLookupPanel';
import { StaticShardedDictPanel } from './StaticShardedDictPanel';
import { StaticSimilarGlyphsPanel } from './StaticSimilarGlyphsPanel';

const TangutBuddhistLexiconPanel = lazy(() =>
  import('../components/TangutBuddhistLexiconPanel').then((m) => ({
    default: m.TangutBuddhistLexiconPanel,
  })),
);
const TangutVerbDictPanel = lazy(() =>
  import('../components/TangutVerbDictPanel').then((m) => ({
    default: m.TangutVerbDictPanel,
  })),
);
const TangutWenhaiPanel = lazy(() =>
  import('../components/TangutWenhaiPanel').then((m) => ({
    default: m.TangutWenhaiPanel,
  })),
);
const TangutHandwritingPanel = lazy(() =>
  import('../components/TangutHandwritingPanel').then((m) => ({
    default: m.TangutHandwritingPanel,
  })),
);
const TangutFanqieChainsPanel = lazy(() =>
  import('../components/TangutFanqieChainsPanel').then((m) => ({
    default: m.TangutFanqieChainsPanel,
  })),
);
const TangutRhymeChartPanel = lazy(() =>
  import('../components/TangutRhymeChartPanel').then((m) => ({
    default: m.TangutRhymeChartPanel,
  })),
);

export type LexiconModeId =
  | 'general'
  | 'buddhist'
  | 'verbs'
  | 'wenhai'
  | 'chains'
  | 'rhymes'
  | 'draw'
  | 'radical'
  | 'similar'
  | 'chinese';

export function StaticLexiconWorkspace({
  mode,
  query,
  onChangeMode,
  onChangeQuery,
}: {
  mode: LexiconModeId;
  query: string;
  onChangeMode: (m: LexiconModeId) => void;
  onChangeQuery: (q: string) => void;
}) {
  const { t } = useI18n();
  const [buddhistStore, setBuddhistStore] = useState<TangutBuddhistStore | null>(null);
  const [verbStore, setVerbStore] = useState<TangutVerbStore | null>(null);
  const [synthPrefs, setSynthPrefs] = useState<TangutSynthPrefs>(() => tangutSynth.getPrefs());

  useEffect(() => {
    let active = true;
    if (mode === 'buddhist' && !buddhistStore) {
      void loadTangutBuddhistLexicon().then((s) => {
        if (active && s) setBuddhistStore(s);
      });
    } else if (mode === 'verbs' && !verbStore) {
      void loadTangutVerbDict().then((s) => {
        if (active && s) setVerbStore(s);
      });
    }
    return () => {
      active = false;
    };
  }, [mode, buddhistStore, verbStore]);

  const updateAudio = (patch: Partial<TangutSynthPrefs>) => {
    setSynthPrefs(tangutSynth.setPrefs(patch));
  };

  const jumpToGeneral = (q: string) => {
    onChangeQuery(q);
    onChangeMode('general');
  };

  const jumpToSimilar = (ch: string) => {
    onChangeQuery(ch);
    onChangeMode('similar');
  };

  const primaryModes: Array<{ id: LexiconModeId; zh: string; en: string; icon: typeof BookOpen }> = [
    { id: 'general', zh: '綜合辭書檢索', en: 'General Lookup', icon: BookOpen },
    {
      id: 'buddhist',
      zh: `佛教詞彙庫 (${PROJECT_STATS.counts.buddhistEntries.toLocaleString()})`,
      en: `Buddhist (${PROJECT_STATS.counts.buddhistEntries.toLocaleString()})`,
      icon: ScrollText,
    },
    {
      id: 'verbs',
      zh: `動詞檢索 Verbinator (${PROJECT_STATS.counts.verbEntries})`,
      en: `Verbinator (${PROJECT_STATS.counts.verbEntries})`,
      icon: Sparkles,
    },
    { id: 'wenhai', zh: '《文海》查字', en: 'Wenhai', icon: BookOpen },
    { id: 'chains', zh: '反切系聯', en: 'Fanqie Chains', icon: GitBranch },
    { id: 'rhymes', zh: '105 韻圖', en: 'Rhyme Chart', icon: Grid3X3 },
  ];

  const lookupModes: Array<{ id: LexiconModeId; zh: string; en: string; icon: typeof BookOpen }> = [
    { id: 'draw', zh: '手寫查字 v2', en: 'Handwriting v2', icon: PenTool },
    { id: 'radical', zh: `方位構件 (${PROJECT_STATS.counts.radicals})`, en: `Radicals (${PROJECT_STATS.counts.radicals})`, icon: Layers },
    { id: 'similar', zh: '形近字檢索', en: 'Similar Glyphs', icon: ScanSearch },
    { id: 'chinese', zh: `漢義反查 (${PROJECT_STATS.counts.wordEntries.toLocaleString()} 複詞)`, en: `CN/EN Reverse (${PROJECT_STATS.counts.wordEntries.toLocaleString()})`, icon: Languages },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            {t('西夏語字詞檢索（十模態語文學工作區）', 'Tangut Lexicon & Verbinator (10-Mode Workspace)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              `韓小忙（${PROJECT_STATS.counts.hanEntries.toLocaleString()}）· 李範文（4,505）· 佛教詞彙（${PROJECT_STATS.counts.buddhistEntries.toLocaleString()}）· Verbinator（${PROJECT_STATS.counts.verbEntries}）· 複詞（${PROJECT_STATS.counts.wordEntries.toLocaleString()}）· 742 部件 · 文海反切韻圖`,
              `Han (${PROJECT_STATS.counts.hanEntries.toLocaleString()}) · Li (4,505) · Buddhist (${PROJECT_STATS.counts.buddhistEntries.toLocaleString()}) · Verbinator (${PROJECT_STATS.counts.verbEntries}) · Compounds (${PROJECT_STATS.counts.wordEntries.toLocaleString()}) · 742 Radicals · Wenhai`,
            )}
          </p>
        </div>

        {/* Tangut-Dhvani Articulatory Speech Control Bar */}
        <div
          className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px]"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
        >
          <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--accent)' }}>
            <Volume2 className="w-3.5 h-3.5" />
            <span>Dhvani</span>
          </span>
          {(['gx202411', 'ghc'] as TangutPhonSystem[]).map((sys) => (
            <button
              key={sys}
              type="button"
              onClick={() => updateAudio({ system: sys })}
              className="px-1.5 py-0.5 rounded border cursor-pointer font-mono"
              style={{
                backgroundColor: synthPrefs.system === sys ? 'var(--accent-soft)' : 'transparent',
                borderColor: synthPrefs.system === sys ? 'var(--border-accent)' : 'transparent',
                color: synthPrefs.system === sys ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {sys === 'gx202411' ? 'GX' : 'GHC'}
            </button>
          ))}
          <span style={{ color: 'var(--border-subtle)' }}>|</span>
          {(['male', 'female'] as TangutVoiceGender[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => updateAudio({ voice: v })}
              className="px-1.5 py-0.5 rounded border cursor-pointer"
              style={{
                backgroundColor: synthPrefs.voice === v ? 'var(--accent-soft)' : 'transparent',
                borderColor: synthPrefs.voice === v ? 'var(--border-accent)' : 'transparent',
                color: synthPrefs.voice === v ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {v === 'male' ? t('男聲', 'M') : t('女聲', 'F')}
            </button>
          ))}
          <span style={{ color: 'var(--border-subtle)' }}>|</span>
          {[
            { r: 0.85, zh: '慢', en: '0.85×' },
            { r: 1.0, zh: '常', en: '1×' },
            { r: 1.15, zh: '快', en: '1.15×' },
          ].map((spd) => (
            <button
              key={spd.r}
              type="button"
              onClick={() => updateAudio({ rate: spd.r })}
              className="px-1.5 py-0.5 rounded border cursor-pointer"
              style={{
                backgroundColor: Math.abs(synthPrefs.rate - spd.r) < 0.05 ? 'var(--accent-soft)' : 'transparent',
                borderColor: Math.abs(synthPrefs.rate - spd.r) < 0.05 ? 'var(--border-accent)' : 'transparent',
                color: Math.abs(synthPrefs.rate - spd.r) < 0.05 ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {t(spd.zh, spd.en)}
            </button>
          ))}
        </div>
      </div>

      {/* Primary 6 + Secondary 4 Lexicon Mode Tabs */}
      <div className="space-y-2 border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lexicon primary modes">
          {primaryModes.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-lex-mode={m.id}
                onClick={() => onChangeMode(m.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t(m.zh, m.en)}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lexicon specialized lookup modes">
          <span className="text-[11px] mr-1" style={{ color: 'var(--text-muted)' }}>{t('進階查字：', 'Lookup Tools:')}</span>
          {lookupModes.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-lex-mode={m.id}
                onClick={() => onChangeMode(m.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border cursor-pointer transition"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t(m.zh, m.en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <Suspense
        fallback={
          <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>{t('載入詞典模組中…', 'Loading lexicon module…')}</span>
          </div>
        }
      >
        {mode === 'general' && (
          <StaticShardedDictPanel
            initialQuery={query}
            onFindSimilar={jumpToSimilar}
            onOpenWenhai={(ch) => {
              onChangeQuery(ch);
              onChangeMode('wenhai');
            }}
            onOpenBuddhist={(q) => {
              onChangeQuery(q);
              onChangeMode('buddhist');
            }}
            onOpenVerbs={(q) => {
              onChangeQuery(q);
              onChangeMode('verbs');
            }}
          />
        )}
        {mode === 'buddhist' && (
          <TangutBuddhistLexiconPanel
            store={buddhistStore}
            initialQuery={query}
            onJumpToLexicon={jumpToGeneral}
            onSendToGloss={jumpToGeneral}
          />
        )}
        {mode === 'verbs' && (
          <TangutVerbDictPanel
            store={verbStore}
            initialQuery={query}
            onJumpToLexicon={jumpToGeneral}
            onSendToGloss={jumpToGeneral}
          />
        )}
        {mode === 'wenhai' && <TangutWenhaiPanel externalQuery={query} onJumpToLexicon={jumpToGeneral} />}
        {mode === 'chains' && <TangutFanqieChainsPanel onSelectChar={jumpToGeneral} />}
        {mode === 'rhymes' && <TangutRhymeChartPanel onSelectChar={jumpToGeneral} />}
        {mode === 'draw' && (
          <TangutHandwritingPanel onSelectChar={jumpToGeneral} onSendToGloss={jumpToGeneral} />
        )}
        {mode === 'radical' && (
          <StaticRadicalLookupPanel onSelectGlyph={jumpToGeneral} onFindSimilar={jumpToSimilar} />
        )}
        {mode === 'similar' && (
          <StaticSimilarGlyphsPanel initialGlyph={query} onSelectGlyph={jumpToGeneral} />
        )}
        {mode === 'chinese' && <StaticChineseReversePanel onSelectGlyph={jumpToGeneral} />}
      </Suspense>
    </div>
  );
}
