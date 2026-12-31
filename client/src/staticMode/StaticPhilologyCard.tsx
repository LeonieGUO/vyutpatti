import { useEffect, useState } from 'react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { readGzJson } from '../utils/mkpoliData';

// Compact 7-element tuple in docs/webdata/tangut_philology_ext.json.gz -> c[glyph]:
// [0]: [gx, ghc, kychanov, miyake, nishida, sofronov, polyIpa, polyPinyin]
// [1]: [lfwId, kychanovId, sofronovId, nishidaId, hanLoc]
// [2]: [tongyinClass, tongyinNew, tongyinOld, wenhaiPos, fanqie, wenhaiBaoyun, ...]
// [4]: [ids, components, cangjie, n4522, strokes, fourCorner]
// [6]: [enDef, enKw, pos, phonClass]
type PhilologyExtTuple = [
  string[],
  string[],
  string[],
  string[],
  string[],
  string[],
  string[]?,
];

interface PhilologyExtDoc {
  c: Record<string, PhilologyExtTuple>;
}

let cachedExt: PhilologyExtDoc | null = null;
let extPromise: Promise<PhilologyExtDoc> | null = null;

function loadPhilologyExt(): Promise<PhilologyExtDoc> {
  if (cachedExt) return Promise.resolve(cachedExt);
  if (!extPromise) {
    extPromise = readGzJson<PhilologyExtDoc>(webdataUrl('tangut_philology_ext.json.gz')).then((d) => {
      cachedExt = d;
      return d;
    });
  }
  return extPromise;
}

export function StaticPhilologyCard({ headword }: { headword: string }) {
  const { t } = useI18n();
  const [ext, setExt] = useState<PhilologyExtDoc | null>(cachedExt);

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
  if (glyphs.length !== 1 || !ext) return null;
  const rec = ext.c[glyphs[0]];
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

  return (
    <div
      className="rounded-xl p-3 border space-y-2 text-xs"
      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[11px] uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
          {t('七家擬音與語文學導覽', '7-Scholar Phonology & Philology Guide')}
        </span>
        <span className="font-mono text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
          {[ids[0], ids[1], ids[2], ids[3] ? `N${ids[3]}` : ''].filter(Boolean).join(' · ')}
        </span>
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

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
        {ty[0] && <span>{t('同音', 'Tongyin')}: {ty[0]} ({ty[1] || ty[2]})</span>}
        {ty[4] && <span className="script-safe">{t('反切', 'Fanqie')}: {ty[4]}</span>}
        {shape[0] && <span className="script-safe">IDS: {shape[0]}</span>}
        {shape[2] && <span>{t('倉頡', 'Cangjie')}: {shape[2]}</span>}
        {shape[4] && <span>{shape[4]} {t('畫', 'strokes')}</span>}
      </div>
    </div>
  );
}

type RadicalTuple = [string, number, number, number, number];
let cachedRadicals: RadicalTuple[] | null = null;

export function StaticRadicalsStrip({ onPickRadical }: { onPickRadical: (rad: string) => void }) {
  const { t } = useI18n();
  const [radicals, setRadicals] = useState<RadicalTuple[] | null>(cachedRadicals);

  useEffect(() => {
    if (cachedRadicals) return;
    let alive = true;
    void fetch(webdataUrl('tangut_radicals.json'))
      .then((r) => r.json() as Promise<RadicalTuple[]>)
      .then((d) => {
        cachedRadicals = d;
        if (alive) setRadicals(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  if (!radicals) return null;
  return (
    <div className="rounded-xl p-3 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
        {t('點擊常用西夏構件直接篩選含該構件之字頭（依高頻排序前 80 個，共 742 構件）', 'Click a Tangut positional component to filter headwords (top 80 of 742)')}
      </div>
      <div className="flex flex-wrap gap-1">
        {radicals.slice(0, 80).map((r) => (
          <button
            key={r[0]}
            type="button"
            onClick={() => onPickRadical(r[0])}
            className="px-2 py-0.5 rounded-md text-sm script-safe border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            title={`${r[0]} (${r[1]})`}
          >
            {r[0]}
          </button>
        ))}
      </div>
    </div>
  );
}
