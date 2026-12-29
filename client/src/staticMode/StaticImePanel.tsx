import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Loader2, Search } from 'lucide-react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';

// Tuple format from docs/webdata/tangut_chars.json:
// [glyph, lfwId, fourCorner, gx, ghc, rhyme, strokes, enGloss, cnGloss]
type TangutCharTuple = [string, string, string, string, string, string, string, string, string];

let cachedChars: TangutCharTuple[] | null = null;

export interface StaticImePanelProps {
  onSelectChar: (ch: string) => void;
}

export function StaticImePanel({ onSelectChar }: StaticImePanelProps) {
  const { t } = useI18n();
  const [chars, setChars] = useState<TangutCharTuple[] | null>(cachedChars);
  const [query, setQuery] = useState('');
  const [buffer, setBuffer] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (cachedChars) return;
    let alive = true;
    void fetch(webdataUrl('tangut_chars.json'))
      .then((r) => r.json() as Promise<TangutCharTuple[]>)
      .then((data) => {
        cachedChars = data;
        if (alive) setChars(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const candidates = useMemo(() => {
    if (!chars) return [];
    const q = query.trim().toLowerCase();
    if (!q) return chars.slice(0, 36);
    const out: TangutCharTuple[] = [];
    for (const row of chars) {
      if (
        row[0] === q ||
        row[1].includes(q) ||
        row[2].startsWith(q) ||
        row[3].toLowerCase().includes(q) ||
        row[4].toLowerCase().includes(q) ||
        row[7].toLowerCase().includes(q) ||
        row[8].includes(q)
      ) {
        out.push(row);
        if (out.length >= 60) break;
      }
    }
    return out;
  }, [chars, query]);

  const handleCopy = async () => {
    if (!buffer) return;
    await navigator.clipboard.writeText(buffer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (!chars) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入西夏字表（6,175 字）中…', 'Loading Tangut character table (6,175 glyphs)…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('西夏文線上輸入法（純靜態）', 'Online Tangut IME (Zero-Backend)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t('輸入四角號碼、夏漢序號（0001–6090）、GX/GHC 擬音或中英文釋義即時選字', 'Query by Four-Corner, LFW serial, GX/GHC phonology, or Chinese/English gloss')}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('例如：1010、0001、swə、水、water…', 'e.g. 1010, 0001, swə, 水, water…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            value={buffer}
            onChange={(e) => setBuffer(e.target.value)}
            placeholder={t('組詞暫存欄…', 'Composed buffer…')}
            className="rounded-xl px-3 py-2 text-base border focus:outline-none script-safe w-52"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              fontFamily: "'TangutN4694', serif",
            }}
          />
          <button
            type="button"
            disabled={!buffer}
            onClick={() => void handleCopy()}
            className="ghost-btn inline-flex items-center gap-1 px-2.5 py-2 text-xs cursor-pointer disabled:opacity-40"
            style={{ color: 'var(--accent)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
          </button>
          <button
            type="button"
            disabled={!buffer}
            onClick={() => onSelectChar(buffer)}
            className="ghost-btn px-2.5 py-2 text-xs cursor-pointer disabled:opacity-40"
            style={{ color: 'var(--status-info-fg)' }}
          >
            {t('查詞 →', 'Lookup →')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {candidates.map((row) => (
          <button
            key={`${row[0]}-${row[1]}`}
            type="button"
            onClick={() => setBuffer((prev) => prev + row[0])}
            className="rounded-xl p-2.5 text-left border transition hover:opacity-90 cursor-pointer space-y-1"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-2xl leading-none script-safe" style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}>
                {row[0]}
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                L{row[1]}
              </span>
            </div>
            <div className="font-mono text-[11px] truncate" style={{ color: 'var(--accent)' }}>
              {row[3] || row[4] || '—'}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
              {row[8] || row[7] || ''}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
