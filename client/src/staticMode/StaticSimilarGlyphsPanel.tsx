import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { HanIndexRow } from '../../../shared/contracts/philologyAdapter';
import { staticPhilologyAdapter } from '../adapters/staticAdapter';
import { useI18n } from '../i18n';
import { extractTangutChars } from './StaticRadicalLookupPanel';

export function StaticSimilarGlyphsPanel({
  initialGlyph = '',
  onSelectGlyph,
}: {
  initialGlyph?: string;
  onSelectGlyph: (q: string) => void;
}) {
  const { t } = useI18n();
  const [hanIndex, setHanIndex] = useState<HanIndexRow[] | null>(null);
  const [query, setQuery] = useState(initialGlyph || '𗃣');

  useEffect(() => {
    if (initialGlyph) setQuery(initialGlyph);
  }, [initialGlyph]);

  useEffect(() => {
    let alive = true;
    void staticPhilologyAdapter.loadHanIndex().then((idx) => {
      if (alive) setHanIndex(idx);
    });
    return () => {
      alive = false;
    };
  }, []);

  const { target, similar } = useMemo(() => {
    if (!hanIndex) return { target: null, similar: [] as Array<{ row: HanIndexRow; simScore: number; raw: number }> };
    const chars = extractTangutChars(query);
    if (!chars.length) return { target: null, similar: [] };
    const hw = chars[0];
    const targetRow = hanIndex.find((r) => r[1] === 0 && r[0] === hw) || null;
    const targetFc = (targetRow?.[5] || '').replace('/', '');
    const targetRads = new Set(extractTangutChars(targetRow?.[9] || ''));
    const scored: Array<{ row: HanIndexRow; simScore: number; raw: number }> = [];
    for (const row of hanIndex) {
      if (row[1] !== 0 || row[0] === hw) continue;
      let score = 0;
      if (targetRads.size && row[9]) {
        for (const rc of extractTangutChars(row[9])) {
          if (targetRads.has(rc)) score += 3;
        }
      }
      const hfc = (row[5] || '').replace('/', '');
      if (targetFc && hfc) {
        for (let i = 0; i < Math.min(targetFc.length, hfc.length, 6); i++) {
          if (targetFc[i] === hfc[i]) score += 1;
        }
      }
      if (score >= 4) scored.push({ row, simScore: Math.min(6, Math.round(score / 1.5)), raw: score });
    }
    scored.sort((a, b) => b.raw - a.raw);
    return { target: targetRow, similar: scored.slice(0, 48) };
  }, [hanIndex, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('輸入 1 個西夏字比對偏旁重疊與四角形近易混字（如 𗃣、𗫂、𘄴）…', 'Enter 1 Tangut glyph to find visually confusable glyphs (e.g. 𗃣, 𗫂, 𘄴)…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none script-safe"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <div className="flex items-center gap-1">
          {['𗃣', '𗫂', '𘄴', '𗢳', '𗗚'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setQuery(sample)}
              className="px-2 py-1 rounded-lg border text-sm script-safe cursor-pointer"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {target && (
        <div className="rounded-xl p-3 border flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-accent)' }}>
          <div className="flex items-center gap-3">
            <span className="text-3xl script-safe font-bold">{target[0]}</span>
            <div className="text-xs space-y-0.5">
              <div className="font-mono" style={{ color: 'var(--accent)' }}>{target[3] || target[2]} · 四角 {target[5]}</div>
              <div style={{ color: 'var(--text-secondary)' }}>{target[8]}</div>
            </div>
          </div>
          <button type="button" onClick={() => onSelectGlyph(target[0])} className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}>
            {t('檢視完整詞條 →', 'Open Entry →')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {similar.map(({ row, simScore }) => (
          <button
            key={`${row[0]}-${row[4]}`}
            type="button"
            onClick={() => onSelectGlyph(row[0])}
            className="text-left rounded-xl p-2.5 border space-y-1 cursor-pointer transition hover:opacity-90"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-2xl script-safe">{row[0]}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}>
                {t('相似度', 'Sim')} {simScore}/6
              </span>
            </div>
            <div className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>{row[3] || row[2]} · {row[5]}</div>
            <div className="text-[11px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{row[8]}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
