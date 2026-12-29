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
import {
  BUDDHIST_CATEGORY_META,
  BUDDHIST_STYLE_META,
  applyPrivateOverlayToStore,
  normalizeAsciiPhon,
  normalizeChineseQuery,
  rebuildBuddhistPrivateOverlayApi,
  updateBuddhistOverlayEntryApi,
  type BuddhistCategory,
  type BuddhistPrivateOverlayEntry,
  type BuddhistStyle,
  type BuddhistVerificationStatus,
  type TangutBuddhistEntry,
  type TangutBuddhistStore,
} from '../utils/tangutBuddhistLexicon';
import { clearRecentLookups, loadRecentLookups, pushRecentLookup } from '../utils/recentLookups';
import { TangutSpeakButton } from './TangutSpeakButton';
import { CopyCitationButton } from './CopyCitationButton';

interface TangutBuddhistLexiconPanelProps {
  store: TangutBuddhistStore | null;
  initialQuery?: string;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
  onJumpToParagraph?: (docId: string, paragraphId: string) => void;
  onStoreUpdated?: (nextStore: TangutBuddhistStore) => void;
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

const STYLE_TONE: Record<BuddhistStyle, { fg: string; bg: string; border: string }> = {
  'bilingual-pair': { fg: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
  'tibetan-calque': { fg: 'var(--status-verified-fg)', bg: 'var(--status-verified-bg)', border: 'var(--status-verified-border)' },
  'sinitic-loan': { fg: 'var(--status-info-fg)', bg: 'var(--status-info-bg)', border: 'var(--status-info-border)' },
  general: { fg: 'var(--tone-violet-fg)', bg: 'var(--tone-violet-bg)', border: 'var(--tone-violet-border)' },
};

const STATUS_BADGE_META: Record<
  BuddhistVerificationStatus,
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

export function TangutBuddhistEntryCard({
  entry,
  store,
  onSelectPair,
  onJumpToLexicon,
  onSendToGloss,
  onJumpToParagraph,
  onOverlayEntrySaved,
  compact = false,
}: {
  entry: TangutBuddhistEntry;
  store: TangutBuddhistStore | null;
  onSelectPair?: (tangut: string) => void;
  onJumpToLexicon: (tangut: string) => void;
  onSendToGloss: (tangut: string) => void;
  onJumpToParagraph?: (docId: string, paragraphId: string) => void;
  onOverlayEntrySaved?: (headword: string, nextEntry: BuddhistPrivateOverlayEntry) => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const catMeta = BUDDHIST_CATEGORY_META[entry.cat] || BUDDHIST_CATEGORY_META.common;
  const styleMeta = BUDDHIST_STYLE_META[entry.st] || BUDDHIST_STYLE_META.general;
  const styleTone = STYLE_TONE[entry.st] || STYLE_TONE.general;
  const charLen = Array.from(entry.t).length;
  const overlayEntry = store?.privateOverlay?.entries?.[entry.t] || null;
  const effectiveStatus = overlayEntry?.status || entry.status || null;
  const statusMeta = effectiveStatus ? STATUS_BADGE_META[effectiveStatus] : null;
  const localExamples = overlayEntry?.privateExamples || [];
  const localProvenance = overlayEntry?.provenance || [];
  const totalExCount = (entry.ex ? 1 : 0) + localExamples.length;
  const hasDetails =
    !compact &&
    Boolean(
      entry.note ||
        entry.ex ||
        localProvenance.length > 0 ||
        localExamples.length > 0 ||
        overlayEntry?.manualNote ||
        overlayEntry?.manualRef ||
        store?.privateOverlay,
    );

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
      const isCurrentlyVerified = overlayEntry?.status === 'verified' && overlayEntry?.statusSource === 'manual';
      const res = await updateBuddhistOverlayEntryApi(
        isCurrentlyVerified
          ? { headword: entry.t, resetManualStatus: true }
          : { headword: entry.t, status: 'verified' },
      );
      onOverlayEntrySaved?.(entry.t, res.entry);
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
      const res = await updateBuddhistOverlayEntryApi({
        headword: entry.t,
        manualRef: draftManualRef,
        manualNote: draftManualNote,
      });
      onOverlayEntrySaved?.(entry.t, res.entry);
      setEditingPrivateNote(false);
    } catch {
      // ignore
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <div
      className="rounded-xl p-3.5 space-y-2 transition"
      style={{
        backgroundColor: entry.st === 'bilingual-pair' ? 'var(--status-warn-bg)' : 'var(--bg-card)',
        border: entry.st === 'bilingual-pair' ? '1px solid var(--status-warn-border)' : '1px solid var(--border-hairline)',
      }}
    >
      {/* Header Row: Headword + Speak pinned left, quiet actions pinned top-right */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className="leading-none script-safe"
            style={{
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              fontSize: compact ? '24px' : '27px',
              color: 'var(--text-primary)',
            }}
          >
            {entry.t}
          </span>
          <TangutSpeakButton text={entry.t} reading={entry.ghc || entry.gx} compact label="" />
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
                    : t('依本機語料與論文出處自動判級（僅存本機）', 'Auto-classified from local library')
                  : t('公開版脫敏審定層級', 'Public neutral verification tier')
              }
            >
              {overlayEntry && <Lock className="w-2.5 h-2.5 opacity-75" />}
              <span>{t(statusMeta.zh, statusMeta.en)}</span>
            </span>
          )}
          <span
            className="px-1.5 py-0.5 rounded text-[10px] font-medium"
            style={{ backgroundColor: styleTone.bg, color: styleTone.fg, border: `1px solid ${styleTone.border}` }}
          >
            {t(styleMeta.zh, styleMeta.en)}
          </span>
          <span
            className="px-1.5 py-0.5 rounded text-[10px]"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
          >
            {t(catMeta.zh, catMeta.en)}
          </span>
          <span
            className="font-mono text-[10px]"
            style={{ color: 'var(--text-muted)' }}
            title={
              overlayEntry
                ? t(
                    `公開頻次 ${entry.freq} · 本機實測 ${overlayEntry.freqBreakdown.totalLocalHits} 次（審定語料 ${overlayEntry.freqBreakdown.verifiedGlossHits}、匯入語料 ${overlayEntry.freqBreakdown.importedGlossHits}、論文 ${overlayEntry.freqBreakdown.documentHits}、平行對勘 ${overlayEntry.freqBreakdown.parallelHits}、古籍 ${overlayEntry.freqBreakdown.ancientBookHits}）`,
                    `Public freq ${entry.freq} · Local hits ${overlayEntry.freqBreakdown.totalLocalHits}`,
                  )
                : t(`語料庫出現頻次：${entry.freq}`, `Corpus frequency: ${entry.freq}`)
            }
          >
            {charLen}{t('音節', ' syl')} · {t('頻', 'f')} {overlayEntry && overlayEntry.freqBreakdown.totalLocalHits > 0 ? `${entry.freq}/${overlayEntry.freqBreakdown.totalLocalHits}` : entry.freq}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <CopyCitationButton
            kind="buddhist"
            headword={entry.t}
            datasetVersion={store?.meta.version ? `v${store.meta.version}` : undefined}
            compact
          />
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
                  ? t('點擊恢復自動狀態', 'Click to restore auto status')
                  : t('在本機私有層標記為「已審定」（不上傳 Git）', 'Mark verified locally (never pushed to Git)')
              }
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{overlayEntry?.status === 'verified' ? t('已審定', 'Verified') : t('審定', 'Verify')}</span>
            </button>
          )}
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
            style={{ color: 'var(--status-info-fg)' }}
            title={t('送至自動萊比錫標註工作台', 'Send to Glosser')}
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('標註', 'Gloss')}</span>
          </button>
        </div>
      </div>

      {/* Readings Row: GX202411 + GHC + Literal */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] font-mono">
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
          <span className="font-sans text-[11.5px]" style={{ color: 'var(--status-warn-fg)' }}>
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
                  backgroundColor: 'var(--status-verified-bg)',
                  border: '1px solid var(--status-verified-border)',
                  color: 'var(--status-verified-fg)',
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
                  backgroundColor: 'var(--tone-violet-bg)',
                  border: '1px solid var(--tone-violet-border)',
                  color: 'var(--tone-violet-fg)',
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
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--status-warn-fg)' }}>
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
                  backgroundColor: 'var(--status-warn-bg)',
                  border: '1px solid var(--status-warn-border)',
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

      {/* Collapsible Philological Note, Local Private Provenance & Corpus Examples */}
      {hasDetails && (
        <details className="pt-1.5 border-t text-[11.5px]" style={{ borderColor: 'var(--border-hairline)' }}>
          <summary
            className="cursor-pointer select-none inline-flex flex-wrap items-center gap-1.5 text-[11px] transition hover:opacity-90"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              {t('展開考據出處與語料例句', 'Provenance, notes & examples')}
            </span>
            {localProvenance.length > 0 && (
              <span className="inline-flex items-center gap-0.5 font-mono text-[10px]" style={{ color: 'var(--status-info-fg)' }}>
                <Lock className="w-2.5 h-2.5" />
                {localProvenance.length} {t('處私密考據', 'local cites')}
              </span>
            )}
            {totalExCount > 0 && (
              <span className="font-mono text-[10px]" style={{ color: 'var(--status-verified-fg)' }}>
                · {totalExCount} {t('條例句', 'ex')}
              </span>
            )}
            <span>▾</span>
          </summary>
          <div className="mt-2 space-y-2.5">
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

            {/* Local-Only Private Provenance & Frequency Breakdown */}
            {store?.privateOverlay && overlayEntry && (
              <div
                className="rounded-lg p-2.5 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold" style={{ color: 'var(--accent)' }}>
                    <Lock className="w-3 h-3" />
                    <span>{t('本機私有考據出處（僅本機可見，不隨公開庫上傳）', 'Local-Only Private Provenance (Never Pushed to Git)')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingPrivateNote((v) => !v)}
                    className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    <span>{editingPrivateNote ? t('取消', 'Cancel') : t('補充私密頁碼／考記', 'Add private ref')}</span>
                  </button>
                </div>

                {/* Transparent local frequency breakdown */}
                {overlayEntry.freqBreakdown.totalLocalHits > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {t('本機實測頻次', 'Local hits')}: <strong style={{ color: 'var(--text-primary)' }}>{overlayEntry.freqBreakdown.totalLocalHits}</strong>
                    </span>
                    {overlayEntry.freqBreakdown.verifiedGlossHits > 0 && (
                      <span>· {t('審定語料', 'Verified')} {overlayEntry.freqBreakdown.verifiedGlossHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.importedGlossHits > 0 && (
                      <span>· {t('匯入語料', 'Imported')} {overlayEntry.freqBreakdown.importedGlossHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.documentHits > 0 && (
                      <span>· {t('論文文獻', 'Papers')} {overlayEntry.freqBreakdown.documentHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.parallelHits > 0 && (
                      <span>· {t('平行對勘', 'Parallels')} {overlayEntry.freqBreakdown.parallelHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.ancientBookHits > 0 && (
                      <span>· {t('古籍豎排', 'Woodblocks')} {overlayEntry.freqBreakdown.ancientBookHits}</span>
                    )}
                    {overlayEntry.freqBreakdown.draftGlossHits > 0 && (
                      <span>· {t('機器初稿', 'Drafts')} {overlayEntry.freqBreakdown.draftGlossHits}</span>
                    )}
                  </div>
                )}

                {(overlayEntry.manualRef || overlayEntry.manualNote) && !editingPrivateNote && (
                  <div
                    className="rounded-md px-2 py-1.5 text-[11px] space-y-0.5"
                    style={{
                      backgroundColor: 'var(--status-verified-bg)',
                      border: '1px solid var(--status-verified-border)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {overlayEntry.manualRef && (
                      <div className="font-mono text-[10.5px]" style={{ color: 'var(--status-verified-fg)' }}>
                        {t('人工頁碼／卷行：', 'Manual Ref: ')}{overlayEntry.manualRef}
                      </div>
                    )}
                    {overlayEntry.manualNote && <div>{overlayEntry.manualNote}</div>}
                  </div>
                )}

                {editingPrivateNote && (
                  <div className="space-y-1.5 pt-1">
                    <input
                      type="text"
                      value={draftManualRef}
                      onChange={(e) => setDraftManualRef(e.target.value)}
                      placeholder={t('精確出處（例：某博士論文 p. 142, fn. 3 / Инв. № 5140 葉三行四）', 'Exact ref (e.g. Dissertation p. 142 / Inv. 5140 fol. 3)')}
                      className="w-full rounded-md px-2 py-1 text-[11px] outline-none"
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <textarea
                      rows={2}
                      value={draftManualNote}
                      onChange={(e) => setDraftManualNote(e.target.value)}
                      placeholder={t('本機私密語文學考記（僅存於 Vyutpatti-Library/）…', 'Private local philological note (stored only in Vyutpatti-Library/)…')}
                      className="w-full rounded-md px-2 py-1 text-[11px] outline-none resize-y"
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingStatus}
                        onClick={() => void handleSavePrivateNotes()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer disabled:opacity-40"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          border: '1px solid var(--border-accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        <Save className="w-3 h-3" />
                        <span>{t('儲存至本機私有庫', 'Save locally')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {localProvenance.length > 0 ? (
                  <div className="space-y-1">
                    {localProvenance.map((prov, idx) => {
                      const citeText = [prov.label, prov.ref, prov.shelfmark].filter(Boolean).join(' · ');
                      return (
                        <div
                          key={`${prov.kind}-${idx}-${prov.ref || ''}`}
                          className="flex flex-wrap items-center justify-between gap-1.5 rounded-md px-2 py-1 text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className="px-1.5 py-0.2 rounded text-[9.5px] font-mono shrink-0"
                              style={{
                                backgroundColor:
                                  prov.status === 'verified'
                                    ? 'var(--status-verified-bg)'
                                    : prov.kind === 'document'
                                      ? 'var(--status-info-bg)'
                                      : 'var(--bg-subtle)',
                                color:
                                  prov.status === 'verified'
                                    ? 'var(--status-verified-fg)'
                                    : prov.kind === 'document'
                                      ? 'var(--status-info-fg)'
                                      : 'var(--text-secondary)',
                              }}
                            >
                              {prov.kind === 'document'
                                ? t('論文', 'Paper')
                                : prov.kind === 'parallel_edition'
                                  ? t('平行本', 'Parallel')
                                  : prov.kind === 'ancient_book'
                                    ? t('古籍', 'Woodblock')
                                    : prov.kind === 'glossary_md'
                                      ? t('詞表', 'Glossary')
                                      : t('語料', 'Corpus')}
                            </span>
                            <span className="truncate" style={{ color: 'var(--text-primary)' }} title={prov.label}>
                              {prov.label}
                            </span>
                            {prov.ref && (
                              <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>
                                {prov.ref}
                              </span>
                            )}
                            {prov.shelfmark && (
                              <span
                                className="font-mono text-[10px] px-1 rounded"
                                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                              >
                                {prov.shelfmark}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {prov.docId && prov.paragraphId && onJumpToParagraph && (
                              <button
                                type="button"
                                onClick={() => onJumpToParagraph(prov.docId!, prov.paragraphId!)}
                                className="ghost-btn inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] cursor-pointer"
                                style={{ color: 'var(--accent)' }}
                                title={t('直接跳轉至本機閱讀器該論文段落核對原文', 'Jump to exact paragraph in local Reader')}
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                                <span>{t('跳轉原文', 'Open')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(citeText);
                                setCopiedCite(citeText);
                                setTimeout(() => setCopiedCite(null), 1400);
                              }}
                              className="ghost-btn p-1 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title={t('複製精確引文', 'Copy citation')}
                            >
                              {copiedCite === citeText ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {t('本機書庫暫未掃描到此詞的直接段落出處（可點擊上方「補充私密頁碼／考記」手動記錄）。', 'No direct local passage citation indexed yet.')}
                  </div>
                )}
              </div>
            )}

            {/* Public Example (if present) */}
            {entry.ex && (
              <div
                className="rounded-lg px-2.5 py-2 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{entry.ex.source || t('公開語料例句', 'Public example')}</span>
                </div>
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

            {/* Local-Only Harvested Examples */}
            {localExamples.map((lex, i) => (
              <div
                key={`lex-${i}`}
                className="rounded-lg px-2.5 py-2 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                  <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                    <Lock className="w-2.5 h-2.5" />
                    <span>{lex.source}{lex.ref ? ` · ${lex.ref}` : ''}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="px-1.5 py-0.2 rounded font-mono text-[9.5px]"
                      style={{
                        backgroundColor:
                          lex.status === 'verified'
                            ? 'var(--status-verified-bg)'
                            : lex.status === 'imported'
                              ? 'var(--status-info-bg)'
                              : 'var(--status-warn-bg)',
                        color:
                          lex.status === 'verified'
                            ? 'var(--status-verified-fg)'
                            : lex.status === 'imported'
                              ? 'var(--status-info-fg)'
                              : 'var(--status-warn-fg)',
                      }}
                    >
                      {lex.status === 'verified'
                        ? t('已審定例句', 'Verified')
                        : lex.status === 'imported'
                          ? t('文獻原句', 'Scholarly')
                          : t('機器初稿', 'Draft')}
                    </span>
                    {lex.docId && lex.paragraphId && onJumpToParagraph && (
                      <button
                        type="button"
                        onClick={() => onJumpToParagraph(lex.docId!, lex.paragraphId!)}
                        className="ghost-btn inline-flex items-center gap-0.5 px-1 py-0.2 text-[10px] cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        <ExternalLink className="w-2.5 h-2.5" />
                        <span>{t('原文', 'Open')}</span>
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className="text-[14.5px] leading-relaxed script-safe"
                  style={{
                    fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                    color: 'var(--text-primary)',
                  }}
                >
                  {lex.tangut}
                </div>
                {lex.tibetan && (
                  <div className="font-mono text-[11px]" style={{ color: 'var(--status-verified-fg)' }}>
                    藏：{lex.tibetan}
                  </div>
                )}
                <div style={{ color: 'var(--text-secondary)' }}>{lex.chinese}</div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function TangutBuddhistLexiconPanel({
  store,
  initialQuery = '',
  onJumpToLexicon,
  onSendToGloss,
  onJumpToParagraph,
  onStoreUpdated,
}: TangutBuddhistLexiconPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [styleFilter, setStyleFilter] = useState<'all' | BuddhistStyle>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BuddhistVerificationStatus | 'has_example'>('all');
  const [catFilter, setCatFilter] = useState<'all' | BuddhistCategory>('all');
  const [lenFilter, setLenFilter] = useState<'all' | '2' | '3' | '4+'>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(36);
  const [recentQueries, setRecentQueries] = useState<string[]>(() => loadRecentLookups('buddhist'));
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildError, setRebuildError] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setVisibleCount(36);
      setRecentQueries(pushRecentLookup('buddhist', initialQuery));
    }
  }, [initialQuery]);

  // Debounced recording of typed queries into localStorage recent lookups
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const timer = window.setTimeout(() => {
      setRecentQueries(pushRecentLookup('buddhist', q));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [query]);

  const hasActiveSearch = Boolean(
    query.trim() ||
      styleFilter !== 'all' ||
      statusFilter !== 'all' ||
      catFilter !== 'all' ||
      lenFilter !== 'all',
  );
  const advancedCount =
    (catFilter !== 'all' ? 1 : 0) +
    (lenFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  const handleRebuildOverlay = async () => {
    if (!store || rebuilding) return;
    setRebuilding(true);
    setRebuildError(null);
    try {
      const overlay = await rebuildBuddhistPrivateOverlayApi();
      const nextStore = applyPrivateOverlayToStore(store, overlay);
      onStoreUpdated?.(nextStore);
    } catch (err) {
      setRebuildError(err instanceof Error ? err.message : t('重掃本機書庫失敗。', 'Rebuild failed.'));
    } finally {
      setRebuilding(false);
    }
  };

  const handleOverlayEntrySaved = (headword: string, nextEntry: BuddhistPrivateOverlayEntry) => {
    if (!store || !store.privateOverlay) return;
    const nextOverlay = {
      ...store.privateOverlay,
      entries: {
        ...store.privateOverlay.entries,
        [headword]: nextEntry,
      },
    };
    const counts = { verified: 0, scholarly: 0, draft: 0 };
    for (const rec of Object.values(nextOverlay.entries)) {
      counts[rec.status] = (counts[rec.status] || 0) + 1;
    }
    nextOverlay.countsByStatus = counts;
    const nextStore = applyPrivateOverlayToStore(store, nextOverlay);
    onStoreUpdated?.(nextStore);
  };

  const filtered = useMemo(() => {
    if (!store || !hasActiveSearch) return [];
    const q = query.trim();
    const qZh = normalizeChineseQuery(q);
    const qPhon = normalizeAsciiPhon(q);
    const isTangut = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(q);
    const overlayEntries = store.privateOverlay?.entries;

    const out: Array<{ entry: TangutBuddhistEntry; score: number }> = [];
    for (const item of store.searchIndex) {
      const e = item.entry;
      if (styleFilter !== 'all' && e.st !== styleFilter) continue;
      if (catFilter !== 'all' && e.cat !== catFilter) continue;
      if (statusFilter !== 'all') {
        const ov = overlayEntries?.[e.t];
        if (statusFilter === 'has_example') {
          if (!e.ex && !(ov && ov.privateExamples.length > 0)) continue;
        } else if (!ov || ov.status !== statusFilter) {
          continue;
        }
      }

      const cLen = Array.from(e.t).length;
      if (lenFilter === '2' && cLen !== 2) continue;
      if (lenFilter === '3' && cLen !== 3) continue;
      if (lenFilter === '4+' && cLen < 4) continue;

      let score: number;
      if (!q) {
        score = (e.st === 'bilingual-pair' ? 500 : 0) + Math.min(e.freq, 100);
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
  }, [store, hasActiveSearch, query, styleFilter, statusFilter, catFilter, lenFilter]);

  if (!store) {
    return (
      <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {t('正在載入《西夏語佛教詞彙庫》…', 'Loading Tangut Buddhist Lexicon…')}
      </div>
    );
  }

  const visibleEntries = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-3">
      {/* Compact Header + Collapsible Editorial Note */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold" style={{ color: 'var(--accent)' }}>
            {t('《西夏語佛教詞彙庫》', 'Tangut Buddhist Lexicon')}
          </span>
          <span
            className="px-2 py-0.5 rounded-md font-mono text-[10.5px]"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
          >
            {store.meta.totalEntries.toLocaleString()} {t('詞條', 'terms')} · {t('藏', 'Tib')} {store.meta.withTibetan} · {t('梵', 'Skt')} {store.meta.withSanskrit}
          </span>
        </div>
        <details className="text-[11px]">
          <summary className="cursor-pointer select-none" style={{ color: 'var(--text-muted)' }}>
            {t('ⓘ 編纂說明 ▾', 'ⓘ About ▾')}
          </summary>
          <p
            className="mt-2 rounded-xl px-3 py-2 text-[11.5px] m-0 leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            {t(
              `針對目前公開出版的西夏文辭書多以世俗文獻為主、佛教術語與多音節複合詞收錄偏少的檢索困境而編製。現收錄 ${store.meta.totalEntries.toLocaleString()} 條西夏語佛教詞彙，涵蓋密教、中觀、因明量論、唯識法相、戒律、禪定與基本名相等，附 GX/GHC 擬音及藏文 Wylie／梵文 IAST 對照。`,
              `Compiled to address the limited coverage of Buddhist terminology and polysyllabic compounds in existing published Tangut dictionaries, which primarily draw on secular texts. Indexes ${store.meta.totalEntries.toLocaleString()} Tangut Buddhist terms across Tantra, Madhyamaka, Pramāṇa, Yogācāra, Vinaya, Meditation, and basic terms, with GX/GHC readings and Tibetan Wylie / Sanskrit IAST equivalents.`,
            )}
          </p>
        </details>
      </div>

      {/* Local-Only Private Provenance Status Bar */}
      {store.privateOverlayReason !== 'local_only' && (
        <div
          className="rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{
            backgroundColor: store.privateOverlay ? 'var(--status-verified-bg)' : 'var(--bg-subtle)',
            border: `1px solid ${store.privateOverlay ? 'var(--status-verified-border)' : 'var(--border-hairline)'}`,
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1 font-semibold"
              style={{ color: store.privateOverlay ? 'var(--status-verified-fg)' : 'var(--text-secondary)' }}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {store.privateOverlay
                  ? t('本機私有考據層已啟用（僅存本機書庫，絕不上傳 GitHub）', 'Local Private Provenance Active (Local-Only, Never Pushed)')
                  : t('本機私有考據層尚未建立（可掃描本機論文與審定語料，不上傳網路）', 'Local Private Provenance Not Built Yet')}
              </span>
            </span>
            {store.privateOverlay && (
              <span className="font-mono text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                {t('已審定', 'Verified')} {store.privateOverlay.countsByStatus.verified} ·{' '}
                {t('文獻引證', 'Scholarly')} {store.privateOverlay.countsByStatus.scholarly} ·{' '}
                {t('待核', 'Draft')} {store.privateOverlay.countsByStatus.draft} ·{' '}
                {t('有考據', 'Cited')} {store.privateOverlay.withProvenance} ·{' '}
                {t('例句覆蓋', 'Examples')} {Math.round((store.privateOverlay.withAnyExample / Math.max(1, store.privateOverlay.totalHeadwords)) * 100)}%
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={rebuilding}
              onClick={() => void handleRebuildOverlay()}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
            >
              <RefreshCw className={`w-3 h-3 ${rebuilding ? 'animate-spin' : ''}`} />
              <span>
                {rebuilding
                  ? t('掃描本機書庫中…', 'Scanning library…')
                  : store.privateOverlay
                    ? t('重掃本機書庫', 'Rescan Library')
                    : t('建立本機私有考據層', 'Build Local Index')}
              </span>
            </button>
          </div>
          {rebuildError && (
            <div className="w-full text-[10.5px]" style={{ color: 'var(--status-warn-fg)' }}>
              {rebuildError}
            </div>
          )}
        </div>
      )}

      {/* Search Bar First */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--bg-inset)',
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
                setRecentQueries(pushRecentLookup('buddhist', item.q));
              }}
              className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Recent Lookups */}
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
                  setQuery(rq);
                  setStyleFilter('all');
                  setCatFilter('all');
                  setLenFilter('all');
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {rq}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRecentQueries(clearRecentLookups('buddhist'))}
              className="text-[10.5px] cursor-pointer hover:underline ml-1"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('清除', 'Clear')}
            </button>
          </div>
        )}
      </div>

      {/* Single Primary Filter Row + Collapsible Advanced Filters Drawer */}
      <div className="space-y-2 text-[11.5px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>{t('譯經體系：', 'Tradition:')}</span>
            {(
              [
                { id: 'all' as const, label: t('全部', 'All') },
                { id: 'bilingual-pair' as const, label: t('漢藏雙譯對照', 'Sino-Tibetan Pairs') },
                { id: 'tibetan-calque' as const, label: t('藏式意譯詞', 'Tibetan Calques') },
                { id: 'sinitic-loan' as const, label: t('漢式音譯·直譯', 'Sinitic-Based') },
                { id: 'general' as const, label: t('佛教複合詞', 'Buddhist Compounds') },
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

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg cursor-pointer transition border text-[11px]"
            style={{
              backgroundColor: showAdvancedFilters || advancedCount > 0 ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              borderColor: showAdvancedFilters || advancedCount > 0 ? 'var(--border-accent)' : 'var(--border-hairline)',
              color: showAdvancedFilters || advancedCount > 0 ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>
              {t('進階篩選', 'Filters')}
              {advancedCount > 0 ? ` (${advancedCount})` : ''}
            </span>
            <span>{showAdvancedFilters ? '▴' : '▾'}</span>
          </button>
        </div>

        {store.privateOverlay && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <Lock className="w-3 h-3" />
              <span>{t('本機考據狀態：', 'Local Status:')}</span>
            </span>
            {(
              [
                { id: 'all' as const, label: t('全部狀態', 'All') },
                {
                  id: 'verified' as const,
                  label: `${t('已審定', 'Verified')} (${store.privateOverlay.countsByStatus.verified})`,
                },
                {
                  id: 'scholarly' as const,
                  label: `${t('文獻引證', 'Scholarly')} (${store.privateOverlay.countsByStatus.scholarly})`,
                },
                {
                  id: 'draft' as const,
                  label: `${t('待核初稿', 'Draft')} (${store.privateOverlay.countsByStatus.draft})`,
                },
                {
                  id: 'has_example' as const,
                  label: `${t('含實證例句', 'With Examples')} (${store.privateOverlay.withAnyExample})`,
                },
              ]
            ).map((sf) => {
              const active = statusFilter === sf.id;
              return (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(sf.id);
                    setVisibleCount(36);
                  }}
                  className="px-2 py-0.5 rounded-md cursor-pointer transition border"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {sf.label}
                </button>
              );
            })}
          </div>
        )}

        {showAdvancedFilters && (
          <div
            className="rounded-xl p-3 space-y-2.5 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>{t('佛學門類：', 'Domain:')}</span>
              <button
                type="button"
                onClick={() => {
                  setCatFilter('all');
                  setVisibleCount(36);
                }}
                className="px-2 py-0.5 rounded-md cursor-pointer transition border"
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
                    className="px-2 py-0.5 rounded-md cursor-pointer transition border"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {t(meta.zh, meta.en)} ({cnt})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>{t('字長：', 'Length:')}</span>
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
                  {lf === 'all' ? t('全部', 'All') : lf === '4+' ? t('4+字', '4+') : `${lf}${t('字', '')}`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results Section — only rendered once the user searches or selects a filter */}
      {hasActiveSearch && (
        <>
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>
              {t(`符合條件的佛教詞條：${filtered.length} 條`, `Matching Buddhist entries: ${filtered.length}`)}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setStyleFilter('all');
                setStatusFilter('all');
                setCatFilter('all');
                setLenFilter('all');
              }}
              className="underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {t('重設篩選', 'Reset filters')}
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
                    setRecentQueries(pushRecentLookup('buddhist', pairTangut));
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
        </>
      )}
    </div>
  );
}
