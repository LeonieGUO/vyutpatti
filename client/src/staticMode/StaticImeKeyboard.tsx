import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { readGzJson } from '../utils/mkpoliData';

// [glyph, lfwId, fourCorner, gx, ghc, rhyme, strokes, enGloss, cnGloss]
export type TangutCharTuple = [string, string, string, string, string, string, string, string, string];

export interface CangjieDoc {
  count: number;
  chars: number;
  roots: Record<string, string[]>;
  pairs: Array<[string, string]>;
}

export interface ImeBundle {
  chars: TangutCharTuple[];
  charMap: Map<string, TangutCharTuple>;
  cangjie: CangjieDoc;
}

const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const;

let cachedBundle: ImeBundle | null = null;

export function getCachedImeBundle(): ImeBundle | null {
  return cachedBundle;
}

export async function loadImeBundle(): Promise<ImeBundle> {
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

export function cjWithinOneEdit(a: string, b: string): boolean {
  if (a === b) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < short.length && j < long.length) {
    if (short[i] === long[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (short.length === long.length) {
      i += 1;
      j += 1;
    } else {
      j += 1;
    }
  }
  return edits + (long.length - j) + (short.length - i) <= 1;
}

export function StaticImeKeyboard({
  roots,
  query,
  isPureAsciiLetters,
  liveNextKeys,
  onPressKey,
  onClear,
}: {
  roots: Record<string, string[]>;
  query: string;
  isPureAsciiLetters: boolean;
  liveNextKeys: Set<string>;
  onPressKey: (k: string) => void;
  onClear: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl p-3 border space-y-1.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
        <span>{t('河崎啓剛西夏倉頡 26 鍵互動字根盤（無後續組合之死鍵自動暗化）', '26-Key Tangut Cangjie Radical Keyboard (dead keys dim automatically)')}</span>
        {query && (
          <button type="button" onClick={onClear} className="text-[11px] cursor-pointer bg-transparent border-0" style={{ color: 'var(--accent)' }}>
            {t('清空編碼', 'Clear')}
          </button>
        )}
      </div>
      <div className="space-y-1">
        {QWERTY_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex flex-wrap justify-center gap-1">
            {row.map((k) => {
              const keyRoots = roots[k] || [];
              const enabled = !isPureAsciiLetters || liveNextKeys.has(k);
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!enabled}
                  onClick={() => onPressKey(k)}
                  className="px-2 py-1 rounded-lg border text-center min-w-[50px] cursor-pointer transition disabled:opacity-25 disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                  title={`${k.toUpperCase()}: ${keyRoots.join(' ')}`}
                >
                  <div className="font-mono text-[10px] font-semibold uppercase" style={{ color: 'var(--accent)' }}>{k}</div>
                  <div className="text-xs script-safe leading-tight truncate" style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}>
                    {keyRoots.slice(0, 2).join('')}
                  </div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
