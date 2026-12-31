import { useEffect, useMemo, useState } from 'react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { readGzJson } from '../utils/mkpoliData';

// Compact 7-element tuple in docs/webdata/tangut_philology_ext.json.gz -> c[glyph]:
// [0]: [gx, ghc, kychanov, miyake, nishida, sofronov, polyIpa, polyPinyin]
// [1]: [lfwId, kychanovId, sofronovId, nishidaId, hanLoc]
// [2]: [tongyinClass, tongyinNew, tongyinOld, wenhaiPos, fanqie, wenhaiBaoyun, ...]
// [4]: [ids, components, cangjie, n4522, strokes, fourCorner]
// [6]: [enDef, enKw, pos, phonClass]
export type PhilologyExtTuple = [
  string[],
  string[],
  string[],
  string[],
  string[],
  string[],
  string[]?,
];

export interface PhilologyExtDoc {
  c: Record<string, PhilologyExtTuple>;
}

let cachedExt: PhilologyExtDoc | null = null;
let extPromise: Promise<PhilologyExtDoc> | null = null;
let cachedTongyinIndex: Map<string, string[]> | null = null;

export function loadPhilologyExt(): Promise<PhilologyExtDoc> {
  if (cachedExt) return Promise.resolve(cachedExt);
  if (!extPromise) {
    extPromise = readGzJson<PhilologyExtDoc>(webdataUrl('tangut_philology_ext.json.gz')).then((d) => {
      cachedExt = d;
      return d;
    });
  }
  return extPromise;
}

export function getTongyinIndex(ext: PhilologyExtDoc): Map<string, string[]> {
  if (cachedTongyinIndex) return cachedTongyinIndex;
  const idx = new Map<string, string[]>();
  for (const [glyph, rec] of Object.entries(ext.c)) {
    const ty = rec[2]?.[0];
    if (!ty) continue;
    const list = idx.get(ty) || [];
    list.push(glyph);
    idx.set(ty, list);
  }
  cachedTongyinIndex = idx;
  return idx;
}

export function StaticPhilologyCard({
  headword,
  onLookupGlyph,
  onFindSimilar,
  onOpenCangjie,
}: {
  headword: string;
  onLookupGlyph?: (q: string) => void;
  onFindSimilar?: (ch: string) => void;
  onOpenCangjie?: (code: string) => void;
}) {
  const { t } = useI18n();
  const [ext, setExt] = useState<PhilologyExtDoc | null>(cachedExt);
  const [showTongyin, setShowTongyin] = useState(false);

  useEffect(() => {
    setShowTongyin(false);
  }, [headword]);

  useEffect(() => {
    if (cachedExt) return;
    let alive = true;
    void loadPhilologyExt()
      .then((d) => {
        if (alive) setExt(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const glyphs = Array.from(headword);
  const rec = glyphs.length === 1 && ext ? ext.c[glyphs[0]] : null;
  const tyGroup = rec?.[2]?.[0] || '';
  const tyPeers = useMemo(() => {
    if (!ext || !tyGroup) return [];
    return getTongyinIndex(ext).get(tyGroup) || [];
  }, [ext, tyGroup]);

  if (!rec) return null;

  const [phons = [], ids = [], ty = [], , shape = [], , enMeta = []] = rec;
  const scholars: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: t('龔勳 GX', 'Gong Xun GX'), value: phons[0] || '', accent: true },
    {
      label: t('嚴實 2026', 'Yan Shi 2026'),
      value: phons[6] ? `${phons[6]}${phons[7] ? ` <${phons[7]}>` : ''}` : '',
      accent: true,
    },
    { label: t('龔煌城 GHC', 'Gong GHC'), value: phons[1] || '' },
    { label: t('克恰諾夫 2006', 'Kychanov'), value: phons[2] || '' },
    { label: t('三宅 2019', 'Miyake'), value: phons[3] || '' },
    { label: t('西田 1966', 'Nishida'), value: phons[4] || '' },
    { label: t('索弗羅諾夫 1968', 'Sofronov'), value: phons[5] || '' },
  ].filter((s) => Boolean(s.value));

  const cjCodes = (shape[2] || '')
    .split('/')
    .map((x) => x.trim())
    .filter(Boolean);

  return (
    <div
      id="lex-anchor-phonology"
      className="rounded-xl p-3 border space-y-2 text-xs"
      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[11px] uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
          {t('七家擬音與語文學導覽', '7-Scholar Phonology & Philology Guide')}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            {[ids[0], ids[1], ids[2], ids[3] ? `N${ids[3]}` : ''].filter(Boolean).join(' · ')}
          </span>
          {onFindSimilar && (
            <button
              type="button"
              onClick={() => onFindSimilar(glyphs[0])}
              className="px-2 py-0.5 rounded border text-[10.5px] cursor-pointer"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
            >
              {t('找形近字', 'Similar Glyphs')}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {scholars.map((s) => (
          <div
            key={s.label}
            className="rounded-lg px-2 py-1"
            style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-hairline)' }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{s.label}</div>
            <div className="font-mono text-[11.5px] script-safe" style={{ color: s.accent ? 'var(--accent)' : 'var(--text-primary)' }}>
              {s.value}
            </div>
          </div>
        ))}
      </div>

      {(enMeta[0] || enMeta[2]) && (
        <div className="flex flex-wrap items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
          {enMeta[2] && (
            <span className="px-1.5 py-0.5 rounded font-mono text-[10px]" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
              {enMeta[2]}
            </span>
          )}
          <span className="italic">{enMeta[0]}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
        {tyGroup && (
          <button
            type="button"
            onClick={() => setShowTongyin((v) => !v)}
            className="px-2 py-0.5 rounded border cursor-pointer"
            style={{
              backgroundColor: showTongyin ? 'var(--accent-soft)' : 'var(--bg-card)',
              borderColor: 'var(--border-accent)',
              color: 'var(--accent)',
            }}
            title={t('點擊展開《同音》同組全部同音字', 'Expand all homophones in this Tongyin group')}
          >
            {t('同音', 'Tongyin')} {tyGroup} ({tyPeers.length})
          </button>
        )}
        {ty[1] && <span>{t('新版同音', 'New TY')} {ty[1]}</span>}
        {ty[4] && <span className="script-safe">{t('反切', 'Fanqie')}: {ty[4]}</span>}
        {shape[0] && <span className="script-safe">IDS: {shape[0]}</span>}
        {cjCodes.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <span>{t('倉頡', 'Cangjie')}:</span>
            {cjCodes.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onOpenCangjie?.(code)}
                className="px-1.5 py-0.5 rounded border cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                {code}
              </button>
            ))}
          </span>
        )}
        {shape[4] && <span>{shape[4]} {t('畫', 'strokes')}</span>}
      </div>

      {showTongyin && tyPeers.length > 0 && (
        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t(`《同音》小類 ${tyGroup} 同音字組（共 ${tyPeers.length} 字，點擊查閱）：`, `Tongyin homophone group ${tyGroup} (${tyPeers.length} glyphs):`)}
          </div>
          <div className="flex flex-wrap gap-1">
            {tyPeers.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onLookupGlyph?.(g)}
                className="px-2 py-0.5 rounded border text-base script-safe cursor-pointer"
                style={{
                  backgroundColor: g === glyphs[0] ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: g === glyphs[0] ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: g === glyphs[0] ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
