import { useEffect, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Delete,
  Keyboard,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { getTangutCangjieRootsApi, queryTangutImeApi } from '../api';
import { useI18n } from '../i18n';
import type { TangutImeCandidate, TangutImeMode, TangutImeQueryResult } from '../types';

const SELECT_KEYS_ALPHA = ['a', 'b', 'c', 'd', 'e'] as const;
const SELECT_KEYS_NUM = ['1', '2', '3', '4', '5'] as const;
const CANGJIE_QWERTY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] as const;

let cachedDesktopCjRoots: Record<string, string[]> | null = null;

const FOUR_CORNER_CHEATSHEET = [
  { code: '0', name: '頭', desc: '獨立一點與一橫相結合（亠）' },
  { code: '1', name: '橫', desc: '橫、挑、右鉤（一、乚）' },
  { code: '2', name: '垂', desc: '豎、撇、左鉤（丨、丿、亅）' },
  { code: '3', name: '點', desc: '點、捺（丶、㇏）' },
  { code: '4', name: '叉', desc: '兩筆相交（十、乂）' },
  { code: '5', name: '插', desc: '一筆貫穿兩筆或以上（キ、扌）' },
  { code: '6', name: '方', desc: '四邊封閉方框（口）' },
  { code: '7', name: '角', desc: '橫與豎/撇相接之角（┐、厂、乛）' },
  { code: '8', name: '八', desc: '八字形與其變形（八、人、入）' },
  { code: '9', name: '小', desc: '小字形與其變形（小、忄、⺌）' },
];

interface InlineTangutImeBarProps {
  onCommitChar: (char: string) => void;
  placeholder?: string;
  compact?: boolean;
}

/**
 * Reusable compact Online Tangut IME bar (Four-Corner / XHZD Serial / Phonetic / Chinese)
 * usable standalone or embedded inside the Lexicon Lookup search bar.
 */
export function InlineTangutImeBar({
  onCommitChar,
  placeholder,
  compact = false,
}: InlineTangutImeBarProps) {
  const [st, setters] = useFieldState(() => ({
    mode: 'four_corner' as Exclude<TangutImeMode, 'auto'>, codeInput: '', page: 1, res: null as TangutImeQueryResult | null, cjRoots: cachedDesktopCjRoots as Record<string, string[]> | null, showVirtualKeyboard: !compact,
  }));
  const { mode, codeInput, page, res, cjRoots, showVirtualKeyboard } = st;
  const { setMode, setCodeInput, setPage, setRes, setCjRoots, setShowVirtualKeyboard } = setters;
  const inputRef = useRef<HTMLInputElement>(null);

  const isNumericMode = mode === 'four_corner' || mode === 'xhzd_no';
  const selectKeys = isNumericMode ? SELECT_KEYS_ALPHA : SELECT_KEYS_NUM;

  useEffect(() => {
    if (mode !== 'cangjie' || cachedDesktopCjRoots) return;
    let cancelled = false;
    void getTangutCangjieRootsApi()
      .then((data) => {
        cachedDesktopCjRoots = data.roots || {};
        if (!cancelled) setCjRoots(cachedDesktopCjRoots);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, setCjRoots]);

  useEffect(() => {
    const q = codeInput.trim();
    if (!q && mode !== 'cangjie') {
      setRes(null);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void queryTangutImeApi({ mode, q, page, pageSize: 5 }).then((data) => {
        if (!cancelled) setRes(data);
      });
    }, 55);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [mode, codeInput, page, setRes]);

  const commitCandidate = (cand: TangutImeCandidate | undefined) => {
    if (!cand) return;
    onCommitChar(cand.tangut);
    setCodeInput('');
    setPage(1);
    if (mode !== 'cangjie') setRes(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const cands = res?.candidates || [];
    if (e.key === 'Escape' && codeInput) {
      e.preventDefault();
      setCodeInput('');
      setPage(1);
      return;
    }
    if (cands.length === 0) return;

    // Paging shortcuts: - / = or [ / ] or PageUp / PageDown
    if (e.key === '=' || e.key === ']' || e.key === 'PageDown') {
      if (res && page < res.totalPages) {
        e.preventDefault();
        setPage((p) => p + 1);
      }
      return;
    }
    if (e.key === '-' || e.key === '[' || e.key === 'PageUp') {
      if (page > 1) {
        e.preventDefault();
        setPage((p) => Math.max(1, p - 1));
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      commitCandidate(cands[0]);
      return;
    }

    // Selection keys: a-e for numeric codes (Four-Corner / XHZD), 1-5 for Cangjie / Phonetic / CN-EN
    const keyLow = e.key.toLowerCase();
    const idx = (selectKeys as readonly string[]).indexOf(keyLow);
    if (idx !== -1 && cands[idx]) {
      e.preventDefault();
      commitCandidate(cands[idx]);
    }
  };

  const modePlaceholder =
    placeholder ||
    (mode === 'cangjie'
      ? '輸入西夏倉頡碼（如 msbu、pa 輸部件），按 1–5 / 空白鍵選字，[ / ] 翻頁…'
      : mode === 'four_corner'
        ? '輸入四角號碼（1–6位，如 122161），按 a–e 選字，[ / ] 翻頁…'
        : mode === 'xhzd_no'
          ? '輸入李範文《夏漢字典》序號（如 0985），按 a–e 選字…'
          : mode === 'phonetic'
            ? '輸入龔煌城／簡化擬音（如 tshji、tja、ngwu），按 1–5 選字…'
            : '輸入中英文詞義（如 泣、佛、water、sky），按 1–5 選字…');

  return (
    <div
      className={`rounded-xl ${compact ? 'p-3' : 'p-4'} space-y-2.5`}
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.24)',
        border: '1px solid rgba(231, 201, 138, 0.2)',
      }}
    >
      {/* Mode selector + Input + Pager */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="apple-segmented inline-flex items-center text-[11px] shrink-0">
          {(
            [
              { id: 'four_corner' as const, label: '四角號碼' },
              { id: 'xhzd_no' as const, label: '夏漢序號' },
              { id: 'phonetic' as const, label: '擬音' },
              { id: 'chinese' as const, label: '中英詞義' },
              { id: 'cangjie' as const, label: '西夏倉頡' },
            ]
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              data-active={mode === m.id}
              onClick={() => {
                setMode(m.id);
                setCodeInput('');
                setPage(1);
                setRes(null);
                inputRef.current?.focus();
              }}
              className="apple-segmented-item px-2.5 py-1 font-medium cursor-pointer"
            >
              {m.label}
            </button>
          ))}
        </div>

        <div
          className="flex-1 min-w-[200px] flex items-center gap-2 rounded-lg px-3 py-1.5"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Keyboard className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            type="text"
            value={codeInput}
            onChange={(e) => {
              const val = mode === 'cangjie' ? e.target.value.toLowerCase().replace(/[^a-z]/g, '') : e.target.value;
              setCodeInput(val);
              setPage(1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={modePlaceholder}
            className="w-full bg-transparent text-[13px] outline-none font-mono"
            style={{ color: 'var(--text-primary)' }}
          />
          {mode === 'cangjie' && (
            <button
              type="button"
              onClick={() => setShowVirtualKeyboard((v) => !v)}
              className="px-1.5 py-0.5 rounded text-[10px] shrink-0 cursor-pointer transition"
              style={{
                backgroundColor: showVirtualKeyboard ? 'rgba(231, 201, 138, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                color: showVirtualKeyboard ? 'var(--accent)' : 'var(--text-muted)',
              }}
              title="展開／收合西夏倉頡字根虛擬鍵盤"
            >
              {showVirtualKeyboard ? '隱字根盤' : '字根鍵盤'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!res || page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="ghost-btn p-1.5 cursor-pointer disabled:opacity-30"
            title="上一頁（快捷鍵 [ 或 -）"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] min-w-[54px] text-center" style={{ color: 'var(--text-muted)' }}>
            {res && res.totalPages > 0 ? `${res.page}/${res.totalPages}` : '0/0'}
          </span>
          <button
            type="button"
            disabled={!res || page >= res.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="ghost-btn p-1.5 cursor-pointer disabled:opacity-30"
            title="下一頁（快捷鍵 ] 或 =）"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Fuzzy 1-edit hint when exact Cangjie prefix has no match */}
      {mode === 'cangjie' && res?.nearMatch && codeInput.trim() && (
        <div className="text-[11px] px-1" style={{ color: '#fbbf24' }}>
          未見以「{codeInput.trim()}」開頭的精確倉頡碼，以下顯示相差 1 鍵之近似字形候選（參考 mkpoli/tangut-input 容錯演算法）：
        </div>
      )}

      {/* Live Candidate Strip */}
      {res && res.candidates.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
          {res.candidates.map((cand, idx) => (
            <button
              key={`${cand.tangut}-${cand.xhzdNo}-${cand.cangjieCode || ''}-${idx}`}
              type="button"
              onClick={() => commitCandidate(cand)}
              className="text-left rounded-lg px-2.5 py-2 transition cursor-pointer flex items-center gap-2.5 hover:opacity-95"
              style={{
                backgroundColor: idx === 0 ? 'rgba(231, 201, 138, 0.12)' : 'rgba(255, 255, 255, 0.04)',
                border:
                  idx === 0
                    ? '1px solid rgba(231, 201, 138, 0.3)'
                    : '1px solid rgba(255, 255, 255, 0.06)',
              }}
              title={`點擊或按 ${selectKeys[idx]} 鍵上屏「${cand.tangut}」${cand.englishGloss ? ' · EN: ' + cand.englishGloss : ''}`}
            >
              <span
                className="w-5 h-5 rounded text-[11px] font-mono font-bold flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.35)',
                  color: 'var(--accent)',
                }}
              >
                {selectKeys[idx]}
              </span>
              <span
                className="text-2xl leading-none shrink-0 script-safe"
                style={{
                  fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                  color: 'var(--text-primary)',
                }}
              >
                {cand.tangut}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="font-mono text-[10.5px] truncate">
                  {cand.matchedPrefix !== undefined ? (
                    <>
                      <span style={{ color: 'var(--text-secondary)' }}>{cand.matchedPrefix}</span>
                      <span style={{ color: '#f87171' }}>{cand.remainingCode}</span>
                    </>
                  ) : (
                    <span style={{ color: 'var(--accent)' }}>{cand.gongReading || cand.fourCorner}</span>
                  )}
                  {cand.xhzdNo && (
                    <span className="ml-1" style={{ color: 'var(--text-muted)' }}>
                      #{cand.xhzdNo}
                    </span>
                  )}
                </div>
                <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {cand.glossSummary || cand.englishGloss || cand.gongReading || cand.fourCorner}
                </div>
                {cand.englishGloss && cand.glossSummary && (
                  <div className="text-[9.5px] truncate" style={{ color: '#7dd3fc', opacity: 0.85 }}>
                    {cand.englishGloss}
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      ) : codeInput.trim() ? (
        <div className="text-[11.5px] px-1" style={{ color: 'var(--text-muted)' }}>
          找不到符合「{codeInput.trim()}」的西夏文候選字。
        </div>
      ) : (
        <div className="text-[11px] px-1" style={{ color: 'var(--text-muted)' }}>
          快捷鍵：{isNumericMode ? 'a / b / c / d / e 選字上屏' : '1–5 選字上屏'} · Enter / 空白鍵選首字 · [ / ] 翻頁
          {mode === 'cangjie' ? ' · 鍵入 p + 字母可直接輸入 768 個西夏文部件' : ''}
        </div>
      )}

      {/* Interactive Tangut Cangjie QWERTY Radical Keyboard (inspired by Hulenkius/rime_tangutcjkk & mkpoli/tangut-input) */}
      {mode === 'cangjie' && showVirtualKeyboard && cjRoots && (
        <div
          className="rounded-xl p-2.5 space-y-1.5"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>
              西夏倉頡字根鍵盤（河崎啓剛方案 · 亮鍵表示可續拼，灰鍵無續碼；按 <code className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>p</code> 輸部件）
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCodeInput('p');
                  setPage(1);
                  inputRef.current?.focus();
                }}
                className="px-2 py-0.5 rounded font-mono text-[10px] cursor-pointer"
                style={{
                  backgroundColor: codeInput.startsWith('p') ? 'rgba(231, 201, 138, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                  color: 'var(--accent)',
                }}
              >
                p 部件直輸
              </button>
              <button
                type="button"
                disabled={!codeInput}
                onClick={() => {
                  setCodeInput((prev) => prev.slice(0, -1));
                  setPage(1);
                  inputRef.current?.focus();
                }}
                className="px-2 py-0.5 rounded text-[10px] cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
              >
                ⌫ 退格
              </button>
              <button
                type="button"
                disabled={!codeInput}
                onClick={() => {
                  setCodeInput('');
                  setPage(1);
                  inputRef.current?.focus();
                }}
                className="px-2 py-0.5 rounded text-[10px] cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
              >
                清除
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {CANGJIE_QWERTY_ROWS.map((row, rowIdx) => (
              <div
                key={row}
                className="flex flex-wrap justify-center gap-1"
                style={{ paddingLeft: rowIdx === 1 ? '10px' : rowIdx === 2 ? '22px' : '0' }}
              >
                {Array.from(row).map((letter) => {
                  const glyphs = cjRoots[letter] || [];
                  const nextCount = res?.nextKeys ? res.nextKeys[letter] || 0 : null;
                  const isDead = codeInput.length > 0 && res?.nextKeys !== undefined && nextCount === 0;
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => {
                        setCodeInput((prev) => (prev + letter).slice(0, 12));
                        setPage(1);
                        inputRef.current?.focus();
                      }}
                      className="rounded-lg px-1.5 py-1 min-w-[56px] sm:min-w-[68px] flex flex-col items-center transition cursor-pointer"
                      style={{
                        backgroundColor: isDead ? 'rgba(255, 255, 255, 0.015)' : 'rgba(255, 255, 255, 0.055)',
                        border: isDead
                          ? '1px solid rgba(255, 255, 255, 0.04)'
                          : '1px solid rgba(231, 201, 138, 0.2)',
                        opacity: isDead ? 0.34 : 1,
                      }}
                      title={
                        isDead
                          ? `${letter.toUpperCase()}（當前前綴無續碼）`
                          : `${letter.toUpperCase()}：${glyphs.join(' ')}${nextCount !== null ? `（可續 ${nextCount} 碼）` : ''}`
                      }
                    >
                      <div className="w-full flex items-center justify-between text-[10px] font-mono leading-none">
                        <span style={{ color: isDead ? 'var(--text-muted)' : 'var(--accent)', fontWeight: 700 }}>
                          {letter}
                        </span>
                        {nextCount !== null && nextCount > 0 && (
                          <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                            {nextCount}
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[14px] leading-tight mt-0.5 tracking-tighter script-safe"
                        style={{
                          fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                          color: 'var(--text-primary)',
                        }}
                      >
                        {glyphs.slice(0, 3).join('')}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface TangutImeViewProps {
  onSendToLexicon: (tangutText: string) => void;
  onSendToGloss: (tangutText: string) => void;
  onSendToConverter: (tangutText: string) => void;
}

export function TangutImeView({
  onSendToLexicon,
  onSendToGloss,
  onSendToConverter,
}: TangutImeViewProps) {
  const { t } = useI18n();
  const [st, setters] = useFieldState({ composed: '', fontSize: 32, copied: false, showCheatsheet: false });
  const { composed, fontSize, copied, showCheatsheet } = st;
  const { setComposed, setFontSize, setCopied, setShowCheatsheet } = setters;

  const handleCopy = async () => {
    if (!composed.trim()) return;
    await navigator.clipboard.writeText(composed);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleBackspace = () => {
    const chars = Array.from(composed);
    chars.pop();
    setComposed(chars.join(''));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              {t(
                '西夏文在線輸入法（Unicode · 四角號碼／夏漢序號／擬音／中英詞義／西夏倉頡）',
                'Online Unicode Tangut IME (Four-Corner / XHZD ID / GHC / CN-EN / Tangut Cangjie)',
              )}
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              {t('7,058 字與部件 · 11,792 倉頡碼 · 0 Token', '7,058 glyphs & parts · 11,792 Cangjie · 0-token')}
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              '整合河崎啓剛西夏倉頡碼表（Hulenkius/rime_tangutcjkk & mkpoli/tangut-input，含 26 鍵動態字根盤、容錯續碼與 768 部件直輸）、tangut_xhzd 六碼四角與李範文序號、龔煌城擬音與中英文詞義反查。',
              'Integrates KAWASAKI Keigo Tangut Cangjie (Hulenkius/rime_tangutcjkk & mkpoli/tangut-input with live dead-key keyboard, 1-edit fuzzy fallback & 768 components), 6-digit Four-Corner, LFW IDs, GHC readings, and CN/EN gloss search.',
            )}
          </p>
        </div>
      </div>

      {/* Main Interactive IME Bar */}
      <InlineTangutImeBar onCommitChar={(ch) => setComposed((prev) => prev + ch)} />

      {/* Composition Editor + Live Tangut N4694 Render Preview */}
      <div
        className="rounded-2xl p-4 space-y-3"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.025)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              組字編輯區（Tangut N4694）
            </span>
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {Array.from(composed).length} 字
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] mr-1" style={{ color: 'var(--text-muted)' }}>
              <span>字號</span>
              <input
                type="range"
                min={20}
                max={56}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-20 accent-[#e7c98a]"
              />
              <span className="font-mono w-7">{fontSize}</span>
            </label>
            <button
              type="button"
              onClick={handleBackspace}
              disabled={!composed}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer disabled:opacity-35"
            >
              <Delete className="w-3.5 h-3.5" />
              <span>退格</span>
            </button>
            <button
              type="button"
              onClick={() => setComposed('')}
              disabled={!composed}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer disabled:opacity-35"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清空</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!composed}
              className="soft-cta inline-flex items-center gap-1 px-3 py-1 text-[11.5px] font-medium cursor-pointer disabled:opacity-35"
            >
              {copied ? <Check className="w-3.5 h-3.5" style={{ color: 'var(--emerald)' }} /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '已複製西夏文' : '複製西夏文'}</span>
            </button>
          </div>
        </div>

        <textarea
          value={composed}
          onChange={(e) => setComposed(e.target.value)}
          rows={4}
          placeholder="使用上方西夏倉頡／四角號碼／夏漢序號／擬音／中英詞義輸入西夏文，或直接於此編輯、貼上…"
          className="w-full rounded-xl p-4 bg-black/25 outline-none resize-y leading-relaxed script-safe"
          style={{
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
            fontSize: `${fontSize}px`,
          }}
        />

        {/* 1-Click Philological Handoff Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            輸入完成後可直接送往各語文學模組：
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!composed.trim()}
              onClick={() => onSendToLexicon(composed.trim())}
              className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] cursor-pointer disabled:opacity-35"
              style={{ color: '#7dd3fc' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>送往辭書查詢</span>
            </button>
            <button
              type="button"
              disabled={!composed.trim()}
              onClick={() => onSendToGloss(composed.trim())}
              className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] cursor-pointer disabled:opacity-35"
              style={{ color: 'var(--accent)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>送往萊比錫標註</span>
            </button>
            <button
              type="button"
              disabled={!composed.trim()}
              onClick={() => onSendToConverter(composed.trim())}
              className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] cursor-pointer disabled:opacity-35"
              style={{ color: '#a5b4fc' }}
            >
              <Type className="w-3.5 h-3.5" />
              <span>送往字體轉換器</span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Four-Corner Reference Cheatsheet */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <button
          type="button"
          onClick={() => setShowCheatsheet((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-[12px] font-medium cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>四角號碼取碼口訣速查表（橫一垂二三點捺，叉四插五方框六，七角八八九是小，點下有橫變零頭）</span>
          {showCheatsheet ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showCheatsheet && (
          <div
            className="px-4 pb-4 pt-2 border-t grid grid-cols-2 sm:grid-cols-5 gap-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {FOUR_CORNER_CHEATSHEET.map((item) => (
              <div
                key={item.code}
                className="rounded-lg p-2.5 space-y-1"
                style={{
                  backgroundColor: 'rgba(0, 0, 0, 0.22)',
                  border: '1px solid rgba(255, 255, 255, 0.05)',
                }}
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-base font-bold" style={{ color: 'var(--accent)' }}>
                    {item.code}
                  </span>
                  <span className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {item.name}
                  </span>
                </div>
                <div className="text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {item.desc}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
