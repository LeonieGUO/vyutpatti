import { useEffect, useMemo, useReducer, type KeyboardEvent } from 'react';
import { Check, Copy, Keyboard, Loader2, Search } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  cjWithinOneEdit,
  getCachedImeBundle,
  loadImeBundle,
  StaticImeKeyboard,
  type ImeBundle,
} from './StaticImeKeyboard';

interface ImeCandidate {
  glyph: string;
  code: string;
  reading: string;
  gloss: string;
  near?: boolean;
}

type ImeMode = 'auto' | 'cangjie' | 'four' | 'gloss';

const PAGE_SIZE = 15;

interface State {
  bundle: ImeBundle | null;
  mode: ImeMode;
  query: string;
  buffer: string;
  page: number;
  copied: boolean;
}

type Action =
  | { type: 'LOADED'; bundle: ImeBundle }
  | { type: 'SET_MODE'; mode: ImeMode }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'SET_BUFFER'; buffer: string }
  | { type: 'COMMIT'; glyph: string; clearQuery: boolean }
  | { type: 'SET_PAGE'; page: number }
  | { type: 'SET_COPIED'; copied: boolean };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'LOADED': return { ...state, bundle: action.bundle };
    case 'SET_MODE': return { ...state, mode: action.mode, page: 0 };
    case 'SET_QUERY': return { ...state, query: action.query, page: 0 };
    case 'SET_BUFFER': return { ...state, buffer: action.buffer };
    case 'COMMIT': return { ...state, buffer: state.buffer + action.glyph, query: action.clearQuery ? '' : state.query, page: 0 };
    case 'SET_PAGE': return { ...state, page: action.page };
    case 'SET_COPIED': return { ...state, copied: action.copied };
  }
}

export interface StaticImePanelProps {
  initialQuery?: string;
  onSelectChar: (ch: string) => void;
  onSendToConverter?: (text: string) => void;
}

export function StaticImePanel({ initialQuery = '', onSelectChar, onSendToConverter }: StaticImePanelProps) {
  const { t } = useI18n();
  const [state, dispatch] = useReducer(reducer, {
    bundle: getCachedImeBundle(),
    mode: initialQuery ? 'cangjie' : 'auto',
    query: initialQuery,
    buffer: '',
    page: 0,
    copied: false,
  });

  useEffect(() => {
    if (initialQuery) {
      dispatch({ type: 'SET_MODE', mode: 'cangjie' });
      dispatch({ type: 'SET_QUERY', query: initialQuery });
    }
  }, [initialQuery]);

  useEffect(() => {
    if (getCachedImeBundle()) return;
    let alive = true;
    void loadImeBundle()
      .then((b) => {
        if (alive) dispatch({ type: 'LOADED', bundle: b });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const qLower = state.query.trim().toLowerCase();
  const isPureAsciiLetters = /^[a-z]+$/.test(qLower);

  const liveNextKeys = useMemo(() => {
    const allowed = new Set<string>();
    if (!state.bundle) return allowed;
    const prefix = isPureAsciiLetters ? qLower : '';
    for (const [code] of state.bundle.cangjie.pairs) {
      if (!prefix) {
        if (code[0]) allowed.add(code[0]);
      } else if (code.startsWith(prefix) && code.length > prefix.length) {
        allowed.add(code[prefix.length]);
      }
    }
    return allowed;
  }, [state.bundle, qLower, isPureAsciiLetters]);

  const { candidates, isNear } = useMemo<{ candidates: ImeCandidate[]; isNear: boolean }>(() => {
    if (!state.bundle) return { candidates: [], isNear: false };
    const { chars, charMap, cangjie } = state.bundle;
    if (!qLower) {
      return {
        isNear: false,
        candidates: chars.slice(0, 45).map((r) => ({
          glyph: r[0],
          code: `L${r[1]}`,
          reading: r[3] || r[4] || '—',
          gloss: r[8] || r[7] || '',
        })),
      };
    }

    const out: ImeCandidate[] = [];
    const seen = new Set<string>();
    const addGlyph = (glyph: string, code: string, near = false) => {
      if (seen.has(glyph)) return;
      seen.add(glyph);
      const meta = charMap.get(glyph);
      out.push({
        glyph,
        code,
        reading: meta ? meta[3] || meta[4] || '—' : '部件',
        gloss: meta ? meta[8] || meta[7] || '' : 'Tangut Component',
        near,
      });
    };

    if (state.mode === 'cangjie' || (state.mode === 'auto' && isPureAsciiLetters)) {
      for (const [code, glyph] of cangjie.pairs) {
        if (code === qLower) addGlyph(glyph, code.toUpperCase());
        if (out.length >= 60) return { candidates: out, isNear: false };
      }
      for (const [code, glyph] of cangjie.pairs) {
        if (code.startsWith(qLower) && code !== qLower) addGlyph(glyph, code.toUpperCase());
        if (out.length >= 60) return { candidates: out, isNear: false };
      }
      if (out.length === 0 && qLower.length >= 2) {
        for (const [code, glyph] of cangjie.pairs) {
          if (Math.abs(code.length - qLower.length) <= 1 && cjWithinOneEdit(code, qLower)) {
            addGlyph(glyph, code.toUpperCase(), true);
            if (out.length >= 45) break;
          }
        }
        if (out.length > 0) return { candidates: out, isNear: true };
      }
      if (state.mode === 'cangjie') return { candidates: out, isNear: false };
    }

    for (const r of chars) {
      const hitFour = r[0] === qLower || r[1].includes(qLower) || r[2].startsWith(qLower);
      const hitGloss =
        r[0] === qLower ||
        r[3].toLowerCase().includes(qLower) ||
        r[4].toLowerCase().includes(qLower) ||
        r[7].toLowerCase().includes(qLower) ||
        r[8].includes(qLower);
      if ((state.mode === 'four' && hitFour) || (state.mode === 'gloss' && hitGloss) || (state.mode === 'auto' && (hitFour || hitGloss))) {
        addGlyph(r[0], state.mode === 'four' ? r[2] || `L${r[1]}` : `L${r[1]}`);
        if (out.length >= 60) break;
      }
    }
    return { candidates: out, isNear: false };
  }, [state.bundle, qLower, state.mode, isPureAsciiLetters]);

  const totalPages = Math.max(1, Math.ceil(candidates.length / PAGE_SIZE));
  const safePage = Math.min(state.page, totalPages - 1);
  const pageItems = candidates.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const isFourShortcuts = state.mode === 'four' || (state.mode === 'auto' && /^\d{1,6}$/.test(qLower));

  const handleQueryKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!pageItems.length) return;
    if (e.key === '[' && safePage > 0) {
      e.preventDefault();
      dispatch({ type: 'SET_PAGE', page: safePage - 1 });
    } else if (e.key === ']' && safePage + 1 < totalPages) {
      e.preventDefault();
      dispatch({ type: 'SET_PAGE', page: safePage + 1 });
    } else if ((e.key === ' ' || e.key === 'Enter') && qLower) {
      e.preventDefault();
      dispatch({ type: 'COMMIT', glyph: pageItems[0].glyph, clearQuery: isPureAsciiLetters || isFourShortcuts });
    } else if (isPureAsciiLetters && /^[1-5]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (pageItems[idx]) {
        e.preventDefault();
        dispatch({ type: 'COMMIT', glyph: pageItems[idx].glyph, clearQuery: true });
      }
    } else if (isFourShortcuts) {
      const idx = ['a', 'b', 'c', 'd', 'e'].indexOf(e.key.toLowerCase());
      if (idx >= 0 && pageItems[idx]) {
        e.preventDefault();
        dispatch({ type: 'COMMIT', glyph: pageItems[idx].glyph, clearQuery: true });
      }
    }
  };

  const handleCopy = async () => {
    if (!state.buffer) return;
    await navigator.clipboard.writeText(state.buffer);
    dispatch({ type: 'SET_COPIED', copied: true });
    setTimeout(() => dispatch({ type: 'SET_COPIED', copied: false }), 1500);
  };

  if (!state.bundle) {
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
            {t('西夏文線上輸入法（西夏倉頡 ＋ 容錯 ＋ 四角 ＋ 擬音）', 'Online Tangut IME (Cangjie + 1-Edit Fuzzy + Four-Corner)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              `河崎啓剛西夏倉頡 ${state.bundle.cangjie.count.toLocaleString()} 碼（支援 1–5 / 空白鍵選字、[ / ] 翻頁與 1 鍵位拼碼容錯）`,
              `KAWASAKI Tangut Cangjie (${state.bundle.cangjie.count.toLocaleString()} codes; 1–5 / Space commit, [ / ] page, 1-edit fuzzy)`,
            )}
          </p>
        </div>
        <div className="flex items-center gap-1 text-[11px]">
          {([
            { id: 'auto', zh: '自動', en: 'Auto' },
            { id: 'cangjie', zh: '西夏倉頡', en: 'Cangjie' },
            { id: 'four', zh: '四角·序號 (a–e)', en: '4C / LFW (a–e)' },
            { id: 'gloss', zh: '擬音·詞義', en: 'Reading / Gloss' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => dispatch({ type: 'SET_MODE', mode: m.id })}
              className="px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: state.mode === m.id ? 'var(--accent-soft)' : 'var(--bg-card)',
                borderColor: state.mode === m.id ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: state.mode === m.id ? 'var(--accent)' : 'var(--text-secondary)',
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
            value={state.query}
            onChange={(e) => dispatch({ type: 'SET_QUERY', query: e.target.value })}
            onKeyDown={handleQueryKeyDown}
            placeholder={t('輸入西夏倉頡碼（msbu、pa；1–5/Space 上屏，[/] 翻頁）、四角、序號或釋義…', 'Type Cangjie (msbu, pa; 1–5/Space commit, [/] page), 4C, LFW ID, or gloss…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            value={state.buffer}
            onChange={(e) => dispatch({ type: 'SET_BUFFER', buffer: e.target.value })}
            placeholder={t('組詞暫存欄…', 'Composed buffer…')}
            className="rounded-xl px-3 py-2 text-base border focus:outline-none script-safe w-44"
            style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)', fontFamily: "'TangutN4694', serif" }}
          />
          <button type="button" disabled={!state.buffer} onClick={() => void handleCopy()} className="ghost-btn inline-flex items-center gap-1 px-2.5 py-2 text-xs cursor-pointer disabled:opacity-40" style={{ color: 'var(--accent)' }}>
            {state.copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{state.copied ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
          </button>
          <button type="button" disabled={!state.buffer} onClick={() => onSelectChar(state.buffer)} className="ghost-btn px-2.5 py-2 text-xs cursor-pointer disabled:opacity-40" style={{ color: 'var(--status-info-fg)' }}>
            {t('查詞 →', 'Lookup →')}
          </button>
          {onSendToConverter && (
            <button type="button" disabled={!state.buffer} onClick={() => onSendToConverter(state.buffer)} className="ghost-btn px-2.5 py-2 text-xs cursor-pointer disabled:opacity-40" style={{ color: 'var(--text-secondary)' }}>
              {t('轉碼 →', 'Convert →')}
            </button>
          )}
        </div>
      </div>

      {(state.mode === 'auto' || state.mode === 'cangjie') && (
        <StaticImeKeyboard
          roots={state.bundle.cangjie.roots}
          query={state.query}
          isPureAsciiLetters={isPureAsciiLetters}
          liveNextKeys={liveNextKeys}
          onPressKey={(k) => dispatch({ type: 'SET_QUERY', query: isPureAsciiLetters ? state.query + k : k })}
          onClear={() => dispatch({ type: 'SET_QUERY', query: '' })}
        />
      )}

      {isNear && (
        <div className="text-xs px-3 py-1.5 rounded-lg border" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)', color: '#fbbf24' }}>
          {t('未找到精確倉頡碼，已自動啟用 1 鍵位編輯距離近似容錯候選：', 'No exact Cangjie code — showing 1-edit fuzzy candidates:')}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
        {pageItems.map((item, idx) => (
          <button
            key={`${item.glyph}-${item.code}`}
            type="button"
            onClick={() => dispatch({ type: 'COMMIT', glyph: item.glyph, clearQuery: isPureAsciiLetters })}
            className="rounded-xl p-2.5 text-left border transition hover:opacity-90 cursor-pointer space-y-1"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-2xl leading-none script-safe" style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}>
                {idx < 5 && isPureAsciiLetters && <span className="text-[10px] font-mono mr-1" style={{ color: 'var(--text-muted)' }}>{idx + 1}.</span>}
                {idx < 5 && isFourShortcuts && <span className="text-[10px] font-mono mr-1 uppercase" style={{ color: 'var(--accent)' }}>{['a', 'b', 'c', 'd', 'e'][idx]}.</span>}
                {item.glyph}
              </span>
              <span className="font-mono text-[10px]" style={{ color: item.near ? '#fbbf24' : 'var(--text-muted)' }}>{item.code}</span>
            </div>
            <div className="font-mono text-[11px] truncate" style={{ color: 'var(--accent)' }}>{item.reading}</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>{item.gloss}</div>
          </button>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs">
          <button type="button" disabled={safePage === 0} onClick={() => dispatch({ type: 'SET_PAGE', page: safePage - 1 })} className="px-2.5 py-1 rounded border cursor-pointer disabled:opacity-40" style={{ borderColor: 'var(--border-hairline)' }}>
            [ {t('上一頁', 'Prev')}
          </button>
          <span className="font-mono" style={{ color: 'var(--text-muted)' }}>{safePage + 1} / {totalPages}</span>
          <button type="button" disabled={safePage + 1 >= totalPages} onClick={() => dispatch({ type: 'SET_PAGE', page: safePage + 1 })} className="px-2.5 py-1 rounded border cursor-pointer disabled:opacity-40" style={{ borderColor: 'var(--border-hairline)' }}>
            {t('下一頁', 'Next')} ]
          </button>
        </div>
      )}
    </div>
  );
}
