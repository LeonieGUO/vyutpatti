import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Grid2x2,
  Loader2,
  ScrollText,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  extractTangutChars,
  formatPageDisplay,
  getWenhaiImageUrl,
  loadWenhaiStore,
  lookupWenhaiByChar,
  lookupWenhaiByLfw,
  lookupWenhaiByRef,
  type WenhaiResolvedSelection,
  type WenhaiStore,
} from '../utils/wenhaiIndex';
import { TangutSpeakButton } from './TangutSpeakButton';

interface TangutWenhaiPanelProps {
  /** Optional initial or external character / LFW / Wenhai ref to jump to */
  externalQuery?: string;
  externalQueryNonce?: number;
  /** Jump back into Vyutpatti's general lexicon for a Tangut character */
  onJumpToLexicon: (tangutChar: string) => void;
}

const WENHAI_QUICK_EXAMPLES = [
  { labelZh: '𗀀 (L0008 · L56.161)', labelEn: '𗀀 (L0008 · L56.161)', type: 'char' as const, value: '𗀀' },
  { labelZh: '𘁨 (第1韻頭 · L05.162)', labelEn: '𘁨 (Rhyme 1 · L05.162)', type: 'char' as const, value: '𘁨' },
  { labelZh: '𗫂 (話題 TOP · L28.212)', labelEn: '𗫂 (TOP · L28.212)', type: 'char' as const, value: '𗫂' },
  { labelZh: '𗦨 (雜類首字 · M02.110)', labelEn: '𗦨 (Mixed · M02.110)', type: 'char' as const, value: '𗦨' },
  { labelZh: '𗭹 (L5528 · 兩處重出)', labelEn: '𗭹 (L5528 · Dual Entry)', type: 'char' as const, value: '𗭹' },
  { labelZh: 'L04.2 (平聲卷首殘葉)', labelEn: 'L04.2 (Level Opening)', type: 'ref' as const, value: 'L04.2' },
];

export function TangutWenhaiPanel({
  externalQuery,
  externalQueryNonce,
  onJumpToLexicon,
}: TangutWenhaiPanelProps) {
  const { t } = useI18n();
  const [store, setStore] = useState<WenhaiStore | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sub-view: 'lookup' (WenhaiLookup.html facsimile viewer) vs 'rhymes' (Wenhai.html 97 rhymes + 11 mixed)
  const [subTab, setSubTab] = useState<'lookup' | 'rhymes'>('lookup');

  // 3 synchronized inputs (mirroring BabelStone WenhaiLookup.html)
  const [unicodeInput, setUnicodeInput] = useState('𗀀');
  const [lfwInput, setLfwInput] = useState('8');
  const [refInput, setRefInput] = useState('L56.161');
  const [multiChars, setMultiChars] = useState<string[]>([]);

  const [selection, setSelection] = useState<WenhaiResolvedSelection | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [imgStatus, setImgStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  // Rhyme browser state
  const [rhymeVolume, setRhymeVolume] = useState<'level' | 'mixed'>('level');
  const [rhymeFilter, setRhymeFilter] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>('Ping_01');

  useEffect(() => {
    let cancelled = false;
    loadWenhaiStore()
      .then((s) => {
        if (cancelled) return;
        setStore(s);
        // Initial load: honor externalQuery if supplied, else L0008 (𗀀 / L56.161)
        const initTarget = (externalQuery || '').trim();
        if (initTarget) {
          applySmartLookup(s, initTarget);
        } else {
          const res = lookupWenhaiByChar(s, '𗀀');
          if (res.ok && res.selection) {
            applySelection(res.selection);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Respond to external jumps (e.g. clicking a 《文海》 badge on a Lexicon card or IME commit)
  useEffect(() => {
    if (!store || !externalQuery || !externalQuery.trim()) return;
    setSubTab('lookup');
    applySmartLookup(store, externalQuery.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQuery, externalQueryNonce, store]);

  function applySelection(sel: WenhaiResolvedSelection) {
    setSelection(sel);
    setLookupError(null);
    setRefInput(sel.ref);
    if (sel.entry) {
      setUnicodeInput(sel.entry.char);
      setLfwInput(String(sel.entry.lfw));
      setActiveSectionId(sel.sectionId || sel.entry.sectionId);
    } else {
      setUnicodeInput('');
      setLfwInput('');
    }
  }

  function applySmartLookup(s: WenhaiStore, raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const tangutChars = extractTangutChars(trimmed);
    setMultiChars(tangutChars.length > 1 ? tangutChars : []);
    if (tangutChars.length > 0 || /^(?:U\+)?1[78][0-9A-Fa-f]{3}$/i.test(trimmed)) {
      const res = lookupWenhaiByChar(s, tangutChars[0] || trimmed);
      if (res.ok && res.selection) applySelection(res.selection);
      else setLookupError(t(res.errorZh || '查無此字', res.errorEn || 'Not found'));
      return;
    }
    if (/^[LlPpMmZz平雜杂]\d{1,2}(?:\.[12]|[AaBb])/.test(trimmed)) {
      const res = lookupWenhaiByRef(s, trimmed);
      if (res.ok && res.selection) applySelection(res.selection);
      else setLookupError(t(res.errorZh || '頁欄號無效', res.errorEn || 'Invalid Wenhai ref'));
      return;
    }
    const res = lookupWenhaiByLfw(s, trimmed);
    if (res.ok && res.selection) applySelection(res.selection);
    else setLookupError(t(res.errorZh || '查無此編號', res.errorEn || 'Invalid LFW number'));
  }

  const handleUnicodeSubmit = (override?: string) => {
    if (!store) return;
    const val = (override ?? unicodeInput).trim();
    const chars = extractTangutChars(val);
    setMultiChars(chars.length > 1 ? chars : []);
    const res = lookupWenhaiByChar(store, chars[0] || val);
    if (res.ok && res.selection) {
      setSubTab('lookup');
      applySelection(res.selection);
    } else {
      setLookupError(t(res.errorZh || '查無此字', res.errorEn || 'Not found'));
    }
  };

  const handleLfwSubmit = (override?: string) => {
    if (!store) return;
    const val = (override ?? lfwInput).trim();
    setMultiChars([]);
    const res = lookupWenhaiByLfw(store, val);
    if (res.ok && res.selection) {
      setSubTab('lookup');
      applySelection(res.selection);
    } else {
      setLookupError(t(res.errorZh || '編號無效', res.errorEn || 'Invalid LFW'));
    }
  };

  const handleRefSubmit = (override?: string) => {
    if (!store) return;
    const val = (override ?? refInput).trim();
    setMultiChars([]);
    const res = lookupWenhaiByRef(store, val);
    if (res.ok && res.selection) {
      setSubTab('lookup');
      applySelection(res.selection);
    } else {
      setLookupError(t(res.errorZh || '頁欄號無效', res.errorEn || 'Invalid Wenhai ref'));
    }
  };

  const currentPageUrl = useMemo(() => {
    if (!selection || !store) return '';
    return getWenhaiImageUrl(selection.page, store.meta.imageBaseUrl);
  }, [selection, store]);

  useEffect(() => {
    if (currentPageUrl) setImgStatus('loading');
  }, [currentPageUrl]);

  const currentPageIdx = useMemo(() => {
    if (!store || !selection) return -1;
    return store.pageIndexMap.get(selection.page) ?? -1;
  }, [store, selection]);

  const stepFolio = (delta: number) => {
    if (!store || currentPageIdx < 0) return;
    const nextIdx = currentPageIdx + delta;
    if (nextIdx < 0 || nextIdx >= store.pages.length) return;
    const nextPage = store.pages[nextIdx];
    const res = lookupWenhaiByRef(store, nextPage);
    if (res.ok && res.selection) {
      applySelection(res.selection);
    }
  };

  const folioItemsByCol = useMemo(() => {
    const map = new Map<number, ReturnType<NonNullable<WenhaiStore['byPage']>['get']>>();
    if (!store || !selection) return map;
    const items = store.byPage.get(selection.page) || [];
    for (let c = 1; c <= 7; c++) {
      const colItems = items.filter((it) => it.col === c);
      if (colItems.length > 0) map.set(c, colItems);
    }
    return map;
  }, [store, selection]);

  const sectionLabel = useMemo(() => {
    if (!store || !selection?.sectionId) return null;
    const r = store.rhymeMap.get(selection.sectionId);
    if (r) {
      return {
        id: r.id,
        vol: 'level' as const,
        zh: `平聲第 ${r.num} 韻〔${r.headword}〕${r.note ? `（${r.note === 'missing end' ? '缺尾' : '缺首'}）` : ''}`,
        en: `Level Rhyme ${r.num} [${r.headword}]${r.note ? ` (${r.note})` : ''}`,
      };
    }
    const m = store.mixedMap.get(selection.sectionId);
    if (m) {
      return {
        id: m.id,
        vol: 'mixed' as const,
        zh: `雜類·${m.toneZh}·聲類 ${m.initial} ${m.nameZh}`,
        en: `Mixed · ${m.toneEn} · Initial ${m.initial} (${m.nameEn})`,
      };
    }
    return null;
  }, [store, selection]);

  const filteredRhymes = useMemo(() => {
    if (!store) return [];
    const q = rhymeFilter.trim().toLowerCase();
    if (!q) return store.rhymes;
    return store.rhymes.filter(
      (r) =>
        String(r.num) === q ||
        r.headword.includes(q) ||
        r.startPage.toLowerCase().includes(q) ||
        `rhyme ${r.num}`.includes(q) ||
        `第${r.num}韻`.includes(q),
    );
  }, [store, rhymeFilter]);

  const activeSectionEntries = useMemo(() => {
    if (!store || !activeSectionId) return [];
    return store.bySection.get(activeSectionId) || [];
  }, [store, activeSectionId]);

  if (loadError) {
    return (
      <div
        className="rounded-xl p-4 text-[12.5px]"
        style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(248, 113, 113, 0.28)', color: '#fca5a5' }}
      >
        {t(`載入《文海》索引失敗：${loadError}`, `Failed to load Wenhai index: ${loadError}`)}
      </div>
    );
  }

  if (!store) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('正在載入《文海》3,070 條檢索索引與 97 平聲韻部…', 'Loading Wenhai 3,070-entry index & 97 rhymes…')}</span>
      </div>
    );
  }

  const pageInfo = selection ? formatPageDisplay(selection.page) : null;
  const pageStem = selection ? selection.page.slice(1) : ''; // e.g. "56.1"

  return (
    <div className="space-y-4">
      {/* Intro & Sub-tab Switcher */}
      <div
        className="rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'rgba(231, 201, 138, 0.045)',
          border: '1px solid rgba(231, 201, 138, 0.18)',
        }}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-lg leading-none"
              style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", color: 'var(--accent)' }}
            >
              𘝞𗗚
            </span>
            <span className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {t('《文海》檢索與平聲韻部總覽（BabelStone 影印對照）', 'Wenhai (Sea of Writing) Facsimile Lookup & Rhyme Browser')}
            </span>
            <span
              className="px-2 py-0.5 rounded font-mono text-[10px]"
              style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
            >
              {store.meta.entryCount.toLocaleString()} {t('字', 'entries')} · {store.meta.folioCount} {t('存葉', 'folios')} · {store.meta.levelRhymeCount} {t('平聲韻', 'rhymes')} + {store.meta.mixedClassCount} {t('雜類', 'mixed')}
            </span>
          </div>
          <p className="text-[11.5px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              '支援三向精準定位：Unicode 西夏字頭、李範文（2008）編號（1–6074）、《文海》卷葉欄號（如 L56.161 / 平56.161 / M10.131 / 雜10.131），同步定位西夏刻本 7 欄原書影印頁。',
              '3-way instant lookup by Unicode Tangut ideograph, Li Fanwen (2008) index (1–6074), or Wenhai folio/column reference (L56.161 / P56.161 / M10.131 / Z10.131) with 7-column woodblock facsimile viewer.',
            )}
          </p>
        </div>

        <div className="apple-segmented inline-flex items-center text-[11.5px] shrink-0">
          <button
            type="button"
            data-active={subTab === 'lookup'}
            onClick={() => setSubTab('lookup')}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1 font-medium cursor-pointer"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>{t('文海查字與原刻影印', 'Facsimile Lookup')}</span>
          </button>
          <button
            type="button"
            data-active={subTab === 'rhymes'}
            onClick={() => setSubTab('rhymes')}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1 font-medium cursor-pointer"
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            <span>{t('平聲 97 韻 ＋ 雜類 11 部', '97 Rhymes + 11 Mixed')}</span>
          </button>
        </div>
      </div>

      {/* 3-Way Synchronized Lookup Controls (Exact BabelStone WenhaiLookup.html workflow) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {/* 1. Unicode Character */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleUnicodeSubmit();
          }}
          className="rounded-xl p-2.5 space-y-1.5"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.24)', border: '1px solid var(--border-hairline)' }}
        >
          <label className="block text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t('① Unicode 西夏字（或 U+17000 碼位）', '1. Unicode Tangut Character / Code Point')}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={unicodeInput}
              onChange={(e) => setUnicodeInput(e.target.value)}
              placeholder="𗀀 / U+17000"
              className="flex-1 min-w-0 bg-transparent rounded-lg px-2.5 py-1.5 text-[18px] outline-none script-safe"
              style={{
                fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
            >
              {t('查詢', 'Go')}
            </button>
          </div>
        </form>

        {/* 2. Li Fanwen 2008 Index */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLfwSubmit();
          }}
          className="rounded-xl p-2.5 space-y-1.5"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.24)', border: '1px solid var(--border-hairline)' }}
        >
          <label className="block text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t('② 李範文（2008）編號（1–6074）', '2. Li Fanwen 2008 Index (1–6074)')}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={lfwInput}
              onChange={(e) => setLfwInput(e.target.value)}
              placeholder="8 / L0008 / 5528"
              className="flex-1 min-w-0 bg-transparent rounded-lg px-2.5 py-1.5 text-[14px] font-mono outline-none"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#7dd3fc' }}
            >
              {t('查詢', 'Go')}
            </button>
          </div>
        </form>

        {/* 3. Wenhai Reference */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRefSubmit();
          }}
          className="rounded-xl p-2.5 space-y-1.5"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.24)', border: '1px solid var(--border-hairline)' }}
        >
          <label className="block text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t('③ 《文海》葉欄號（L/平 或 M/雜）', '3. Wenhai Reference (L/P/平 or M/Z/雜)')}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
              placeholder="L56.161 / M10.131 / L56A"
              className="flex-1 min-w-0 bg-transparent rounded-lg px-2.5 py-1.5 text-[14px] font-mono outline-none"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
            >
              {t('定位', 'Go')}
            </button>
          </div>
        </form>
      </div>

      {/* Multi-character quick picker (when user pastes a Tangut phrase) */}
      {multiChars.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          <span style={{ color: 'var(--text-muted)' }}>{t('輸入串含多字，點擊切換檢索：', 'Pick character from input:')}</span>
          {multiChars.map((ch) => {
            const exists = store.byChar.has(ch);
            return (
              <button
                key={`mc-${ch}`}
                type="button"
                onClick={() => handleUnicodeSubmit(ch)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90"
                style={{
                  backgroundColor: exists ? 'rgba(231, 201, 138, 0.14)' : 'rgba(255, 255, 255, 0.04)',
                  border: `1px solid ${exists ? 'rgba(231, 201, 138, 0.3)' : 'rgba(255, 255, 255, 0.08)'}`,
                  color: exists ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <span className="text-[16px]" style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif" }}>
                  {ch}
                </span>
                <span className="font-mono text-[10px]">
                  {exists ? store.byChar.get(ch)?.ref : t('未收', 'N/A')}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Examples */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span style={{ color: 'var(--text-muted)' }}>{t('快速範例：', 'Quick examples:')}</span>
        {WENHAI_QUICK_EXAMPLES.map((ex) => (
          <button
            key={ex.value}
            type="button"
            onClick={() => (ex.type === 'char' ? handleUnicodeSubmit(ex.value) : handleRefSubmit(ex.value))}
            className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.07)',
              color: 'var(--text-secondary)',
              fontFamily: "'TangutN4694', 'BabelStone Tangut', var(--font-sans)",
            }}
          >
            {t(ex.labelZh, ex.labelEn)}
          </button>
        ))}
      </div>

      {/* Lookup Error Banner */}
      {lookupError && (
        <div
          className="rounded-xl px-3.5 py-2.5 text-[12px]"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            color: '#fcd34d',
          }}
        >
          {lookupError}
        </div>
      )}

      {/* ===================================================================
          SUB-TAB 1: FACSIMILE LOOKUP VIEWER (WenhaiLookup.html parity+)
         =================================================================== */}
      {subTab === 'lookup' && selection && pageInfo && (
        <div className="space-y-4">
          {/* Active Entry / Folio Header Banner */}
          <div
            className="rounded-2xl p-4 space-y-3"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.025)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {selection.entry ? (
                  <>
                    <span
                      className="text-5xl leading-none select-all"
                      style={{
                        fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                        color: 'var(--text-primary)',
                      }}
                      title={`${selection.entry.lfwFormatted} = U+${selection.entry.ucode}`}
                    >
                      {selection.entry.char}
                    </span>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold" style={{ color: 'var(--accent)' }}>
                          {t(
                            `${pageInfo.volZh} · 第 ${pageInfo.folio} 葉${pageInfo.sideZh}`,
                            `${pageInfo.volEn} · Folio ${pageInfo.folio}${pageInfo.letter}`,
                          )}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded font-mono text-[11px] font-semibold"
                          style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                        >
                          {selection.ref}
                        </span>
                        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {t(`第 ${selection.col} 欄 · 第 ${selection.pos} 字`, `Col ${selection.col} · Pos ${selection.pos}`)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                        <span
                          className="px-2 py-0.5 rounded font-mono"
                          style={{ backgroundColor: 'rgba(56, 189, 248, 0.12)', color: '#7dd3fc' }}
                        >
                          {selection.entry.lfwFormatted}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded font-mono"
                          style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                        >
                          U+{selection.entry.ucode}
                        </span>
                        {sectionLabel && (
                          <button
                            type="button"
                            onClick={() => {
                              setRhymeVolume(sectionLabel.vol);
                              setActiveSectionId(sectionLabel.id);
                              setSubTab('rhymes');
                            }}
                            className="px-2 py-0.5 rounded cursor-pointer transition hover:opacity-90"
                            style={{
                              backgroundColor: 'rgba(52, 211, 153, 0.12)',
                              color: '#6ee7b7',
                              fontFamily: "'TangutN4694', 'BabelStone Tangut', var(--font-sans)",
                            }}
                            title={t('點擊瀏覽本韻部／聲類全部收字', 'Open full character list for this rhyme / initial class')}
                          >
                            {t(sectionLabel.zh, sectionLabel.en)} →
                          </button>
                        )}
                        {selection.entry.altRef && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRefSubmit(selection.isAltRef ? selection.entry!.ref : selection.entry!.altRef!)
                            }
                            className="px-2 py-0.5 rounded font-mono cursor-pointer transition hover:opacity-90"
                            style={{ backgroundColor: 'rgba(167, 139, 250, 0.15)', color: '#c4b5fd' }}
                          >
                            {t('亦見', 'See also')} {selection.isAltRef ? selection.entry.ref : selection.entry.altRef}
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold" style={{ color: 'var(--accent)' }}>
                        {t(
                          `${pageInfo.volZh} · 第 ${pageInfo.folio} 葉${pageInfo.sideZh}`,
                          `${pageInfo.volEn} · Folio ${pageInfo.folio}${pageInfo.letter}`,
                        )}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded font-mono text-[11px]"
                        style={{ backgroundColor: 'rgba(231, 201, 138, 0.15)', color: 'var(--accent)' }}
                      >
                        {selection.ref}
                      </span>
                      {selection.col !== null && (
                        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {t(`第 ${selection.col} 欄`, `Column ${selection.col}`)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t('點擊下方本葉收字清單或 7 欄標題，即可定位單字並同步檢索辭書。', 'Click any character below or a column header to inspect an entry.')}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons: Audio + Jump to Lexicon + BabelStone Cross-Links */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {selection.entry && (
                  <>
                    <TangutSpeakButton text={selection.entry.char} compact label={t('朗讀', 'Speak')} />
                    <button
                      type="button"
                      onClick={() => onJumpToLexicon(selection.entry!.char)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition hover:opacity-90"
                      style={{
                        backgroundColor: 'rgba(231, 201, 138, 0.16)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(231, 201, 138, 0.28)',
                      }}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{t('查綜合詞典', 'Open in Lexicon')}</span>
                    </button>
                  </>
                )}
                <a
                  href={`https://www.babelstone.co.uk/Tangut/WenhaiLookup.html?wh=${encodeURIComponent(selection.ref)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] transition hover:opacity-90"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                  title="Open on BabelStone WenhaiLookup.html"
                >
                  <span>BabelStone 文海</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {selection.entry && (
                  <a
                    href={`https://www.babelstone.co.uk/Tangut/TongyinLookup.html?lfw=${selection.entry.lfw}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] transition hover:opacity-90"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.05)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-hairline)',
                    }}
                    title="Open on BabelStone TongyinLookup.html (同音)"
                  >
                    <span>BabelStone 同音</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Folio Navigation + Zoom Toolbar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t text-[11.5px]"
              style={{ borderColor: 'rgba(255, 255, 255, 0.07)' }}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPageIdx <= 0}
                  onClick={() => stepFolio(-1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-primary)' }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{t('上一葉', 'Prev Folio')}</span>
                </button>
                <span className="px-2.5 py-1 rounded-lg font-mono text-[11px]" style={{ backgroundColor: 'rgba(0, 0, 0, 0.25)', color: 'var(--text-secondary)' }}>
                  {pageInfo.code} · {currentPageIdx + 1} / {store.pages.length}
                </span>
                <button
                  type="button"
                  disabled={currentPageIdx < 0 || currentPageIdx >= store.pages.length - 1}
                  onClick={() => stepFolio(1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-primary)' }}
                >
                  <span>{t('下一葉', 'Next Folio')}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.max(70, z - 15))}
                  className="p-1.5 rounded-lg cursor-pointer"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
                  title={t('縮小影印', 'Zoom out')}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPct(100)}
                  className="px-2 py-1 rounded-lg font-mono text-[11px] cursor-pointer"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-secondary)' }}
                >
                  {zoomPct}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.min(180, z + 15))}
                  className="p-1.5 rounded-lg cursor-pointer"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
                  title={t('放大影印', 'Zoom in')}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <a
                  href={currentPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px]"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
                >
                  <span>{t('原圖', 'Image')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* 7-Column RTL Locator Header + Woodblock Facsimile (Exact BabelStone alignment) */}
            <div className="overflow-x-auto pb-1">
              <div
                className="mx-auto transition-all"
                style={{ width: `${zoomPct}%`, maxWidth: zoomPct <= 100 ? '760px' : '1360px', minWidth: '340px' }}
              >
                {/* 7-column RTL bar: 7 | 6 | 5 | 4 | 3 | 2 | 1 */}
                <div
                  className="grid grid-cols-7 rounded-t-xl overflow-hidden border border-b-0"
                  style={{ borderColor: 'rgba(231, 201, 138, 0.25)' }}
                >
                  {[7, 6, 5, 4, 3, 2, 1].map((colNum) => {
                    const isActive = selection.col === colNum;
                    return (
                      <button
                        key={`col-hdr-${colNum}`}
                        type="button"
                        onClick={() => handleRefSubmit(`${selection.page}${colNum}`)}
                        className="py-1.5 text-center font-mono text-[11.5px] font-semibold cursor-pointer transition border-r last:border-r-0"
                        style={{
                          borderColor: 'rgba(255, 255, 255, 0.1)',
                          backgroundColor: isActive ? '#2563eb' : 'rgba(255, 255, 255, 0.92)',
                          color: isActive ? '#ffffff' : '#111827',
                        }}
                        title={t(`點擊標示第 ${colNum} 欄（自右向左）`, `Highlight column ${colNum} (right-to-left)`)}
                      >
                        {pageStem}
                        {colNum}
                      </button>
                    );
                  })}
                </div>

                {/* Facsimile Image Container */}
                <div
                  className="relative rounded-b-xl overflow-hidden border flex items-center justify-center min-h-[260px]"
                  style={{
                    borderColor: 'rgba(231, 201, 138, 0.25)',
                    backgroundColor: '#161412',
                  }}
                >
                  {imgStatus === 'loading' && (
                    <div className="absolute inset-0 flex items-center justify-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
                      <span>{t(`載入西夏刻本影印頁 Wenhai_${pageInfo.code}.jpg…`, `Loading Wenhai_${pageInfo.code}.jpg…`)}</span>
                    </div>
                  )}
                  {imgStatus === 'error' ? (
                    <div className="p-6 text-center space-y-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      <div>
                        {t(
                          `未能直接載入原書影印圖（Wenhai_${pageInfo.code}.jpg），可能因離線或外部圖片連線受限。`,
                          `Could not load woodblock facsimile (Wenhai_${pageInfo.code}.jpg). You may be offline.`,
                        )}
                      </div>
                      <a
                        href={currentPageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        <span>{currentPageUrl}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ) : (
                    <img
                      src={currentPageUrl}
                      alt={`Wenhai ${pageInfo.volEn} Folio ${pageInfo.folio}${pageInfo.letter}`}
                      onLoad={() => setImgStatus('loaded')}
                      onError={() => setImgStatus('error')}
                      className="w-full h-auto block select-none"
                      style={{ opacity: imgStatus === 'loaded' ? 1 : 0.15, transition: 'opacity 180ms ease' }}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Interactive Folio Character Index (grouped right-to-left or col 1..7) */}
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.07)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {t(
                    `本葉（${pageInfo.code}）收錄字表（共 ${store.byPage.get(selection.page)?.length || 0} 字 · 按第 1–7 欄排列）`,
                    `Characters on Folio ${pageInfo.code} (${store.byPage.get(selection.page)?.length || 0} entries, Columns 1–7)`,
                  )}
                </span>
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {t('點擊任一字即切換欄高亮；雙擊或點上方按鈕查綜合詞典', 'Click a glyph to highlight its column')}
                </span>
              </div>

              {folioItemsByCol.size === 0 ? (
                <div className="text-[11.5px] py-2" style={{ color: 'var(--text-muted)' }}>
                  {t('本葉為卷首序目／題簽或未收正文立目字頭。', 'This folio contains prefatory / heading text with no main dictionary headwords.')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7].map((c) => {
                    const colItems = folioItemsByCol.get(c);
                    if (!colItems || colItems.length === 0) return null;
                    const isColActive = selection.col === c;
                    return (
                      <div
                        key={`folio-col-${c}`}
                        className="rounded-xl p-2 space-y-1.5"
                        style={{
                          backgroundColor: isColActive ? 'rgba(37, 99, 235, 0.12)' : 'rgba(0, 0, 0, 0.2)',
                          border: `1px solid ${isColActive ? 'rgba(96, 165, 250, 0.4)' : 'rgba(255, 255, 255, 0.06)'}`,
                        }}
                      >
                        <div className="flex items-center justify-between text-[10.5px] font-mono">
                          <span style={{ color: isColActive ? '#93c5fd' : 'var(--text-muted)' }}>
                            {t(`第 ${c} 欄`, `Col ${c}`)} ({pageStem}
                            {c})
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>{colItems.length}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {colItems.map((it) => {
                            const isSelected = selection.ref === it.ref;
                            return (
                              <button
                                key={`${it.ref}-${it.entry.lfw}`}
                                type="button"
                                onClick={() => handleRefSubmit(it.ref)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer transition hover:opacity-95"
                                style={{
                                  backgroundColor: isSelected
                                    ? 'rgba(231, 201, 138, 0.22)'
                                    : 'rgba(255, 255, 255, 0.045)',
                                  border: `1px solid ${isSelected ? 'rgba(231, 201, 138, 0.5)' : 'rgba(255, 255, 255, 0.07)'}`,
                                  color: 'var(--text-primary)',
                                }}
                                title={`${it.entry.char} · ${it.ref} · ${it.entry.lfwFormatted}`}
                              >
                                <span
                                  className="text-[20px] leading-none"
                                  style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif" }}
                                >
                                  {it.entry.char}
                                </span>
                                <span className="font-mono text-[9.5px]" style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}>
                                  .{it.pos}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          SUB-TAB 2: 97 LEVEL RHYMES + 11 MIXED CLASSES (Wenhai.html parity)
         =================================================================== */}
      {subTab === 'rhymes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="apple-segmented inline-flex items-center text-[11.5px]">
              <button
                type="button"
                data-active={rhymeVolume === 'level'}
                onClick={() => {
                  setRhymeVolume('level');
                  if (!activeSectionId.startsWith('Ping_')) setActiveSectionId('Ping_01');
                }}
                className="apple-segmented-item px-3 py-1 font-medium cursor-pointer"
              >
                {t('《文海·平聲》97 韻（2,582 字）', 'Level Tone · 97 Rhymes (2,582)')}
              </button>
              <button
                type="button"
                data-active={rhymeVolume === 'mixed'}
                onClick={() => {
                  setRhymeVolume('mixed');
                  if (!activeSectionId.startsWith('Za_')) setActiveSectionId('Za_Ping_IV');
                }}
                className="apple-segmented-item px-3 py-1 font-medium cursor-pointer"
              >
                {t('《文海·雜類》11 聲類部（488 字）', 'Mixed Categories · 11 Initial Classes (488)')}
              </button>
            </div>

            {rhymeVolume === 'level' && (
              <div
                className="flex items-center gap-2 rounded-lg px-2.5 py-1 text-[12px]"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.25)', border: '1px solid var(--border-hairline)' }}
              >
                <Search className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={rhymeFilter}
                  onChange={(e) => setRhymeFilter(e.target.value)}
                  placeholder={t('篩選韻號 / 韻頭字 / 葉碼…', 'Filter rhyme # / headword / folio…')}
                  className="bg-transparent outline-none w-44 text-[12px]"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
            )}
          </div>

          {rhymeVolume === 'level' ? (
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
              {filteredRhymes.map((r) => {
                const isActive = activeSectionId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setActiveSectionId(r.id)}
                    className="rounded-lg px-2 py-1.5 text-left cursor-pointer transition hover:opacity-95"
                    style={{
                      backgroundColor: isActive ? 'rgba(231, 201, 138, 0.18)' : 'rgba(255, 255, 255, 0.032)',
                      border: `1px solid ${isActive ? 'rgba(231, 201, 138, 0.5)' : 'rgba(255, 255, 255, 0.06)'}`,
                    }}
                    title={`平聲第 ${r.num} 韻 · ${r.headword} · 起自 ${r.startRef} · ${r.count} 字`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px]" style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}>
                        #{r.num}
                      </span>
                      <span className="font-mono text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                        {r.count}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-1 mt-0.5">
                      <span
                        className="text-[22px] leading-none"
                        style={{
                          fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                          color: 'var(--text-primary)',
                        }}
                      >
                        {r.headword}
                      </span>
                      {r.note && (
                        <span className="text-[9px]" style={{ color: '#fcd34d' }}>
                          {r.note === 'missing end' ? t('缺尾', 'end?') : t('缺首', 'start?')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {store.mixed.map((m) => {
                const isActive = activeSectionId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveSectionId(m.id)}
                    className="rounded-xl p-3 text-left cursor-pointer transition hover:opacity-95 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: isActive ? 'rgba(231, 201, 138, 0.16)' : 'rgba(255, 255, 255, 0.032)',
                      border: `1px solid ${isActive ? 'rgba(231, 201, 138, 0.48)' : 'rgba(255, 255, 255, 0.07)'}`,
                    }}
                  >
                    <div>
                      <div className="text-[12.5px] font-semibold" style={{ color: isActive ? 'var(--accent)' : 'var(--text-primary)' }}>
                        {t(`${m.toneZh} · 聲類 ${m.initial}（${m.nameZh}）`, `${m.toneEn} · Initial ${m.initial} (${m.nameEn})`)}
                      </div>
                      <div className="font-mono text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {t('起自', 'Starts')} {m.startRef}
                      </div>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded font-mono text-[11px]"
                      style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                    >
                      {m.count} {t('字', '')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Rhyme / Mixed Class Character Grid */}
          <div
            className="rounded-2xl p-4 space-y-3"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.22)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-semibold" style={{ color: 'var(--accent)' }}>
                {(() => {
                  const r = store.rhymeMap.get(activeSectionId);
                  if (r) {
                    return (
                      <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', var(--font-sans)" }}>
                        {t(
                          `《文海·平聲》第 ${r.num} 韻〔${r.headword}〕· 起自 ${r.startRef} · 收 ${activeSectionEntries.length} 字`,
                          `Level Tone Rhyme ${r.num} [${r.headword}] · Starts ${r.startRef} · ${activeSectionEntries.length} characters`,
                        )}
                      </span>
                    );
                  }
                  const m = store.mixedMap.get(activeSectionId);
                  if (m) {
                    return t(
                      `《文海·雜類》${m.toneZh}·聲類 ${m.initial}（${m.nameZh}）· 起自 ${m.startRef} · 收 ${activeSectionEntries.length} 字`,
                      `Mixed Category · ${m.toneEn} · Initial ${m.initial} (${m.nameEn}) · Starts ${m.startRef} · ${activeSectionEntries.length} characters`,
                    );
                  }
                  return activeSectionId;
                })()}
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {t('點擊任一西夏字直接跳轉《文海》西夏刻本影印頁', 'Click any Tangut character to open its woodblock facsimile')}
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 gap-1.5">
              {activeSectionEntries.map((e) => (
                <button
                  key={`sec-${e.ref}-${e.lfw}`}
                  type="button"
                  onClick={() => {
                    setSubTab('lookup');
                    applySelection({
                      page: e.page,
                      col: e.col,
                      pos: e.pos,
                      ref: e.ref,
                      entry: e,
                      sectionId: e.sectionId,
                      isAltRef: false,
                    });
                  }}
                  className="rounded-lg px-2 py-1.5 text-center cursor-pointer transition hover:opacity-95"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.035)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                  title={`${e.char} · ${e.ref} · ${e.lfwFormatted} · U+${e.ucode}`}
                >
                  <div
                    className="text-[24px] leading-tight"
                    style={{
                      fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
                      color: 'var(--text-primary)',
                    }}
                  >
                    {e.char}
                  </div>
                  <div className="font-mono text-[9.5px]" style={{ color: 'var(--accent)' }}>
                    {e.ref}
                  </div>
                  <div className="font-mono text-[9px]" style={{ color: 'var(--text-muted)' }}>
                    {e.lfwFormatted}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Friendly Links & Scholarly Attribution Footer */}
      <div
        className="rounded-xl px-4 py-3 space-y-2.5 text-[11.5px]"
        style={{
          backgroundColor: 'rgba(231, 201, 138, 0.035)',
          border: '1px solid rgba(231, 201, 138, 0.2)',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold" style={{ color: 'var(--accent)' }}>
              {t('友情鏈接 · 魏安老師（Andrew West / BabelStone）', 'Friendly Links · Andrew West (BabelStone)')}
            </span>
            <a
              href={store.meta.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition hover:opacity-90"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.14)',
                border: '1px solid rgba(231, 201, 138, 0.3)',
                color: 'var(--accent)',
              }}
            >
              <span>{t('BabelStone 《文海》主頁（Wenhai.html）', 'BabelStone Wenhai Home (Wenhai.html)')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={store.meta.lookupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition hover:opacity-90"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <span>{t('原版《文海》查字（WenhaiLookup.html）', 'Original WenhaiLookup.html')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
        <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {t(
            '致謝與來源：索引結構與西夏刻本影印對位承蒙魏安老師（Andrew West / BabelStone）整理公開，底本據史金波、白濱、黃振華《文海研究》（中國社會科學出版社，1983）。謹此特別感謝魏安老師——在 2024 年 6 月 22 日曾與老師郵件溝通許多關於西夏語錢幣的相關細節，老師總是慷慨地給予我知識和材料。',
            'Attribution & Thanks: Wenhai index & woodblock facsimile alignment by Andrew West (BabelStone), based on Shi Jinbo, Bai Bin & Huang Zhenhua, Wenhai Yanjiu (Beijing, 1983). Warmest gratitude to Andrew West—on 22 June 2024 we corresponded by email regarding numerous details of Tangut numismatics/coins, and he has always generously shared his knowledge and materials with me.',
          )}
        </div>
      </div>
    </div>
  );
}
