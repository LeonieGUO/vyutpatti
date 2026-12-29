import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  GitBranch,
  Lock,
  Pencil,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { normalizeAsciiPhon, normalizeChineseQuery } from '../utils/tangutBuddhistLexicon';
import { clearRecentLookups, loadRecentLookups, pushRecentLookup } from '../utils/recentLookups';
import {
  buildVerbStoreWithOverlay,
  rebuildVerbPrivateOverlayApi,
  updateVerbOverlayEntryApi,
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
  type VerbPrivateOverlayEntry,
  type VerbTransitivity,
  type VerbVerificationStatus,
  type VerbVolitionality,
} from '../utils/tangutVerbDict';
import { TangutSpeakButton } from './TangutSpeakButton';
import { CopyCitationButton } from './CopyCitationButton';

interface TangutVerbDictPanelProps {
  store: TangutVerbStore | null;
  initialQuery?: string;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
  onJumpToParagraph?: (docId: string, paragraphId: string) => void;
  onStoreUpdated?: (nextStore: TangutVerbStore) => void;
}

const VERB_STATUS_META: Record<
  VerbVerificationStatus,
  { zh: string; en: string; fg: string; bg: string; border: string }
> = {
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

const QUICK_VERB_QUERIES = [
  { label: '𗓁/𗔘 聽聞(非自主)', q: '𗓁' },
  { label: '𘕎/𗨉 傾聽(自主)', q: '𘕎' },
  { label: '𘟀/𗐵 看見(非自主)', q: '𘟀' },
  { label: '𘃡/𗣬 +1 施用', q: '𘃡' },
  { label: '𗟻/𗠔 +3 使役', q: '𗟻' },
  { label: '𗩱 模板外助動詞', q: '𗩱' },
  { label: '𘐉 釋放/派遣', q: '𘐉' },
  { label: '𗢏/𗈶 死(時制)', q: '𗢏' },
  { label: '𘓯/𘎾 給(三價)', q: '𘓯' },
  { label: '𗍣↔𗧤 清濁交替', q: '𗍣' },
];

const VERB_TEMPLATE_SLOTS = [
  { slot: '-6, -5', group: 'infl_pre', zh: '方向 / TAME（13前綴，可連用）', glyphs: '𗈪/𗭊 𗱢/𘀆 𘙌/𘊐 𗋚/𘘯 𗌽/𘗐 𗞞/𘗐 𘙇/𗏺', click: [] as string[] },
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

const VOL_TONE: Record<VerbVolitionality, { fg: string; bg: string; border: string }> = {
  autonomous: { fg: 'var(--status-verified-fg)', bg: 'var(--status-verified-bg)', border: 'var(--status-verified-border)' },
  heteronomous: { fg: 'var(--tone-rose-fg)', bg: 'var(--tone-rose-bg)', border: 'var(--tone-rose-border)' },
  both: { fg: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
};

const TR_TONE: Record<VerbTransitivity, { fg: string; bg: string; border: string }> = {
  vt: { fg: 'var(--status-info-fg)', bg: 'var(--status-info-bg)', border: 'var(--status-info-border)' },
  vdt: { fg: 'var(--tone-violet-fg)', bg: 'var(--tone-violet-bg)', border: 'var(--tone-violet-border)' },
  vi: { fg: 'var(--tone-teal-fg)', bg: 'var(--tone-teal-bg)', border: 'var(--tone-teal-border)' },
  'vi/vt': { fg: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
  aux: { fg: 'var(--accent)', bg: 'var(--accent-soft)', border: 'var(--border-accent)' },
};

export function TangutVerbEntryCard({
  entry,
  store,
  onSelectVerb,
  onJumpToLexicon,
  onSendToGloss,
  onJumpToParagraph,
  onOverlayEntrySaved,
  compact = false,
}: {
  entry: TangutVerbEntry;
  store: TangutVerbStore | null;
  onSelectVerb?: (ch: string) => void;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
  onJumpToParagraph?: (docId: string, paragraphId: string) => void;
  onOverlayEntrySaved?: (stemA: string, nextEntry: VerbPrivateOverlayEntry) => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const volMeta = VERB_VOL_META[entry.vol];
  const trMeta = VERB_TR_META[entry.tr];
  const clsMeta = VERB_CLASS_META[entry.cls];
  const frameMeta = VERB_FRAME_META[entry.frame];
  const tplMeta = entry.tplSlot ? VERB_TPL_SLOT_META[entry.tplSlot] : null;
  const dirFlexMeta = entry.dirFlex ? VERB_DIR_FLEX_META[entry.dirFlex] : null;
  const volTone = VOL_TONE[entry.vol];
  const trTone = TR_TONE[entry.tr];

  const overlayEntry = store?.privateOverlay?.entries?.[entry.a] || null;
  const effectiveStatus = overlayEntry?.status || entry.status || (entry.curated ? 'verified' : null);
  const statusMeta = effectiveStatus ? VERB_STATUS_META[effectiveStatus] : null;
  const localProvenance = overlayEntry?.provenance || [];
  const localExamples = overlayEntry?.privateExamples || [];

  const [savingStatus, setSavingStatus] = useState(false);
  const [editingPrivateNote, setEditingPrivateNote] = useState(false);
  const [draftManualRef, setDraftManualRef] = useState(overlayEntry?.manualRef || '');
  const [draftManualNote, setDraftManualNote] = useState(overlayEntry?.manualNote || '');
  const [copiedCite, setCopiedCite] = useState<string | null>(null);

  useEffect(() => {
    setDraftManualRef(overlayEntry?.manualRef || '');
    setDraftManualNote(overlayEntry?.manualNote || '');
  }, [overlayEntry?.manualRef, overlayEntry?.manualNote]);

  const handleToggleVerified = async () => {
    if (!store?.privateOverlay || savingStatus) return;
    setSavingStatus(true);
    try {
      const isCurrentlyManualVerified =
        overlayEntry?.status === 'verified' && overlayEntry?.statusSource === 'manual';
      const res = await updateVerbOverlayEntryApi(
        isCurrentlyManualVerified
          ? { stemA: entry.a, resetManualStatus: true }
          : { stemA: entry.a, status: 'verified' },
      );
      onOverlayEntrySaved?.(entry.a, res.entry);
    } catch {
      // ignore
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSavePrivateNotes = async () => {
    if (!store?.privateOverlay || savingStatus) return;
    setSavingStatus(true);
    try {
      const res = await updateVerbOverlayEntryApi({
        stemA: entry.a,
        manualRef: draftManualRef,
        manualNote: draftManualNote,
      });
      onOverlayEntrySaved?.(entry.a, res.entry);
      setEditingPrivateNote(false);
    } catch {
      // ignore
    } finally {
      setSavingStatus(false);
    }
  };

  const hasExtended =
    !compact &&
    Boolean(
      entry.frameDetail ||
        entry.trigger ||
        entry.agr ||
        (entry.dirs && entry.dirs.length > 0) ||
        (entry.negs && entry.negs.length > 0) ||
        (entry.agrAtt && entry.agrAtt.length > 0) ||
        entry.deriv ||
        entry.dirNote ||
        entry.note ||
        entry.ex ||
        localProvenance.length > 0 ||
        localExamples.length > 0 ||
        overlayEntry?.manualNote ||
        overlayEntry?.manualRef ||
        store?.privateOverlay,
    );

  return (
    <div
      className="rounded-xl p-3.5 space-y-2 transition"
      style={{
        backgroundColor: 'var(--bg-card)',
        border: entry.b
          ? '1px solid var(--status-warn-border)'
          : entry.curated
            ? '1px solid var(--status-verified-border)'
            : '1px solid var(--border-hairline)',
      }}
    >
      {/* Top Row: Stem A (/ Stem B) + Speak + 2 Core Semantic Badges + Quiet Top-Right Actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5">
            {entry.b && (
              <span
                className="px-1 py-0.5 rounded font-mono text-[9.5px] font-semibold"
                style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn-fg)' }}
                title={entry.cls === 'class3' ? 'Σ₂ 過去／實然詞幹' : 'Stem A（基礎幹）'}
              >
                {entry.cls === 'class3' ? 'Σ₂/A' : 'A'}
              </span>
            )}
            <span
              className="leading-none script-safe"
              style={{
                fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                fontSize: compact ? '25px' : '29px',
                color: 'var(--text-primary)',
              }}
            >
              {entry.a}
            </span>
            <TangutSpeakButton text={entry.a} reading={entry.ghcA || entry.gxA} compact label="" />
          </div>

          {entry.b && (
            <>
              <span className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                /
              </span>
              <div className="inline-flex items-center gap-1.5">
                <span
                  className="px-1 py-0.5 rounded font-mono text-[9.5px] font-semibold"
                  style={{ backgroundColor: 'var(--tone-violet-bg)', color: 'var(--tone-violet-fg)' }}
                  title={entry.cls === 'class3' ? 'Σ₁ 非過去／命令詞幹' : 'Stem B（1SG/2SG→3 觸發）'}
                >
                  {entry.cls === 'class3' ? 'Σ₁/B' : 'B'}
                </span>
                <span
                  className="leading-none script-safe"
                  style={{
                    fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                    fontSize: compact ? '25px' : '29px',
                    color: 'var(--tone-violet-fg)',
                  }}
                >
                  {entry.b}
                </span>
                <TangutSpeakButton text={entry.b} reading={entry.ghcB || entry.gxB || ''} compact label="" />
              </div>
            </>
          )}

          {statusMeta && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium"
              style={{
                backgroundColor: statusMeta.bg,
                color: statusMeta.fg,
                border: `1px solid ${statusMeta.border}`,
              }}
              title={
                overlayEntry
                  ? overlayEntry.statusSource === 'manual'
                    ? t('本機人工審定狀態（僅存本機）', 'Manually verified locally')
                    : t('依精校標記與本機語料出處自動判級（僅存本機）', 'Auto-classified from curation & local library')
                  : t('公開版脫敏審定層級', 'Public neutral verification tier')
              }
            >
              {overlayEntry && <Lock className="w-2.5 h-2.5 opacity-75" />}
              <span>{t(statusMeta.zh, statusMeta.en)}</span>
            </span>
          )}
          {/* Only 2 primary semantic pills to avoid badge fatigue */}
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
            style={{ backgroundColor: volTone.bg, color: volTone.fg, border: `1px solid ${volTone.border}` }}
          >
            {t(volMeta.short, volMeta.en)}
          </span>
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
            style={{ backgroundColor: trTone.bg, color: trTone.fg, border: `1px solid ${trTone.border}` }}
          >
            {t(trMeta.short, trMeta.en)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {store?.privateOverlay && !compact && (
            <button
              type="button"
              disabled={savingStatus}
              onClick={() => void handleToggleVerified()}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer disabled:opacity-40"
              style={{
                color:
                  overlayEntry?.status === 'verified'
                    ? 'var(--status-verified-fg)'
                    : 'var(--text-muted)',
              }}
              title={
                overlayEntry?.status === 'verified' && overlayEntry?.statusSource === 'manual'
                  ? t('取消人工審定標記（還原為自動判級）', 'Reset manual verification')
                  : t('標記為「已審定」（僅存本機私有檔，不上網）', 'Mark Verified (local-only)')
              }
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{t('審定', 'Verify')}</span>
            </button>
          )}
          <CopyCitationButton
            kind="verb"
            headword={entry.b ? `${entry.a}/${entry.b}` : entry.a}
            datasetVersion={store?.meta.version ? `v${store.meta.version}` : undefined}
            compact
          />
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
            style={{ color: 'var(--status-info-fg)' }}
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('標註', 'Gloss')}</span>
          </button>
        </div>
      </div>

      {/* Readings + Quiet Morphology Metadata */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] font-mono">
        <span>
          <span style={{ color: 'var(--text-muted)' }}>{entry.b ? 'A ' : ''}GX </span>
          <span style={{ color: 'var(--accent)' }}>{entry.gxA || '—'}</span>
          {entry.ghcA && <span style={{ color: 'var(--text-muted)' }}> ({entry.ghcA})</span>}
        </span>
        {entry.b && (
          <span>
            <span style={{ color: 'var(--text-muted)' }}>B </span>
            <span style={{ color: 'var(--tone-violet-fg)' }}>{entry.gxB || '—'}</span>
            {entry.ghcB && <span style={{ color: 'var(--text-muted)' }}> ({entry.ghcB})</span>}
          </span>
        )}
        <span
          className="font-sans text-[10.5px]"
          style={{ color: 'var(--text-muted)' }}
          title={
            overlayEntry && overlayEntry.freqBreakdown.totalLocalHits > 0
              ? t(
                  `公開頻次 ${entry.freq} · 本機實測 ${overlayEntry.freqBreakdown.totalLocalHits} 次（ΣA ${overlayEntry.freqBreakdown.stemAHits}、ΣB ${overlayEntry.freqBreakdown.stemBHits}；審定語料 ${overlayEntry.freqBreakdown.verifiedGlossHits}、匯入語料 ${overlayEntry.freqBreakdown.importedGlossHits}、論文 ${overlayEntry.freqBreakdown.documentHits}、平行對勘 ${overlayEntry.freqBreakdown.parallelHits}、古籍 ${overlayEntry.freqBreakdown.ancientBookHits}）`,
                  `Public freq ${entry.freq} · Local hits ${overlayEntry.freqBreakdown.totalLocalHits} (Stem A ${overlayEntry.freqBreakdown.stemAHits}, Stem B ${overlayEntry.freqBreakdown.stemBHits})`,
                )
              : store?.meta.freqBasis
                ? t(store.meta.freqBasis.zh, store.meta.freqBasis.en)
                : undefined
          }
        >
          · {t(clsMeta.zh, clsMeta.en)}
          {tplMeta ? ` · ${t(tplMeta.zh, tplMeta.en)}` : ''}
          {dirFlexMeta ? ` · ${t(dirFlexMeta.zh, dirFlexMeta.en)}` : ''}
          {entry.freq > 0 || (overlayEntry && overlayEntry.freqBreakdown.totalLocalHits > 0)
            ? ` · ${
                overlayEntry && overlayEntry.freqBreakdown.totalLocalHits > 0
                  ? `${entry.freq}/${overlayEntry.freqBreakdown.totalLocalHits}例`
                  : `${entry.freq}例`
              }`
            : ''}
        </span>
      </div>

      {/* Meaning + Tibetan Parallel + Compact Case Frame */}
      <div className="space-y-1.5">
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
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono"
            style={{
              backgroundColor: 'var(--status-info-bg)',
              border: '1px solid var(--status-info-border)',
              color: 'var(--status-info-fg)',
            }}
          >
            <span className="font-sans text-[10px] opacity-80">{t('格框', 'Frame')}</span>
            <span>{frameMeta.zh}</span>
          </span>
          {entry.tib && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono"
              style={{
                backgroundColor: 'var(--status-verified-bg)',
                border: '1px solid var(--status-verified-border)',
                color: 'var(--status-verified-fg)',
              }}
            >
              <span className="font-sans text-[10px] opacity-80">藏</span>
              <span>{entry.tib}</span>
            </span>
          )}
          {compact && entry.dirs && entry.dirs.length > 0 && (
            <span className="font-mono text-[10.5px] script-safe" style={{ color: 'var(--text-muted)' }}>
              DIR: {entry.dirs.slice(0, 2).join(' ')}
            </span>
          )}
        </div>
      </div>

      {/* Collapsible Philological Details (Frame Detail, Stem Trigger, Prefixes, Derivational Twin, Notes, Corpus Example) */}
      {hasExtended && (
        <details className="pt-1.5 border-t text-[11.5px]" style={{ borderColor: 'var(--border-hairline)' }}>
          <summary
            className="cursor-pointer select-none inline-flex flex-wrap items-center gap-1.5 text-[11px] transition hover:opacity-90"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>{t('展開語法考辨、趨向前綴與例句 ▾', 'Grammar details, prefixes & examples ▾')}</span>
            {entry.dirs && entry.dirs.length > 0 && (
              <span className="font-mono text-[10px] opacity-80">
                (DIR×{entry.dirs.length}
                {entry.ex ? ' · 例句' : ''})
              </span>
            )}
          </summary>

          <div className="mt-2.5 space-y-2">
            {entry.frameDetail && (
              <div
                className="rounded-lg px-2.5 py-1.5 leading-relaxed script-safe"
                style={{
                  backgroundColor: 'var(--status-info-bg)',
                  border: '1px solid var(--status-info-border)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span className="font-semibold mr-1" style={{ color: 'var(--status-info-fg)' }}>
                  {t('句法論元：', 'Frame:')}
                </span>
                {entry.frameDetail}
              </div>
            )}

            {(entry.trigger || entry.agr) && (
              <div className="space-y-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {entry.trigger && (
                  <div>
                    <span className="font-semibold mr-1" style={{ color: 'var(--status-warn-fg)' }}>
                      詞幹交替條件：
                    </span>
                    <span className="script-safe">{entry.trigger}</span>
                  </div>
                )}
                {entry.agr && (
                  <div>
                    <span className="font-semibold mr-1" style={{ color: 'var(--tone-violet-fg)' }}>
                      人稱一致／變位：
                    </span>
                    <span className="script-safe">{entry.agr}</span>
                  </div>
                )}
              </div>
            )}

            {((entry.dirs && entry.dirs.length > 0) ||
              (entry.negs && entry.negs.length > 0) ||
              (entry.agrAtt && entry.agrAtt.length > 0) ||
              (entry.causAtt && entry.causAtt > 0)) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                {entry.dirs && entry.dirs.length > 0 && (
                  <>
                    <span style={{ color: 'var(--text-muted)' }}>趨向：</span>
                    {entry.dirs.slice(0, 6).map((d) => (
                      <span
                        key={d}
                        className="px-1.5 py-0.5 rounded font-mono script-safe"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {d}
                      </span>
                    ))}
                  </>
                )}
                {entry.negs && entry.negs.length > 0 && (
                  <>
                    <span className="ml-1" style={{ color: 'var(--text-muted)' }}>否定：</span>
                    {entry.negs.map((n) => (
                      <span
                        key={n}
                        className="px-1.5 py-0.5 rounded font-mono script-safe"
                        style={{ backgroundColor: 'var(--status-danger-bg)', color: 'var(--status-danger-fg)' }}
                      >
                        {n}
                      </span>
                    ))}
                  </>
                )}
                {entry.agrAtt && entry.agrAtt.length > 0 && (
                  <>
                    <span className="ml-1" style={{ color: 'var(--text-muted)' }}>一致：</span>
                    {entry.agrAtt.map((ag) => (
                      <span
                        key={ag}
                        className="px-1.5 py-0.5 rounded font-mono script-safe"
                        style={{ backgroundColor: 'var(--tone-violet-bg)', color: 'var(--tone-violet-fg)' }}
                      >
                        {ag}
                      </span>
                    ))}
                  </>
                )}
                {entry.causAtt && entry.causAtt > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded font-mono"
                    style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn-fg)' }}
                  >
                    +𗟻 CAUS ({entry.causAtt})
                  </span>
                )}
              </div>
            )}

            {entry.deriv && (
              <div
                className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--tone-teal-fg)' }}>
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>派生／對立配對：</span>
                </span>
                <button
                  type="button"
                  onClick={() => (onSelectVerb ? onSelectVerb(entry.deriv!.ch) : onJumpToLexicon(entry.deriv!.ch))}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
                  style={{
                    backgroundColor: 'var(--tone-teal-bg)',
                    border: '1px solid var(--tone-teal-border)',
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

            {entry.dirNote && (
              <div
                className="rounded-lg px-2.5 py-1.5 leading-relaxed script-safe"
                style={{
                  backgroundColor: 'var(--status-info-bg)',
                  border: '1px solid var(--status-info-border)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span className="font-semibold mr-1" style={{ color: 'var(--status-info-fg)' }}>
                  {t('趨向／模板行為：', 'DIR / Template:')}
                </span>
                <span>{entry.dirNote}</span>
              </div>
            )}

            {entry.note && (
              <div
                className="rounded-lg px-2.5 py-1.5 leading-relaxed script-safe"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1px solid var(--border-accent)',
                  color: 'var(--text-secondary)',
                }}
              >
                {entry.note}
              </div>
            )}

            {entry.ex && (
              <div
                className="rounded-lg px-2.5 py-2 space-y-0.5"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  border: '1px solid var(--border-hairline)',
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
                {entry.ex.source && (
                  <div className="pt-0.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {t('公開語料出處：', 'Public witness: ')}
                    <span style={{ color: 'var(--accent)' }}>{entry.ex.source}</span>
                  </div>
                )}
              </div>
            )}

            {/* Local-Only Private Provenance Overlay (Strictly localhost — NEVER uploaded to Git/online) */}
            {overlayEntry && (
              <div
                className="rounded-lg p-2.5 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px dashed var(--border-accent)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                    <Lock className="w-3 h-3" />
                    <span>{t('本機私有書庫考據層（僅存本機，不上網）', 'Local Private Provenance Overlay (Local-Only)')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingPrivateNote((v) => !v)}
                    className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    <span>{editingPrivateNote ? t('收起編輯', 'Close') : t('私人備註／引證', 'Private Note')}</span>
                  </button>
                </div>

                {overlayEntry.freqBreakdown.totalLocalHits > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {t('本機實測', 'Local')}: <strong style={{ color: 'var(--text-primary)' }}>{overlayEntry.freqBreakdown.totalLocalHits}</strong>
                    </span>
                    <span>
                      (ΣA {overlayEntry.freqBreakdown.stemAHits}
                      {entry.b ? ` / ΣB ${overlayEntry.freqBreakdown.stemBHits}` : ''})
                    </span>
                    {overlayEntry.freqBreakdown.verifiedGlossHits > 0 && (
                      <span>· {t('審定語料', 'Verified')} {overlayEntry.freqBreakdown.verifiedGlossHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.documentHits > 0 && (
                      <span>· {t('本機論文', 'Papers')} {overlayEntry.freqBreakdown.documentHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.parallelHits > 0 && (
                      <span>· {t('平行對勘', 'Parallel')} {overlayEntry.freqBreakdown.parallelHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.ancientBookHits > 0 && (
                      <span>· {t('古籍豎排', 'Ancient')} {overlayEntry.freqBreakdown.ancientBookHits}</span>
                    )}
                  </div>
                )}

                {(overlayEntry.manualRef || overlayEntry.manualNote) && !editingPrivateNote && (
                  <div
                    className="rounded-md px-2 py-1.5 space-y-0.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      border: '1px solid var(--border-accent)',
                    }}
                  >
                    {overlayEntry.manualRef && (
                      <div className="font-medium" style={{ color: 'var(--accent)' }}>
                        {t('自訂出處：', 'Ref: ')}{overlayEntry.manualRef}
                      </div>
                    )}
                    {overlayEntry.manualNote && (
                      <div style={{ color: 'var(--text-secondary)' }}>{overlayEntry.manualNote}</div>
                    )}
                  </div>
                )}

                {editingPrivateNote && (
                  <div className="space-y-1.5 pt-1">
                    <input
                      type="text"
                      value={draftManualRef}
                      onChange={(e) => setDraftManualRef(e.target.value)}
                      placeholder={t('本機私人出處（如學者論文頁碼、特藏號等，僅存本機）…', 'Local private reference (never synced to Git)…')}
                      className="w-full rounded-md px-2.5 py-1 text-[11px] outline-none"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <textarea
                      rows={2}
                      value={draftManualNote}
                      onChange={(e) => setDraftManualNote(e.target.value)}
                      placeholder={t('本機私人校勘與語法筆記（僅存本機）…', 'Local private philological note…')}
                      className="w-full rounded-md px-2.5 py-1 text-[11px] outline-none resize-y"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingPrivateNote(false)}
                        className="px-2 py-0.5 rounded text-[10.5px] cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {t('取消', 'Cancel')}
                      </button>
                      <button
                        type="button"
                        disabled={savingStatus}
                        onClick={() => void handleSavePrivateNotes()}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10.5px] font-semibold cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        <Save className="w-3 h-3" />
                        <span>{t('儲存至本機', 'Save Locally')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {localProvenance.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {t(`本機文獻出處（${localProvenance.length} 條）`, `Local Citations (${localProvenance.length})`)}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {localProvenance.slice(0, 6).map((p, idx) => {
                        const citeStr = [p.label, p.ref, p.shelfmark].filter(Boolean).join(' · ');
                        const canJump = Boolean(p.docId && p.paragraphId && onJumpToParagraph);
                        return (
                          <div
                            key={`${p.kind}-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px]"
                            style={{
                              backgroundColor: 'var(--bg-card)',
                              border: '1px solid var(--border-hairline)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span className="truncate max-w-[260px]" title={citeStr}>
                              {citeStr}
                            </span>
                            {canJump && (
                              <button
                                type="button"
                                onClick={() => onJumpToParagraph?.(p.docId!, p.paragraphId!)}
                                className="inline-flex items-center cursor-pointer hover:opacity-80"
                                style={{ color: 'var(--accent)' }}
                                title={t('在閱讀器中跳轉至此段落', 'Jump to paragraph in Reader')}
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(citeStr);
                                setCopiedCite(citeStr);
                                window.setTimeout(() => setCopiedCite(null), 1500);
                              }}
                              className="inline-flex items-center cursor-pointer opacity-60 hover:opacity-100"
                              title={t('複製出處', 'Copy citation')}
                            >
                              {copiedCite === citeStr ? (
                                <Check className="w-2.5 h-2.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-2.5 h-2.5" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {localExamples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {t(`本機語料例句（${localExamples.length} 條 · 僅存本機）`, `Local Examples (${localExamples.length} · Local-Only)`)}
                    </div>
                    {localExamples.map((lex, i) => (
                      <div
                        key={`lex-${i}`}
                        className="rounded-md px-2.5 py-1.5 space-y-0.5"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      >
                        <div
                          className="text-[14px] leading-relaxed script-safe"
                          style={{
                            fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                            color: 'var(--text-primary)',
                          }}
                        >
                          {lex.tangut}
                        </div>
                        <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                          {lex.chinese}
                        </div>
                        {lex.tibetan && (
                          <div className="text-[10.5px] font-mono" style={{ color: 'var(--status-verified-fg)' }}>
                            藏：{lex.tibetan}
                          </div>
                        )}
                        <div className="text-[10px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                          <Lock className="w-2.5 h-2.5" />
                          <span>{lex.source}{lex.ref ? ` · ${lex.ref}` : ''}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

export function TangutVerbDictPanel({
  store,
  initialQuery = '',
  onJumpToLexicon,
  onSendToGloss,
  onJumpToParagraph,
  onStoreUpdated,
}: TangutVerbDictPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [volFilter, setVolFilter] = useState<'all' | VerbVolitionality>('all');
  const [trFilter, setTrFilter] = useState<'all' | VerbTransitivity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VerbVerificationStatus | 'has_local_prov'>('all');
  const [clsFilter, setClsFilter] = useState<'all' | 'curated' | 'alternating' | VerbMorphClass>('all');
  const [frameFilter, setFrameFilter] = useState<'all' | VerbCaseFrame>('all');
  const [dirFlexFilter, setDirFlexFilter] = useState<
    'all' | VerbDirFlex | 'tpl_suffix' | 'aux_true' | 'clause_matrix'
  >('all');
  const [showTemplate, setShowTemplate] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(32);
  const [recentQueries, setRecentQueries] = useState<string[]>(() => loadRecentLookups('verbs'));
  const [rebuildingOverlay, setRebuildingOverlay] = useState(false);
  const [overlayBanner, setOverlayBanner] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setVisibleCount(32);
      setRecentQueries(pushRecentLookup('verbs', initialQuery));
    }
  }, [initialQuery]);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const timer = window.setTimeout(() => {
      setRecentQueries(pushRecentLookup('verbs', q));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [query]);

  const hasActiveSearch = Boolean(
    query.trim() ||
      volFilter !== 'all' ||
      trFilter !== 'all' ||
      statusFilter !== 'all' ||
      clsFilter !== 'all' ||
      frameFilter !== 'all' ||
      dirFlexFilter !== 'all',
  );
  const advancedCount =
    (clsFilter !== 'all' ? 1 : 0) +
    (frameFilter !== 'all' ? 1 : 0) +
    (dirFlexFilter !== 'all' ? 1 : 0);

  const filtered = useMemo(() => {
    if (!store || !hasActiveSearch) return [];
    const q = query.trim();
    const qZh = normalizeChineseQuery(q);
    const qPhon = normalizeAsciiPhon(q);
    const isTangut = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(q);

    const out: Array<{ entry: TangutVerbEntry; score: number }> = [];
    for (const item of store.searchIndex) {
      const e = item.entry;
      const ov = store.privateOverlay?.entries?.[e.a];
      const effStatus = ov?.status || e.status || (e.curated ? 'verified' : 'draft');
      if (statusFilter === 'has_local_prov') {
        if (!ov || (ov.provenance.length === 0 && !ov.manualRef)) continue;
      } else if (statusFilter !== 'all' && effStatus !== statusFilter) {
        continue;
      }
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

      let score: number;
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
  }, [store, hasActiveSearch, query, volFilter, trFilter, statusFilter, clsFilter, frameFilter, dirFlexFilter]);

  if (!store) {
    return (
      <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {t('正在載入「西夏語動詞檢索 Verbinator」…', 'Loading Tangut Verbinator…')}
      </div>
    );
  }

  const handleRebuildOverlay = async () => {
    if (rebuildingOverlay) return;
    setRebuildingOverlay(true);
    setOverlayBanner(null);
    try {
      const nextOverlay = await rebuildVerbPrivateOverlayApi();
      const nextStore = buildVerbStoreWithOverlay(store, nextOverlay);
      onStoreUpdated?.(nextStore);
      setOverlayBanner(
        t(
          `已完成本機動詞考據重掃：${nextOverlay.withProvenance}/${nextOverlay.totalVerbs} 條有出處、${nextOverlay.withAnyExample} 條有例句（僅存本機）。`,
          `Rebuilt local verb overlay: ${nextOverlay.withProvenance}/${nextOverlay.totalVerbs} cited, ${nextOverlay.withAnyExample} with examples (local-only).`,
        ),
      );
    } catch (err) {
      setOverlayBanner(err instanceof Error ? err.message : t('重掃失敗', 'Rebuild failed'));
    } finally {
      setRebuildingOverlay(false);
    }
  };

  const handleOverlayEntrySaved = (stemA: string, nextEntry: VerbPrivateOverlayEntry) => {
    if (!store.privateOverlay) return;
    const nextOverlay = {
      ...store.privateOverlay,
      entries: {
        ...store.privateOverlay.entries,
        [stemA]: nextEntry,
      },
    };
    const nextStore = buildVerbStoreWithOverlay(store, nextOverlay);
    onStoreUpdated?.(nextStore);
  };

  const statusCountsDisplay = store.privateOverlay?.countsByStatus || store.meta.statusCounts || null;

  const applyQuadrant = (vol: VerbVolitionality, tr: VerbTransitivity) => {
    setVolFilter(vol);
    setTrFilter(tr);
    setStatusFilter('all');
    setClsFilter('all');
    setFrameFilter('all');
    setDirFlexFilter('all');
    setVisibleCount(32);
  };

  const resetAll = () => {
    setQuery('');
    setVolFilter('all');
    setTrFilter('all');
    setStatusFilter('all');
    setClsFilter('all');
    setFrameFilter('all');
    setDirFlexFilter('all');
    setVisibleCount(32);
  };

  const visibleEntries = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-3">
      {/* Compact Header + Template Toggle + Collapsible Editorial Note */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: 'var(--status-verified-fg)' }}>
            <GitBranch className="w-4 h-4" />
            <span>{t('西夏語動詞檢索 Verbinator', 'Tangut Verbinator')}</span>
          </span>
          <span
            className="px-2 py-0.5 rounded-md font-mono text-[10.5px]"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
          >
            {store.meta.totalEntries} {t('動詞', 'verbs')} · {t('交替', 'alt.')} {store.meta.alternatingCount} · {t('精校', 'curated')} {store.meta.curatedCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setShowTemplate((v) => !v)}
            className="px-2 py-0.5 rounded-lg cursor-pointer transition border"
            style={{
              backgroundColor: showTemplate ? 'var(--status-warn-bg)' : 'var(--bg-subtle)',
              borderColor: showTemplate ? 'var(--status-warn-border)' : 'var(--border-hairline)',
              color: showTemplate ? 'var(--status-warn-fg)' : 'var(--text-secondary)',
            }}
          >
            {t('十四槽位模板 (-6..+7)', '14-Slot Template')} {showTemplate ? '▴' : '▾'}
          </button>
          <details className="relative">
            <summary className="cursor-pointer select-none" style={{ color: 'var(--text-muted)' }}>
              {t('ⓘ 編纂說明 ▾', 'ⓘ About ▾')}
            </summary>
            <div
              className="mt-2 rounded-xl px-3 py-2 text-[11.5px] leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              {t('zh', 'en') === 'en' ? (
                <>
                  Inspired by Nathan W. Hill (2010), <em>A Lexicon of Tibetan Verb Stems</em>, this resource indexes {store.meta.totalEntries.toLocaleString()} Tangut verbs across TAME, volitionality, transitivity, stem alternations, directional prefixes, 14-slot templates, and syntactic case frames.
                </>
              ) : (
                <>
                  參考 Nathan W. Hill (2010) <em>A Lexicon of Tibetan Verb Stems</em> 架構，收錄 {store.meta.totalEntries.toLocaleString()} 個西夏語動詞，涵蓋時體態示證（TAME）、意願性、及物性、詞幹交替、趨向前綴、十四槽位模板與支配句法格框。
                </>
              )}
              {store.meta.freqBasis && (
                <div className="mt-1.5 pt-1.5 border-t text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                  {t(store.meta.freqBasis.zh, store.meta.freqBasis.en)}
                </div>
              )}
            </div>
          </details>
        </div>
      </div>

      {/* Local-Only Verbinator Private Provenance Overlay Bar */}
      {(store.privateOverlay || store.privateOverlayReason === 'not_built') && (
        <div
          className="rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            border: '1px dashed var(--border-accent)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent)' }}>
              <Lock className="w-3 h-3" />
              <span>{t('本機動詞私有考據疊層', 'Local Verb Provenance Overlay')}</span>
            </span>
            {store.privateOverlay ? (
              <span style={{ color: 'var(--text-secondary)' }}>
                {t(
                  `已自動關聯 ${store.privateOverlay.withProvenance}/${store.privateOverlay.totalVerbs} 條本機出處 · ${store.privateOverlay.withAnyExample} 條含例句（嚴格僅存本機）`,
                  `${store.privateOverlay.withProvenance}/${store.privateOverlay.totalVerbs} locally cited · ${store.privateOverlay.withAnyExample} with examples (local-only)`,
                )}
              </span>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>
                {t('尚未建立本機動詞考據索引，點擊右側可掃描本機書庫並疊加出處（不上網）。', 'Not built yet — scan your local library to attach private citations (local-only).')}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={rebuildingOverlay}
            onClick={() => void handleRebuildOverlay()}
            className="ghost-btn inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] cursor-pointer disabled:opacity-40"
            style={{ color: 'var(--accent)' }}
          >
            <RefreshCw className={`w-3 h-3 ${rebuildingOverlay ? 'animate-spin' : ''}`} />
            <span>
              {rebuildingOverlay
                ? t('掃描中…', 'Scanning…')
                : store.privateOverlay
                  ? t('重掃本機書庫', 'Rebuild Local Index')
                  : t('建立本機考據層', 'Build Local Overlay')}
            </span>
          </button>
        </div>
      )}
      {overlayBanner && (
        <div
          className="rounded-lg px-3 py-1.5 text-[11px] flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--status-verified-bg)',
            border: '1px solid var(--status-verified-border)',
            color: 'var(--status-verified-fg)',
          }}
        >
          <span>{overlayBanner}</span>
          <button type="button" onClick={() => setOverlayBanner(null)} className="cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Collapsible 14-Slot Tangut Verbal Template Reference */}
      {showTemplate && (
        <div
          className="rounded-xl p-3 space-y-2.5 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-inset)',
            border: '1px solid var(--status-warn-border)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold" style={{ color: 'var(--status-warn-fg)' }}>
              {t('西夏語十四槽位動詞模板（屈折 vs. 派生嚴格二分）', '14-Slot Tangut Verbal Template (Inflectional vs. Derivational)')}
            </span>
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span style={{ color: 'var(--status-info-fg)' }}>■ 屈折前綴 (-6..-2)</span>
              <span style={{ color: 'var(--status-warn-fg)' }}>■ 詞幹區 (-1, 0)</span>
              <span style={{ color: 'var(--status-verified-fg)' }}>■ 派生後綴 (+1..+4)</span>
              <span style={{ color: 'var(--tone-violet-fg)' }}>■ 屈折後綴 (+5..+7)</span>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
            {VERB_TEMPLATE_SLOTS.map((s) => {
              const fg =
                s.group === 'infl_pre'
                  ? 'var(--status-info-fg)'
                  : s.group === 'stem'
                    ? 'var(--status-warn-fg)'
                    : s.group === 'deriv'
                      ? 'var(--status-verified-fg)'
                      : 'var(--tone-violet-fg)';
              const bg =
                s.group === 'infl_pre'
                  ? 'var(--status-info-bg)'
                  : s.group === 'stem'
                    ? 'var(--status-warn-bg)'
                    : s.group === 'deriv'
                      ? 'var(--status-verified-bg)'
                      : 'var(--tone-violet-bg)';
              const bd =
                s.group === 'infl_pre'
                  ? 'var(--status-info-border)'
                  : s.group === 'stem'
                    ? 'var(--status-warn-border)'
                    : s.group === 'deriv'
                      ? 'var(--status-verified-border)'
                      : 'var(--tone-violet-border)';
              return (
                <div
                  key={s.slot}
                  className="rounded-lg px-2 py-1.5 space-y-0.5"
                  style={{ backgroundColor: bg, border: `1px solid ${bd}` }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-bold text-[10.5px]" style={{ color: fg }}>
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
                            setRecentQueries(pushRecentLookup('verbs', g));
                          }}
                          className="px-1.5 py-0 rounded text-[10px] cursor-pointer script-safe"
                          style={{ backgroundColor: 'var(--bg-card)', color: fg, border: '1px solid var(--border-hairline)' }}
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
            style={{ backgroundColor: 'var(--tone-rose-bg)', border: '1px solid var(--tone-rose-border)', color: 'var(--text-secondary)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--tone-rose-fg)' }}>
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
                    setRecentQueries(pushRecentLookup('verbs', ax));
                  }}
                  className="px-1.5 py-0 rounded cursor-pointer font-mono text-[11px]"
                  style={{ backgroundColor: 'var(--bg-card)', color: 'var(--tone-rose-fg)', border: '1px solid var(--tone-rose-border)' }}
                >
                  {ax}
                </button>
              ))}
            </span>
          </div>
        </div>
      )}

      {/* Search Bar First + Quick Examples + Recent Lookups */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--bg-inset)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--status-verified-fg)' }} />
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
          <span style={{ color: 'var(--text-muted)' }}>{t('經典範例：', 'Examples:')}</span>
          {QUICK_VERB_QUERIES.map((ex) => (
            <button
              key={ex.q}
              type="button"
              onClick={() => {
                resetAll();
                setQuery(ex.q);
                setRecentQueries(pushRecentLookup('verbs', ex.q));
              }}
              className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
            >
              {ex.label}
            </button>
          ))}
        </div>

        {recentQueries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <Clock className="w-3 h-3" />
              <span>{t('最近查詢：', 'Recent:')}</span>
            </span>
            {recentQueries.map((rq) => (
              <button
                key={rq}
                type="button"
                onClick={() => {
                  resetAll();
                  setQuery(rq);
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
              >
                {rq}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRecentQueries(clearRecentLookups('verbs'))}
              className="text-[10.5px] cursor-pointer hover:underline ml-1"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('清除', 'Clear')}
            </button>
          </div>
        )}
      </div>

      {/* Primary 1-Row Quick Filter (Volitionality + Transitivity) + Collapsible Advanced Filters */}
      <div className="space-y-2 text-[11px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span style={{ color: 'var(--text-muted)' }}>意願性：</span>
              {(['all', 'autonomous', 'heteronomous', 'both'] as const).map((v) => {
                const active = volFilter === v;
                const tone = v === 'all' ? null : VOL_TONE[v];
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
                      backgroundColor: active ? (tone ? tone.bg : 'var(--accent-soft)') : 'var(--bg-subtle)',
                      borderColor: active ? (tone ? tone.border : 'var(--border-accent)') : 'var(--border-hairline)',
                      color: active ? (tone ? tone.fg : 'var(--accent)') : 'var(--text-secondary)',
                    }}
                  >
                    {v === 'all' ? '全部' : VERB_VOL_META[v].short}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span style={{ color: 'var(--text-muted)' }}>及物性：</span>
              {(['all', 'vt', 'vdt', 'vi', 'vi/vt', 'aux'] as const).map((tr) => {
                const active = trFilter === tr;
                const tone = tr === 'all' ? null : TR_TONE[tr];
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
                      backgroundColor: active ? (tone ? tone.bg : 'var(--accent-soft)') : 'var(--bg-subtle)',
                      borderColor: active ? (tone ? tone.border : 'var(--border-accent)') : 'var(--border-hairline)',
                      color: active ? (tone ? tone.fg : 'var(--accent)') : 'var(--text-secondary)',
                    }}
                  >
                    {tr === 'all' ? '全部' : VERB_TR_META[tr].short}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span style={{ color: 'var(--text-muted)' }}>審定層級：</span>
              {(
                [
                  ['all', t('全部', 'All')],
                  ['verified', `${t('已審定', 'Verified')}${statusCountsDisplay ? ` (${statusCountsDisplay.verified})` : ''}`],
                  ['scholarly', `${t('文獻引證', 'Scholarly')}${statusCountsDisplay ? ` (${statusCountsDisplay.scholarly})` : ''}`],
                  ['draft', `${t('待核初稿', 'Draft')}${statusCountsDisplay ? ` (${statusCountsDisplay.draft})` : ''}`],
                  ...(store.privateOverlay
                    ? ([['has_local_prov', `🔒 ${t('有本機出處', 'Local Citations')} (${store.privateOverlay.withProvenance})`]] as const)
                    : []),
                ] as Array<['all' | VerbVerificationStatus | 'has_local_prov', string]>
              ).map(([stKey, stLabel]) => {
                const active = statusFilter === stKey;
                return (
                  <button
                    key={stKey}
                    type="button"
                    onClick={() => {
                      setStatusFilter(stKey);
                      setVisibleCount(32);
                    }}
                    className="px-2 py-0.5 rounded-md cursor-pointer border"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {stLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg cursor-pointer transition border text-[11px]"
            style={{
              backgroundColor: showAdvancedFilters || advancedCount > 0 ? 'var(--status-verified-bg)' : 'var(--bg-subtle)',
              borderColor: showAdvancedFilters || advancedCount > 0 ? 'var(--status-verified-border)' : 'var(--border-hairline)',
              color: showAdvancedFilters || advancedCount > 0 ? 'var(--status-verified-fg)' : 'var(--text-secondary)',
            }}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>
              {t('進階篩選（四象限・形態・格框・趨向）', 'Advanced Filters')}
              {advancedCount > 0 ? ` (${advancedCount})` : ''}
            </span>
            <span>{showAdvancedFilters ? '▴' : '▾'}</span>
          </button>
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {showAdvancedFilters && (
          <div
            className="rounded-xl p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {/* 4-Quadrant Matrix */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              {(
                [
                  { title: '① 及物自主', sub: '𘃡/𗣬 𗡅/𗠈 𘕎/𗨉', cnt: store.meta.quadrants.tr_auto || 0, vol: 'autonomous' as const, tr: 'vt' as const, tone: VOL_TONE.autonomous },
                  { title: '② 及物非自主', sub: '𗓁/𗔘(thos) 𘟀/𗐵', cnt: store.meta.quadrants.tr_het || 0, vol: 'heteronomous' as const, tr: 'vt' as const, tone: VOL_TONE.heteronomous },
                  { title: '③ 不及物自主', sub: '𗶹/𗶷 𗆐/𗄼 𗍴', cnt: store.meta.quadrants.intr_auto || 0, vol: 'autonomous' as const, tr: 'vi' as const, tone: TR_TONE.vt },
                  { title: '④ 不及物非自主', sub: '𗢏/𗈶 𗍣 𗧐 𗈞', cnt: store.meta.quadrants.intr_het || 0, vol: 'heteronomous' as const, tr: 'vi' as const, tone: TR_TONE.vdt },
                ]
              ).map((qCard) => {
                const active = volFilter === qCard.vol && trFilter === qCard.tr;
                return (
                  <button
                    key={qCard.title}
                    type="button"
                    onClick={() => (active ? resetAll() : applyQuadrant(qCard.vol, qCard.tr))}
                    className="rounded-lg p-2 text-left cursor-pointer transition space-y-0.5"
                    style={{
                      backgroundColor: active ? qCard.tone.bg : 'var(--bg-card)',
                      border: `1px solid ${active ? qCard.tone.border : 'var(--border-hairline)'}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 font-semibold" style={{ color: qCard.tone.fg }}>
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

            {/* Morphological Stem Class */}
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

            {/* Case Frame */}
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
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {meta.zh} ({cnt})
                  </button>
                );
              })}
            </div>

            {/* Directional-Prefix Orientability & 14-Slot Template Role */}
            <div className="flex flex-wrap items-center gap-1">
              <span style={{ color: 'var(--text-muted)' }}>趨向可易性／模板槽位：</span>
              {(
                [
                  ['all', '全部'],
                  ['orientable_motion', `空間位移可易 (${store.meta.dirFlexCounts?.orientable_motion || 0})`],
                  ['coexpression', `協同表意 (${store.meta.dirFlexCounts?.coexpression || 0})`],
                  ['aspectual_dja2', `PFV/IPFV 𗞞 (${store.meta.dirFlexCounts?.aspectual_dja2 || 0})`],
                  ['non_strict', `非嚴格詞彙化 (${store.meta.dirFlexCounts?.non_strict || 0})`],
                  ['lexical_virtual', `虛擬位移詞彙化 (${store.meta.dirFlexCounts?.lexical_virtual || 0})`],
                  ['lexical_opaque', `不透明詞彙化 (${store.meta.dirFlexCounts?.lexical_opaque || 0})`],
                  ['tpl_suffix', '模板詞綴 (+1..+7/-3)'],
                  ['aux_true', `模板外助動詞 (${store.meta.tplSlotCounts?.aux_true || 0})`],
                  ['clause_matrix', `子句論元動詞 (${store.meta.tplSlotCounts?.clause_matrix || 0})`],
                ] as const
              ).map(([id, lb]) => {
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
          </div>
        )}
      </div>

      {/* Results Section — only rendered once the user searches or selects a filter */}
      {hasActiveSearch && (
        <>
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>符合條件的西夏語動詞：{filtered.length} 條</span>
            <button type="button" onClick={resetAll} className="underline cursor-pointer" style={{ color: 'var(--status-verified-fg)' }}>
              重設全部篩選
            </button>
          </div>

          {visibleEntries.length === 0 ? (
            <div
              className="rounded-xl p-8 text-center text-xs"
              style={{
                backgroundColor: 'var(--bg-subtle)',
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
                    setRecentQueries(pushRecentLookup('verbs', ch));
                  }}
                  onJumpToLexicon={onJumpToLexicon}
                  onSendToGloss={onSendToGloss}
                  onJumpToParagraph={onJumpToParagraph}
                  onOverlayEntrySaved={handleOverlayEntrySaved}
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
                  color: 'var(--status-verified-fg)',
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
