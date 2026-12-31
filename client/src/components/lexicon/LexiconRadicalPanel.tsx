import type { Dispatch, SetStateAction } from 'react';
import { X } from 'lucide-react';
import type { TangutRadicalCharMatch, TangutRadicalInfo } from '../../types';

interface LexiconRadicalPanelProps {
  radicalPos: 'all' | '左' | '右' | '上';
  setRadicalPos: Dispatch<SetStateAction<'all' | '左' | '右' | '上'>>;
  radicalStrokes: string;
  setRadicalStrokes: Dispatch<SetStateAction<string>>;
  selectedComponents: string[];
  setSelectedComponents: Dispatch<SetStateAction<string[]>>;
  radicals: TangutRadicalInfo[];
  radicalsLimit: number;
  setRadicalsLimit: Dispatch<SetStateAction<number>>;
  radicalLoading: boolean;
  radicalTotal: number;
  radicalMatches: TangutRadicalCharMatch[];
  onJumpToTangutEntry: (headword: string) => void;
}

export function LexiconRadicalPanel({
  radicalPos,
  setRadicalPos,
  radicalStrokes,
  setRadicalStrokes,
  selectedComponents,
  setSelectedComponents,
  radicals,
  radicalsLimit,
  setRadicalsLimit,
  radicalLoading,
  radicalTotal,
  radicalMatches,
  onJumpToTangutEntry,
}: LexiconRadicalPanelProps) {
  return (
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
                onClick={() => onJumpToTangutEntry(m.headword)}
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
  );
}
