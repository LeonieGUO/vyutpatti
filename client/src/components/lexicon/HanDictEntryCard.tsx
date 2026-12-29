import { useEffect, useState } from 'react';
import { ChevronDown, FileImage, ScrollText, Shapes } from 'lucide-react';
import type { TangutDictEntry } from '../../types';
import type { WenhaiEntry } from '../../utils/wenhaiIndex';
import { TangutSpeakButton } from '../TangutSpeakButton';
import { CopyCitationButton } from '../CopyCitationButton';
import { DictExampleItem, SenseBlock } from './DictExampleItem';
import type { ActiveScanState } from './lexiconShared';

export interface HanDictEntryCardProps {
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

export function HanDictEntryCard({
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
          <CopyCitationButton
            kind="han"
            headword={e.headword}
            entryId={e.klsCode || e.headword}
            page={e.sourcePage || hanPages[0]?.label || ''}
          />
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
