import { useState } from 'react';
import { ExternalLink, Globe, Loader2, Square, Volume2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { tangutSynth, type TangutScholarSystem } from '../utils/tangutSynth';
import { useTangutSynthState } from './TangutSpeakButton';
import type {
  TangutPhilologyExtEntry,
  TangutPhilologyExtStore,
} from '../utils/tangutPhilologyExt';

const POS_LABELS: Record<string, string> = {
  N: 'N 名詞',
  V: 'V 動詞',
  ADJ: 'ADJ 形容詞',
  ADV: 'ADV 副詞',
  T: 'T 音譯字',
  NUM: 'NUM 數詞',
  PRO: 'PRO 代詞',
  AUX: 'AUX 虛詞／助詞',
  MEAS: 'MEAS 量詞',
  P: 'P 介詞／格助詞',
  GEN: 'GEN 屬格助詞',
  CONJ: 'CONJ 連詞',
};

interface TangutPhilologyExtCardProps {
  entry: TangutPhilologyExtEntry;
  store: TangutPhilologyExtStore;
  onSelectChar: (ch: string) => void;
  anchorPrefix?: string;
}

export function TangutPhilologyExtCard({
  entry: r,
  store,
  onSelectChar,
  anchorPrefix,
}: TangutPhilologyExtCardProps) {
  const { t } = useI18n();
  const [showTongyinPeers, setShowTongyinPeers] = useState(false);
  const synthState = useTangutSynthState();

  const recons: Array<{
    scholar: TangutScholarSystem;
    label: string;
    value: string;
    speakValue: string;
    sub?: string;
    title?: string;
  }> = [
    { scholar: 'gx202411' as const, label: '龔勳 GX', value: r.gx, speakValue: r.gx },
    {
      scholar: 'poly' as const,
      label: '嚴實 poly 2026',
      value: r.poly || (r.polyPinyin ? `<${r.polyPinyin}>` : ''),
      speakValue: r.poly || '',
      sub: r.poly && r.polyPinyin ? `<${r.polyPinyin}>` : undefined,
      title: '嚴實（polyhedron）2026.11.12 党項語擬音與拼音（ngiam.cn）',
    },
    { scholar: 'ghc' as const, label: '龔煌城 GHC', value: r.ghc, speakValue: r.ghc },
    { scholar: 'kyc' as const, label: '克恰諾夫 2006', value: r.kyc, speakValue: r.kyc },
    { scholar: 'miyake' as const, label: '三宅英雄 2019', value: r.miyake, speakValue: r.miyake },
    { scholar: 'nishida' as const, label: '西田龍雄 1966', value: r.nishida, speakValue: r.nishida },
    { scholar: 'sof' as const, label: '索弗羅諾夫 1968', value: r.sof, speakValue: r.sof },
  ].filter((x) => x.value);

  const speakableRecons = recons.filter((x) => x.speakValue && !/^\W*\?+\W*$/.test(x.speakValue));
  const compareKey = tangutSynth.makeCompareKey(r.ch);
  const isComparing = synthState.compareKey === compareKey && (synthState.status === 'playing' || synthState.status === 'loading');

  const ids = [
    { label: 'LFW', value: r.lfw },
    { label: 'Kychanov 2006', value: r.kycId },
    { label: 'Sofronov 1968', value: r.sofId },
    { label: '西田 1966', value: r.nisId },
    { label: '韓小忙定位', value: r.hanLoc },
  ].filter((x) => x.value);

  const sylParts = [
    r.cp ? `Cₚ=${r.cp}` : '',
    r.ci ? `Cᵢ=${r.ci}` : '',
    r.cm ? `Cₘ=${r.cm}` : '',
    r.v1 ? `V₁=${r.v1}` : '',
    r.v2 ? `V₂=${r.v2}` : '',
    r.cf ? `Cf=${r.cf}` : '',
    r.grade ? `${r.grade}等` : '',
    r.tense || '',
    r.tone ? `${r.tone}聲` : '',
    r.rhymeCls ? `韻類${r.rhymeCls}` : '',
    r.xiaoyun ? `小韻${r.xiaoyun}` : '',
  ].filter(Boolean);

  const tyPeers = r.tyGroup ? store.byTongyin.get(r.tyGroup) || [] : [];

  const rads = [
    r.radUnicode ? `Unicode ${r.radUnicode}` : '',
    r.radXiaHan ? `夏漢 ${r.radXiaHan}` : '',
    r.radKyc ? `夏俄英漢 ${r.radKyc}` : '',
    r.radHan ? `韓詞典 ${r.radHan}` : '',
  ].filter(Boolean);

  const hasTongyin = Boolean(r.tyGroup || r.newTy || r.oldTy);
  const hasWenhai = Boolean(r.wh || r.whby || r.hb);
  const hasOtherGlyphMeta = Boolean(r.ids || r.comp || r.n4522 || r.strokes || rads.length > 0);
  const cjCodes = r.cangjie ? r.cangjie.split('/').map((x) => x.trim()).filter(Boolean) : [];

  return (
    <div
      id={anchorPrefix}
      className="rounded-xl p-3.5 space-y-2.5 scroll-mt-6"
      style={{
        backgroundColor: 'rgba(231, 201, 138, 0.04)',
        border: '1px solid rgba(231, 201, 138, 0.22)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="text-[19px] leading-none script-safe"
            style={{ fontFamily: '"TangutN4694", serif', color: 'var(--text-primary)' }}
          >
            {r.ch}
          </span>
          <span className="text-[12.5px] font-semibold" style={{ color: 'var(--accent)' }}>
            {t('音韻快速導覽', 'Phonology Quick Guide')}
          </span>
          {speakableRecons.length >= 2 && (
            <button
              type="button"
              onClick={() =>
                void tangutSynth.speakCompareSequence(
                  r.ch,
                  speakableRecons.map((item) => ({
                    scholar: item.scholar,
                    label: item.label,
                    reading: item.speakValue,
                  })),
                )
              }
              title={
                isComparing
                  ? t('停止逐家擬音對比朗讀', 'Stop comparing reconstructions')
                  : t('依序朗讀各家擬音，直觀對比發音差異（點擊單一卡片亦可單獨試聽）', 'Play all scholars sequentially to compare pronunciations (or click any card)')
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-medium cursor-pointer transition"
              style={
                isComparing
                  ? {
                      backgroundColor: 'rgba(52, 211, 153, 0.18)',
                      border: '1px solid rgba(52, 211, 153, 0.45)',
                      color: '#6ee7b7',
                    }
                  : {
                      backgroundColor: 'rgba(231, 201, 138, 0.10)',
                      border: '1px solid rgba(231, 201, 138, 0.24)',
                      color: 'var(--accent)',
                    }
              }
            >
              {isComparing ? (
                <Square className="w-2.5 h-2.5 fill-current" />
              ) : (
                <Volume2 className="w-3 h-3" />
              )}
              <span>{isComparing ? t('停止對比', 'Stop') : t('逐家對比朗讀', 'Compare Audio')}</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://www.ngiam.cn/tangut/tangut_phone20260416.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10.5px] hover:underline"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>{t('嚴實 (polyhedron · ngiam.cn)', 'Yan Shi (polyhedron · ngiam.cn)')}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="https://voue.cn"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10.5px] hover:underline"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>{t('Abinius/Tangut (voue.cn)', 'Abinius/Tangut (voue.cn)')}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* 1. English Translation (C27Ezx/TangutTranslator · Alan Downes / tangut.info) */}
      {(r.enMeaning || r.enKeyword || r.enPos) && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-en` : undefined}
          className="rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 scroll-mt-6"
          style={{
            backgroundColor: 'rgba(125, 211, 252, 0.06)',
            border: '1px solid rgba(125, 211, 252, 0.22)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span
              className="inline-flex items-center gap-1 font-semibold text-[11px]"
              style={{ color: '#7dd3fc' }}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t('英文釋義 EN', 'English Gloss')}</span>
            </span>
            {r.enMeaning && (
              <span className="font-medium text-[13px]" style={{ color: 'var(--text-primary)' }}>
                {r.enMeaning}
              </span>
            )}
            {r.enPos && (
              <span
                className="px-1.5 py-0.5 rounded font-mono text-[10px]"
                style={{
                  backgroundColor: 'rgba(125, 211, 252, 0.14)',
                  color: '#7dd3fc',
                }}
                title="Part of Speech (詞性)"
              >
                {POS_LABELS[r.enPos] || r.enPos}
              </span>
            )}
            {r.enKeyword && r.enKeyword.toLowerCase() !== r.enMeaning.toLowerCase() && (
              <span
                className="px-1.5 py-0.5 rounded text-[10.5px]"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  color: 'var(--text-secondary)',
                }}
                title="Short Keyword"
              >
                key: {r.enKeyword}
              </span>
            )}
            {r.enPhonClass && (
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                · {r.enPhonClass}
              </span>
            )}
          </div>
          <a
            href="https://github.com/C27Ezx/TangutTranslator"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10px] hover:underline"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>TangutTranslator (tangut.info)</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      )}

      {/* 1b. Tibetan Single-Char Equivalents (Xiazang Glossary · 539 headwords) */}
      {r.tibSenses && r.tibSenses.length > 0 && (
        <div
          className="rounded-lg px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11.5px]"
          style={{
            backgroundColor: 'rgba(167, 139, 250, 0.07)',
            border: '1px solid rgba(167, 139, 250, 0.24)',
          }}
        >
          <span className="font-semibold text-[11px]" style={{ color: '#c4b5fd' }}>
            {t('夏藏佛典單字對譯', 'Tibetan Gloss (Xiazang)')}
          </span>
          {r.tibSenses.slice(0, 6).map((s, idx) => (
            <span
              key={idx}
              className="px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: 'rgba(167, 139, 250, 0.12)',
                border: '1px solid rgba(167, 139, 250, 0.24)',
                color: 'var(--text-primary)',
              }}
            >
              {s.w && <code style={{ color: '#c4b5fd' }}>{s.w}</code>}
              {s.w && s.z ? ' · ' : ''}
              {s.z}
            </span>
          ))}
        </div>
      )}

      {/* 1c. Gong (2025) R.21 Phonology Note */}
      {r.gong2025Note && (
        <div className="text-[11.5px] px-1" style={{ color: '#fcd34d' }}>
          <strong>{t('龔勳 (2025) R.21 考證：', 'Gong (2025) R.21 Note: ')}</strong>
          {r.gong2025Note}
        </div>
      )}

      {/* 2. 7-Scholar Reconstructions (clickable audio comparison) */}
      {recons.length > 0 && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-recon` : undefined}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-1.5 scroll-mt-6"
        >
          {recons.map((item) => {
            const canSpeak = Boolean(item.speakValue && !/^\W*\?+\W*$/.test(item.speakValue));
            const sKey = canSpeak ? tangutSynth.makeScholarKey(r.ch, item.scholar, item.speakValue) : '';
            const isMine = canSpeak && synthState.activeKey === sKey;
            const isLoading = isMine && synthState.status === 'loading';
            const isPlaying = isMine && synthState.status === 'playing';
            const baseTitle = item.title || `${item.label}: ${item.value}${item.sub ? ` ${item.sub}` : ''}`;
            const fullTitle = canSpeak
              ? `${baseTitle} — ${t('點擊朗讀此家擬音', 'Click to hear this reconstruction')}`
              : baseTitle;

            return (
              <button
                key={item.scholar}
                type="button"
                disabled={!canSpeak}
                onClick={() => {
                  if (canSpeak) {
                    void tangutSynth.speakScholar(r.ch, item.speakValue, item.scholar, item.label);
                  }
                }}
                title={fullTitle}
                className={`group text-left rounded-lg px-2.5 py-1.5 transition ${
                  canSpeak ? 'cursor-pointer hover:bg-white/[0.06]' : 'cursor-default'
                }`}
                style={{
                  backgroundColor: isPlaying
                    ? 'rgba(52, 211, 153, 0.14)'
                    : isLoading
                      ? 'rgba(52, 211, 153, 0.08)'
                      : 'rgba(255, 255, 255, 0.03)',
                  border: `1px solid ${
                    isPlaying
                      ? 'rgba(52, 211, 153, 0.48)'
                      : isLoading
                        ? 'rgba(52, 211, 153, 0.30)'
                        : 'var(--border-hairline)'
                  }`,
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[10px] truncate"
                    style={{ color: isPlaying ? '#6ee7b7' : 'var(--text-muted)' }}
                  >
                    {item.label}
                  </span>
                  {canSpeak && (
                    <span
                      className={`shrink-0 transition-opacity ${
                        isPlaying || isLoading ? 'opacity-100' : 'opacity-45 group-hover:opacity-100'
                      }`}
                      style={{ color: isPlaying || isLoading ? '#6ee7b7' : 'var(--text-muted)' }}
                    >
                      {isLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : isPlaying ? (
                        <Square className="w-2.5 h-2.5 fill-current" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1 min-w-0">
                  <span
                    className="text-[12.5px] font-medium truncate"
                    style={{ color: 'var(--text-primary)', fontFamily: '"Charis SIL", "Doulos SIL", serif' }}
                  >
                    {item.value}
                  </span>
                  {item.sub && (
                    <span
                      className="text-[10px] font-mono truncate shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {item.sub}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Syllable Structure */}
      {sylParts.length > 0 && (
        <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="mr-1.5" style={{ color: 'var(--text-muted)' }}>
            {t('音節結構：', 'Syllable: ')}
          </span>
          <span style={{ fontFamily: '"Charis SIL", serif' }}>{sylParts.join(' · ')}</span>
        </div>
      )}

      {/* 3. Cross-Dictionary IDs */}
      {ids.length > 0 && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-ids` : undefined}
          className="flex flex-wrap items-center gap-1.5 text-[11px] scroll-mt-6"
        >
          <span style={{ color: 'var(--text-muted)' }}>{t('編號：', 'IDs: ')}</span>
          {ids.map((item) => (
            <span
              key={item.label}
              className="px-2 py-0.5 rounded-md font-mono"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
            >
              {item.label}: <strong style={{ color: 'var(--text-primary)' }}>{item.value}</strong>
            </span>
          ))}
        </div>
      )}

      {/* 4. 《同音》 & Clickable Tongyin Homophone Group */}
      {hasTongyin && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-tongyin` : undefined}
          className="flex flex-wrap items-center gap-1.5 text-[11px] scroll-mt-6"
        >
          <span style={{ color: 'var(--text-muted)' }}>{t('《同音》：', 'Tongyin: ')}</span>
          {r.tyGroup && (
            <button
              type="button"
              onClick={() => setShowTongyinPeers((v) => !v)}
              className="px-2 py-0.5 rounded-md border cursor-pointer transition hover:opacity-90"
              style={{
                backgroundColor: showTongyinPeers
                  ? 'rgba(231, 201, 138, 0.2)'
                  : 'rgba(231, 201, 138, 0.08)',
                borderColor: 'rgba(231, 201, 138, 0.35)',
                color: 'var(--accent)',
              }}
              title="點擊展開／收合該《同音》同音小類全部西夏字"
            >
              同音 {r.tyGroup}（{tyPeers.length} 字）{showTongyinPeers ? ' ▴' : ' ▾'}
            </button>
          )}
          {r.newTy && (
            <span
              className="px-2 py-0.5 rounded-md"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
            >
              新版同音 {r.newTy}
            </span>
          )}
          {r.oldTy && (
            <span
              className="px-2 py-0.5 rounded-md"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
            >
              舊版同音 {r.oldTy}
            </span>
          )}
        </div>
      )}

      {/* Expandable Tongyin Homophone Peers */}
      {showTongyinPeers && tyPeers.length > 0 && (
        <div
          className="rounded-lg p-2.5 flex flex-wrap gap-1.5"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {tyPeers.map((peerCh) => {
            const peerMeta = store.byChar.get(peerCh);
            const active = peerCh === r.ch;
            return (
              <button
                key={peerCh}
                type="button"
                onClick={() => onSelectChar(peerCh)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer transition hover:opacity-90"
                style={{
                  backgroundColor: active
                    ? 'rgba(231, 201, 138, 0.18)'
                    : 'rgba(255, 255, 255, 0.03)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                }}
              >
                <span
                  className="text-[16px] script-safe"
                  style={{ fontFamily: '"TangutN4694", serif', color: 'var(--text-primary)' }}
                >
                  {peerCh}
                </span>
                {peerMeta?.lfw && (
                  <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                    {peerMeta.lfw}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 5. 《文海》／《文海寶韻》 */}
      {hasWenhai && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-wenhai` : undefined}
          className="flex flex-wrap items-center gap-1.5 text-[11px] scroll-mt-6"
        >
          <span style={{ color: 'var(--text-muted)' }}>{t('《文海寶韻》：', 'Wenhai Baoyun: ')}</span>
          {r.wh && (
            <span
              className="px-2 py-0.5 rounded-md script-safe"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
            >
              文海 {r.wh}
              {r.whFq ? ` · ${r.whFq}` : ''}
            </span>
          )}
          {r.whby && (
            <span
              className="px-2 py-0.5 rounded-md"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
            >
              文海寶韻 {r.whby}
            </span>
          )}
          {r.hb && (
            <span
              className="px-2 py-0.5 rounded-md script-safe"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
            >
              合編 {r.hb}
              {r.hbFq ? ` · ${r.hbFq}` : ''}
            </span>
          )}
        </div>
      )}

      {/* 6. 西夏倉頡 */}
      {cjCodes.length > 0 && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-cangjie` : undefined}
          className="flex flex-wrap items-center gap-1.5 text-[11px] scroll-mt-6"
        >
          <span style={{ color: 'var(--text-muted)' }}>{t('西夏倉頡：', 'Tangut Cangjie: ')}</span>
          {cjCodes.map((code) => (
            <code
              key={code}
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-primary)' }}
            >
              {code}
            </code>
          ))}
        </div>
      )}

      {/* Glyph & Structural Codes + 4-System Radicals */}
      {hasOtherGlyphMeta && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          {r.ids && (
            <span>
              <span style={{ color: 'var(--text-muted)' }}>IDS：</span>
              <span className="script-safe text-[13.5px]" style={{ fontFamily: '"TangutN4694", serif' }}>
                {r.ids}
              </span>
            </span>
          )}
          {r.comp && (
            <span>
              <span style={{ color: 'var(--text-muted)' }}>{t('部件：', 'Parts: ')}</span>
              <span className="script-safe text-[13.5px]" style={{ fontFamily: '"TangutN4694", serif' }}>
                {r.comp}
              </span>
            </span>
          )}
          {r.n4522 && (
            <span>
              <span style={{ color: 'var(--text-muted)' }}>N4522：</span>
              <code className="font-mono text-[11px]">{r.n4522}</code>
            </span>
          )}
          {r.strokes && (
            <span>
              <span style={{ color: 'var(--text-muted)' }}>{t('筆畫：', 'Strokes: ')}</span>
              {r.strokes}
            </span>
          )}
          {rads.length > 0 && (
            <span>
              <span style={{ color: 'var(--text-muted)' }}>{t('四體系部首：', 'Radicals: ')}</span>
              <span className="script-safe" style={{ fontFamily: '"TangutN4694", serif' }}>
                {rads.join(' · ')}
              </span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
