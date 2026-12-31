import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Keyboard, Loader2, Search } from 'lucide-react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { readGzJson } from '../utils/mkpoliData';

// [glyph, lfwId, fourCorner, gx, ghc, rhyme, strokes, enGloss, cnGloss]
type TangutCharTuple = [string, string, string, string, string, string, string, string, string];

interface CangjieDoc {
  count: number;
  chars: number;
  roots: Record<string, string[]>;
  pairs: Array<[string, string]>;
}

interface ImeCandidate {
  glyph: string;
  code: string;
  reading: string;
  gloss: string;
}

type ImeMode = 'auto' | 'cangjie' | 'chars';

const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const;

let cachedBundle: { chars: TangutCharTuple[]; charMap: Map<string, TangutCharTuple>; cangjie: CangjieDoc } | null = null;

async function loadImeBundle() {
  if (cachedBundle) return cachedBundle;
  const [chars, cangjie] = await Promise.all([
    fetch(webdataUrl('tangut_chars.json')).then((r) => r.json() as Promise<TangutCharTuple[]>),
    readGzJson<CangjieDoc>(webdataUrl('tangut_cangjie.json.gz')),
  ]);
  const charMap = new Map<string, TangutCharTuple>();
  for (const row of chars) charMap.set(row[0], row);
  cachedBundle = { chars, charMap, cangjie };
  return cachedBundle;
}

export interface StaticImePanelProps {
  onSelectChar: (ch: string) => void;
}

export function StaticImePanel({ onSelectChar }: StaticImePanelProps) {
  const { t } = useI18n();
  const [bundle, setBundle] = useState(cachedBundle);
  const [mode, setMode] = useState<ImeMode>('auto');
  const [query, setQuery] = useState('');
  const [buffer, setBuffer] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (cachedBundle) return;
    let alive = true;
    void loadImeBundle()
      .then((b) => {
        if (alive) setBundle(b);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const qLower = query.trim().toLowerCase();
  const isPureAsciiLetters = /^[a-z]+$/.test(qLower);

  const liveNextKeys = useMemo(() => {
    const allowed = new Set<string>();
    if (!bundle) return allowed;
    const prefix = isPureAsciiLetters ? qLower : '';
    for (const [code] of bundle.cangjie.pairs) {
      if (!prefix) {
        if (code[0]) allowed.add(code[0]);
      } else if (code.startsWith(prefix) && code.length > prefix.length) {
        allowed.add(code[prefix.length]);
      }
    }
    return allowed;
  }, [bundle, qLower, isPureAsciiLetters]);

  const candidates = useMemo<ImeCandidate[]>(() => {
    if (!bundle) return [];
    const { chars, charMap, cangjie } = bundle;
    if (!qLower) {
      return chars.slice(0, 36).map((r) => ({
        glyph: r[0],
        code: `L${r[1]}`,
        reading: r[3] || r[4] || '—',
        gloss: r[8] || r[7] || '',
      }));
    }

    const out: ImeCandidate[] = [];
    const seen = new Set<string>();
    const addGlyph = (glyph: string, code: string) => {
      if (seen.has(glyph)) return;
      seen.add(glyph);
      const meta = charMap.get(glyph);
      out.push({
        glyph,
        code,
        reading: meta ? meta[3] || meta[4] || '—' : '部件',
        gloss: meta ? meta[8] || meta[7] || '' : 'Tangut Component',
      });
    };

    if (mode === 'cangjie' || (mode === 'auto' && isPureAsciiLetters)) {
      // Exact Cangjie matches first, then prefix matches
      for (const [code, glyph] of cangjie.pairs) {
        if (code === qLower) addGlyph(glyph, code.toUpperCase());
        if (out.length >= 60) return out;
      }
      for (const [code, glyph] of cangjie.pairs) {
        if (code.startsWith(qLower) && code !== qLower) addGlyph(glyph, code.toUpperCase());
        if (out.length >= 60) return out;
      }
      if (mode === 'cangjie') return out;
    }

    for (const r of chars) {
      if (
        r[0] === qLower ||
        r[1].includes(qLower) ||
        r[2].startsWith(qLower) ||
        r[3].toLowerCase().includes(qLower) ||
        r[4].toLowerCase().includes(qLower) ||
        r[7].toLowerCase().includes(qLower) ||
        r[8].includes(qLower)
      ) {
        addGlyph(r[0], `L${r[1]}`);
        if (out.length >= 60) break;
      }
    }
    return out;
  }, [bundle, qLower, mode, isPureAsciiLetters]);

  const handleCopy = async () => {
    if (!buffer) return;
    await navigator.clipboard.writeText(buffer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (!bundle) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入西夏倉頡（11,792 碼）與字表中…', 'Loading Tangut Cangjie (11,792 codes) & glyphs…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <Keyboard className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            {t('西夏文線上輸入法（西夏倉頡 ＋ 四角 ＋ 擬音）', 'Online Tangut IME (Cangjie + Four-Corner + Readings)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              `河崎啓剛西夏倉頡 ${bundle.cangjie.count.toLocaleString()} 碼（涵蓋 ${bundle.cangjie.chars.toLocaleString()} 字與部件）＋ 四角號碼、李範文序號、GX/GHC 與中英詞義`,
              `KAWASAKI Tangut Cangjie (${bundle.cangjie.count.toLocaleString()} codes, ${bundle.cangjie.chars.toLocaleString()} glyphs) + Four-Corner, LFW IDs, GX/GHC & glosses`,
            )}
          </p>
        </div>
        <div className="flex items-center gap-1 text-[11px]">
          {(
            [
              { id: 'auto', zh: '自動', en: 'Auto' },
              { id: 'cangjie', zh: '西夏倉頡', en: 'Cangjie' },
              { id: 'chars', zh: '四角·擬音·釋義', en: '4C / Reading' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className="px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: mode === m.id ? 'var(--accent-soft)' : 'var(--bg-card)',
                borderColor: mode === m.id ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: mode === m.id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {t(m.zh, m.en)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('輸入西夏倉頡碼（如 aa、atlo）、四角（1010）、序號（0001）、擬音或釋義…', 'Type Cangjie (aa, atlo), Four-Corner (1010), LFW ID, reading, or gloss…')}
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
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)', fontFamily: "'TangutN4694', serif" }}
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

      {/* 26-Key Interactive Tangut Cangjie Radical Keyboard with Live Dead-Key Dimming */}
      {mode !== 'chars' && (
        <div className="rounded-xl p-3 border space-y-1.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>{t('河崎啓剛西夏倉頡 26 鍵互動字根盤（點擊鍵位拼碼，無後續組合之死鍵自動暗化）', '26-Key Tangut Cangjie Radical Keyboard (dead keys dim automatically)')}</span>
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-[11px] cursor-pointer bg-transparent border-0" style={{ color: 'var(--accent)' }}>
                {t('清空編碼', 'Clear')}
              </button>
            )}
          </div>
          <div className="space-y-1">
            {QWERTY_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex flex-wrap justify-center gap-1">
                {row.map((k) => {
                  const roots = bundle.cangjie.roots[k] || [];
                  const enabled = !isPureAsciiLetters || liveNextKeys.has(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={!enabled}
                      onClick={() => setQuery((prev) => (isPureAsciiLetters ? prev + k : k))}
                      className="px-2 py-1 rounded-lg border text-center min-w-[50px] cursor-pointer transition disabled:opacity-25 disabled:cursor-not-allowed"
                      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                      title={`${k.toUpperCase()}: ${roots.join(' ')}`}
                    >
                      <div className="font-mono text-[10px] font-semibold uppercase" style={{ color: 'var(--accent)' }}>{k}</div>
                      <div className="text-xs script-safe leading-tight truncate" style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}>
                        {roots.slice(0, 2).join('')}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {candidates.map((item) => (
          <button
            key={`${item.glyph}-${item.code}`}
            type="button"
            onClick={() => {
              setBuffer((prev) => prev + item.glyph);
              if (isPureAsciiLetters) setQuery('');
            }}
            className="rounded-xl p-2.5 text-left border transition hover:opacity-90 cursor-pointer space-y-1"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-2xl leading-none script-safe" style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}>
                {item.glyph}
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {item.code}
              </span>
            </div>
            <div className="font-mono text-[11px] truncate" style={{ color: 'var(--accent)' }}>
              {item.reading}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
              {item.gloss}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
