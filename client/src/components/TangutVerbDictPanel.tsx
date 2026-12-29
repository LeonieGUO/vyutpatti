import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  Filter,
  GitBranch,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { normalizeAsciiPhon, normalizeChineseQuery } from '../utils/tangutBuddhistLexicon';
import {
  VERB_CLASS_META,
  VERB_DIR_FLEX_META,
  VERB_FRAME_META,
  VERB_TPL_SLOT_META,
  VERB_TR_META,
  VERB_VOL_META,
  type TangutVerbEntry,
  type TangutVerbStore,
  type VerbCaseFrame,
  type VerbDirFlex,
  type VerbMorphClass,
  type VerbTransitivity,
  type VerbVolitionality,
} from '../utils/tangutVerbDict';
import { TangutSpeakButton } from './TangutSpeakButton';

interface TangutVerbDictPanelProps {
  store: TangutVerbStore | null;
  initialQuery?: string;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
}

const QUICK_VERB_QUERIES = [
  { label: '𗓁/𗔘 聽聞(非自主)', q: '𗓁' },
  { label: '𘕎/𗨉 傾聽(自主)', q: '𘕎' },
  { label: '𘟀/𗐵 看見(非自主)', q: '𘟀' },
  { label: '𘃡/𗣬 +1 施用 APPL', q: '𘃡' },
  { label: '𗟻/𗠔 +3 使役 CAUS', q: '𗟻' },
  { label: '𗩱 模板外助動詞', q: '𗩱' },
  { label: '𘐉 釋放/派遣(協同表意)', q: '𘐉' },
  { label: '𗏰 抱(PFV/IPFV 𗞞)', q: '𗏰' },
  { label: '𗢏/𗈶 死(時制Σ₂/Σ₁)', q: '𗢏' },
  { label: '𗶹/𗶷 +2 伴隨運動', q: '𗶹' },
  { label: '𘓯/𘎾 給(三價次位格)', q: '𘓯' },
  { label: '𗍣↔𗧤 清濁交替', q: '𗍣' },
];

const VERB_TEMPLATE_SLOTS = [
  { slot: '-6, -5', group: 'infl_pre', zh: '方向 / TAME（13前綴，可連用）', glyphs: '𗈪/𗭊 𗱢/𘀆 𘙌/𘊐 𗋚/𗘯 𗌽/𘗐 𗞞/𘗐 𘙇/𗏺', click: [] as string[] },
  { slot: '-4', group: 'infl_pre', zh: '疑問 𗈪 / 四否定', glyphs: '𗈪(INT) · 𗅋 𘖑 𗷝 𘅇', click: [] as string[] },
  { slot: '-3', group: 'infl_pre', zh: 'TAME 前綴', glyphs: '𗉘 tśhə¹-', click: [] as string[] },
  { slot: '-2', group: 'infl_pre', zh: 'TAME 前綴', glyphs: '𘓁 𘙌（未定位 𗋸 𘗐 𘂆）', click: ['𗋸'] },
  { slot: '-1', group: 'stem', zh: '併入名詞 / 重疊', glyphs: '𗞞𗤶𘅎 · 𗫻𗫻 · 𗓂𗹬', click: ['𘅎', '𗹬'] },
  { slot: '0', group: 'stem', zh: '動詞詞幹', glyphs: 'ΣA / ΣB', click: [] as string[] },
  { slot: '+1', group: 'deriv', zh: '施用 APPL', glyphs: '-𘃡 / -𗣬', click: ['𘃡'] },
  { slot: '+2', group: 'deriv', zh: '伴隨運動 AM', glyphs: '-𗶷/-𗶹 · -𗄼/-𗆐', click: ['𗶹', '𗆐'] },
  { slot: '+3', group: 'deriv', zh: '使役 CAUS', glyphs: '-𗟻 / -𗠔', click: ['𗟻'] },
  { slot: '+4', group: 'deriv', zh: '應然 DEON', glyphs: '-𗦇', click: ['𗦇'] },
  { slot: '+5', group: 'infl_suf', zh: '人稱一致', glyphs: '-𗧓 -𘉞 -𘙌/-𗖌 -𘂆 -𗐱', click: [] as string[] },
  { slot: '+6', group: 'infl_suf', zh: '將來時 FUT', glyphs: '-𗗟', click: ['𗗟'] },
  { slot: '+7', group: 'infl_suf', zh: 'TAME 後綴', glyphs: '-𗭪', click: ['𗭪'] },
];

export function TangutVerbEntryCard({
  entry,
  store,
  onSelectVerb,
  onJumpToLexicon,
  onSendToGloss,
  compact = false,
}: {
  entry: TangutVerbEntry;
  store: TangutVerbStore | null;
  onSelectVerb?: (ch: string) => void;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const volMeta = VERB_VOL_META[entry.vol];
  const trMeta = VERB_TR_META[entry.tr];
  const clsMeta = VERB_CLASS_META[entry.cls];
  const frameMeta = VERB_FRAME_META[entry.frame];
  const tplMeta = entry.tplSlot ? VERB_TPL_SLOT_META[entry.tplSlot] : null;
  const dirFlexMeta = entry.dirFlex ? VERB_DIR_FLEX_META[entry.dirFlex] : null;

  return (
    <div
      className="rounded-xl p-3.5 space-y-2.5"
      style={{
        backgroundColor: entry.curated
          ? 'rgba(52, 211, 153, 0.036)'
          : 'rgba(255, 255, 255, 0.024)',
        border: entry.b
          ? '1px solid rgba(251, 191, 36, 0.28)'
          : entry.curated
            ? '1px solid rgba(52, 211, 153, 0.22)'
            : '1px solid var(--border-hairline)',
      }}
    >
      {/* Top Row: Stem A (and Stem B) + Speak + Dimension Badges + Actions */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Stem A */}
          <div className="inline-flex items-center gap-1.5">
            {entry.b && (
              <span
                className="px-1 py-0.5 rounded font-mono text-[9.5px]"
                style={{ backgroundColor: 'rgba(251,191,36,0.16)', color: '#fbbf24' }}
                title={entry.cls === 'class3' ? 'Σ₂ 過去／實然詞幹' : 'Stem A（基礎幹）'}
              >
                {entry.cls === 'class3' ? 'Σ₂/A' : 'A'}
              </span>
            )}
            <span
              className="leading-none script-safe"
              style={{
                fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                fontSize: compact ? '26px' : '30px',
                color: 'var(--text-primary)',
              }}
            >
              {entry.a}
            </span>
            <TangutSpeakButton text={entry.a} reading={entry.ghcA || entry.gxA} compact label="" />
          </div>

          {/* Stem B when alternating */}
          {entry.b && (
            <>
              <span className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                /
              </span>
              <div className="inline-flex items-center gap-1.5">
                <span
                  className="px-1 py-0.5 rounded font-mono text-[9.5px]"
                  style={{ backgroundColor: 'rgba(192,132,252,0.16)', color: '#c084fc' }}
                  title={entry.cls === 'class3' ? 'Σ₁ 非過去／命令詞幹' : 'Stem B（1SG/2SG→3 觸發）'}
                >
                  {entry.cls === 'class3' ? 'Σ₁/B' : 'B'}
                </span>
                <span
                  className="leading-none script-safe"
                  style={{
                    fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                    fontSize: compact ? '26px' : '30px',
                    color: '#e9d5ff',
                  }}
                >
                  {entry.b}
                </span>
                <TangutSpeakButton text={entry.b} reading={entry.ghcB || entry.gxB || ''} compact label="" />
              </div>
            </>
          )}

          {/* Core Linguistic Dimension Badges */}
          <div className="flex flex-wrap items-center gap-1">
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
              style={{ backgroundColor: volMeta.bg, color: volMeta.color }}
              title={t('意願性／可控性（Autonomous vs. Heteronomous）', 'Volitionality / Control')}
            >
              {t(volMeta.short, volMeta.en)}
            </span>
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
              style={{ backgroundColor: trMeta.bg, color: trMeta.color }}
              title={t('及物性與配價', 'Transitivity & Valency')}
            >
              {t(trMeta.short, trMeta.en)}
            </span>
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-medium"
              style={{ backgroundColor: clsMeta.bg, color: clsMeta.color }}
              title={t('動詞詞幹交替與形態類別', 'Morphological Verb Class')}
            >
              {t(clsMeta.zh, clsMeta.en)}
            </span>
            {tplMeta && (
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                style={{ backgroundColor: tplMeta.bg, color: tplMeta.color }}
                title={t('十四槽位動詞模板定位', '14-Slot Verbal Template Role')}
              >
                {t(tplMeta.zh, tplMeta.en)}
              </span>
            )}
            {dirFlexMeta && (
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style={{ backgroundColor: dirFlexMeta.bg, color: dirFlexMeta.color }}
                title={t('趨向前綴可易性與詞彙化類型', 'Directional Prefix Orientability')}
              >
                {t(dirFlexMeta.zh, dirFlexMeta.en)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onJumpToLexicon(entry.a)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <BookOpen className="w-3 h-3" />
            <span>{t('查辭書', 'Dict')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSendToGloss(entry.a)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
            style={{ color: '#93c5fd' }}
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('標註', 'Gloss')}</span>
          </button>
        </div>
      </div>

      {/* Readings Row */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-mono">
        <span>
          <span style={{ color: 'var(--text-muted)' }}>{entry.b ? 'A: ' : ''}GX </span>
          <span style={{ color: 'var(--accent)' }}>{entry.gxA || '—'}</span>
          {entry.ghcA && <span style={{ color: 'var(--text-muted)' }}> ({entry.ghcA})</span>}
        </span>
        {entry.b && (
          <span>
            <span style={{ color: 'var(--text-muted)' }}>B: GX </span>
            <span style={{ color: '#d8b4fe' }}>{entry.gxB || '—'}</span>
            {entry.ghcB && <span style={{ color: 'var(--text-muted)' }}> ({entry.ghcB})</span>}
          </span>
        )}
        {entry.freq > 0 && (
          <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            語料 {entry.freq} 例
          </span>
        )}
      </div>

      {/* Meaning + Tibetan Parallel */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-[13.5px] font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
            {entry.zh}
          </span>
          {entry.en && (
            <span className="text-[11.5px] italic" style={{ color: 'var(--text-secondary)' }}>
              {entry.en}
            </span>
          )}
        </div>
        {entry.tib && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono"
              style={{
                backgroundColor: 'rgba(52, 211, 153, 0.1)',
                border: '1px solid rgba(52, 211, 153, 0.22)',
                color: '#6ee7b7',
              }}
            >
              <span className="font-sans text-[10px] opacity-80">藏語平行</span>
              <span>{entry.tib}</span>
            </span>
          </div>
        )}
      </div>

      {/* Syntactic Case Frame Box */}
      <div
        className="rounded-lg px-2.5 py-2 space-y-1 text-[11.5px]"
        style={{
          backgroundColor: 'rgba(59, 130, 246, 0.06)',
          border: '1px solid rgba(59, 130, 246, 0.18)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-semibold" style={{ color: '#93c5fd' }}>
            {t('支配句法格框：', 'Case Frame:')}
          </span>
          <span
            className="px-1.5 py-0.5 rounded font-mono text-[10.5px] font-semibold"
            style={{ backgroundColor: frameMeta.bg, color: frameMeta.color }}
          >
            {frameMeta.zh}
          </span>
        </div>
        <div className="leading-relaxed script-safe" style={{ color: 'var(--text-secondary)' }}>
          {entry.frameDetail}
        </div>
      </div>

      {/* Stem Alternation Trigger & Person Agreement */}
      {!compact && (entry.trigger || entry.agr) && (
        <div className="space-y-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {entry.trigger && (
            <div>
              <span className="font-semibold mr-1" style={{ color: '#fbbf24' }}>
                詞幹交替條件：
              </span>
              <span className="script-safe">{entry.trigger}</span>
            </div>
          )}
          {entry.agr && (
            <div>
              <span className="font-semibold mr-1" style={{ color: '#c4b5fd' }}>
                人稱一致／變位：
              </span>
              <span className="script-safe">{entry.agr}</span>
            </div>
          )}
        </div>
      )}

      {/* Empirical Directional Prefixes, Negation, Person Agreement, Case Stats */}
      {((entry.dirs && entry.dirs.length > 0) ||
        (entry.negs && entry.negs.length > 0) ||
        (entry.agrAtt && entry.agrAtt.length > 0)) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          {entry.dirs && entry.dirs.length > 0 && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>趨向前綴：</span>
              {entry.dirs.slice(0, compact ? 2 : 4).map((d) => (
                <span
                  key={d}
                  className="px-1.5 py-0.5 rounded font-mono script-safe"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.12)',
                    color: 'var(--accent)',
                  }}
                >
                  {d}
                </span>
              ))}
            </>
          )}
          {!compact && entry.negs && entry.negs.length > 0 && (
            <>
              <span className="ml-1" style={{ color: 'var(--text-muted)' }}>否定：</span>
              {entry.negs.map((n) => (
                <span
                  key={n}
                  className="px-1.5 py-0.5 rounded font-mono script-safe"
                  style={{
                    backgroundColor: 'rgba(248, 113, 113, 0.12)',
                    color: '#fca5a5',
                  }}
                >
                  {n}
                </span>
              ))}
            </>
          )}
          {!compact && entry.agrAtt && entry.agrAtt.length > 0 && (
            <>
              <span className="ml-1" style={{ color: 'var(--text-muted)' }}>實證一致：</span>
              {entry.agrAtt.map((ag) => (
                <span
                  key={ag}
                  className="px-1.5 py-0.5 rounded font-mono script-safe"
                  style={{
                    backgroundColor: 'rgba(167, 139, 250, 0.12)',
                    color: '#c4b5fd',
                  }}
                >
                  {ag}
                </span>
              ))}
            </>
          )}
          {!compact && entry.causAtt && entry.causAtt > 0 && (
            <span
              className="px-1.5 py-0.5 rounded font-mono"
              style={{ backgroundColor: 'rgba(251, 146, 60, 0.14)', color: '#fdba74' }}
            >
              +𗟻 CAUS ({entry.causAtt})
            </span>
          )}
        </div>
      )}

      {/* Derivational / Volitional Contrast Twin */}
      {entry.deriv && (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t text-[11.5px]"
          style={{ borderColor: 'rgba(255,255,255,0.06)' }}
        >
          <span className="inline-flex items-center gap-1" style={{ color: '#2dd4bf' }}>
            <ArrowLeftRight className="w-3 h-3" />
            <span>派生／對立配對：</span>
          </span>
          <button
            type="button"
            onClick={() => (onSelectVerb ? onSelectVerb(entry.deriv!.ch) : onJumpToLexicon(entry.deriv!.ch))}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
            style={{
              backgroundColor: 'rgba(45, 212, 191, 0.12)',
              border: '1px solid rgba(45, 212, 191, 0.28)',
              color: 'var(--text-primary)',
            }}
          >
            <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '15px' }}>
              {entry.deriv.ch}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {entry.deriv.rel}
            </span>
          </button>
          {store?.byStem.get(entry.deriv.ch)?.vol && (
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              ({VERB_VOL_META[store.byStem.get(entry.deriv.ch)!.vol].short})
            </span>
          )}
        </div>
      )}

      {/* Directional Prefix Orientability / Template Note */}
      {!compact && entry.dirNote && (
        <div
          className="rounded-lg px-2.5 py-1.5 text-[11.5px] leading-relaxed script-safe"
          style={{
            backgroundColor: 'rgba(56, 189, 248, 0.065)',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="font-semibold mr-1" style={{ color: '#7dd3fc' }}>
            {t('趨向／模板行為：', 'DIR / Template:')}
          </span>
          <span>{entry.dirNote}</span>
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

      {/* Attested Corpus Example */}
      {!compact && entry.ex && (
        <div
          className="rounded-lg px-2.5 py-2 space-y-0.5 text-[11.5px]"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.22)',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[14.5px] leading-relaxed script-safe"
              style={{
                fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                color: 'var(--text-primary)',
              }}
            >
              {entry.ex.tangut}
            </span>
          </div>
          <div style={{ color: 'var(--text-secondary)' }}>{entry.ex.chinese}</div>
        </div>
      )}
    </div>
  );
}

export function TangutVerbDictPanel({
  store,
  initialQuery = '',
  onJumpToLexicon,
  onSendToGloss,
}: TangutVerbDictPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [volFilter, setVolFilter] = useState<'all' | VerbVolitionality>('all');
  const [trFilter, setTrFilter] = useState<'all' | VerbTransitivity>('all');
  const [clsFilter, setClsFilter] = useState<'all' | 'curated' | 'alternating' | VerbMorphClass>('all');
  const [frameFilter, setFrameFilter] = useState<'all' | VerbCaseFrame>('all');
  const [dirFlexFilter, setDirFlexFilter] = useState<
    'all' | VerbDirFlex | 'tpl_suffix' | 'aux_true' | 'clause_matrix'
  >('all');
  const [showTemplate, setShowTemplate] = useState(false);
  const [visibleCount, setVisibleCount] = useState(32);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setVisibleCount(32);
    }
  }, [initialQuery]);

  const hasActiveSearch = Boolean(
    query.trim() ||
      volFilter !== 'all' ||
      trFilter !== 'all' ||
      clsFilter !== 'all' ||
      frameFilter !== 'all' ||
      dirFlexFilter !== 'all',
  );

  const filtered = useMemo(() => {
    if (!store || !hasActiveSearch) return [];
    const q = query.trim();
    const qZh = normalizeChineseQuery(q);
    const qPhon = normalizeAsciiPhon(q);
    const isTangut = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(q);

    const out: Array<{ entry: TangutVerbEntry; score: number }> = [];
    for (const item of store.searchIndex) {
      const e = item.entry;
      if (volFilter !== 'all' && e.vol !== volFilter) continue;
      if (trFilter !== 'all' && e.tr !== trFilter) continue;
      if (clsFilter === 'curated' && !e.curated) continue;
      if (clsFilter === 'alternating' && !e.b) continue;
      if (clsFilter !== 'all' && clsFilter !== 'curated' && clsFilter !== 'alternating' && e.cls !== clsFilter) continue;
      if (frameFilter !== 'all' && e.frame !== frameFilter) continue;
      if (dirFlexFilter === 'tpl_suffix') {
        if (!e.tplSlot || !['deriv_1', 'deriv_2', 'deriv_3', 'deriv_4', 'infl_6', 'infl_7', 'tame_prefix'].includes(e.tplSlot)) continue;
      } else if (dirFlexFilter === 'aux_true') {
        if (e.tplSlot !== 'aux_true') continue;
      } else if (dirFlexFilter === 'clause_matrix') {
        if (e.tplSlot !== 'clause_matrix') continue;
      } else if (dirFlexFilter !== 'all' && e.dirFlex !== dirFlexFilter) {
        continue;
      }

      let score = 0;
      if (!q) {
        score = (e.curated ? 500 : 0) + (e.b ? 80 : 0) + Math.min(e.freq, 150);
      } else if (e.a === q || e.b === q) {
        score = 3000;
      } else if (isTangut && (q.includes(e.a) || (e.b && q.includes(e.b)))) {
        score = 1800;
      } else if (qZh && item.zhNorm.includes(qZh)) {
        score = normalizeChineseQuery(e.zh).includes(qZh) ? 1100 : 600;
      } else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) {
        score = 750;
      } else {
        continue;
      }
      out.push({ entry: e, score });
    }
    if (q) out.sort((a, b) => b.score - a.score);
    return out.map((x) => x.entry);
  }, [store, hasActiveSearch, query, volFilter, trFilter, clsFilter, frameFilter, dirFlexFilter]);

  if (!store) {
    return (
      <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {t('正在載入「西夏語動詞檢索 Verbinator」…', 'Loading Tangut Verbinator…')}
      </div>
    );
  }

  const applyQuadrant = (vol: VerbVolitionality, tr: VerbTransitivity) => {
    setVolFilter(vol);
    setTrFilter(tr);
    setClsFilter('all');
    setFrameFilter('all');
    setDirFlexFilter('all');
    setVisibleCount(32);
  };

  const resetAll = () => {
    setQuery('');
    setVolFilter('all');
    setTrFilter('all');
    setClsFilter('all');
    setFrameFilter('all');
    setDirFlexFilter('all');
    setVisibleCount(32);
  };

  const visibleEntries = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-4">
      {/* Header Banner + Interactive 4-Quadrant Volitionality × Transitivity Matrix */}
      <div
        className="rounded-xl p-3.5 space-y-3"
        style={{
          backgroundColor: 'rgba(52, 211, 153, 0.045)',
          border: '1px solid rgba(52, 211, 153, 0.24)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5 flex-1 min-w-[260px]">
            <div className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: '#6ee7b7' }}>
              <GitBranch className="w-4 h-4" />
              <span>
                {t('西夏語動詞檢索 Verbinator', 'Tangut Verbinator')}
              </span>
            </div>
            <p className="text-[11.5px] m-0 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t('zh', 'en') === 'en' ? (
                <>
                  Compiled to address the under-description of the Tangut verbal system. Unlike Tibetan linguistics—which benefits from systematic reference works such as Nathan W. Hill (2010),{' '}
                  <em>A Lexicon of Tibetan Verb Stems as Reported by the Grammatical Tradition</em> (Munich: Bayerische Akademie der Wissenschaften,{' '}
                  <em>Studia Tibetica</em>)—Tangut studies still lacks a dedicated verb lexicon documenting tense, aspect, mood, evidentiality (TAME), volitionality, transitivity, stem alternations, and syntactic case frames. Currently indexing {store.meta.totalEntries.toLocaleString()} Tangut verbs to help bridge this gap.
                </>
              ) : (
                <>
                  針對西夏語動詞系統尚未得到充分描寫的研究現狀而創制。相較於藏語學界已有 Nathan W. Hill (2010){' '}
                  <em>A Lexicon of Tibetan Verb Stems as Reported by the Grammatical Tradition</em>（Munich: Bayerische Akademie der Wissenschaften,{' '}
                  <em>Studia Tibetica</em>）等系統性動詞詞典，西夏語研究迄今仍缺乏全面涵蓋時、體、態、示證（TAME）、意願性、及物性、詞幹交替與句法結構等多維屬性的專用詞典。本庫現收錄 {store.meta.totalEntries.toLocaleString()} 個西夏語動詞，致力於彌補此一空白。
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono shrink-0">
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}>
              共 {store.meta.totalEntries} 動詞
            </span>
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(251, 191, 36, 0.16)', color: '#fbbf24' }}>
              詞幹交替 {store.meta.alternatingCount} 組
            </span>
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(52, 211, 153, 0.15)', color: '#6ee7b7' }}>
              精校核心 {store.meta.curatedCount}
            </span>
            <span className="px-2 py-1 rounded-lg" style={{ backgroundColor: 'rgba(96, 165, 250, 0.14)', color: '#93c5fd' }}>
              趨向前綴 {store.meta.withDirPrefix}
            </span>
            <button
              type="button"
              onClick={() => setShowTemplate((v) => !v)}
              className="px-2 py-1 rounded-lg cursor-pointer transition hover:opacity-90 font-sans"
              style={{
                backgroundColor: showTemplate ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 191, 36, 0.1)',
                border: '1px solid rgba(251, 191, 36, 0.34)',
                color: '#fbbf24',
              }}
            >
              {t('十四槽位模板 (-6..+7)', '14-Slot Template (-6..+7)')} {showTemplate ? '▴' : '▾'}
            </button>
          </div>
        </div>

        {/* Collapsible 14-Slot Tangut Verbal Template Reference */}
        {showTemplate && (
          <div
            className="rounded-xl p-3 space-y-2.5 text-[11px]"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.28)',
              border: '1px solid rgba(251, 191, 36, 0.24)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold" style={{ color: '#fbbf24' }}>
                {t('西夏語十四槽位動詞模板（屈折 vs. 派生嚴格二分）', '14-Slot Tangut Verbal Template (Inflectional vs. Derivational)')}
              </span>
              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                <span style={{ color: '#93c5fd' }}>■ 屈折前綴 (-6..-2)</span>
                <span style={{ color: '#e2e8f0' }}>■ 詞幹區 (-1, 0)</span>
                <span style={{ color: '#34d399' }}>■ 派生後綴 (+1..+4 留主動詞)</span>
                <span style={{ color: '#c084fc' }}>■ 屈折後綴 (+5..+7 隨助動詞後移)</span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
              {VERB_TEMPLATE_SLOTS.map((s) => {
                const col =
                  s.group === 'infl_pre'
                    ? '#93c5fd'
                    : s.group === 'stem'
                      ? '#fde68a'
                      : s.group === 'deriv'
                        ? '#34d399'
                        : '#c084fc';
                const bg =
                  s.group === 'infl_pre'
                    ? 'rgba(59,130,246,0.08)'
                    : s.group === 'stem'
                      ? 'rgba(251,191,36,0.1)'
                      : s.group === 'deriv'
                        ? 'rgba(52,211,153,0.09)'
                        : 'rgba(192,132,252,0.09)';
                return (
                  <div
                    key={s.slot}
                    className="rounded-lg px-2 py-1.5 space-y-0.5"
                    style={{ backgroundColor: bg, border: `1px solid ${col}33` }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-[10.5px]" style={{ color: col }}>
                        {s.slot}
                      </span>
                      <span className="text-[10px] truncate" style={{ color: 'var(--text-primary)' }}>
                        {s.zh}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono script-safe" style={{ color: 'var(--text-secondary)' }}>
                      {s.glyphs}
                    </div>
                    {s.click.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {s.click.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => {
                              resetAll();
                              setQuery(g);
                            }}
                            className="px-1.5 py-0 rounded text-[10px] cursor-pointer script-safe"
                            style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: col }}
                          >
                            查 {g}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div
              className="rounded-lg px-2.5 py-2 text-[11px] leading-relaxed script-safe flex flex-wrap items-center gap-x-2 gap-y-1"
              style={{ backgroundColor: 'rgba(244, 114, 182, 0.08)', border: '1px solid rgba(244, 114, 182, 0.24)', color: 'var(--text-secondary)' }}
            >
              <span className="font-semibold" style={{ color: '#f472b6' }}>
                模板外助動詞屈折遷移規律：
              </span>
              <code className="font-mono text-[10.5px]" style={{ color: 'var(--text-primary)' }}>
                [主動詞 + (+1..+4 派生)] + [(-6..-2 屈折前綴) + 助動詞 + (+5..+7 屈折後綴)]
              </code>
              <span className="inline-flex flex-wrap items-center gap-1">
                {['𗩱', '𗟭', '𗰁', '𗬬', '𘘭'].map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    onClick={() => {
                      resetAll();
                      setQuery(ax);
                    }}
                    className="px-1.5 py-0 rounded cursor-pointer font-mono text-[11px]"
                    style={{ backgroundColor: 'rgba(244,114,182,0.16)', color: '#f9a8d4' }}
                  >
                    {ax}
                  </button>
                ))}
              </span>
            </div>
          </div>
        )}

        {/* Clickable 2×2 Matrix (Volitionality × Transitivity) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11.5px]">
          {(
            [
              {
                title: '① 及物自主 (Trans. Autonomous)',
                sub: 'ERG-ABS / AntiERG(𗗙) · 𘃡/𗣬 𗡅/𗠈 𘕎/𗨉 𗧤',
                cnt: (store.meta.quadrants.tr_auto || 0),
                vol: 'autonomous' as const,
                tr: 'vt' as const,
                color: '#34d399',
                bg: 'rgba(52, 211, 153, 0.1)',
              },
              {
                title: '② 及物非自主 (Trans. Heteronomous)',
                sub: 'EXP-ABS/𗗙 · 𗓁/𗔘(thos) 𘟀/𗐵(mthong) 𘜘/𗵲',
                cnt: (store.meta.quadrants.tr_het || 0),
                vol: 'heteronomous' as const,
                tr: 'vt' as const,
                color: '#f472b6',
                bg: 'rgba(244, 114, 182, 0.1)',
              },
              {
                title: '③ 不及物自主 (Intrans. Autonomous)',
                sub: 'ABS-LOC/ALL · 𗶹/𗶷(去) 𗆐/𗄼(來) 𗍴(入) 𘕂(行)',
                cnt: (store.meta.quadrants.intr_auto || 0),
                vol: 'autonomous' as const,
                tr: 'vi' as const,
                color: '#38bdf8',
                bg: 'rgba(56, 189, 248, 0.1)',
              },
              {
                title: '④ 不及物非自主 (Intrans. Heteronomous)',
                sub: '純 ABS · 𗢏/𗈶(死) 𗍣(自斷) 𗧐(自解) 𗈞(滅)',
                cnt: (store.meta.quadrants.intr_het || 0),
                vol: 'heteronomous' as const,
                tr: 'vi' as const,
                color: '#c084fc',
                bg: 'rgba(192, 132, 252, 0.1)',
              },
            ]
          ).map((qCard) => {
            const active = volFilter === qCard.vol && trFilter === qCard.tr;
            return (
              <button
                key={qCard.title}
                type="button"
                onClick={() => (active ? resetAll() : applyQuadrant(qCard.vol, qCard.tr))}
                className="rounded-lg p-2.5 text-left cursor-pointer transition hover:opacity-95 space-y-0.5"
                style={{
                  backgroundColor: active ? qCard.bg : 'rgba(0,0,0,0.2)',
                  border: active ? `1px solid ${qCard.color}` : '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div className="flex items-center justify-between gap-1 font-semibold" style={{ color: qCard.color }}>
                  <span className="truncate">{qCard.title}</span>
                  <span className="font-mono text-[10.5px] shrink-0">{qCard.cnt}</span>
                </div>
                <div className="text-[10.5px] truncate script-safe" style={{ color: 'var(--text-muted)' }}>
                  {qCard.sub}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search Bar + Quick Examples */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: '#6ee7b7' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(32);
            }}
            placeholder={t(
              '檢索西夏動詞 A/B 詞幹（如 𗓁、𗔘、𘃡、𗣬、𗶹）、漢英釋義（如 聽見、傾聽、斷、給）、藏語平行詞（thos, nyan, mthong, byed）或擬音…',
              'Search Tangut verb Stem A/B, Chinese/English gloss, Tibetan parallel (thos, nyan, mthong), or GX/GHC reading…',
            )}
            className="w-full bg-transparent text-[13.5px] outline-none script-safe"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="ghost-btn p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: 'var(--text-muted)' }}>{t('經典對比範例：', 'Examples:')}</span>
          {QUICK_VERB_QUERIES.map((ex) => (
            <button
              key={ex.q}
              type="button"
              onClick={() => {
                resetAll();
                setQuery(ex.q);
              }}
              className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
              style={{ backgroundColor: 'rgba(255,255,255,0.045)', color: 'var(--text-secondary)' }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {/* Multi-Dimensional Filter Controls */}
      <div className="space-y-2 text-[11px]">
        {/* Row 1: Volitionality + Transitivity */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 mr-0.5" style={{ color: 'var(--text-muted)' }}>
              <Filter className="w-3 h-3" />
              <span>意願性：</span>
            </span>
            {(['all', 'autonomous', 'heteronomous', 'both'] as const).map((v) => {
              const active = volFilter === v;
              const meta = v === 'all' ? null : VERB_VOL_META[v];
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setVolFilter(v);
                    setVisibleCount(32);
                  }}
                  className="px-2 py-0.5 rounded-md cursor-pointer border"
                  style={{
                    backgroundColor: active ? (meta ? meta.bg : 'var(--accent-soft)') : 'transparent',
                    borderColor: active ? (meta ? meta.color : 'var(--border-accent)') : 'var(--border-hairline)',
                    color: active ? (meta ? meta.color : 'var(--accent)') : 'var(--text-secondary)',
                  }}
                >
                  {v === 'all' ? '全部' : meta!.short}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span style={{ color: 'var(--text-muted)' }}>及物性：</span>
            {(['all', 'vt', 'vdt', 'vi', 'vi/vt', 'aux'] as const).map((tr) => {
              const active = trFilter === tr;
              const meta = tr === 'all' ? null : VERB_TR_META[tr];
              return (
                <button
                  key={tr}
                  type="button"
                  onClick={() => {
                    setTrFilter(tr);
                    setVisibleCount(32);
                  }}
                  className="px-2 py-0.5 rounded-md cursor-pointer border"
                  style={{
                    backgroundColor: active ? (meta ? meta.bg : 'var(--accent-soft)') : 'transparent',
                    borderColor: active ? (meta ? meta.color : 'var(--border-accent)') : 'var(--border-hairline)',
                    color: active ? (meta ? meta.color : 'var(--accent)') : 'var(--text-secondary)',
                  }}
                >
                  {tr === 'all' ? '全部' : meta!.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Morphological Stem Class */}
        <div className="flex flex-wrap items-center gap-1">
          <span style={{ color: 'var(--text-muted)' }}>詞幹交替／形態類：</span>
          {(
            [
              ['all', '全部'],
              ['curated', `精校核心 (${store.meta.curatedCount})`],
              ['alternating', `詞幹交替 (${store.meta.alternatingCount})`],
              ['class1', 'Class I (i/e→o)'],
              ['class2', 'Class II (u→o)'],
              ['class3', 'Class III (時制 Σ₂/Σ₁)'],
              ['class4', 'Class IV (jij→ji)'],
              ['class5', 'Class V / 不規則'],
              ['voicing', '清濁交替 §41'],
              ['tense_vowel', '緊元音增價 §45'],
              ['invariant', '無交替弱動詞'],
            ] as const
          ).map(([id, lb]) => {
            const active = clsFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setClsFilter(id);
                  setVisibleCount(32);
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer border"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {lb}
              </button>
            );
          })}
        </div>

        {/* Row 3: Case Frame / Alignment */}
        <div className="flex flex-wrap items-center gap-1">
          <span style={{ color: 'var(--text-muted)' }}>支配句法格框：</span>
          <button
            type="button"
            onClick={() => {
              setFrameFilter('all');
              setVisibleCount(32);
            }}
            className="px-2 py-0.5 rounded-md cursor-pointer border"
            style={{
              backgroundColor: frameFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
              borderColor: frameFilter === 'all' ? 'var(--border-accent)' : 'var(--border-hairline)',
              color: frameFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            全部格框
          </button>
          {(Object.keys(VERB_FRAME_META) as VerbCaseFrame[]).map((fk) => {
            const meta = VERB_FRAME_META[fk];
            const cnt = store.meta.frames[fk] || 0;
            if (cnt === 0) return null;
            const active = frameFilter === fk;
            return (
              <button
                key={fk}
                type="button"
                onClick={() => {
                  setFrameFilter(fk);
                  setVisibleCount(32);
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer border"
                style={{
                  backgroundColor: active ? meta.bg : 'transparent',
                  borderColor: active ? meta.color : 'var(--border-hairline)',
                  color: active ? meta.color : 'var(--text-secondary)',
                }}
              >
                {meta.zh} ({cnt})
              </button>
            );
          })}
        </div>
        {/* Row 4: Directional-Prefix Orientability & 14-Slot Template Role */}
        <div className="flex flex-wrap items-center gap-1">
          <span style={{ color: 'var(--text-muted)' }}>趨向可易性／模板槽位：</span>
          {(
            [
              ['all', '全部', null],
              ['orientable_motion', `空間位移可易 (${store.meta.dirFlexCounts?.orientable_motion || 0})`, VERB_DIR_FLEX_META.orientable_motion],
              ['coexpression', `協同表意 (${store.meta.dirFlexCounts?.coexpression || 0})`, VERB_DIR_FLEX_META.coexpression],
              ['aspectual_dja2', `PFV/IPFV 𗞞 (${store.meta.dirFlexCounts?.aspectual_dja2 || 0})`, VERB_DIR_FLEX_META.aspectual_dja2],
              ['non_strict', `非嚴格詞彙化 (${store.meta.dirFlexCounts?.non_strict || 0})`, VERB_DIR_FLEX_META.non_strict],
              ['lexical_virtual', `虛擬位移詞彙化 (${store.meta.dirFlexCounts?.lexical_virtual || 0})`, VERB_DIR_FLEX_META.lexical_virtual],
              ['lexical_opaque', `不透明詞彙化 (${store.meta.dirFlexCounts?.lexical_opaque || 0})`, VERB_DIR_FLEX_META.lexical_opaque],
              ['tpl_suffix', '模板詞綴 (+1..+7/-3)', VERB_TPL_SLOT_META.deriv_1],
              ['aux_true', `模板外助動詞 (${store.meta.tplSlotCounts?.aux_true || 0})`, VERB_TPL_SLOT_META.aux_true],
              ['clause_matrix', `子句論元動詞 (${store.meta.tplSlotCounts?.clause_matrix || 0})`, VERB_TPL_SLOT_META.clause_matrix],
            ] as const
          ).map(([id, lb, meta]) => {
            const active = dirFlexFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setDirFlexFilter(id);
                  setVisibleCount(32);
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer border"
                style={{
                  backgroundColor: active ? (meta ? meta.bg : 'var(--accent-soft)') : 'transparent',
                  borderColor: active ? (meta ? meta.color : 'var(--border-accent)') : 'var(--border-hairline)',
                  color: active ? (meta ? meta.color : 'var(--accent)') : 'var(--text-secondary)',
                }}
              >
                {lb}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Section — only rendered once the user searches or selects a filter */}
      {hasActiveSearch && (
        <>
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>符合條件的西夏語動詞：{filtered.length} 條</span>
            <button type="button" onClick={resetAll} className="underline cursor-pointer" style={{ color: '#6ee7b7' }}>
              重設全部篩選
            </button>
          </div>

          {/* Verb Cards Grid */}
          {visibleEntries.length === 0 ? (
            <div
              className="rounded-xl p-8 text-center text-xs"
              style={{
                backgroundColor: 'rgba(255,255,255,0.02)',
                border: '1px dashed var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              查無符合條件的西夏語動詞，請更換條件或點擊「重設全部篩選」。
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {visibleEntries.map((entry) => (
                <TangutVerbEntryCard
                  key={entry.a}
                  entry={entry}
                  store={store}
                  onSelectVerb={(ch) => {
                    resetAll();
                    setQuery(ch);
                  }}
                  onJumpToLexicon={onJumpToLexicon}
                  onSendToGloss={onSendToGloss}
                />
              ))}
            </div>
          )}

          {filtered.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 40)}
                className="ghost-btn inline-flex items-center gap-1.5 px-4 py-2 text-[12px] cursor-pointer border"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: '#6ee7b7',
                }}
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>
                  載入更多動詞（已顯示 {visibleCount} / {filtered.length}）
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
