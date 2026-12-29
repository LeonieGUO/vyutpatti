import { useState } from 'react';
import { ChevronDown, ChevronRight, ListTree, PanelLeftClose } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { LiFanwenOcrEntry, TangutDictEntry, TangutLexiconLookupResult } from '../../types';
import type { TangutPhilologyExtEntry } from '../../utils/tangutPhilologyExt';

export interface LexiconOutlineSidebarProps {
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

export function LexiconOutlineSidebar({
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
