import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { HanIndexRow } from '../../../shared/contracts/philologyAdapter';
import { staticPhilologyAdapter } from '../adapters/staticAdapter';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';

export type RadicalTuple = [string, number, number, number, number];
export type TangutWordTuple = [string, string, string, string, string];

let cachedRadicals: RadicalTuple[] | null = null;
let cachedWords: TangutWordTuple[] | null = null;

export async function loadTangutRadicals(): Promise<RadicalTuple[]> {
  if (cachedRadicals) return cachedRadicals;
  const data = await fetch(webdataUrl('tangut_radicals.json')).then((r) => r.json() as Promise<RadicalTuple[]>);
  cachedRadicals = data;
  return data;
}

export async function loadTangutWords(): Promise<TangutWordTuple[]> {
  if (cachedWords) return cachedWords;
  const data = await fetch(webdataUrl('tangut_words.json')).then((r) => r.json() as Promise<TangutWordTuple[]>);
  cachedWords = data;
  return data;
}

export function extractTangutChars(text: string): string[] {
  const out: string[] = [];
  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0) || 0;
    if ((cp >= 0x17000 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f)) out.push(ch);
  }
  return out;
}

export function StaticRadicalLookupPanel({
  onSelectGlyph,
  onFindSimilar,
}: {
  onSelectGlyph: (q: string) => void;
  onFindSimilar: (ch: string) => void;
}) {
  const { t } = useI18n();
  const [radicals, setRadicals] = useState<RadicalTuple[] | null>(cachedRadicals);
  const [hanIndex, setHanIndex] = useState<HanIndexRow[] | null>(null);
  const [posFilter, setPosFilter] = useState<'all' | '左' | '右' | '上'>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [fourCorner, setFourCorner] = useState('');

  useEffect(() => {
    let alive = true;
    void Promise.all([loadTangutRadicals(), staticPhilologyAdapter.loadHanIndex()])
      .then(([r, idx]) => {
        if (!alive) return;
        setRadicals(r);
        setHanIndex(idx);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const filteredRads = useMemo(() => {
    if (!radicals) return [];
    return radicals.filter((r) => {
      if (posFilter === '左') return r[2] > 0;
      if (posFilter === '右') return r[3] > 0;
      if (posFilter === '上') return r[4] > 0;
      return true;
    });
  }, [radicals, posFilter]);

  const matches = useMemo(() => {
    if (!hanIndex) return [];
    const digits = fourCorner.replace(/\D/g, '').slice(0, 6);
    if (!selected.length && !digits) return [];
    return hanIndex.filter((row) => {
      if (row[1] !== 0) return false;
      if (digits && !row[5].replace('/', '').startsWith(digits)) return false;
      for (const rc of selected) {
        if (posFilter !== 'all') {
          if (!row[9].includes(posFilter + rc) && !row[9].includes(rc)) return false;
        } else if (!row[9].includes(rc)) {
          return false;
        }
      }
      return true;
    });
  }, [hanIndex, selected, posFilter, fourCorner]);

  const toggleRadical = (ch: string) => {
    setSelected((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]));
  };

  if (!radicals || !hanIndex) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入 742 個西夏方位構件中…', 'Loading 742 Tangut positional radicals…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'all', zh: '全部位置 (742)', en: 'All Positions (742)' },
              { id: '左', zh: '左偏旁', en: 'Left' },
              { id: '右', zh: '右偏旁', en: 'Right' },
              { id: '上', zh: '上偏旁', en: 'Top' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPosFilter(p.id)}
              className="px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: posFilter === p.id ? 'var(--accent-soft)' : 'var(--bg-card)',
                borderColor: posFilter === p.id ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: posFilter === p.id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {t(p.zh, p.en)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            value={fourCorner}
            onChange={(e) => setFourCorner(e.target.value)}
            placeholder={t('可選：四角號碼前綴…', 'Optional: Four-Corner prefix…')}
            className="rounded-lg px-2.5 py-1 text-xs border focus:outline-none w-44"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
            >
              {t('清除已選', 'Clear')} ({selected.join(' ')})
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl p-3 border max-h-56 overflow-y-auto flex flex-wrap gap-1" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        {filteredRads.map((r) => {
          const active = selected.includes(r[0]);
          const cnt = posFilter === '左' ? r[2] : posFilter === '右' ? r[3] : posFilter === '上' ? r[4] : r[1];
          return (
            <button
              key={r[0]}
              type="button"
              onClick={() => toggleRadical(r[0])}
              className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md border text-sm script-safe cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: active ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              <span>{r[0]}</span>
              <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>{cnt}</span>
            </button>
          );
        })}
      </div>

      {selected.length > 0 || fourCorner.replace(/\D/g, '') ? (
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {t(`符合部件條件之西夏字（共 ${matches.length} 字）`, `Matching Tangut Glyphs (${matches.length})`)}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {matches.slice(0, 60).map((row) => (
              <div key={`${row[0]}-${row[4]}`} className="rounded-xl p-2.5 border space-y-1" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => onSelectGlyph(row[0])} className="text-2xl script-safe bg-transparent border-0 p-0 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                    {row[0]}
                  </button>
                  <div className="flex items-center gap-1">
                    <TangutSpeakButton text={row[0]} reading={row[3] || row[2]} compact />
                    <button type="button" onClick={() => onFindSimilar(row[0])} className="text-[10px] px-1.5 py-0.5 rounded border cursor-pointer" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                      {t('形近', 'Sim')}
                    </button>
                  </div>
                </div>
                <div className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>{row[3] || row[2]}</div>
                <div className="text-[11px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{row[8]}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
          {t('點擊上方任一或多個西夏部件（自動取交集），或輸入四角號碼前綴即時篩選西夏單字。', 'Click one or more radicals above (multi-select intersects) or type a Four-Corner prefix.')}
        </div>
      )}
    </div>
  );
}
