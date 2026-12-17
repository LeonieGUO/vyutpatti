import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileImage,
  Languages,
  Loader2,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getHanXiaomangPageUrl,
  getLiFanwenPageUrl,
  lookupTangutLexiconApi,
  stepHanXiaomangPageApi,
  updateGlossCorpusEntryApi,
} from '../api';
import type {
  HanScanPageRef,
  LiFanwenOcrEntry,
  TangutDictEntry,
  TangutDictEntryExample,
  TangutDictSense,
  TangutLexiconLookupResult,
} from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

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
  const statusBadge =
    ex.glossedStatus === 'verified'
      ? { label: '已審定 Verified', bg: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }
      : ex.glossedStatus === 'imported'
        ? { label: '文獻摘錄 Imported', bg: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
        : ex.glossedMarkdown
          ? { label: '詞典預標註 Draft', bg: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }
          : null;

  return (
    <div
      className="rounded-lg p-3 space-y-1.5"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.22)',
        border: '1px solid rgba(255, 255, 255, 0.06)',
      }}
    >
      {ex.glossedMarkdown ? (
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
                <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                  {ex.citation}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {ex.glossedKey && ex.glossedStatus === 'draft' && (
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
          <MarkdownRenderer content={ex.glossedMarkdown} />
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
}

function SenseBlock({
  sense,
  defaultVisibleExamples,
  verifyingKey,
  onVerify,
  onSendToGloss,
}: SenseBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const examples = sense.examples || [];
  const visible = expanded ? examples : examples.slice(0, defaultVisibleExamples);
  const hiddenCount = examples.length - visible.length;

  return (
    <div className="space-y-2">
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
  onSendToGloss: (tangutText: string) => void;
  onOpenScan: (scan: ActiveScanState) => void;
}

function HanDictEntryCard({
  entry: e,
  isPrimary,
  verifyingKey,
  onVerify,
  onSelectQuery,
  onSendToGloss,
  onOpenScan,
}: HanDictEntryCardProps) {
  const [showAllCompounds, setShowAllCompounds] = useState(false);
  const [expandedDetail, setExpandedDetail] = useState(isPrimary);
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
      className="rounded-xl p-4 space-y-3"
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
                <div>
                  <span className="font-semibold mr-1.5" style={{ color: 'var(--accent)' }}>
                    〔形〕
                  </span>
                  <span className="script-safe">{e.shapeNote}</span>
                </div>
              )}
              {e.phonNote && (
                <div>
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
            <div className="space-y-2">
              <div className="text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                〔义〕
              </div>
              <div className="space-y-2.5 pl-1">
                {senses.map((s, idx) => (
                  <SenseBlock
                    key={`sense-${idx}`}
                    sense={s}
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
              <div className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                <span className="font-semibold mr-1.5 text-[12px]" style={{ color: 'var(--accent)' }}>
                  〔义〕
                </span>
                {e.glossSummary}
              </div>
            )
          )}

          {/* 词 Compounds + each compound's glosses & pre-glossed Leipzig examples */}
          {compounds.length > 0 && (
            <div className="space-y-2.5 pt-1 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                  词（收錄複詞 {compounds.length} 條）
                </span>
              </div>
              <div className="space-y-3">
                {visibleCompounds.map((comp, cIdx) => (
                  <div
                    key={`${comp.headword}-${cIdx}`}
                    className="rounded-lg p-3 space-y-2"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.02)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                    }}
                  >
                    <div className="flex flex-wrap items-baseline gap-2">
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
              className="rounded-lg px-3 py-2 text-[11.5px] leading-relaxed space-y-1 script-safe"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.06)',
                border: '1px solid rgba(245, 158, 11, 0.18)',
                color: '#fde68a',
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
}

function LiFanwenOcrCard({
  entry: li,
  verifyingKey,
  onVerify,
  onSendToGloss,
  onOpenScan,
}: LiFanwenOcrCardProps) {
  const [showAllExamples, setShowAllExamples] = useState(false);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const examples = li.examples || [];
  const visible = showAllExamples ? examples : examples.slice(0, 6);
  const hiddenCount = examples.length - visible.length;

  return (
    <div
      className="rounded-xl p-4 space-y-3"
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

interface TangutLexiconLookupViewProps {
  onSendToGloss: (tangutText: string) => void;
}

export function TangutLexiconLookupView({ onSendToGloss }: TangutLexiconLookupViewProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [fuzzy, setFuzzy] = useState(true);
  const [result, setResult] = useState<TangutLexiconLookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeScan, setActiveScan] = useState<ActiveScanState | null>(null);
  const [steppingPage, setSteppingPage] = useState(false);
  const [showDraftExamples, setShowDraftExamples] = useState(true);
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'dict' | 'grammar' | 'corpus' | 'all'>('dict');

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 240);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, fuzzy]);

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
    <div className="max-w-5xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              西夏語辭書與語法功能綜合查詢
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              SQLite FTS5 · 0 Token
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            一站整合韓小忙《西夏文詞典》（含全 8 冊 4,872 頁原書掃描頁）、李範文《簡明夏漢字典》（730 頁原書掃描頁）、語法助詞功能規則，以及全語料庫對齊例句。
          </p>
        </div>
      </div>

      {/* Search Box + Fuzzy Toggle */}
      <div
        className="rounded-2xl p-4 space-y-3"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.028)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex-1 min-w-[240px] flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.28)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="輸入西夏字／複詞（如 𗫂、𗏁𗴮）、模糊擬音（如 do、ngwu、kji）、漢語釋義、四角號碼或 K/L/S 編號…"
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
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                color: 'var(--text-secondary)',
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sticky Section Switcher Bar (zero-scroll instant tab switching) */}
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

      {loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>檢索詞典、語法知識庫與 16,900+ 條全語料庫…</span>
        </div>
      )}

      {!loading && !result && (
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

      {!loading && result && (
        <div className="space-y-6">
          {/* ================================================================= */}
          {/* SECTION 1 (TOP): DICTIONARY DEFINITIONS + HAN & LI ORIGINAL SCANS */}
          {/* ================================================================= */}
          {(activeSection === 'dict' || activeSection === 'all') && (
          <section className="space-y-3">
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

            {result.entries.length === 0 && (result.liEntries || []).length === 0 ? (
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
            ) : (
              (() => {
                const exactMatches = result.entries.filter((e) => e.headword === result.query);
                const primaryHanEntries = exactMatches.length > 0 ? exactMatches : result.entries;
                const secondaryHanEntries =
                  exactMatches.length > 0
                    ? result.entries.filter((e) => e.headword !== result.query)
                    : [];
                return (
                  <div className="space-y-4">
                    {/* 1. Primary Han Xiaomang Entry */}
                    {primaryHanEntries.length > 0 && (
                      <div className="space-y-3">
                        {primaryHanEntries.map((e, idx) => (
                          <HanDictEntryCard
                            key={e.id}
                            entry={e}
                            isPrimary={idx === 0 || e.headword === result.query}
                            verifyingKey={verifyingKey}
                            onVerify={(key) => void handleVerifyDraft(key)}
                            onSelectQuery={(nextQ) => setQuery(nextQ)}
                            onSendToGloss={onSendToGloss}
                            onOpenScan={(scan) => setActiveScan(scan)}
                          />
                        ))}
                      </div>
                    )}

                    {/* 2. Li Fanwen 《簡明夏漢字典》 Entry & Aligned Examples */}
                    {(result.liEntries || []).length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold" style={{ color: '#7dd3fc' }}>
                          <span>李範文《簡明夏漢字典》詞條與對齊例句（{result.liEntries!.length} 條）</span>
                        </div>
                        {result.liEntries!.map((li) => (
                          <LiFanwenOcrCard
                            key={`li-card-${li.id}`}
                            entry={li}
                            verifyingKey={verifyingKey}
                            onVerify={(key) => void handleVerifyDraft(key)}
                            onSendToGloss={onSendToGloss}
                            onOpenScan={(scan) => setActiveScan(scan)}
                          />
                        ))}
                      </div>
                    )}

                    {/* 3. Secondary / Incidental Mentions in Other Han Xiaomang Entries (moved below Li Fanwen) */}
                    {secondaryHanEntries.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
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
                              onSendToGloss={onSendToGloss}
                              onOpenScan={(scan) => setActiveScan(scan)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            )}

            {/* Related Compounds Family */}
            {result.relatedCompounds.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  關聯構詞與複詞詞條（點擊可切換查詢）：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.relatedCompounds.map((c) => (
                    <button
                      key={c.id}
                      type="button"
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
                          {c.glossSummary.slice(0, 14)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
          )}

          {/* ================================================================= */}
          {/* SECTION 2 (MIDDLE): GRAMMAR & LINGUISTIC PHENOMENA DETECTION      */}
          {/* ================================================================= */}
          {(activeSection === 'grammar' || activeSection === 'all') && (
          <section className="space-y-2.5">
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
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  全語料庫對齊例句（黃金／專著 {result.corpusTrustedTotal} 條 · 詞典預標註草稿 {result.corpusDraftTotal} 條）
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
                      <span className="font-medium" style={{ color: 'var(--accent)' }}>
                        {entry.sourceDoc}
                      </span>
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
                        <div className="flex items-center gap-2 min-w-0">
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
      )}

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
