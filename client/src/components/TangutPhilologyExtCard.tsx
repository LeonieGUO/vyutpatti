import { useState } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { useI18n } from '../i18n';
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

  const recons: Array<{ label: string; value: string; sub?: string; accent?: boolean; title?: string }> = [
    { label: '龔勳 GX', value: r.gx },
    {
      label: '嚴實 poly 2026',
      value: r.poly || (r.polyPinyin ? `<${r.polyPinyin}>` : ''),
      sub: r.poly && r.polyPinyin ? `<${r.polyPinyin}>` : undefined,
      accent: true,
      title: '嚴實（polyhedron）2026.11.12 党項語擬音與拼音（ngiam.cn）',
    },
    { label: '龔煌城 GHC', value: r.ghc },
    { label: '克恰諾夫 2006', value: r.kyc },
    { label: '三宅英雄 2019', value: r.miyake },
    { label: '西田龍雄 1966', value: r.nishida },
    { label: '索弗羅諾夫 1968', value: r.sof },
  ].filter((x) => x.value);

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
        <div className="flex items-center gap-2">
          <span
            className="text-[19px] leading-none script-safe"
            style={{ fontFamily: '"TangutN4694", serif', color: 'var(--text-primary)' }}
          >
            {r.ch}
          </span>
          <span className="text-[12.5px] font-semibold" style={{ color: 'var(--accent)' }}>
            {t(
              '英文釋義 · 七家擬音 · 多辭書編號 · 《同音》／《文海寶韻》與西夏倉頡',
              'English Gloss · 7-Scholar Reconstructions · Dictionary IDs · Rhyme Books & Cangjie',
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://www.ngiam.cn/tangut/tangut_phone20260416.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10.5px] hover:underline"
            style={{ color: 'var(--accent)' }}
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

      {/* 2. 7-Scholar Reconstructions (incl. Yan Shi / polyhedron 2026) */}
      {recons.length > 0 && (
        <div
          id={anchorPrefix ? `${anchorPrefix}-recon` : undefined}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-1.5 scroll-mt-6"
        >
          {recons.map((item) => (
            <div
              key={item.label}
              title={item.title || `${item.label}: ${item.value}${item.sub ? ` ${item.sub}` : ''}`}
              className="rounded-lg px-2.5 py-1.5"
              style={{
                backgroundColor: item.accent
                  ? 'rgba(231, 201, 138, 0.08)'
                  : 'rgba(255, 255, 255, 0.03)',
                border: `1px solid ${item.accent ? 'rgba(231, 201, 138, 0.28)' : 'var(--border-hairline)'}`,
              }}
            >
              <div
                className="text-[10px] truncate"
                style={{ color: item.accent ? 'var(--accent)' : 'var(--text-muted)' }}
              >
                {item.label}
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
            </div>
          ))}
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
