import { useCallback, useEffect, useMemo, useState } from 'react';
import { PROJECT_STATS, formatStatCount } from '../generated/projectStats';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  FileImage,
  GitBranch,
  Grid2x2,
  Keyboard,
  Languages,
  Link2,
  ListTree,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PenTool,
  Save,
  Scale,
  ScrollText,
  Search,
  Shapes,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import {
  fetchTangutDictBootstrapStatusApi,
  fetchTangutRadicalsApi,
  findSimilarTangutGlyphsApi,
  getHanXiaomangPageUrl,
  getLiFanwenPageUrl,
  lookupTangutLexiconApi,
  searchTangutByChineseApi,
  searchTangutByRadicalsApi,
  stepHanXiaomangPageApi,
  triggerTangutDictBootstrapApi,
  updateGlossCorpusEntryApi,
  type TangutDictBootstrapStatus,
} from '../api';
import { useI18n } from '../i18n';
import type {
  ChineseMeaningMatch,
  HanScanPageRef,
  LiFanwenOcrEntry,
  SimilarGlyphMatch,
  TangutDictEntry,
  TangutDictEntryExample,
  TangutDictSense,
  TangutLexiconLookupResult,
  TangutRadicalCharMatch,
  TangutRadicalInfo,
} from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { InlineTangutImeBar } from './TangutImeView';
import { TangutSpeakButton, TangutVoiceControls } from './TangutSpeakButton';
import { TangutWenhaiPanel } from './TangutWenhaiPanel';
import { TangutHandwritingPanel } from './TangutHandwritingPanel';
import { TangutFanqieChainsPanel } from './TangutFanqieChainsPanel';
import { TangutRhymeChartPanel } from './TangutRhymeChartPanel';
import { TangutCorpusTierBadge } from './TangutCorpusTierBadge';
import { clearRecentLookups, loadRecentLookups, pushRecentLookup } from '../utils/recentLookups';
import { classifyTangutCorpusTier } from '../utils/tangutCorpusTier';
import { loadWenhaiStore, type WenhaiEntry, type WenhaiStore } from '../utils/wenhaiIndex';
import {
  loadTangutPhilologyExt,
  type TangutPhilologyExtEntry,
  type TangutPhilologyExtStore,
} from '../utils/tangutPhilologyExt';
import { TangutPhilologyExtCard } from './TangutPhilologyExtCard';
import {
  loadTangutBuddhistLexicon,
  searchBuddhistLexicon,
  type TangutBuddhistStore,
} from '../utils/tangutBuddhistLexicon';
import {
  TangutBuddhistEntryCard,
  TangutBuddhistLexiconPanel,
} from './TangutBuddhistLexiconPanel';
import {
  loadTangutVerbDict,
  searchTangutVerbs,
  type TangutVerbStore,
} from '../utils/tangutVerbDict';
import {
  TangutVerbDictPanel,
  TangutVerbEntryCard,
} from './TangutVerbDictPanel';

const GRAMMAR_CATEGORY_LABELS: Record<string, string> = {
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

const QUICK_EXAMPLES = [
  { label: '𗫂（TOP）', q: '𗫂' },
  { label: '𘂆（FOC/-2DU/-CONC）', q: '𘂆' },
  { label: '𗗙（AntiERG）', q: '𗗙' },
  { label: '𗏁𗴮（五界）', q: '𗏁𗴮' },
  { label: 'do（模糊擬音）', q: 'do' },
];

function stepLiPage(pageId: string, delta: number, maxPage = 729): string | null {
  const m = pageId.toUpperCase().match(/^JXH(\d+)$/);
  if (!m) return null;
  const num = Number(m[1]) + delta;
  if (num < 0 || num > maxPage) return null;
  return `JXH${String(num).padStart(3, '0')}`;
}

function formatHanPageCode(pageId: string): string {
  const m = pageId.match(/^v(\d+)_0*(\d+)$/i);
  if (!m) return pageId;
  return `第${m[1]}冊·圖${m[2]}`;
}

interface ActiveScanState {
  dict: 'han' | 'li';
  pageId: string;
  label?: string;
  siblingPages?: HanScanPageRef[];
}

interface DictExampleItemProps {
  ex: TangutDictEntryExample;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSendToGloss: (tangutText: string) => void;
}

function DictExampleItem({ ex, verifyingKey, onVerify, onSendToGloss }: DictExampleItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [localMarkdown, setLocalMarkdown] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState<TangutDictEntryExample['glossedStatus'] | null>(null);

  useEffect(() => {
    setLocalMarkdown(null);
    setLocalStatus(null);
    setIsEditing(false);
    setEditError(null);
  }, [ex.glossedKey, ex.glossedMarkdown, ex.glossedStatus]);

  const effectiveMarkdown = localMarkdown ?? ex.glossedMarkdown;
  const effectiveStatus = localStatus ?? ex.glossedStatus;

  const startEditing = () => {
    setEditDraft(effectiveMarkdown || '');
    setEditError(null);
    setIsEditing(true);
  };

  const handleSaveInlineEdit = async () => {
    if (!ex.glossedKey || !editDraft.trim()) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await updateGlossCorpusEntryApi(ex.glossedKey, {
        markdown: editDraft.trim(),
        status: 'verified',
      });
      setLocalMarkdown(res.entry?.markdown || editDraft.trim());
      setLocalStatus('verified');
      setIsEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '儲存失敗');
    } finally {
      setSavingEdit(false);
    }
  };

  const statusBadge =
    effectiveStatus === 'verified'
      ? { label: '已審定 Verified', bg: 'var(--status-verified-bg)', color: 'var(--status-verified-fg)' }
      : effectiveStatus === 'imported'
        ? { label: '文獻摘錄 Imported', bg: 'var(--status-info-bg)', color: 'var(--status-info-fg)' }
        : effectiveMarkdown
          ? { label: '詞典預標註 Draft', bg: 'var(--status-warn-bg)', color: 'var(--status-warn-fg)' }
          : null;

  return (
    <div
      className="rounded-lg p-3 space-y-1.5"
      style={{
        backgroundColor: 'var(--bg-inset)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {effectiveMarkdown ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {statusBadge && (
                <span
                  className="px-1.5 py-0.5 rounded font-medium"
                  style={{ backgroundColor: statusBadge.bg, color: statusBadge.color }}
                >
                  {statusBadge.label}
                </span>
              )}
              {ex.citation && (
                <>
                  <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                    {ex.citation}
                  </span>
                  <TangutCorpusTierBadge
                    tier={classifyTangutCorpusTier({ citation: ex.citation })}
                    compact
                  />
                </>
              )}
            </div>
            <div className="flex items-center gap-1">
              <TangutSpeakButton text={ex.et} compact label="朗讀" />
              {ex.glossedKey && (
                <button
                  type="button"
                  onClick={() => (isEditing ? setIsEditing(false) : startEditing())}
                  className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                  style={{ color: isEditing ? 'var(--text-primary)' : '#93c5fd' }}
                  title="直接在詞典卡片上修改萊比錫標註並自動儲存至語料庫"
                >
                  <Pencil className="w-3 h-3" />
                  <span>{isEditing ? '取消' : '編輯'}</span>
                </button>
              )}
              {ex.glossedKey && effectiveStatus === 'draft' && !isEditing && (
                <button
                  type="button"
                  disabled={verifyingKey === ex.glossedKey}
                  onClick={() => onVerify(ex.glossedKey!)}
                  className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                  style={{ color: '#6ee7b7' }}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>審定</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSendToGloss(ex.et)}
                className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3 h-3" />
                <span>重標</span>
              </button>
            </div>
          </div>
          {isEditing ? (
            <div className="space-y-2 pt-1">
              <textarea
                value={editDraft}
                onChange={(ev) => setEditDraft(ev.target.value)}
                rows={8}
                spellCheck={false}
                className="w-full rounded-lg p-2.5 text-[12px] font-mono leading-relaxed script-safe focus:outline-none"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.42)',
                  border: '1px solid rgba(231, 201, 138, 0.36)',
                  color: 'var(--text-primary)',
                }}
              />
              {editError && (
                <div className="text-[11px]" style={{ color: '#fca5a5' }}>
                  {editError}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  儲存後將立即寫入語料庫並標記為「已審定 Verified」。
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="ghost-btn px-2.5 py-1 text-[11px] cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleSaveInlineEdit()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition hover:opacity-90"
                    style={{
                      backgroundColor: 'rgba(52, 211, 153, 0.18)',
                      border: '1px solid rgba(52, 211, 153, 0.42)',
                      color: '#6ee7b7',
                    }}
                  >
                    {savingEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                    <span>儲存並審定</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <MarkdownRenderer content={effectiveMarkdown} />
          )}
          {ex.ez && (
            <div
              className="text-[11.5px] leading-relaxed pt-1 border-t script-safe"
              style={{ borderColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
            >
              <span className="text-[10.5px] mr-1.5" style={{ color: 'var(--text-muted)' }}>
                韓氏釋文：
              </span>
              {ex.ez}
            </div>
          )}
        </>
      ) : (
        <>
          {ex.citation && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                {ex.citation}
              </span>
              <TangutCorpusTierBadge
                tier={classifyTangutCorpusTier({ citation: ex.citation })}
                compact
              />
            </div>
          )}
          <div className="flex items-start justify-between gap-2">
            <div
              className="text-[16px] leading-relaxed script-safe"
              style={{
                fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                color: 'var(--text-primary)',
              }}
            >
              {ex.et}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <TangutSpeakButton text={ex.et} compact label="朗讀" />
              <button
                type="button"
                onClick={() => onSendToGloss(ex.et)}
                className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] shrink-0 cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3 h-3" />
                <span>標註</span>
              </button>
            </div>
          </div>
          {ex.ez && (
            <div className="text-[12px] leading-relaxed script-safe" style={{ color: 'var(--text-secondary)' }}>
              {ex.ez}
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface SenseBlockProps {
  sense: TangutDictSense;
  defaultVisibleExamples: number;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSendToGloss: (tangutText: string) => void;
  anchorId?: string;
}

function SenseBlock({
  sense,
  defaultVisibleExamples,
  verifyingKey,
  onVerify,
  onSendToGloss,
  anchorId,
}: SenseBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const examples = sense.examples || [];
  const visible = expanded ? examples : examples.slice(0, defaultVisibleExamples);
  const hiddenCount = examples.length - visible.length;

  return (
    <div id={anchorId} className="space-y-2 scroll-mt-6">
      {(sense.num || sense.text) && (
        <div className="text-[13px] leading-relaxed script-safe" style={{ color: 'var(--text-primary)' }}>
          {sense.num && (
            <span className="font-semibold mr-1" style={{ color: 'var(--accent)' }}>
              {sense.num}
            </span>
          )}
          <span>{sense.text}</span>
        </div>
      )}
      {visible.length > 0 && (
        <div className="space-y-2 pl-2 border-l" style={{ borderColor: 'rgba(231, 201, 138, 0.18)' }}>
          {visible.map((ex, idx) => (
            <DictExampleItem
              key={`${ex.et.slice(0, 16)}-${idx}`}
              ex={ex}
              verifyingKey={verifyingKey}
              onVerify={onVerify}
              onSendToGloss={onSendToGloss}
            />
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>展開其餘 {hiddenCount} 條例句（共 {examples.length} 條）</span>
            </button>
          )}
          {expanded && examples.length > defaultVisibleExamples && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>收合部分例句</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface HanDictEntryCardProps {
  entry: TangutDictEntry;
  isPrimary: boolean;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSelectQuery: (q: string) => void;
  onFindSimilar: (ch: string) => void;
  onOpenWenhai?: (ch: string) => void;
  wenhaiEntry?: WenhaiEntry | null;
  onSendToGloss: (tangutText: string) => void;
  onOpenScan: (scan: ActiveScanState) => void;
  anchorPrefix?: string;
  forceExpandDetail?: boolean;
  forceShowAllCompounds?: boolean;
}

function HanDictEntryCard({
  entry: e,
  isPrimary,
  verifyingKey,
  onVerify,
  onSelectQuery,
  onFindSimilar,
  onOpenWenhai,
  wenhaiEntry,
  onSendToGloss,
  onOpenScan,
  anchorPrefix,
  forceExpandDetail,
  forceShowAllCompounds,
}: HanDictEntryCardProps) {
  const [showAllCompounds, setShowAllCompounds] = useState(Boolean(forceShowAllCompounds));
  const [expandedDetail, setExpandedDetail] = useState(isPrimary || Boolean(forceExpandDetail));
  useEffect(() => {
    if (forceExpandDetail) setExpandedDetail(true);
  }, [forceExpandDetail]);
  useEffect(() => {
    if (forceShowAllCompounds) setShowAllCompounds(true);
  }, [forceShowAllCompounds]);
  const hanPages = e.hanPages || [];
  const rd = e.richDetail;
  const senses = rd?.senses || [];
  const compounds = rd?.compounds || [];
  const defaultCompLimit = isPrimary ? 6 : 2;
  const visibleCompounds = showAllCompounds ? compounds : compounds.slice(0, defaultCompLimit);
  const hiddenCompounds = compounds.length - visibleCompounds.length;

  const metaItems: Array<{ label: string; value: string; mono?: boolean; tangut?: boolean }> = [];
  if (rd?.initialClass) metaItems.push({ label: '声类·序号', value: rd.initialClass, mono: true });
  if (e.rhyme) metaItems.push({ label: '韵', value: e.rhyme, mono: true });
  if (e.reading || e.gongReading) {
    const val =
      e.reading && e.gongReading && e.reading !== e.gongReading
        ? `${e.reading}（拟音表 ${e.gongReading}）`
        : e.gongReading || e.reading;
    metaItems.push({ label: '拟音', value: val, mono: true });
  }
  if (e.chineseTrans) metaItems.push({ label: '汉字对音', value: e.chineseTrans });
  if (e.strokes) metaItems.push({ label: '笔画', value: e.strokes, mono: true });
  if (e.fourCorner) metaItems.push({ label: '四角号码', value: e.fourCorner, mono: true });
  if (e.klsCode) metaItems.push({ label: 'K / L / S', value: e.klsCode, mono: true });
  if (rd?.radical) metaItems.push({ label: '偏旁', value: rd.radical, tangut: true });

  const hasStructuredExamples =
    senses.some((s) => (s.examples || []).length > 0) ||
    compounds.some((c) => (c.senses || []).some((s) => (s.examples || []).length > 0));
  const fallbackExamples = !hasStructuredExamples ? e.examples || [] : [];

  return (
    <div
      id={anchorPrefix}
      className="rounded-xl p-4 space-y-3 scroll-mt-6"
      style={{
        backgroundColor: isPrimary ? 'rgba(255, 255, 255, 0.032)' : 'rgba(255, 255, 255, 0.022)',
        border: isPrimary ? '1px solid rgba(231, 201, 138, 0.22)' : '1px solid var(--border-hairline)',
      }}
    >
      {/* Top Row: Headword + Badges + Original Scan Buttons */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="text-4xl leading-none script-safe"
            style={{
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              color: 'var(--text-primary)',
            }}
          >
            {e.headword}
          </span>
          <TangutSpeakButton text={e.headword} reading={e.gongReading || e.reading || ''} label="朗讀" />
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="px-1.5 py-0.5 rounded text-[10.5px] font-medium"
              style={{
                backgroundColor:
                  e.entryType === 'head'
                    ? 'rgba(231, 201, 138, 0.14)'
                    : 'rgba(129, 140, 248, 0.14)',
                color: e.entryType === 'head' ? 'var(--accent)' : '#a5b4fc',
              }}
            >
              {e.entryType === 'head' ? '單字' : '複詞'}
            </span>
            {(rd?.verifyBadges || []).map((badge) => (
              <span
                key={badge}
                className="px-2 py-0.5 rounded text-[10.5px]"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.12)',
                  color: '#6ee7b7',
                }}
              >
                {badge}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {e.entryType === 'head' && (
            <button
              type="button"
              onClick={() => onFindSimilar(e.headword)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: 'rgba(167, 139, 250, 0.14)', color: '#c4b5fd' }}
              title={`檢索與「${e.headword}」同偏旁／四角相近的形近易混西夏字`}
            >
              <Shapes className="w-3 h-3" />
              <span>形近字</span>
            </button>
          )}
          {wenhaiEntry && onOpenWenhai && (
            <button
              type="button"
              onClick={() => onOpenWenhai(wenhaiEntry.char)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
              title={`於《文海》西夏刻本原書影印定位「${wenhaiEntry.char}」（${wenhaiEntry.ref} · ${wenhaiEntry.lfwFormatted}）`}
            >
              <ScrollText className="w-3 h-3" />
              <span>文海 {wenhaiEntry.ref}</span>
            </button>
          )}
          {hanPages.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onOpenScan({
                  dict: 'han',
                  pageId: hanPages[0].pageId,
                  label: hanPages[0].label,
                  siblingPages: hanPages,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
              title={`查看韓小忙《西夏文詞典》原書掃描頁（${hanPages.map((p) => p.pageId).join(' / ')}）`}
            >
              <FileImage className="w-3 h-3" />
              <span>
                韓小忙 {hanPages[0].label}
                {hanPages.length > 1 ? ` +${hanPages.length - 1}` : ''}
              </span>
            </button>
          )}
          {e.liPages.map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() =>
                onOpenScan({
                  dict: 'li',
                  pageId: pid,
                  label: pid,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: 'rgba(56, 189, 248, 0.12)', color: '#7dd3fc' }}
              title={`查看李範文《簡明夏漢字典》原書掃描頁 ${pid}`}
            >
              <FileImage className="w-3 h-3" />
              <span>李範文 {pid}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Structured Metadata Grid (声类·序号 / 韵 / 拟音 / 汉字对音 / 笔画 / 四角号码 / K/L/S / 偏旁) */}
      {metaItems.length > 0 && (
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 rounded-lg px-3 py-2.5 text-[11.5px]"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.2)',
            border: '1px solid rgba(255, 255, 255, 0.05)',
          }}
        >
          {metaItems.map((m) => (
            <div key={m.label} className="flex items-baseline gap-1.5 min-w-0">
              <span className="shrink-0 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {m.label}
              </span>
              <span
                className={`truncate script-safe ${m.mono ? 'font-mono' : ''}`}
                style={{
                  color: m.label === '拟音' ? 'var(--accent)' : 'var(--text-primary)',
                  fontFamily: m.tangut
                    ? "'TangutN4694', 'BabelStone Tangut', serif"
                    : undefined,
                }}
                title={m.value}
              >
                {m.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Compact summary + toggle when this is a secondary (non-primary) match */}
      {!expandedDetail && (
        <div className="flex items-center justify-between gap-2">
          <div className="text-[13px] truncate" style={{ color: 'var(--text-secondary)' }}>
            {e.glossSummary || '（點擊展開完整詞條、複詞與預標註例句）'}
          </div>
          <button
            type="button"
            onClick={() => setExpandedDetail(true)}
            className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] shrink-0 cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>展開詳解{e.exampleCount > 0 ? `（${e.exampleCount} 例句）` : ''}</span>
          </button>
        </div>
      )}

      {expandedDetail && (
        <div className="space-y-3">
          {/* 〔形〕 & 〔音〕 */}
          {(e.shapeNote || e.phonNote) && (
            <div className="space-y-1.5 text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {e.shapeNote && (
                <div id={anchorPrefix ? `${anchorPrefix}-shape` : undefined} className="scroll-mt-6">
                  <span className="font-semibold mr-1.5" style={{ color: 'var(--accent)' }}>
                    〔形〕
                  </span>
                  <span className="script-safe">{e.shapeNote}</span>
                </div>
              )}
              {e.phonNote && (
                <div id={anchorPrefix ? `${anchorPrefix}-phon` : undefined} className="scroll-mt-6">
                  <span className="font-semibold mr-1.5" style={{ color: 'var(--accent)' }}>
                    〔音〕
                  </span>
                  <span className="script-safe">{e.phonNote}</span>
                </div>
              )}
            </div>
          )}

          {/* 〔义〕 Full numbered senses + direct examples */}
          {senses.length > 0 ? (
            <div id={anchorPrefix ? `${anchorPrefix}-senses` : undefined} className="space-y-2 scroll-mt-6">
              <div className="text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                〔义〕
              </div>
              <div className="space-y-2.5 pl-1">
                {senses.map((s, idx) => (
                  <SenseBlock
                    key={`sense-${idx}`}
                    sense={s}
                    anchorId={anchorPrefix ? `${anchorPrefix}-sense-${idx}` : undefined}
                    defaultVisibleExamples={isPrimary ? 8 : 3}
                    verifyingKey={verifyingKey}
                    onVerify={onVerify}
                    onSendToGloss={onSendToGloss}
                  />
                ))}
              </div>
            </div>
          ) : (
            e.glossSummary && (
              <div
                id={anchorPrefix ? `${anchorPrefix}-senses` : undefined}
                className="text-[13px] font-medium scroll-mt-6"
                style={{ color: 'var(--text-primary)' }}
              >
                <span className="font-semibold mr-1.5 text-[12px]" style={{ color: 'var(--accent)' }}>
                  〔义〕
                </span>
                {e.glossSummary}
              </div>
            )
          )}

          {/* 词 Compounds + each compound's glosses & pre-glossed Leipzig examples */}
          {compounds.length > 0 && (
            <div
              id={anchorPrefix ? `${anchorPrefix}-compounds` : undefined}
              className="space-y-2.5 pt-1 border-t scroll-mt-6"
              style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                  词（收錄複詞 {compounds.length} 條）
                </span>
              </div>
              <div className="space-y-3">
                {visibleCompounds.map((comp, cIdx) => (
                  <div
                    key={`${comp.headword}-${cIdx}`}
                    id={anchorPrefix ? `${anchorPrefix}-comp-${cIdx}` : undefined}
                    className="rounded-lg p-3 space-y-2 scroll-mt-6"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.02)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {comp.headword && (
                        <button
                          type="button"
                          onClick={() => onSelectQuery(comp.headword)}
                          className="text-[17px] font-medium cursor-pointer hover:underline script-safe"
                          style={{
                            fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                            color: 'var(--text-primary)',
                          }}
                          title={`查詢複詞 ${comp.headword}`}
                        >
                          【{comp.headword}】
                        </button>
                      )}
                      {comp.headword && (
                        <TangutSpeakButton
                          text={comp.headword}
                          reading={comp.gongReading || comp.reading || ''}
                          compact
                          label=""
                        />
                      )}
                      {comp.reading && (
                        <span className="font-mono text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {comp.reading}
                        </span>
                      )}
                      {comp.gongReading && (
                        <span className="font-mono text-[11.5px]" style={{ color: 'var(--accent)' }}>
                          拟音表 {comp.gongReading}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {(comp.senses || []).map((s, sIdx) => (
                        <SenseBlock
                          key={`comp-${cIdx}-s-${sIdx}`}
                          sense={s}
                          defaultVisibleExamples={isPrimary ? 8 : 3}
                          verifyingKey={verifyingKey}
                          onVerify={onVerify}
                          onSendToGloss={onSendToGloss}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                {hiddenCompounds > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCompounds(true)}
                    className="ghost-btn inline-flex items-center gap-1 px-3 py-1.5 text-[11.5px] cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>展開其餘 {hiddenCompounds} 條複詞與例句（共 {compounds.length} 條）</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Fallback examples when an entry has flat examples without richDetail senses/compounds */}
          {fallbackExamples.length > 0 && (
            <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}>
              <div className="text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                收錄例句（{fallbackExamples.length}）
              </div>
              {fallbackExamples.slice(0, isPrimary ? 8 : 3).map((ex, idx) => (
                <DictExampleItem
                  key={`fb-${idx}`}
                  ex={ex}
                  verifyingKey={verifyingKey}
                  onVerify={onVerify}
                  onSendToGloss={onSendToGloss}
                />
              ))}
            </div>
          )}

          {/* Continuation Notes (接上) */}
          {(rd?.continuationNotes || []).length > 0 && (
            <div className="text-[11.5px] leading-relaxed script-safe" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-semibold mr-1.5" style={{ color: 'var(--accent)' }}>
                〔接上〕
              </span>
              {rd!.continuationNotes!.join(' ')}
            </div>
          )}

          {/* ★按 Editorial / Paleographic Notes */}
          {(rd?.editorNotes || []).length > 0 && (
            <div
              id={anchorPrefix ? `${anchorPrefix}-notes` : undefined}
              className="rounded-lg px-3 py-2 text-[11.5px] leading-relaxed space-y-1 script-safe scroll-mt-6"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                border: '1px solid var(--status-warn-border)',
                color: 'var(--status-warn-fg)',
              }}
            >
              {rd!.editorNotes!.map((note, idx) => (
                <div key={`an-${idx}`}>{note}</div>
              ))}
            </div>
          )}

          {/* Footer: 原书截图 + 第 X 册第 Y 页 · code */}
          {(e.sourcePage || rd?.scanSegmentSummary || (rd?.sourceFooters && rd.sourceFooters.length > 0)) && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px]"
              style={{ borderColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-muted)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                {rd?.scanSegmentSummary && <span>{rd.scanSegmentSummary}</span>}
                <span className="font-mono">
                  {rd?.sourceFooters && rd.sourceFooters.length > 0
                    ? rd.sourceFooters.join(' ｜ ')
                    : e.sourcePage}
                </span>
              </div>
              {hanPages.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenScan({
                      dict: 'han',
                      pageId: hanPages[0].pageId,
                      label: hanPages[0].label,
                      siblingPages: hanPages,
                    })
                  }
                  className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  <FileImage className="w-3 h-3" />
                  <span>查看原書掃描頁</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface LiFanwenOcrCardProps {
  entry: LiFanwenOcrEntry;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSendToGloss: (tangutText: string) => void;
  onOpenScan: (scan: ActiveScanState) => void;
  onOpenWenhai?: (ch: string) => void;
  wenhaiEntry?: WenhaiEntry | null;
  anchorId?: string;
}

function LiFanwenOcrCard({
  entry: li,
  verifyingKey,
  onVerify,
  onSendToGloss,
  onOpenScan,
  onOpenWenhai,
  wenhaiEntry,
  anchorId,
}: LiFanwenOcrCardProps) {
  const [showAllExamples, setShowAllExamples] = useState(false);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const examples = li.examples || [];
  const visible = showAllExamples ? examples : examples.slice(0, 6);
  const hiddenCount = examples.length - visible.length;

  return (
    <div
      id={anchorId}
      className="rounded-xl p-4 space-y-3 scroll-mt-6"
      style={{
        backgroundColor: 'rgba(56, 189, 248, 0.032)',
        border: '1px solid rgba(56, 189, 248, 0.22)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="text-3xl leading-none script-safe"
            style={{
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              color: 'var(--text-primary)',
            }}
          >
            {li.headword}
          </span>
          <TangutSpeakButton text={li.headword} compact label="朗讀" />
          <span
            className="px-2 py-0.5 rounded text-[10.5px] font-medium"
            style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
          >
            李範文《簡明夏漢字典》
          </span>
          {li.liNumber && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              L{li.liNumber}
            </span>
          )}
          {li.fourCorner && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              四角 {li.fourCorner}
            </span>
          )}
          <span
            className="px-1.5 py-0.5 rounded font-mono text-[10px]"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-muted)' }}
            title="由本地自動更新之 FlagRain tangut-mixocr ONNX 引擎辨識"
          >
            FlagRain {li.ocrModel || 'mixocr-v4.9'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {wenhaiEntry && onOpenWenhai && (
            <button
              type="button"
              onClick={() => onOpenWenhai(wenhaiEntry.char)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
              title={`於《文海》西夏刻本原書影印定位「${wenhaiEntry.char}」（${wenhaiEntry.ref} · ${wenhaiEntry.lfwFormatted}）`}
            >
              <ScrollText className="w-3 h-3" />
              <span>文海 {wenhaiEntry.ref}</span>
            </button>
          )}
          {li.pageId && (
            <button
              type="button"
              onClick={() =>
                onOpenScan({
                  dict: 'li',
                  pageId: li.pageId,
                  label: li.pageId,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc' }}
              title={`查看李範文《簡明夏漢字典》原書掃描頁 ${li.pageId}`}
            >
              <FileImage className="w-3 h-3" />
              <span>李範文原書頁 {li.pageId}</span>
            </button>
          )}
        </div>
      </div>

      {li.phonLine && (
        <div className="text-[12px] font-mono script-safe" style={{ color: 'var(--accent)' }}>
          {li.phonLine}
        </div>
      )}

      {(li.englishGloss || li.chineseGloss) && (
        <div className="space-y-1 text-[13px]">
          {li.englishGloss && (
            <div className="italic" style={{ color: '#bae6fd' }}>
              {li.englishGloss}
            </div>
          )}
          {li.chineseGloss && (
            <div className="font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
              {li.chineseGloss}
            </div>
          )}
        </div>
      )}

      {visible.length > 0 && (
        <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}>
          <div className="text-[11.5px] font-semibold" style={{ color: '#7dd3fc' }}>
            收錄詞語與例句（{examples.length} 條 · 行內自動對齊萊比錫標註）
          </div>
          <div className="space-y-2">
            {visible.map((ex, idx) => (
              <DictExampleItem
                key={`li-ex-${li.id}-${idx}`}
                ex={ex}
                verifyingKey={verifyingKey}
                onVerify={onVerify}
                onSendToGloss={onSendToGloss}
              />
            ))}
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllExamples(true)}
                className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
                style={{ color: '#7dd3fc' }}
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>展開其餘 {hiddenCount} 條李範文例句（共 {examples.length} 條）</span>
              </button>
            )}
          </div>
        </div>
      )}

      {li.rawOcrText && (
        <div className="pt-1 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.05)' }}>
          <button
            type="button"
            onClick={() => setShowRawOcr((v) => !v)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            {showRawOcr ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>{showRawOcr ? '收合 FlagRain OCR 原文錄文' : '查看 FlagRain OCR 原文錄文'}</span>
          </button>
          {showRawOcr && (
            <pre
              className="mt-2 p-2.5 rounded-lg text-[11.5px] leading-relaxed whitespace-pre-wrap script-safe overflow-x-auto"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.25)',
                color: 'var(--text-secondary)',
                fontFamily: "var(--font-sans), 'TangutN4694', sans-serif",
              }}
            >
              {li.rawOcrText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

interface LexiconOutlineSidebarProps {
  primaryHanEntries: TangutDictEntry[];
  liEntries: LiFanwenOcrEntry[];
  secondaryHanEntries: TangutDictEntry[];
  relatedCompoundsCount: number;
  extEntries: TangutPhilologyExtEntry[];
  verbCount: number;
  buddhistCount: number;
  activeSection: 'dict' | 'grammar' | 'corpus' | 'all';
  grammarRulesCount: number;
  corpusTotalCount: number;
  activeAnchorId: string;
  onJump: (anchorId: string, opts?: { expandHanIdx?: number; expandCompoundsHanIdx?: number }) => void;
  onCollapse?: () => void;
  isMobile?: boolean;
}

function trimTocPreview(text: string, maxLen = 14): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function LexiconOutlineSidebar({
  primaryHanEntries,
  liEntries,
  secondaryHanEntries,
  relatedCompoundsCount,
  extEntries,
  verbCount,
  buddhistCount,
  activeSection,
  grammarRulesCount,
  corpusTotalCount,
  activeAnchorId,
  onJump,
  onCollapse,
  isMobile = false,
}: LexiconOutlineSidebarProps) {
  const { t } = useI18n();
  const [expandedTocCompCards, setExpandedTocCompCards] = useState<Record<number, boolean>>({});

  const itemStyle = (id: string) =>
    activeAnchorId === id
      ? {
          backgroundColor: 'rgba(231, 201, 138, 0.16)',
          color: 'var(--accent)',
          fontWeight: 600,
        }
      : {
          backgroundColor: 'transparent',
          color: 'var(--text-secondary)',
        };

  return (
    <nav
      aria-label={t('辭書條目導航', 'Lexicon Entry Outline')}
      className={
        isMobile
          ? 'rounded-xl p-3 space-y-2'
          : 'rounded-xl p-3 space-y-2.5 lg:sticky lg:top-4 lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto'
      }
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.028)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div
        className="flex items-center justify-between gap-2 pb-2 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: 'var(--accent)' }}>
          <ListTree className="w-3.5 h-3.5 shrink-0" />
          <span>{t('條目導航', 'Entry Outline')}</span>
        </div>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="p-1 rounded-md cursor-pointer transition hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
            title={t('收合側邊導航欄', 'Collapse outline sidebar')}
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-2.5 text-[12px]">
        {/* 1. Phonology Quick Guide (音韻快速導覽) — Heading only */}
        {extEntries.map((r, extIdx) => {
          const p = `lex-ext-${extIdx}`;
          return (
            <div
              key={`toc-ext-${r.ch}`}
              className={extIdx > 0 ? 'space-y-1 pt-1.5 border-t' : 'space-y-1'}
              style={extIdx > 0 ? { borderColor: 'var(--border-hairline)' } : undefined}
            >
              <button
                type="button"
                onClick={() => onJump(p)}
                className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left cursor-pointer transition hover:bg-white/5"
                style={
                  activeAnchorId === p
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)', fontWeight: 600 }
                    : { color: 'var(--accent)', fontWeight: 600 }
                }
              >
                <span className="truncate">{t('音韻快速導覽', 'Phonology Quick Guide')}</span>
                <span
                  className="shrink-0 text-[15px] leading-none script-safe"
                  style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif" }}
                >
                  {r.ch}
                </span>
              </button>
            </div>
          );
        })}

        {/* 1b. Verbinator & Tangut Buddhist Lexicon (right below 音韻快速導覽) */}
        {verbCount > 0 && (
          <div
            className={extEntries.length > 0 ? 'pt-1.5 border-t' : ''}
            style={extEntries.length > 0 ? { borderColor: 'var(--border-hairline)' } : undefined}
          >
            <button
              type="button"
              onClick={() => onJump('lex-verb-section')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left cursor-pointer transition hover:bg-white/5"
              style={
                activeAnchorId === 'lex-verb-section'
                  ? { backgroundColor: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7', fontWeight: 600 }
                  : { color: '#6ee7b7', fontWeight: 600 }
              }
            >
              <span className="truncate">{t('西夏語動詞檢索 Verbinator', 'Tangut Verbinator')}</span>
              <span className="text-[10px] font-mono opacity-80 shrink-0">{verbCount}</span>
            </button>
          </div>
        )}
        {buddhistCount > 0 && (
          <div
            className={extEntries.length > 0 || verbCount > 0 ? 'pt-1.5 border-t' : ''}
            style={extEntries.length > 0 || verbCount > 0 ? { borderColor: 'var(--border-hairline)' } : undefined}
          >
            <button
              type="button"
              onClick={() => onJump('lex-buddhist-section')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left cursor-pointer transition hover:bg-white/5"
              style={
                activeAnchorId === 'lex-buddhist-section'
                  ? { backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24', fontWeight: 600 }
                  : { color: '#fbbf24', fontWeight: 600 }
              }
            >
              <span className="truncate">{t('《西夏語佛教詞彙庫》', 'Tangut Buddhist Lexicon')}</span>
              <span className="text-[10px] font-mono opacity-80 shrink-0">{buddhistCount}</span>
            </button>
          </div>
        )}

        {/* 2. Han Xiaomang 《西夏文詞典》 */}
        {primaryHanEntries.map((e, idx) => {
          const prefix = `lex-han-${idx}`;
          const rd = e.richDetail;
          const senses = rd?.senses || [];
          const compounds = rd?.compounds || [];
          const editorNotes = rd?.editorNotes || [];
          const showAllTocComps = Boolean(expandedTocCompCards[idx]);
          const tocComps = showAllTocComps ? compounds : compounds.slice(0, 8);
          const needExpandCard = idx > 0;
          const showTopDivider = idx > 0 || extEntries.length > 0;

          return (
            <div
              key={`toc-han-${e.id}`}
              className={showTopDivider ? 'space-y-1 pt-1.5 border-t' : 'space-y-1'}
              style={showTopDivider ? { borderColor: 'var(--border-hairline)' } : undefined}
            >
              <button
                type="button"
                onClick={() => onJump(prefix, needExpandCard ? { expandHanIdx: idx } : undefined)}
                className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left cursor-pointer transition hover:bg-white/5"
                style={
                  activeAnchorId === prefix
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)', fontWeight: 600 }
                    : { color: 'var(--text-primary)', fontWeight: 600 }
                }
              >
                <span className="truncate">
                  {t('韓小忙《西夏文詞典》', 'Han Xiaomang Dict.')}
                </span>
                <span
                  className="shrink-0 text-[15px] leading-none script-safe"
                  style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--accent)' }}
                >
                  {e.headword}
                </span>
              </button>

              <div
                className="ml-2 pl-2.5 space-y-0.5 border-l"
                style={{ borderColor: 'rgba(231, 201, 138, 0.2)' }}
              >
                {e.shapeNote && (
                  <button
                    type="button"
                    onClick={() => onJump(`${prefix}-shape`, needExpandCard ? { expandHanIdx: idx } : undefined)}
                    className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
                    style={itemStyle(`${prefix}-shape`)}
                    title={e.shapeNote}
                  >
                    <span className="font-semibold shrink-0" style={{ color: 'var(--accent)' }}>形</span>
                    <span className="truncate opacity-80">{trimTocPreview(e.shapeNote, 11)}</span>
                  </button>
                )}

                {e.phonNote && (
                  <button
                    type="button"
                    onClick={() => onJump(`${prefix}-phon`, needExpandCard ? { expandHanIdx: idx } : undefined)}
                    className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
                    style={itemStyle(`${prefix}-phon`)}
                    title={e.phonNote}
                  >
                    <span className="font-semibold shrink-0" style={{ color: 'var(--accent)' }}>音</span>
                    <span className="truncate opacity-80">{trimTocPreview(e.phonNote, 11)}</span>
                  </button>
                )}

                {(senses.length > 0 || e.glossSummary) && (
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => onJump(`${prefix}-senses`, needExpandCard ? { expandHanIdx: idx } : undefined)}
                      className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
                      style={itemStyle(`${prefix}-senses`)}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold shrink-0" style={{ color: 'var(--accent)' }}>義</span>
                        {senses.length === 0 && e.glossSummary && (
                          <span className="truncate opacity-80">{trimTocPreview(e.glossSummary, 11)}</span>
                        )}
                      </span>
                      {senses.length > 0 && (
                        <span className="text-[10px] font-mono opacity-70 shrink-0">{senses.length}</span>
                      )}
                    </button>

                    {senses.length > 0 && (
                      <div
                        className="ml-2.5 pl-2 space-y-0.5 border-l"
                        style={{ borderColor: 'rgba(255, 255, 255, 0.08)' }}
                      >
                        {senses.map((s, sIdx) => {
                          const sid = `${prefix}-sense-${sIdx}`;
                          const labelNum = s.num || `${sIdx + 1}.`;
                          const preview = trimTocPreview(s.text || '', 12);
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => onJump(sid, needExpandCard ? { expandHanIdx: idx } : undefined)}
                              className="w-full flex items-baseline gap-1 px-1.5 py-0.5 rounded text-left text-[11px] cursor-pointer transition hover:bg-white/5 script-safe"
                              style={itemStyle(sid)}
                              title={`${labelNum} ${s.text || ''}`.trim()}
                            >
                              <span className="font-mono shrink-0" style={{ color: 'var(--accent)' }}>
                                {labelNum}
                              </span>
                              <span className="truncate">{preview || t(`第 ${sIdx + 1} 條`, `Sense ${sIdx + 1}`)}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {compounds.length > 0 && (
                  <div className="space-y-0.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onJump(`${prefix}-compounds`, needExpandCard ? { expandHanIdx: idx } : undefined)}
                      className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
                      style={itemStyle(`${prefix}-compounds`)}
                    >
                      <span className="font-semibold" style={{ color: 'var(--accent)' }}>詞（複詞）</span>
                      <span className="text-[10px] font-mono opacity-75">{compounds.length}</span>
                    </button>
                    <div
                      className="ml-2.5 pl-2 space-y-0.5 border-l"
                      style={{ borderColor: 'rgba(255, 255, 255, 0.08)' }}
                    >
                      {tocComps.map((cp, cIdx) => {
                        const cid = `${prefix}-comp-${cIdx}`;
                        const firstSense = (cp.senses && cp.senses[0]?.text) || '';
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() =>
                              onJump(cid, {
                                expandHanIdx: needExpandCard ? idx : undefined,
                                expandCompoundsHanIdx: idx,
                              })
                            }
                            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 rounded text-left text-[11px] cursor-pointer transition hover:bg-white/5 script-safe"
                            style={itemStyle(cid)}
                            title={`${cp.headword || ''} ${firstSense}`.trim()}
                          >
                            <span
                              className="shrink-0 text-[13px] leading-none"
                              style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif" }}
                            >
                              {cp.headword || `#${cIdx + 1}`}
                            </span>
                            {firstSense && <span className="truncate opacity-75">{trimTocPreview(firstSense, 8)}</span>}
                          </button>
                        );
                      })}
                      {compounds.length > 8 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTocCompCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="w-full px-1.5 py-0.5 text-left text-[10.5px] cursor-pointer hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          {showAllTocComps
                            ? t('收合複詞清單', 'Collapse compounds')
                            : t(`展開全部 ${compounds.length} 條複詞…`, `Show all ${compounds.length} compounds…`)}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {editorNotes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onJump(`${prefix}-notes`, needExpandCard ? { expandHanIdx: idx } : undefined)}
                    className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
                    style={itemStyle(`${prefix}-notes`)}
                  >
                    <span className="font-semibold shrink-0" style={{ color: '#fde68a' }}>按</span>
                    <span className="truncate opacity-80">{t('按語與校記', 'Editorial Notes')}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* 2. Li Fanwen 《簡明夏漢字典》 */}
        {liEntries.length > 0 && (
          <div className="space-y-1 pt-1.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => onJump('lex-li-section')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left cursor-pointer transition hover:bg-white/5"
              style={
                activeAnchorId === 'lex-li-section'
                  ? { backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc', fontWeight: 600 }
                  : { color: '#7dd3fc', fontWeight: 600 }
              }
            >
              <span className="truncate">{t('李範文《簡明夏漢字典》', 'Li Fanwen Dict.')}</span>
              <span className="text-[10px] font-mono opacity-80 shrink-0">{liEntries.length}</span>
            </button>
            <div
              className="ml-2 pl-2.5 space-y-0.5 border-l"
              style={{ borderColor: 'rgba(56, 189, 248, 0.22)' }}
            >
              {liEntries.map((li, lIdx) => {
                const lid = `lex-li-${lIdx}`;
                const preview = trimTocPreview(li.chineseGloss || '', 10);
                return (
                  <button
                    key={lid}
                    type="button"
                    onClick={() => onJump(lid)}
                    className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-left text-[11px] cursor-pointer transition hover:bg-white/5 script-safe"
                    style={itemStyle(lid)}
                    title={`${li.headword} ${li.liNumber ? `L${li.liNumber}` : ''} ${li.chineseGloss || ''}`.trim()}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="shrink-0 text-[13px] leading-none"
                        style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif" }}
                      >
                        {li.headword}
                      </span>
                      {li.liNumber && <span className="font-mono text-[10px] opacity-80 shrink-0">L{li.liNumber}</span>}
                      {preview && <span className="truncate opacity-75">{preview}</span>}
                    </span>
                    {(li.examples || []).length > 0 && (
                      <span className="text-[10px] font-mono opacity-65 shrink-0">{li.examples!.length}例</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Secondary Han Mentions */}
        {secondaryHanEntries.length > 0 && (
          <div className="pt-1.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => onJump('lex-han-secondary')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
              style={itemStyle('lex-han-secondary')}
            >
              <span className="truncate">{t('相關提及詞條', 'Cross-Mentions')}</span>
              <span className="text-[10px] font-mono opacity-75 shrink-0">{secondaryHanEntries.length}</span>
            </button>
          </div>
        )}

        {/* 4. Related Compounds Family */}
        {relatedCompoundsCount > 0 && (
          <div className="pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => onJump('lex-related-compounds')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
              style={itemStyle('lex-related-compounds')}
            >
              <span className="truncate">{t('詞 · 關聯構詞與複詞', 'Related Compounds')}</span>
              <span className="text-[10px] font-mono opacity-75 shrink-0">{relatedCompoundsCount}</span>
            </button>
          </div>
        )}

        {/* 6. Grammar & Corpus quick anchors when "All" tab is active */}
        {activeSection === 'all' && (
          <div className="space-y-0.5 pt-1.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => onJump('lex-sec-grammar')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
              style={itemStyle('lex-sec-grammar')}
            >
              <span className="truncate">{t('語法功能與規則', 'Grammar Rules')}</span>
              <span className="text-[10px] font-mono opacity-75 shrink-0">{grammarRulesCount}</span>
            </button>
            <button
              type="button"
              onClick={() => onJump('lex-sec-corpus')}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-left text-[11.5px] cursor-pointer transition hover:bg-white/5"
              style={itemStyle('lex-sec-corpus')}
            >
              <span className="truncate">{t('全語料庫對齊例句', 'Corpus Examples')}</span>
              <span className="text-[10px] font-mono opacity-75 shrink-0">{corpusTotalCount}</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}

interface TangutLexiconLookupViewProps {
  initialQuery?: string;
  onSendToGloss: (tangutText: string) => void;
}

export function TangutLexiconLookupView({
  initialQuery,
  onSendToGloss,
}: TangutLexiconLookupViewProps) {
  const { t } = useI18n();
  const [lookupTool, setLookupTool] = useState<'general' | 'buddhist' | 'verbs' | 'draw' | 'radical' | 'similar' | 'chinese' | 'wenhai' | 'chains' | 'chart'>('general');
  const [showInlineIme, setShowInlineIme] = useState(false);
  const [wenhaiStore, setWenhaiStore] = useState<WenhaiStore | null>(null);
  const [philExtStore, setPhilExtStore] = useState<TangutPhilologyExtStore | null>(null);
  const [buddhistStore, setBuddhistStore] = useState<TangutBuddhistStore | null>(null);
  const [buddhistJumpQuery, setBuddhistJumpQuery] = useState<string>('');
  const [verbStore, setVerbStore] = useState<TangutVerbStore | null>(null);
  const [verbJumpQuery, setVerbJumpQuery] = useState<string>('');
  const [wenhaiJumpQuery, setWenhaiJumpQuery] = useState<string>('');
  const [wenhaiJumpNonce, setWenhaiJumpNonce] = useState(0);
  const [chainsJumpQuery, setChainsJumpQuery] = useState<string>('');
  const [chainsJumpNonce, setChainsJumpNonce] = useState(0);

  const [query, setQuery] = useState(initialQuery || '');
  const [debouncedQuery, setDebouncedQuery] = useState((initialQuery || '').trim());
  const [fuzzy, setFuzzy] = useState(true);
  const [result, setResult] = useState<TangutLexiconLookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeScan, setActiveScan] = useState<ActiveScanState | null>(null);
  const [steppingPage, setSteppingPage] = useState(false);
  const [showDraftExamples, setShowDraftExamples] = useState(true);
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'dict' | 'grammar' | 'corpus' | 'all'>('dict');

  // Radical / Component Lookup state
  const [radicalPos, setRadicalPos] = useState<'all' | '左' | '右' | '上'>('all');
  const [radicals, setRadicals] = useState<TangutRadicalInfo[]>([]);
  const [radicalsLimit, setRadicalsLimit] = useState(90);
  const [selectedComponents, setSelectedComponents] = useState<string[]>([]);
  const [radicalStrokes, setRadicalStrokes] = useState('');
  const [radicalMatches, setRadicalMatches] = useState<TangutRadicalCharMatch[]>([]);
  const [radicalTotal, setRadicalTotal] = useState(0);
  const [radicalLoading, setRadicalLoading] = useState(false);

  // Similar-Glyph Lookup state
  const [similarChar, setSimilarChar] = useState('');
  const [similarTargetInfo, setSimilarTargetInfo] = useState<TangutRadicalCharMatch | null>(null);
  const [similarMatches, setSimilarMatches] = useState<SimilarGlyphMatch[]>([]);
  const [similarLoading, setSimilarLoading] = useState(false);

  // Chinese-Meaning -> Tangut Jump state
  const [chineseQuery, setChineseQuery] = useState('');
  const [chineseMatches, setChineseMatches] = useState<ChineseMeaningMatch[]>([]);
  const [chineseTotal, setChineseTotal] = useState(0);
  const [chineseLoading, setChineseLoading] = useState(false);
  const [quickChineseMatches, setQuickChineseMatches] = useState<ChineseMeaningMatch[]>([]);

  // Automatic GitHub Release dictionary pack bootstrap status
  const [bootstrapStatus, setBootstrapStatus] = useState<TangutDictBootstrapStatus | null>(null);

  // Sticky Lexicon Outline Sidebar state
  const [tocOpen, setTocOpen] = useState(true);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [activeAnchorId, setActiveAnchorId] = useState('');
  const [forceExpandHanMap, setForceExpandHanMap] = useState<Record<number, boolean>>({});
  const [forceExpandCompsMap, setForceExpandCompsMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setForceExpandHanMap({});
    setForceExpandCompsMap({});
    setActiveAnchorId('');
    setMobileTocOpen(false);
  }, [result?.query]);

  const { primaryHanEntries, secondaryHanEntries } = useMemo(() => {
    if (!result) return { primaryHanEntries: [] as TangutDictEntry[], secondaryHanEntries: [] as TangutDictEntry[] };
    const exactMatches = result.entries.filter((e) => e.headword === result.query);
    return {
      primaryHanEntries: exactMatches.length > 0 ? exactMatches : result.entries,
      secondaryHanEntries:
        exactMatches.length > 0 ? result.entries.filter((e) => e.headword !== result.query) : [],
    };
  }, [result]);

  const [recentGeneral, setRecentGeneral] = useState<string[]>(() => loadRecentLookups('general'));

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q || lookupTool !== 'general') return;
    setRecentGeneral(pushRecentLookup('general', q));
  }, [debouncedQuery, lookupTool]);

  const buddhistMatches = useMemo(() => {
    if (!buddhistStore || !debouncedQuery) return [];
    return searchBuddhistLexicon(buddhistStore, debouncedQuery, 8);
  }, [buddhistStore, debouncedQuery]);

  const verbMatches = useMemo(() => {
    if (!verbStore || !debouncedQuery) return [];
    return searchTangutVerbs(verbStore, debouncedQuery, 4);
  }, [verbStore, debouncedQuery]);

  const extEntries = useMemo(() => {
    if (!philExtStore || !result) return [] as TangutPhilologyExtEntry[];
    const candidateChars = Array.from(
      new Set(
        [
          ...primaryHanEntries.map((e) => e.headword),
          ...(result.liEntries || []).map((l) => l.headword),
        ].filter((hw) => Array.from(hw).length === 1 && philExtStore.byChar.has(hw)),
      ),
    ).slice(0, 2);
    return candidateChars.map((ch) => philExtStore.byChar.get(ch)!);
  }, [philExtStore, result, primaryHanEntries]);

  const handleTocJump = useCallback(
    (anchorId: string, opts?: { expandHanIdx?: number; expandCompoundsHanIdx?: number }) => {
      setActiveAnchorId(anchorId);
      setMobileTocOpen(false);
      let needsDelay = false;
      if (opts?.expandHanIdx !== undefined) {
        setForceExpandHanMap((prev) => ({ ...prev, [opts.expandHanIdx!]: true }));
        needsDelay = true;
      }
      if (opts?.expandCompoundsHanIdx !== undefined) {
        setForceExpandCompsMap((prev) => ({ ...prev, [opts.expandCompoundsHanIdx!]: true }));
        needsDelay = true;
      }
      const doScroll = () => {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      if (needsDelay) {
        window.setTimeout(doScroll, 60);
      } else {
        doScroll();
      }
    },
    [],
  );

  // Scroll-spy for Lexicon Outline Sidebar
  useEffect(() => {
    if (lookupTool !== 'general' || !result) return;
    if (activeSection !== 'dict' && activeSection !== 'all') return;
    const ids: string[] = [];
    extEntries.forEach((_r, extIdx) => {
      ids.push(`lex-ext-${extIdx}`);
    });
    if (verbMatches.length > 0) ids.push('lex-verb-section');
    if (buddhistMatches.length > 0) ids.push('lex-buddhist-section');
    primaryHanEntries.forEach((e, idx) => {
      const p = `lex-han-${idx}`;
      ids.push(p);
      if (e.shapeNote) ids.push(`${p}-shape`);
      if (e.phonNote) ids.push(`${p}-phon`);
      const senses = e.richDetail?.senses || [];
      if (senses.length > 0 || e.glossSummary) ids.push(`${p}-senses`);
      senses.forEach((_, sIdx) => ids.push(`${p}-sense-${sIdx}`));
      const comps = e.richDetail?.compounds || [];
      if (comps.length > 0) ids.push(`${p}-compounds`);
      comps.forEach((_, cIdx) => ids.push(`${p}-comp-${cIdx}`));
      if ((e.richDetail?.editorNotes || []).length > 0) ids.push(`${p}-notes`);
    });
    if ((result.liEntries || []).length > 0) {
      ids.push('lex-li-section');
      (result.liEntries || []).forEach((_, lIdx) => ids.push(`lex-li-${lIdx}`));
    }
    if (secondaryHanEntries.length > 0) ids.push('lex-han-secondary');
    if (result.relatedCompounds.length > 0) ids.push('lex-related-compounds');
    if (activeSection === 'all') {
      ids.push('lex-sec-grammar', 'lex-sec-corpus');
    }

    const targets = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveAnchorId(visible[0].target.id);
        }
      },
      { rootMargin: '-8% 0px -72% 0px', threshold: 0 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [lookupTool, result, activeSection, primaryHanEntries, secondaryHanEntries, extEntries, forceExpandHanMap, forceExpandCompsMap]);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let prevTextReady = false;

    const poll = async () => {
      try {
        const st = await fetchTangutDictBootstrapStatusApi();
        if (cancelled) return;
        setBootstrapStatus(st);
        if (st.textDbReady && !prevTextReady && debouncedQuery) {
          void lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 })
            .then((refreshed) => {
              if (!cancelled) setResult(refreshed);
            })
            .catch(() => {});
        }
        prevTextReady = st.textDbReady;
        if (st.phase === 'downloading') {
          timer = window.setTimeout(() => void poll(), 1500);
        }
      } catch {
        // ignore
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [debouncedQuery, fuzzy]);

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      setLookupTool('general');
      setQuery(initialQuery.trim());
    }
  }, [initialQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 240);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (lookupTool !== 'general') return;
    if (!debouncedQuery) {
      setResult(null);
      setQuickChineseMatches([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    let effectiveQ = debouncedQuery;
    if (philExtStore) {
      const compact = debouncedQuery.replace(/\s+/g, '');
      const polyExplicit =
        compact.match(/^<([A-Za-z']+)>$/)?.[1] ||
        compact.match(/^poly:([A-Za-z']+)$/i)?.[1];
      const idHit = philExtStore.byId.get(compact.toUpperCase());
      if (polyExplicit) {
        const polyHits = philExtStore.byPolyPinyin.get(polyExplicit.toLowerCase());
        if (polyHits && polyHits.length > 0) effectiveQ = polyHits.slice(0, 8).join('');
      } else if (idHit) {
        effectiveQ = idHit;
      } else if (/^[a-z]{2,10}$/i.test(compact)) {
        const cjHits = philExtStore.byCangjie.get(compact.toLowerCase());
        if (cjHits && cjHits.length > 0) effectiveQ = cjHits[0];
      }
    }
    void lookupTangutLexiconApi({ q: effectiveQ, fuzzy, limit: 16 })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // If user typed pure Chinese in general search, also surface instant semantic jump pills!
    if (/^[\u4e00-\u9fff]+$/.test(debouncedQuery)) {
      void searchTangutByChineseApi({ q: debouncedQuery, limit: 16 }).then((sem) => {
        if (!cancelled) setQuickChineseMatches(sem.matches);
      });
    } else {
      setQuickChineseMatches([]);
    }
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, fuzzy, lookupTool]);

  // Load radicals list when radical mode opens
  useEffect(() => {
    if (lookupTool !== 'radical') return;
    let cancelled = false;
    void fetchTangutRadicalsApi({ position: radicalPos, limit: radicalsLimit }).then((d) => {
      if (!cancelled) setRadicals(d.radicals);
    });
    return () => {
      cancelled = true;
    };
  }, [lookupTool, radicalPos, radicalsLimit]);

  // Query characters matching selected components
  useEffect(() => {
    if (lookupTool !== 'radical') return;
    if (selectedComponents.length === 0) {
      setRadicalMatches([]);
      setRadicalTotal(0);
      return;
    }
    let cancelled = false;
    setRadicalLoading(true);
    const st = Number.parseInt(radicalStrokes, 10) || 0;
    void searchTangutByRadicalsApi({
      components: selectedComponents,
      position: radicalPos,
      strokes: st > 0 ? st : undefined,
      limit: 100,
    })
      .then((res) => {
        if (!cancelled) {
          setRadicalMatches(res.matches);
          setRadicalTotal(res.total);
        }
      })
      .finally(() => {
        if (!cancelled) setRadicalLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lookupTool, selectedComponents, radicalPos, radicalStrokes]);

  // Query visually similar glyphs
  useEffect(() => {
    if (lookupTool !== 'similar') return;
    const ch = similarChar.trim();
    if (!ch) {
      setSimilarTargetInfo(null);
      setSimilarMatches([]);
      return;
    }
    let cancelled = false;
    setSimilarLoading(true);
    void findSimilarTangutGlyphsApi({ char: ch, limit: 30 })
      .then((res) => {
        if (!cancelled) {
          setSimilarTargetInfo(res.targetInfo);
          setSimilarMatches(res.similar);
        }
      })
      .finally(() => {
        if (!cancelled) setSimilarLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lookupTool, similarChar]);

  // Query Chinese -> semantically related Tangut characters
  useEffect(() => {
    if (lookupTool !== 'chinese') return;
    const q = chineseQuery.trim();
    if (!q) {
      setChineseMatches([]);
      setChineseTotal(0);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      setChineseLoading(true);
      void searchTangutByChineseApi({ q, limit: 48 })
        .then((res) => {
          if (!cancelled) {
            setChineseMatches(res.matches);
            setChineseTotal(res.total);
          }
        })
        .finally(() => {
          if (!cancelled) setChineseLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [lookupTool, chineseQuery]);

  // Preload lightweight Wenhai index (~113 KB) & Abinius/Tangut 6-scholar philology pack (~617 KB gz)
  useEffect(() => {
    let cancelled = false;
    loadWenhaiStore()
      .then((s) => {
        if (!cancelled) setWenhaiStore(s);
      })
      .catch(() => {});
    loadTangutPhilologyExt()
      .then((s) => {
        if (!cancelled) setPhilExtStore(s);
      })
      .catch(() => {});
    loadTangutBuddhistLexicon()
      .then((s) => {
        if (!cancelled) setBuddhistStore(s);
      })
      .catch(() => {});
    loadTangutVerbDict()
      .then((s) => {
        if (!cancelled) setVerbStore(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const jumpToTangutEntry = (tangutChar: string) => {
    setLookupTool('general');
    setActiveSection('dict');
    setQuery(tangutChar);
    setDebouncedQuery(tangutChar);
  };

  const openSimilarForChar = (tangutChar: string) => {
    setLookupTool('similar');
    setSimilarChar(tangutChar);
  };

  const openWenhaiForChar = (tangutChar: string) => {
    setWenhaiJumpQuery(tangutChar);
    setWenhaiJumpNonce((n) => n + 1);
    setLookupTool('wenhai');
  };

  const openChainsForChar = (tangutChar: string) => {
    setChainsJumpQuery(tangutChar);
    setChainsJumpNonce((n) => n + 1);
    setLookupTool('chains');
  };

  const handleVerifyDraft = async (key: string) => {
    setVerifyingKey(key);
    try {
      await updateGlossCorpusEntryApi(key, { status: 'verified' });
      const refreshed = await lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 });
      setResult(refreshed);
    } finally {
      setVerifyingKey(null);
    }
  };

  const handleStepScan = async (delta: number) => {
    if (!activeScan || steppingPage) return;
    if (activeScan.dict === 'li') {
      const next = stepLiPage(activeScan.pageId, delta);
      if (next) setActiveScan({ ...activeScan, pageId: next, label: next });
      return;
    }
    setSteppingPage(true);
    try {
      const next = await stepHanXiaomangPageApi(activeScan.pageId, delta);
      if (next) {
        setActiveScan({
          ...activeScan,
          pageId: next,
          label: formatHanPageCode(next),
        });
      }
    } finally {
      setSteppingPage(false);
    }
  };

  const directHanPages = result?.directHanPages || [];

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              {t('西夏語字詞檢索', 'Tangut Lexicon & Verbinator')}
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              SQLite FTS5 · 0 Token
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              `一站整合韓小忙《西夏文詞典》（含全 8 冊 4,872 頁原書掃描頁）、李範文《簡明夏漢字典》（730 頁原書掃描頁）、西夏語佛教詞彙庫（${formatStatCount(PROJECT_STATS.counts.buddhistEntries)} 佛教術語與漢藏梵對譯）、Verbinator 動詞檢索（${formatStatCount(PROJECT_STATS.counts.verbEntries)} 動詞多維剖析）、手寫查字、《文海》查字與反切鏈、西夏韻圖，以及語法規則與全語料庫對齊例句。`,
              `Integrates Han Xiaomang’s Tangut Dictionary (4,872 scans), Li Fanwen’s Dictionary (730 scans), Tangut Buddhist Lexicon (${formatStatCount(PROJECT_STATS.counts.buddhistEntries)}), Tangut Verbinator (${formatStatCount(PROJECT_STATS.counts.verbEntries)} verbs), Handwriting Lookup, Wenhai Facsimile & Fanqie Chains, Tangut Rhyme Chart, grammar rules & corpus examples.`,
            )}
          </p>
        </div>
      </div>

      {/* Primary View Tabs (5 Philological Views) */}
      <div className="underline-tabs">
          {(
            [
              {
                id: 'general' as const,
                label: t('綜合辭書檢索', 'Dictionary Lookup'),
                icon: Search,
                active:
                  lookupTool === 'general' ||
                  lookupTool === 'draw' ||
                  lookupTool === 'radical' ||
                  lookupTool === 'similar' ||
                  lookupTool === 'chinese',
              },
              {
                id: 'buddhist' as const,
                label: t(
                  `《西夏語佛教詞彙庫》${buddhistStore ? ` (${buddhistStore.meta.totalEntries})` : ''}`,
                  `Buddhist Lexicon${buddhistStore ? ` (${buddhistStore.meta.totalEntries})` : ''}`,
                ),
                icon: Sparkles,
                active: lookupTool === 'buddhist',
              },
              {
                id: 'verbs' as const,
                label: t(
                  `西夏語動詞檢索 Verbinator${verbStore ? ` (${verbStore.meta.totalEntries})` : ''}`,
                  `Tangut Verbinator${verbStore ? ` (${verbStore.meta.totalEntries})` : ''}`,
                ),
                icon: GitBranch,
                active: lookupTool === 'verbs',
              },
              { id: 'wenhai' as const, label: t('《文海》查字', 'Wenhai Facsimile'), icon: ScrollText, active: lookupTool === 'wenhai' },
              { id: 'chains' as const, label: t('反切鏈', 'Fanqie Chains'), icon: Link2, active: lookupTool === 'chains' },
              { id: 'chart' as const, label: t('西夏韻圖', 'Rhyme Chart'), icon: Table2, active: lookupTool === 'chart' },
            ]
          ).map((tabItem) => {
            const Icon = tabItem.icon;
            return (
              <button
                key={tabItem.id}
                type="button"
                data-active={tabItem.active}
                onClick={() => setLookupTool(tabItem.id)}
                className="underline-tab"
              >
                <Icon
                  className="w-3.5 h-3.5"
                  style={{ color: tabItem.active ? 'var(--accent)' : 'currentColor', opacity: tabItem.active ? 1 : 0.72 }}
                />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>

      <div
        className="rounded-2xl p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {/* Lookup Input Assistants (Auxiliary character discovery modes + Inline IME) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span className="text-[11px] mr-0.5" style={{ color: 'var(--text-muted)' }}>
              {t('查字輔助：', 'Assist:')}
            </span>
            {(
              [
                { id: 'general' as const, label: t('字音詞義', 'Standard'), icon: Search },
                { id: 'draw' as const, label: t('手寫查字', 'Handwriting'), icon: PenTool },
                { id: 'radical' as const, label: t('部首部件', 'Radicals'), icon: Grid2x2 },
                { id: 'similar' as const, label: t('形近字', 'Similar'), icon: Shapes },
                { id: 'chinese' as const, label: t('漢字反查', 'By Chinese'), icon: Languages },
              ]
            ).map((toolItem) => {
              const Icon = toolItem.icon;
              const isActive = lookupTool === toolItem.id;
              return (
                <button
                  key={toolItem.id}
                  type="button"
                  data-active={isActive}
                  onClick={() => setLookupTool(toolItem.id)}
                  className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer border"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: isActive ? 'var(--border-accent)' : 'var(--border-hairline)',
                    color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{toolItem.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowInlineIme((v) => !v)}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer border"
            style={
              showInlineIme
                ? {
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    borderColor: 'var(--border-accent)',
                  }
                : {
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                    borderColor: 'var(--border-hairline)',
                  }
            }
            title={t(
              '展開內嵌西夏文在線輸入法（四角號碼／夏漢序號／擬音／漢字義）',
              'Toggle inline Unicode Tangut IME (Four-Corner / Li ID / GHC / Meaning)',
            )}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>{showInlineIme ? t('收合在線輸入法', 'Hide Tangut IME') : t('在線西夏輸入法', 'Tangut IME')}</span>
          </button>
        </div>

        {/* Optional Collapsible Inline Tangut IME Bar */}
        {showInlineIme && (
          <InlineTangutImeBar
            compact
            onCommitChar={(ch) => {
              if (lookupTool === 'similar') {
                setSimilarChar(ch);
              } else if (lookupTool === 'wenhai') {
                openWenhaiForChar(ch);
              } else if (lookupTool === 'chains') {
                openChainsForChar(ch);
              } else {
                setLookupTool('general');
                setQuery((prev) => prev + ch);
              }
            }}
          />
        )}

        {/* Optional Automatic Dictionary Data Pack Download Progress / Retry Banner */}
        {bootstrapStatus &&
          (bootstrapStatus.phase === 'downloading' ||
            !bootstrapStatus.textDbReady ||
            bootstrapStatus.phase === 'error') && (
            <div
              className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[12px]"
              style={{
                backgroundColor:
                  bootstrapStatus.phase === 'error'
                    ? 'rgba(239, 68, 68, 0.08)'
                    : 'rgba(231, 201, 138, 0.08)',
                border:
                  bootstrapStatus.phase === 'error'
                    ? '1px solid rgba(248, 113, 113, 0.3)'
                    : '1px solid rgba(231, 201, 138, 0.25)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {bootstrapStatus.phase === 'downloading' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Download className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                )}
                <div className="min-w-0">
                  {bootstrapStatus.phase === 'downloading' ? (
                    <span>
                      正在從 GitHub Release 自動下載辭書數據：{bootstrapStatus.currentLabel || '辭書資料庫'}
                      {bootstrapStatus.totalBytes > 0
                        ? `（${(bootstrapStatus.downloadedBytes / (1024 * 1024)).toFixed(1)} / ${(bootstrapStatus.totalBytes / (1024 * 1024)).toFixed(1)} MB · ${bootstrapStatus.percent}%）`
                        : '…'}
                    </span>
                  ) : bootstrapStatus.phase === 'error' ? (
                    <span style={{ color: 'var(--status-danger-fg)' }}>
                      自動下載辭書數據中斷（{bootstrapStatus.error || '網路連線逾時'}），可點擊右側重試或在終端機執行{' '}
                      <code className="font-mono text-[11px]">npm run download-dicts</code>。
                    </span>
                  ) : (
                    <span>
                      本機尚未安裝完整辭書資料庫，點擊右側即可從 GitHub Release 自動下載韓小忙與李範文辭書數據與原書圖頁。
                    </span>
                  )}
                </div>
              </div>
              {bootstrapStatus.phase !== 'downloading' && (
                <button
                  type="button"
                  onClick={() => {
                    void triggerTangutDictBootstrapApi().then(setBootstrapStatus);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.18)',
                    color: 'var(--accent)',
                    border: '1px solid rgba(231, 201, 138, 0.35)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>一鍵下載完整辭書數據</span>
                </button>
              )}
            </div>
          )}

        {/* Tool 1: General Search Input */}
        {lookupTool === 'general' && (
          <>
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="flex-1 min-w-[240px] flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="輸入西夏字／複詞（如 𗫂、𗏁𗴮）、模糊擬音（如 do、ngwu）、漢字釋義（如 泣、智慧）、四角號碼或 K/L/S 編號…"
                  className="w-full bg-transparent text-[14px] outline-none script-safe"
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

              <button
                type="button"
                onClick={() => setFuzzy((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-[12px] font-medium cursor-pointer transition"
                style={
                  fuzzy
                    ? {
                        backgroundColor: 'rgba(231, 201, 138, 0.14)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(231, 201, 138, 0.28)',
                      }
                    : {
                        backgroundColor: 'rgba(255, 255, 255, 0.03)',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border-hairline)',
                      }
                }
                title="開啟模糊查詢：自動忽略聲調與 IPA 附加符號（如 ngwu → ŋwu̱²），並對多字詞自動拆字檢索"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: fuzzy ? 'var(--accent)' : '#71717a' }}
                />
                <span>模糊查詢：{fuzzy ? '開' : '關'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <span style={{ color: 'var(--text-muted)' }}>快速檢索範例：</span>
              {QUICK_EXAMPLES.map((ex) => (
                <button
                  key={ex.q}
                  type="button"
                  onClick={() => setQuery(ex.q)}
                  className="px-2.5 py-1 rounded-lg cursor-pointer transition hover:opacity-90 script-safe"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {recentGeneral.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                  <Clock className="w-3 h-3" />
                  <span>{t('最近查詢：', 'Recent:')}</span>
                </span>
                {recentGeneral.map((rq) => (
                  <button
                    key={rq}
                    type="button"
                    onClick={() => setQuery(rq)}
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
                  onClick={() => setRecentGeneral(clearRecentLookups('general'))}
                  className="text-[10.5px] cursor-pointer hover:underline ml-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t('清除', 'Clear')}
                </button>
              </div>
            )}

            <TangutVoiceControls />

            {/* Instant Chinese -> Tangut Semantic Jump Strip when user types Chinese in General Search */}
            {quickChineseMatches.length > 0 && (
              <div
                className="rounded-xl p-2.5 space-y-1.5"
                style={{
                  backgroundColor: 'rgba(56, 189, 248, 0.05)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span style={{ color: '#7dd3fc' }}>
                    與漢字「{debouncedQuery}」意思相近的西夏字（點擊直接跳轉完整詞條）：
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setChineseQuery(debouncedQuery);
                      setLookupTool('chinese');
                    }}
                    className="underline cursor-pointer"
                    style={{ color: '#7dd3fc' }}
                  >
                    查看全部 →
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickChineseMatches.slice(0, 12).map((m) => (
                    <button
                      key={`qzh-${m.headword}`}
                      type="button"
                      onClick={() => jumpToTangutEntry(m.headword)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] cursor-pointer transition hover:opacity-90 script-safe"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        color: 'var(--text-primary)',
                      }}
                      title={`${m.headword} ${m.gongReading} — ${m.matchedGloss}`}
                    >
                      <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '18px' }}>
                        {m.headword}
                      </span>
                      <span className="font-mono text-[10.5px]" style={{ color: 'var(--accent)' }}>
                        {m.gongReading}
                      </span>
                      <span className="text-[10.5px] max-w-[80px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {m.matchedGloss}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Tool 2: Radical / Component Lookup */}
        {lookupTool === 'radical' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span style={{ color: 'var(--text-muted)' }}>偏旁位置：</span>
                {(['all', '左', '右', '上'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setRadicalPos(pos)}
                    className="px-2.5 py-1 rounded-lg cursor-pointer transition"
                    style={
                      radicalPos === pos
                        ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                        : { backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-muted)' }
                    }
                  >
                    {pos === 'all' ? '不限位置' : `${pos}旁`}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={35}
                  value={radicalStrokes}
                  onChange={(e) => setRadicalStrokes(e.target.value)}
                  placeholder="篩選筆畫"
                  className="w-24 px-2.5 py-1 rounded-lg bg-black/25 text-[11.5px] outline-none font-mono"
                  style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              {selectedComponents.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <span style={{ color: 'var(--text-muted)' }}>已選部件（交集）：</span>
                  {selectedComponents.map((c) => (
                    <button
                      key={`sel-${c}`}
                      type="button"
                      onClick={() => setSelectedComponents((prev) => prev.filter((x) => x !== c))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer"
                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.18)', color: 'var(--accent)' }}
                    >
                      <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '16px' }}>
                        {c}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedComponents([]);
                      setRadicalStrokes('');
                    }}
                    className="ghost-btn px-2 py-0.5 text-[11px] cursor-pointer"
                  >
                    清空
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
              {radicals.map((rad) => {
                const active = selectedComponents.includes(rad.glyph);
                return (
                  <button
                    key={rad.glyph}
                    type="button"
                    onClick={() =>
                      setSelectedComponents((prev) =>
                        prev.includes(rad.glyph)
                          ? prev.filter((x) => x !== rad.glyph)
                          : [...prev, rad.glyph],
                      )
                    }
                    className="inline-flex items-baseline gap-1 px-2 py-1 rounded-lg cursor-pointer transition"
                    style={
                      active
                        ? {
                            backgroundColor: 'rgba(231, 201, 138, 0.2)',
                            border: '1px solid rgba(231, 201, 138, 0.45)',
                            color: 'var(--text-primary)',
                          }
                        : {
                            backgroundColor: 'rgba(255, 255, 255, 0.035)',
                            border: '1px solid rgba(255, 255, 255, 0.06)',
                            color: 'var(--text-primary)',
                          }
                    }
                    title={`部件 ${rad.glyph}（涵蓋 ${rad.count} 字）`}
                  >
                    <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '18px' }}>
                      {rad.glyph}
                    </span>
                    <span className="font-mono text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                      {rad.count}
                    </span>
                  </button>
                );
              })}
              {radicalsLimit < 500 && (
                <button
                  type="button"
                  onClick={() => setRadicalsLimit((n) => n + 150)}
                  className="px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--accent)' }}
                >
                  載入更多部件…
                </button>
              )}
            </div>

            {selectedComponents.length > 0 && (
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  {radicalLoading
                    ? '檢索中…'
                    : `命中 ${radicalTotal} 個西夏字（點擊任一字立即跳轉完整詞條）：`}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {radicalMatches.map((m) => (
                    <button
                      key={`rm-${m.headword}`}
                      type="button"
                      onClick={() => jumpToTangutEntry(m.headword)}
                      className="text-left rounded-xl p-2.5 flex items-center gap-2.5 cursor-pointer transition hover:opacity-90"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.035)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <span
                        className="text-2xl leading-none shrink-0"
                        style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
                      >
                        {m.headword}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[10.5px] truncate" style={{ color: 'var(--accent)' }}>
                          {m.gongReading || m.fourCorner}
                        </div>
                        <div className="text-[10.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
                          {m.glossSummary || m.radical}
                        </div>
                        <div className="font-mono text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                          {m.strokes ? `${m.strokes}畫` : ''} {m.fourCorner}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tool 3: Visually Similar / Confusable Glyph Lookup */}
        {lookupTool === 'similar' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex-1 min-w-[220px] flex items-center gap-2.5 rounded-xl px-3.5 py-2"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.28)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Shapes className="w-4 h-4 shrink-0" style={{ color: '#c4b5fd' }} />
                <input
                  type="text"
                  value={similarChar}
                  onChange={(e) => setSimilarChar(e.target.value)}
                  placeholder="輸入一個西夏字（如 𘙩、𗍊、𗫂）檢索同部件／四角相近／易混形近字…"
                  className="w-full bg-transparent text-[14px] outline-none script-safe"
                  style={{ color: 'var(--text-primary)' }}
                />
                {similarChar && (
                  <button
                    type="button"
                    onClick={() => setSimilarChar('')}
                    className="ghost-btn p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {['𘙩', '𗍊', '𗫂', '𘂆', '𗗙'].map((ex) => (
                <button
                  key={`sim-ex-${ex}`}
                  type="button"
                  onClick={() => setSimilarChar(ex)}
                  className="px-2.5 py-1.5 rounded-lg cursor-pointer text-[16px]"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                    color: 'var(--text-primary)',
                  }}
                >
                  {ex}
                </button>
              ))}
            </div>

            {similarTargetInfo && (
              <div
                className="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: 'rgba(167, 139, 250, 0.08)',
                  border: '1px solid rgba(167, 139, 250, 0.25)',
                }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="text-3xl leading-none"
                    style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
                  >
                    {similarTargetInfo.headword}
                  </span>
                  <div className="text-[12px] space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono" style={{ color: 'var(--accent)' }}>
                        {similarTargetInfo.gongReading}
                      </span>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        四角 {similarTargetInfo.fourCorner} · {similarTargetInfo.strokes}畫 · {similarTargetInfo.radical}
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>{similarTargetInfo.glossSummary}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToTangutEntry(similarTargetInfo.headword)}
                  className="soft-cta px-2.5 py-1 text-[11.5px] cursor-pointer"
                >
                  開啟本字完整詞條 →
                </button>
              </div>
            )}

            {similarLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>比對偏旁部件、四角號碼與筆畫結構…</span>
              </div>
            ) : similarMatches.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {similarMatches.map((m) => (
                  <button
                    key={`sim-${m.headword}`}
                    type="button"
                    onClick={() => jumpToTangutEntry(m.headword)}
                    className="text-left rounded-xl p-3 space-y-1.5 cursor-pointer transition hover:opacity-90"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="text-3xl leading-none"
                          style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
                        >
                          {m.headword}
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono text-[11.5px]" style={{ color: 'var(--accent)' }}>
                            {m.gongReading || '—'}
                          </div>
                          <div className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {m.fourCorner} · {m.strokes}畫
                          </div>
                        </div>
                      </div>
                      <span
                        className="px-1.5 py-0.5 rounded font-mono text-[10px]"
                        style={{ backgroundColor: 'rgba(167, 139, 250, 0.16)', color: '#c4b5fd' }}
                      >
                        相似度 {m.score}
                      </span>
                    </div>
                    <div className="text-[11.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
                      {m.glossSummary || m.radical}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {m.reasons.slice(0, 3).map((r) => (
                        <span
                          key={r}
                          className="px-1.5 py-0.5 rounded text-[10px] script-safe"
                          style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-muted)' }}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            ) : similarChar.trim() ? (
              <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                未找到與「{similarChar.trim()}」高度相似的形近字。
              </div>
            ) : null}
          </div>
        )}

        {/* Tool 4: Chinese Semantic -> Tangut Jump */}
        {lookupTool === 'chinese' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex-1 min-w-[220px] flex items-center gap-2.5 rounded-xl px-3.5 py-2"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.28)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Languages className="w-4 h-4 shrink-0" style={{ color: '#7dd3fc' }} />
                <input
                  type="text"
                  value={chineseQuery}
                  onChange={(e) => setChineseQuery(e.target.value)}
                  placeholder="輸入漢字、漢語詞或英文釋義（如 泣、哭泣、智慧、佛、水、王、weep），點擊結果直接跳轉西夏字詞條…"
                  className="w-full bg-transparent text-[14px] outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                {chineseQuery && (
                  <button
                    type="button"
                    onClick={() => setChineseQuery('')}
                    className="ghost-btn p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {['泣', '佛', '水', '王', '智慧', '慈悲'].map((w) => (
                <button
                  key={`zh-ex-${w}`}
                  type="button"
                  onClick={() => setChineseQuery(w)}
                  className="px-2.5 py-1.5 rounded-lg text-[12px] cursor-pointer"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
                >
                  {w}
                </button>
              ))}
            </div>

            {chineseLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>檢索韓小忙〔义〕與李範文中英釋義…</span>
              </div>
            ) : chineseMatches.length > 0 ? (
              <div className="space-y-2">
                <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  找到 {chineseTotal} 個與「{chineseQuery.trim()}」語義相近的西夏字（點擊任意字即跳轉完整詞條與例句）：
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {chineseMatches.map((m) => (
                    <button
                      key={`chm-${m.headword}`}
                      type="button"
                      onClick={() => jumpToTangutEntry(m.headword)}
                      className="text-left rounded-xl p-3 space-y-1 cursor-pointer transition hover:opacity-90"
                      style={{
                        backgroundColor: 'rgba(56, 189, 248, 0.04)',
                        border: '1px solid rgba(56, 189, 248, 0.18)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="text-3xl leading-none"
                            style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--text-primary)' }}
                          >
                            {m.headword}
                          </span>
                          <div>
                            <div className="font-mono text-[12px]" style={{ color: 'var(--accent)' }}>
                              {m.gongReading || '—'}
                            </div>
                            <div className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {m.fourCorner} {m.xhzdNo ? `· L${m.xhzdNo}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10.5px]" style={{ color: '#7dd3fc' }}>
                          查看詞條 →
                        </span>
                      </div>
                      <div className="text-[12px] leading-snug line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                        {m.matchedGloss}
                      </div>
                      {m.liEnglishGloss && (
                        <div className="text-[10.5px] italic truncate" style={{ color: 'var(--text-muted)' }}>
                          {m.liEnglishGloss}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : chineseQuery.trim() ? (
              <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                詞典中暫未找到與「{chineseQuery.trim()}」語義相近的西夏字。
              </div>
            ) : null}
          </div>
        )}

        {/* Tool 5b: 《西夏語佛教詞彙庫》 Tangut Buddhist Lexicon */}
        {lookupTool === 'buddhist' && (
          <TangutBuddhistLexiconPanel
            store={buddhistStore}
            initialQuery={buddhistJumpQuery}
            onJumpToLexicon={jumpToTangutEntry}
            onSendToGloss={onSendToGloss}
          />
        )}

        {/* Tool 5c: 《西夏語動詞詞典》 Multi-Dimensional Tangut Verb Dictionary */}
        {lookupTool === 'verbs' && (
          <TangutVerbDictPanel
            store={verbStore}
            initialQuery={verbJumpQuery}
            onJumpToLexicon={jumpToTangutEntry}
            onSendToGloss={onSendToGloss}
          />
        )}

        {/* Tool 5: Wenhai (《文海》) Facsimile Lookup & 97-Rhyme Browser */}
        {lookupTool === 'wenhai' && (
          <TangutWenhaiPanel
            externalQuery={wenhaiJumpQuery}
            externalQueryNonce={wenhaiJumpNonce}
            onJumpToLexicon={jumpToTangutEntry}
          />
        )}

        {/* Tool 6: Tangut Handwriting Lookup (Web Worker + RRF + Tracing + Partial Mode) */}
        {lookupTool === 'draw' && (
          <TangutHandwritingPanel
            onSelectChar={jumpToTangutEntry}
            onSendToGloss={onSendToGloss}
          />
        )}

        {/* Tool 7: Digital Wenhai Fanqie Chains */}
        {lookupTool === 'chains' && (
          <TangutFanqieChainsPanel
            externalQuery={chainsJumpQuery}
            externalQueryNonce={chainsJumpNonce}
            onSelectChar={jumpToTangutEntry}
          />
        )}

        {/* Tool 8: Tangut Rhyme Chart (Rhyme × 9 Initial Classes + Upper × Lower Fanqie Grid) */}
        {lookupTool === 'chart' && (
          <TangutRhymeChartPanel onSelectChar={jumpToTangutEntry} />
        )}
      </div>

      {/* Sticky Section Switcher Bar (shown in general dictionary lookup mode) */}
      {lookupTool === 'general' && (
      <div
        className="sticky top-2 z-20 rounded-xl p-1.5 flex flex-wrap items-center justify-between gap-1.5 backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(18, 18, 22, 0.86)',
          border: '1px solid var(--border-hairline)',
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.28)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0">
          {(
            [
              {
                id: 'dict' as const,
                label: '辭書讀音與釋義（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》）',
                shortLabel: '辭書讀音與釋義（韓小忙＋李範文）',
                icon: BookOpen,
                accent: 'var(--accent)',
                count: result ? result.entries.length + (result.liEntries?.length || 0) : null,
              },
              {
                id: 'grammar' as const,
                label: '語法功能與語言學現象',
                shortLabel: '語法功能與語言學現象',
                icon: Scale,
                accent: '#f59e0b',
                count: result ? result.grammarRules.length : null,
              },
              {
                id: 'corpus' as const,
                label: '全語料庫對齊例句',
                shortLabel: '全語料庫對齊例句',
                icon: Languages,
                accent: 'var(--emerald)',
                count: result ? result.corpusTrustedTotal + result.corpusDraftTotal : null,
              },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                title={tab.label}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition"
                style={
                  active
                    ? {
                        backgroundColor: 'rgba(255, 255, 255, 0.11)',
                        color: 'var(--text-primary)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        color: 'var(--text-muted)',
                      }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? tab.accent : 'currentColor' }} />
                <span className="hidden lg:inline">{tab.label}</span>
                <span className="lg:hidden">{tab.shortLabel}</span>
                {tab.count !== null && (
                  <span
                    className="px-1.5 py-0.5 rounded-md font-mono text-[10px]"
                    style={{
                      backgroundColor: active ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.04)',
                      color: active ? tab.accent : 'var(--text-muted)',
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setActiveSection('all')}
          className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition shrink-0"
          style={
            activeSection === 'all'
              ? {
                  backgroundColor: 'rgba(255, 255, 255, 0.11)',
                  color: 'var(--text-primary)',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--text-muted)',
                }
          }
          title="同時展開全部三個欄目"
        >
          全部展開
        </button>
      </div>
      )}

      {lookupTool === 'general' && loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>檢索詞典、語法知識庫與 16,900+ 條全語料庫…</span>
        </div>
      )}

      {lookupTool === 'general' && !loading && !result && (
        <div
          className="rounded-2xl p-10 text-center space-y-2 text-xs"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.018)',
            border: '1px dashed var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            輸入任意西夏字、詞語、模糊讀音或漢語關鍵字開始查詢
          </div>
          <p className="m-0">
            系統依序呈現：① 韓小忙《西夏文詞典》＋李範文《簡明夏漢字典》釋義與原書掃描頁 ② 語法功能與語言學現象 ③ 全語料庫對齊例句。
          </p>
        </div>
      )}

      {lookupTool === 'general' && !loading && result && (() => {
        const showDictOutline =
          (activeSection === 'dict' || activeSection === 'all') &&
          (primaryHanEntries.length > 0 || (result.liEntries || []).length > 0 || extEntries.length > 0);
        const corpusTotalCount = result.corpusTrustedTotal + result.corpusDraftTotal;
        return (
        <div className={showDictOutline ? 'flex flex-col lg:flex-row items-start gap-5' : 'space-y-6'}>
          {/* Mobile Collapsible Outline Bar */}
          {showDictOutline && (
            <div className="w-full lg:hidden space-y-2">
              <button
                type="button"
                onClick={() => setMobileTocOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer transition"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.032)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--accent)',
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ListTree className="w-3.5 h-3.5" />
                  <span>{t('條目快速導航（音韻快速導覽 · 韓小忙 · 李範文）', 'Entry Outline (Phonology Quick Guide · Han · Li)')}</span>
                </span>
                {mobileTocOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {mobileTocOpen && (
                <LexiconOutlineSidebar
                  primaryHanEntries={primaryHanEntries}
                  liEntries={result.liEntries || []}
                  secondaryHanEntries={secondaryHanEntries}
                  relatedCompoundsCount={result.relatedCompounds.length}
                  extEntries={extEntries}
                  verbCount={verbMatches.length}
                  buddhistCount={buddhistMatches.length}
                  activeSection={activeSection}
                  grammarRulesCount={result.grammarRules.length}
                  corpusTotalCount={corpusTotalCount}
                  activeAnchorId={activeAnchorId}
                  onJump={handleTocJump}
                  isMobile
                />
              )}
            </div>
          )}

          {/* Desktop Sticky Sidebar (or compact reopen button when collapsed) */}
          {showDictOutline && (
            tocOpen ? (
              <aside className="hidden lg:block w-[238px] shrink-0">
                <LexiconOutlineSidebar
                  primaryHanEntries={primaryHanEntries}
                  liEntries={result.liEntries || []}
                  secondaryHanEntries={secondaryHanEntries}
                  relatedCompoundsCount={result.relatedCompounds.length}
                  extEntries={extEntries}
                  verbCount={verbMatches.length}
                  buddhistCount={buddhistMatches.length}
                  activeSection={activeSection}
                  grammarRulesCount={result.grammarRules.length}
                  corpusTotalCount={corpusTotalCount}
                  activeAnchorId={activeAnchorId}
                  onJump={handleTocJump}
                  onCollapse={() => setTocOpen(false)}
                />
              </aside>
            ) : (
              <div className="hidden lg:block shrink-0 sticky top-4">
                <button
                  type="button"
                  onClick={() => setTocOpen(true)}
                  className="inline-flex flex-col items-center gap-1.5 px-2 py-2.5 rounded-xl text-[11px] font-medium cursor-pointer transition hover:opacity-90"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.032)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--accent)',
                  }}
                  title={t('展開條目側邊導航欄', 'Expand entry outline sidebar')}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                  <span style={{ writingMode: 'vertical-rl' }}>{t('導航', 'TOC')}</span>
                </button>
              </div>
            )
          )}

          <div className={showDictOutline ? 'flex-1 min-w-0 w-full space-y-6' : 'space-y-6'}>
          {/* ================================================================= */}
          {/* SECTION 1 (TOP): DICTIONARY DEFINITIONS + HAN & LI ORIGINAL SCANS */}
          {/* ================================================================= */}
          {(activeSection === 'dict' || activeSection === 'all') && (
          <section className="space-y-3">
            {/* Phonology Quick Guide (音韻快速導覽) — First slot matching Entry Outline */}
            {philExtStore && extEntries.length > 0 && (
              <div className="space-y-2.5">
                {extEntries.map((extEntry, extIdx) => (
                  <TangutPhilologyExtCard
                    key={extEntry.ch}
                    entry={extEntry}
                    store={philExtStore}
                    anchorPrefix={`lex-ext-${extIdx}`}
                    onSelectChar={(nextCh) => setQuery(nextCh)}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  辭書讀音與釋義（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》）
                </h2>
              </div>
              {(directHanPages.length > 0 || result.directLiPages.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {directHanPages.slice(0, 1).map((p) => (
                    <button
                      key={`direct-han-${p.pageId}`}
                      type="button"
                      onClick={() =>
                        setActiveScan({
                          dict: 'han',
                          pageId: p.pageId,
                          label: p.label,
                          siblingPages: directHanPages.map((h) => ({
                            pageId: h.pageId,
                            label: h.label,
                          })),
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                    >
                      <FileImage className="w-3 h-3" />
                      <span>
                        韓小忙原書頁 {p.label}
                        {directHanPages.length > 1 ? `（共 ${directHanPages.length} 頁）` : ''}
                      </span>
                    </button>
                  ))}
                  {result.directLiPages.map((p) => (
                    <button
                      key={`direct-li-${p.pageId}`}
                      type="button"
                      onClick={() =>
                        setActiveScan({
                          dict: 'li',
                          pageId: p.pageId,
                          label: p.pageId,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
                      style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
                    >
                      <FileImage className="w-3 h-3" />
                      <span>李範文原書頁 {p.pageId}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 《西夏語動詞詞典》 Multi-Dimensional Verb Profile Card */}
            {verbMatches.length > 0 && (
              <div
                id="lex-verb-section"
                className="rounded-xl p-3.5 space-y-2.5 scroll-mt-6"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.04)',
                  border: '1px solid rgba(52, 211, 153, 0.24)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#6ee7b7' }}>
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>
                      {t(
                        `西夏語動詞檢索 Verbinator 多維剖析（意願性・及物性・詞幹交替・支配格框）`,
                        `Tangut Verbinator Profile (${verbMatches.length})`,
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setVerbJumpQuery(debouncedQuery);
                      setLookupTool('verbs');
                    }}
                    className="ghost-btn text-[11px] px-2 py-0.5 cursor-pointer"
                    style={{ color: '#6ee7b7' }}
                  >
                    {t('在「西夏語動詞檢索 Verbinator」中展開完整篩選 →', 'Open in Tangut Verbinator →')}
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {verbMatches.map((vEntry) => (
                    <TangutVerbEntryCard
                      key={`gen-verb-${vEntry.a}`}
                      entry={vEntry}
                      store={verbStore}
                      compact
                      onSelectVerb={(ch) => setQuery(ch)}
                      onJumpToLexicon={jumpToTangutEntry}
                      onSendToGloss={onSendToGloss}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* 《西夏語佛教詞彙庫》 Live Compound Matches (bridges secular Han Xiaomang gap) */}
            {buddhistMatches.length > 0 && (
              <div
                id="lex-buddhist-section"
                className="rounded-xl p-3.5 space-y-2.5 scroll-mt-6"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.04)',
                  border: '1px solid rgba(245, 158, 11, 0.24)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#fbbf24' }}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {t(
                        `《西夏語佛教詞彙庫》匹配（${buddhistMatches.length} 條佛教複合詞／漢藏雙譯）`,
                        `Tangut Buddhist Lexicon Matches (${buddhistMatches.length})`,
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBuddhistJumpQuery(debouncedQuery);
                      setLookupTool('buddhist');
                    }}
                    className="ghost-btn text-[11px] px-2 py-0.5 cursor-pointer"
                    style={{ color: '#fbbf24' }}
                  >
                    {t('在《西夏語佛教詞彙庫》中檢索更多 →', 'Explore in Buddhist Lexicon →')}
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {buddhistMatches.map((bEntry) => (
                    <TangutBuddhistEntryCard
                      key={`gen-bud-${bEntry.t}`}
                      entry={bEntry}
                      store={buddhistStore}
                      compact
                      onSelectPair={(pairTangut) => setQuery(pairTangut)}
                      onJumpToLexicon={jumpToTangutEntry}
                      onSendToGloss={onSendToGloss}
                    />
                  ))}
                </div>
              </div>
            )}

            {result.entries.length === 0 && (result.liEntries || []).length === 0 ? (
              buddhistMatches.length === 0 ? (
                <div
                  className="rounded-xl px-4 py-4 text-xs"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  詞典中未找到「{result.query}」的直接詞條。
                </div>
              ) : null
            ) : (
                  <div className="space-y-4">
                    {/* 1. Primary Han Xiaomang Entry */}
                    {primaryHanEntries.length > 0 && (
                      <div className="space-y-3">
                        {primaryHanEntries.map((e, idx) => (
                          <HanDictEntryCard
                            key={e.id}
                            entry={e}
                            isPrimary={idx === 0 || e.headword === result.query}
                            anchorPrefix={`lex-han-${idx}`}
                            forceExpandDetail={Boolean(forceExpandHanMap[idx])}
                            forceShowAllCompounds={Boolean(forceExpandCompsMap[idx])}
                            verifyingKey={verifyingKey}
                            onVerify={(key) => void handleVerifyDraft(key)}
                            onSelectQuery={(nextQ) => setQuery(nextQ)}
                            onFindSimilar={openSimilarForChar}
                            onOpenWenhai={openWenhaiForChar}
                            wenhaiEntry={e.entryType === 'head' ? wenhaiStore?.byChar.get(e.headword) || null : null}
                            onSendToGloss={onSendToGloss}
                            onOpenScan={(scan) => setActiveScan(scan)}
                          />
                        ))}
                      </div>
                    )}

                    {/* 2. Li Fanwen 《簡明夏漢字典》 Entry & Aligned Examples */}
                    {(result.liEntries || []).length > 0 && (
                      <div id="lex-li-section" className="space-y-2.5 pt-1 scroll-mt-6">
                        <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold" style={{ color: '#7dd3fc' }}>
                          <span>李範文《簡明夏漢字典》詞條與對齊例句（{result.liEntries!.length} 條）</span>
                        </div>
                        {result.liEntries!.map((li, lIdx) => (
                          <LiFanwenOcrCard
                            key={`li-card-${li.id}`}
                            anchorId={`lex-li-${lIdx}`}
                            entry={li}
                            verifyingKey={verifyingKey}
                            onVerify={(key) => void handleVerifyDraft(key)}
                            onSendToGloss={onSendToGloss}
                            onOpenScan={(scan) => setActiveScan(scan)}
                            onOpenWenhai={openWenhaiForChar}
                            wenhaiEntry={wenhaiStore?.byChar.get(li.headword) || null}
                          />
                        ))}
                      </div>
                    )}

                    {/* 3. Secondary / Incidental Mentions in Other Han Xiaomang Entries (moved below Li Fanwen) */}
                    {secondaryHanEntries.length > 0 && (
                      <div
                        id="lex-han-secondary"
                        className="space-y-2.5 pt-2 border-t scroll-mt-6"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          其他字頭〔形〕／〔音〕／釋義提及「{result.query}」的相關詞條（{secondaryHanEntries.length} 條）：
                        </div>
                        <div className="space-y-2.5">
                          {secondaryHanEntries.map((e) => (
                            <HanDictEntryCard
                              key={e.id}
                              entry={e}
                              isPrimary={false}
                              verifyingKey={verifyingKey}
                              onVerify={(key) => void handleVerifyDraft(key)}
                              onSelectQuery={(nextQ) => setQuery(nextQ)}
                              onFindSimilar={openSimilarForChar}
                              onOpenWenhai={openWenhaiForChar}
                              wenhaiEntry={e.entryType === 'head' ? wenhaiStore?.byChar.get(e.headword) || null : null}
                              onSendToGloss={onSendToGloss}
                              onOpenScan={(scan) => setActiveScan(scan)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
            )}

            {/* Related Compounds Family */}
            {result.relatedCompounds.length > 0 && (() => {
              const hasGlossHeadings = result.relatedCompounds.some(
                (c) => c.headword.endsWith('𗫂') && /者[：:]/.test(c.glossSummary || '')
              );
              const fmtChipGloss = (gs: string) => {
                const s = (gs || '').trim();
                if (!s) return '';
                const clipped = s.length > 16 ? `${s.slice(0, 16)}…` : s;
                return /^[（(].*[）)]$/.test(clipped) ? clipped : `（${clipped}）`;
              };
              return (
                <div id="lex-related-compounds" className="space-y-2 scroll-mt-6">
                  <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    {hasGlossHeadings
                      ? t(
                          '《合編》／《文海》「X𗫂」訓釋標題與關聯詞條（點擊可切換查詢）：',
                          'Hebian / Wenhai Gloss Headings ("X + 𗫂") & Related Entries (click to inspect):'
                        )
                      : t('關聯構詞與複詞詞條（點擊可切換查詢）：', 'Related compounds & entries (click to inspect):')}
                  </div>
                  {hasGlossHeadings && (
                    <div
                      className="text-[11.5px] leading-relaxed rounded-lg px-2.5 py-2"
                      style={{
                        backgroundColor: 'rgba(212, 168, 83, 0.06)',
                        border: '1px solid rgba(212, 168, 83, 0.22)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {t(
                        '註：下列「X＋𗫂」詞條源自韓小忙《西夏文詞典》轉錄《合編》／《文海》的西夏文訓釋標題（仿漢文「X 者，Y 之謂也」釋義句式，𗫂 為主題標記 TOP），並非一般構詞意義上的複合詞；括號內為對應中文釋義。',
                        'Note: "X + 𗫂" entries below are Tangut gloss-definition headings ("X-TOP [means] ...") excerpted from the Hebian / Wenhai in Han Xiaomang’s dictionary (where 𗫂 is the topic marker =TOP), not lexical compounds; Chinese meanings are shown in parentheses.'
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {result.relatedCompounds.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.glossSummary || c.headword}
                        onClick={() => setQuery(c.headword)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] cursor-pointer transition hover:opacity-85 script-safe"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '15px' }}>
                          {c.headword}
                        </span>
                        {c.glossSummary && (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {fmtChipGloss(c.glossSummary)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </section>
          )}

          {/* ================================================================= */}
          {/* SECTION 2 (MIDDLE): GRAMMAR & LINGUISTIC PHENOMENA DETECTION      */}
          {/* ================================================================= */}
          {(activeSection === 'grammar' || activeSection === 'all') && (
          <section id="lex-sec-grammar" className="space-y-2.5 scroll-mt-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4" style={{ color: '#f59e0b' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  語法功能與語言學現象（{result.grammarRules.length} 條相關規則）
                </h2>
              </div>
              {result.corpusGlossDistribution.length > 0 && (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  語料庫常見標註功能：
                </span>
              )}
            </div>

            {result.corpusGlossDistribution.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.corpusGlossDistribution.map((g) => (
                  <span
                    key={g.glc}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono script-safe"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.12)',
                      color: '#fcd34d',
                    }}
                  >
                    <span>{g.glc}</span>
                    <span className="opacity-65 text-[10px]">×{g.count}</span>
                  </span>
                ))}
              </div>
            )}

            {result.grammarRules.length === 0 ? (
              <div
                className="rounded-xl px-4 py-3 text-[12px]"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                內建西夏語語法知識庫中未偵測到該詞條作為專用虛詞／形態標記之規則（多屬實詞，請參考上方詞典釋義與下方語料例句）。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.grammarRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-xl p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.05)',
                      border: '1px solid rgba(245, 158, 11, 0.2)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-semibold script-safe" style={{ color: 'var(--text-primary)' }}>
                        {rule.title}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}
                        >
                          {GRAMMAR_CATEGORY_LABELS[rule.category] || rule.category}
                        </span>
                        {rule.glossTag && (
                          <span
                            className="px-1.5 py-0.5 rounded font-mono text-[10.5px]"
                            style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                          >
                            {rule.glossTag}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-[12px] leading-relaxed m-0 script-safe" style={{ color: 'var(--text-secondary)' }}>
                      {rule.rule}
                    </p>
                    {rule.source && (
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        來源：{rule.source}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {/* ================================================================= */}
          {/* SECTION 3 (BOTTOM): WHOLE-CORPUS ALIGNED LEIPZIG EXAMPLES         */}
          {/* ================================================================= */}
          {(activeSection === 'corpus' || activeSection === 'all') && (
          <section id="lex-sec-corpus" className="space-y-3 scroll-mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  全語料庫對齊例句（人工審定／專著 {result.corpusTrustedTotal} 條 · 詞典預標註草稿 {result.corpusDraftTotal} 條）
                </h2>
              </div>
            </div>

            {result.corpusTrustedExamples.length === 0 && result.corpusDraftExamples.length === 0 && (
              <div
                className="rounded-xl px-4 py-4 text-xs"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                全語料庫中暫未檢索到包含「{result.query}」的對齊例句。
              </div>
            )}

            {result.corpusTrustedExamples.length > 0 && (
              <div className="space-y-3">
                <div className="text-[11.5px] font-medium" style={{ color: '#6ee7b7' }}>
                  已審定與學界專著語料（顯示 {result.corpusTrustedExamples.length} / {result.corpusTrustedTotal}）
                </div>
                {result.corpusTrustedExamples.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl p-4 space-y-2"
                    style={{
                      backgroundColor: 'rgba(52, 211, 153, 0.03)',
                      border: '1px solid rgba(52, 211, 153, 0.16)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <TangutCorpusTierBadge
                          tier={classifyTangutCorpusTier({
                            sourceDoc: entry.sourceDoc,
                            citation: entry.reviewerNote,
                            hasParallels: (entry.parallels?.length || 0) > 0,
                          })}
                          compact
                        />
                        <span className="font-medium" style={{ color: 'var(--accent)' }}>
                          {entry.sourceDoc}
                        </span>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded font-medium"
                        style={
                          entry.status === 'verified'
                            ? { backgroundColor: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }
                            : { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
                        }
                      >
                        {entry.status === 'verified' ? '已審定 Verified' : '文獻摘錄 Imported'}
                      </span>
                    </div>
                    <MarkdownRenderer content={entry.markdown} />
                  </div>
                ))}
              </div>
            )}

            {result.corpusDraftExamples.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium" style={{ color: '#fcd34d' }}>
                    詞典 AI 預標註草稿例句（顯示 {result.corpusDraftExamples.length} / {result.corpusDraftTotal}，未審定前已隔離）
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDraftExamples((v) => !v)}
                    className="ghost-btn px-2 py-0.5 text-[11px] cursor-pointer"
                  >
                    {showDraftExamples ? '收合草稿例句' : '展開草稿例句'}
                  </button>
                </div>

                {showDraftExamples &&
                  result.corpusDraftExamples.map((entry) => (
                    <div
                      key={entry.key}
                      className="rounded-xl p-4 space-y-2"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.022)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <TangutCorpusTierBadge
                            tier={classifyTangutCorpusTier({
                              sourceDoc: entry.sourceDoc,
                              citation: entry.reviewerNote,
                              hasParallels: (entry.parallels?.length || 0) > 0,
                            })}
                            compact
                          />
                          <span
                            className="px-1.5 py-0.5 rounded text-[10.5px]"
                            style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }}
                          >
                            未校對 Draft
                          </span>
                          <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                            {entry.reviewerNote || entry.sourceDoc}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={verifyingKey === entry.key}
                            onClick={() => void handleVerifyDraft(entry.key)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: '#6ee7b7' }}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>標記已審定</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToGloss(entry.sentences[0]?.ex || entry.textSnippet)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>重標</span>
                          </button>
                        </div>
                      </div>
                      <MarkdownRenderer content={entry.markdown} />
                    </div>
                  ))}
              </div>
            )}
          </section>
          )}
          </div>
        </div>
        );
      })()}

      {/* Unified Original Scanned Page Lightbox (Han Xiaomang 4,872 pp. + Li Fanwen 730 pp.) */}
      {activeScan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
          style={{ backgroundColor: 'rgba(8, 8, 12, 0.84)' }}
          onClick={() => setActiveScan(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <FileImage
                  className="w-4 h-4"
                  style={{ color: activeScan.dict === 'han' ? 'var(--accent)' : '#7dd3fc' }}
                />
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {activeScan.dict === 'han'
                    ? '韓小忙《西夏文詞典》（全 8 冊原書掃描頁）'
                    : '李範文《簡明夏漢字典》（2012）'}
                </span>
                <span
                  className="font-mono px-2 py-0.5 rounded"
                  style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--accent)' }}
                >
                  {activeScan.label || activeScan.pageId} ({activeScan.pageId})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={steppingPage}
                  onClick={() => void handleStepScan(-1)}
                  className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>上一頁</span>
                </button>
                <button
                  type="button"
                  disabled={steppingPage}
                  onClick={() => void handleStepScan(1)}
                  className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40"
                >
                  <span>下一頁</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScan(null)}
                  className="ghost-btn p-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Multi-page quick jump pills when a Han Xiaomang headword spans 2–5 pages */}
            {activeScan.dict === 'han' &&
              activeScan.siblingPages &&
              activeScan.siblingPages.length > 1 && (
                <div
                  className="px-4 py-2 border-b flex flex-wrap items-center gap-1.5 text-[11px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>本字條跨頁跳轉：</span>
                  {activeScan.siblingPages.map((sp, idx) => {
                    const isCur = sp.pageId === activeScan.pageId;
                    return (
                      <button
                        key={sp.pageId}
                        type="button"
                        onClick={() =>
                          setActiveScan({
                            ...activeScan,
                            pageId: sp.pageId,
                            label: idx === 0 ? sp.label : formatHanPageCode(sp.pageId),
                          })
                        }
                        className="px-2 py-0.5 rounded font-mono cursor-pointer transition"
                        style={
                          isCur
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }
                            : { backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--text-secondary)' }
                        }
                      >
                        第 {idx + 1} 頁 ({sp.pageId})
                      </button>
                    );
                  })}
                </div>
              )}

            <div className="flex-1 overflow-y-auto p-4 flex items-center justify-center bg-[#f8f6f0]">
              {activeScan.dict === 'han' ? (
                result?.hanPagesAvailable ? (
                  <img
                    src={getHanXiaomangPageUrl(activeScan.pageId)}
                    alt={`韓小忙《西夏文詞典》${activeScan.pageId}`}
                    className="max-w-full h-auto rounded shadow"
                  />
                ) : (
                  <div className="py-16 text-center text-xs text-zinc-700 space-y-2">
                    <div className="font-semibold">韓小忙《西夏文詞典》4,872 頁高清原圖庫（388 MB）目前僅存於您的本機 Mac</div>
                    <div>請於本機 Mac 打開 Vyutpatti（localhost:3188）即可毫秒級瀏覽高清原書掃描頁。</div>
                  </div>
                )
              ) : result?.liPagesAvailable ? (
                <img
                  src={getLiFanwenPageUrl(activeScan.pageId)}
                  alt={`李範文《簡明夏漢字典》${activeScan.pageId}`}
                  className="max-w-full h-auto rounded shadow"
                />
              ) : (
                <div className="py-16 text-center text-xs text-zinc-700 space-y-2">
                  <div className="font-semibold">李範文 730 頁原圖庫（136 MB）目前僅存於您的本機 Mac</div>
                  <div>請於本機 Mac 打開 Vyutpatti（localhost:3188）即可毫秒級瀏覽高清原書掃描頁。</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
