import { Fragment, useEffect, useMemo } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import { ChevronLeft, ChevronRight, ExternalLink, Grid3X3, Loader2, Search, Table2 } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  loadRhymesBundle,
  loadTangutCharMeta,
  TONGYIN_CLASSES,
  type RhymesDoc,
  type TangutCharMeta,
} from '../utils/mkpoliData';

interface TangutRhymeChartPanelProps {
  onSelectChar: (ch: string) => void;
}

const TONES = [1, 2, 4, 0] as const;
const GROUPS = TONGYIN_CLASSES.map((c) => c.roman);
const PER_PAGE = 20;

const toneOff = (r: string) => r.replace(/[¹²³⁴⁵⁰?\d]+$/g, '');
const initialOf = (r: string) => /^[^aeiouəɨɐɛɔɑ]+/i.exec(toneOff(r))?.[0] ?? '';

export function TangutRhymeChartPanel({ onSelectChar }: TangutRhymeChartPanelProps) {
  const { t, lang } = useI18n();
  const [st, setters] = useFieldState(() => ({
    bundle: null as {
      rhymes: RhymesDoc; gong: Record<string, string>;
      chinese: Record<string, [string, string?][]>;
      tibetan: Record<string, Record<string, [string, string][]>>;
    } | null,
    charMeta: new Map<string, TangutCharMeta>(), loading: true, error: null as string | null,
    mode: 'rhyme' as 'rhyme' | 'spelling', adjacentTones: true, toneFilter: 'all' as 'all' | '1' | '2' | '4',
    rhymeFilter: '', readingKey: 'gx' as 'gx' | 'ghc', showTibetan: true,
    openedChineseKey: null as string | null, spellingPage: 0, spellingSearch: '',
  }));
  const { bundle, charMeta, loading, error, mode, adjacentTones, toneFilter, rhymeFilter, readingKey, showTibetan, openedChineseKey, spellingPage, spellingSearch } = st;
  const { setBundle, setCharMeta, setLoading, setError, setMode, setAdjacentTones, setToneFilter, setRhymeFilter, setReadingKey, setShowTibetan, setOpenedChineseKey, setSpellingPage, setSpellingSearch } = setters;

  useEffect(() => {
    let alive = true;
    Promise.all([loadRhymesBundle(), loadTangutCharMeta()])
      .then(([b, cm]) => {
        if (!alive) return;
        setBundle(b);
        setCharMeta(cm);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Failed to load rhyme chart');
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [setBundle, setCharMeta, setError, setLoading]);

  const toneLabel = (tone: number) => {
    if (tone === 1) return t('平聲', 'Level');
    if (tone === 2) return t('上聲', 'Rising');
    if (tone === 4) return t('入聲', 'Entering');
    return t('未詳', 'Unknown');
  };

  // Derive top onsets per Tongyin class from charMeta
  const onsetsByClass = useMemo(() => {
    const out = new Map<string, string[]>();
    if (!bundle) return out;
    const counts = new Map<string, Map<string, number>>();
    for (const [ch, tuple] of Object.entries(bundle.rhymes.chars)) {
      const roman = tuple[2];
      if (!roman) continue;
      const m = charMeta.get(ch);
      const rd = readingKey === 'gx' ? m?.gx : m?.ghc;
      if (!rd) continue;
      const head = initialOf(rd.trim());
      if (!head) continue;
      const row = counts.get(roman) ?? new Map<string, number>();
      counts.set(roman, row);
      row.set(head, (row.get(head) ?? 0) + 1);
    }
    for (const [roman, row] of counts) {
      out.set(
        roman,
        [...row.entries()]
          .toSorted((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([h]) => h),
      );
    }
    return out;
  }, [bundle, charMeta, readingKey]);

  // Build Rhyme × Tone × 9 Initial Classes table + finals
  const { rows, finalsByKey } = useMemo(() => {
    const byRhyme = new Map<string, Map<string, string[]>>();
    const finalCounts = new Map<string, Map<string, number>>();
    if (!bundle) {
      return {
        rows: [] as { key: string; rhyme: number; tone: number; columns: Map<string, string[]>; count: number }[],
        finalsByKey: new Map<string, string[]>(),
      };
    }

    for (const [ch, tuple] of Object.entries(bundle.rhymes.chars)) {
      const [rhyme, tone, group] = tuple;
      if (typeof rhyme !== 'number') continue;
      const key = `${rhyme}·${tone ?? 0}`;
      const row = byRhyme.get(key) ?? new Map<string, string[]>();
      byRhyme.set(key, row);
      const col = row.get(group ?? '') ?? [];
      col.push(ch);
      row.set(group ?? '', col);

      const m = charMeta.get(ch);
      const rd = (readingKey === 'gx' ? m?.gx : m?.ghc)?.trim() ?? '';
      const head = initialOf(rd);
      const final = rd && head ? toneOff(rd).slice(head.length) : '';
      if (final) {
        const fc = finalCounts.get(key) ?? new Map<string, number>();
        finalCounts.set(key, fc);
        fc.set(final, (fc.get(final) ?? 0) + 1);
      }
    }

    for (const row of byRhyme.values()) {
      for (const col of row.values()) {
        col.sort((a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0));
      }
    }

    const finalsMap = new Map<string, string[]>();
    for (const [k, fc] of finalCounts) {
      finalsMap.set(
        k,
        [...fc.entries()]
          .toSorted((a, b) => b[1] - a[1])
          .slice(0, 2)
          .map(([f]) => f),
      );
    }

    const list = [...byRhyme.entries()].map(([key, columns]) => {
      const [rhyme, tone] = key.split('·').map(Number);
      const count = [...columns.values()].reduce((s, col) => s + col.length, 0);
      return { key, rhyme, tone, columns, count };
    });

    list.sort(
      adjacentTones
        ? (a, b) => a.rhyme - b.rhyme || TONES.indexOf(a.tone as 1 | 2 | 4 | 0) - TONES.indexOf(b.tone as 1 | 2 | 4 | 0)
        : (a, b) => TONES.indexOf(a.tone as 1 | 2 | 4 | 0) - TONES.indexOf(b.tone as 1 | 2 | 4 | 0) || a.rhyme - b.rhyme,
    );

    return { rows: list, finalsByKey: finalsMap };
  }, [bundle, charMeta, readingKey, adjacentTones]);

  const filteredRows = useMemo(() => {
    const q = rhymeFilter.trim();
    const tangutChars = [...q].filter((c) => (c.codePointAt(0) ?? 0) >= 0x17000);
    return rows.filter((row) => {
      if (toneFilter !== 'all' && String(row.tone) !== toneFilter) return false;
      if (!q) return true;
      if (tangutChars.length) {
        const target = tangutChars[0];
        for (const col of row.columns.values()) if (col.includes(target)) return true;
        return false;
      }
      if (/^\d+$/.test(q)) return String(row.rhyme) === q || String(row.rhyme).startsWith(q);
      const fins = finalsByKey.get(row.key) ?? [];
      const gongF = bundle?.gong[String(row.rhyme)] ?? '';
      return fins.some((f) => f.toLowerCase().includes(q.toLowerCase())) || gongF.toLowerCase().includes(q.toLowerCase());
    });
  }, [rows, toneFilter, rhymeFilter, finalsByKey, bundle]);

  // Build Fanqie Upper × Lower Spelling Grid
  const { spellingGrid, allUppers, allLowers } = useMemo(() => {
    const grid = new Map<string, Map<string, string[]>>();
    const upperUses = new Map<string, number>();
    const lowerUses = new Map<string, number>();
    if (!bundle) return { spellingGrid: grid, allUppers: [] as string[], allLowers: [] as string[] };

    for (const [ch, tuple] of Object.entries(bundle.rhymes.chars)) {
      const upper = tuple[3] || tuple[5];
      const lower = tuple[4] || tuple[6];
      if (!upper || !lower || upper === '?' || lower === '?') continue;
      const row = grid.get(lower) ?? new Map<string, string[]>();
      grid.set(lower, row);
      const cell = row.get(upper) ?? [];
      cell.push(ch);
      row.set(upper, cell);
      upperUses.set(upper, (upperUses.get(upper) ?? 0) + 1);
      lowerUses.set(lower, (lowerUses.get(lower) ?? 0) + 1);
    }

    const uppers = [...upperUses.entries()]
      .toSorted((a, b) => b[1] - a[1] || (a[0].codePointAt(0) ?? 0) - (b[0].codePointAt(0) ?? 0))
      .map(([c]) => c);
    const lowers = [...lowerUses.entries()]
      .toSorted((a, b) => b[1] - a[1] || (a[0].codePointAt(0) ?? 0) - (b[0].codePointAt(0) ?? 0))
      .map(([c]) => c);

    return { spellingGrid: grid, allUppers: uppers, allLowers: lowers };
  }, [bundle]);

  const spellingView = useMemo(() => {
    const q = [...spellingSearch.trim()].filter((c) => (c.codePointAt(0) ?? 0) >= 0x17000);
    if (q.length) {
      const target = q[0];
      const matchUppers = allUppers.filter((u) => u === target);
      const matchLowers = allLowers.filter((l) => l === target);
      const cellUppers = new Set<string>();
      const cellLowers = new Set<string>();
      for (const [l, row] of spellingGrid) {
        for (const [u, chars] of row) {
          if (chars.includes(target) || u === target || l === target) {
            cellUppers.add(u);
            cellLowers.add(l);
          }
        }
      }
      const uList = matchUppers.length ? matchUppers : [...cellUppers].slice(0, PER_PAGE);
      const lList = matchLowers.length ? matchLowers : [...cellLowers];
      return { pageCount: 1, pageUppers: uList, visibleLowers: lList };
    }
    const pageCount = Math.max(1, Math.ceil(allUppers.length / PER_PAGE));
    const safePage = Math.min(spellingPage, pageCount - 1);
    const pageUppers = allUppers.slice(safePage * PER_PAGE, (safePage + 1) * PER_PAGE);
    const visibleLowers = allLowers.filter((l) => {
      const row = spellingGrid.get(l);
      return row && pageUppers.some((u) => (row.get(u)?.length ?? 0) > 0);
    });
    return { pageCount, pageUppers, visibleLowers };
  }, [allUppers, allLowers, spellingGrid, spellingPage, spellingSearch]);

  const charTitle = (ch: string) => {
    const m = charMeta.get(ch);
    const tuple = bundle?.rhymes.chars[ch];
    const fq = tuple && (tuple[3] || tuple[4]) ? `反切 ${tuple[3] || '?'}${tuple[4] || '?'}` : '';
    const rd = readingKey === 'gx' ? m?.gx || m?.ghc : m?.ghc || m?.gx;
    const gl = m ? m.zh || m.en : '';
    return [ch, rd ? `[${rd}]` : '', fq, gl].filter(Boolean).join(' · ');
  };

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{t('正在載入西夏韻圖與九聲類音韻表…', 'Loading Tangut Rhyme Chart…')}</span>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="py-8 text-center text-[12.5px] text-rose-300">
        {t(`載入西夏韻圖失敗：${error || '未知錯誤'}`, `Failed to load rhyme chart: ${error || 'unknown error'}`)}
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="apple-segmented inline-flex items-center text-[11.5px]">
          <button
            type="button"
            data-active={mode === 'rhyme'}
            onClick={() => setMode('rhyme')}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1 font-medium cursor-pointer"
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>{t('韻類 × 九聲類韻圖', 'Rhyme × 9 Classes')}</span>
          </button>
          <button
            type="button"
            data-active={mode === 'spelling'}
            onClick={() => setMode('spelling')}
            className="apple-segmented-item inline-flex items-center gap-1.5 px-3 py-1 font-medium cursor-pointer"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>{t('反切上字 × 下字矩陣', 'Fanqie Upper × Lower')}</span>
          </button>
        </div>

        {mode === 'rhyme' ? (
          <>
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg min-w-[175px] max-w-[260px]"
              style={{ backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-hairline)' }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="search"
                value={rhymeFilter}
                onChange={(e) => setRhymeFilter(e.target.value)}
                placeholder={t('篩選韻號(11)、西夏字或韻母…', 'Rhyme #, Tangut char, or final…')}
                className="w-full bg-transparent outline-none text-[12px]"
                style={{ color: 'var(--text-primary)', fontFamily: "'TangutN4694', inherit" }}
              />
            </div>

            <select
              value={toneFilter}
              onChange={(e) => setToneFilter(e.target.value as 'all' | '1' | '2' | '4')}
              className="px-2 py-1 rounded-lg text-[11.5px] outline-none cursor-pointer"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <option value="all">{t('全部聲調', 'All Tones')}</option>
              <option value="1">{t('平聲 (1)', 'Level (1)')}</option>
              <option value="2">{t('上聲 (2)', 'Rising (2)')}</option>
              <option value="4">{t('入聲 (4)', 'Entering (4)')}</option>
            </select>

            <button
              type="button"
              onClick={() => setAdjacentTones((v) => !v)}
              className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
              style={{
                backgroundColor: adjacentTones ? 'rgba(231, 201, 138, 0.14)' : 'rgba(255,255,255,0.04)',
                color: adjacentTones ? 'var(--accent)' : 'var(--text-secondary)',
                border: adjacentTones ? '1px solid rgba(231, 201, 138, 0.3)' : '1px solid var(--border-hairline)',
              }}
            >
              {adjacentTones ? t('排序：平上相鄰', 'Order: Paired Tones') : t('排序：依聲調分卷', 'Order: By Tone')}
            </button>

            <label className="inline-flex items-center gap-1.5 text-[11.5px] cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={showTibetan}
                onChange={(e) => setShowTibetan(e.target.checked)}
                className="accent-amber-400"
              />
              <span>{t('藏文對音', 'Tibetan')}</span>
            </label>

            <select
              value={readingKey}
              onChange={(e) => setReadingKey(e.target.value as 'gx' | 'ghc')}
              className="ml-auto px-2 py-1 rounded-lg text-[11.5px] outline-none cursor-pointer"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <option value="gx">GX2024.11 (龔勳)</option>
              <option value="ghc">GHC (龔煌城)</option>
            </select>
          </>
        ) : (
          <>
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg min-w-[180px] max-w-[260px]"
              style={{ backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-hairline)' }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="search"
                value={spellingSearch}
                onChange={(e) => setSpellingSearch(e.target.value)}
                placeholder={t('輸入西夏字定位上／下字…', 'Locate Tangut glyph / speller…')}
                className="w-full bg-transparent outline-none text-[12px]"
                style={{ color: 'var(--text-primary)', fontFamily: "'TangutN4694', inherit" }}
              />
            </div>

            {!spellingSearch.trim() && (
              <div className="ml-auto flex items-center gap-1.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                <button
                  type="button"
                  disabled={spellingPage <= 0}
                  onClick={() => setSpellingPage((p) => Math.max(0, p - 1))}
                  className="p-1 rounded-lg disabled:opacity-35 cursor-pointer"
                  style={{ backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-hairline)' }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono">
                  {t(`上字第 ${spellingPage + 1} / ${spellingView.pageCount} 頁`, `Page ${spellingPage + 1} / ${spellingView.pageCount}`)}
                </span>
                <button
                  type="button"
                  disabled={spellingPage + 1 >= spellingView.pageCount}
                  onClick={() => setSpellingPage((p) => Math.min(spellingView.pageCount - 1, p + 1))}
                  className="p-1 rounded-lg disabled:opacity-35 cursor-pointer"
                  style={{ backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-hairline)' }}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Mode 1: Rhyme × 9 Tongyin Initial Classes */}
      {mode === 'rhyme' ? (
        <div
          className="rounded-xl overflow-auto max-h-[560px]"
          style={{
            border: '1px solid var(--border-hairline)',
            backgroundColor: 'rgba(12, 12, 16, 0.5)',
          }}
        >
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead>
              <tr>
                <th
                  className="sticky top-0 left-0 z-20 px-2.5 py-2 text-left whitespace-nowrap font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface, #16161c)',
                    borderBottom: '1px solid var(--border-subtle)',
                    borderRight: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {t('韻部／韻母', 'Rhyme / Final')}
                </th>
                {TONGYIN_CLASSES.map((cls) => {
                  const onsets = onsetsByClass.get(cls.roman) ?? [];
                  return (
                    <th
                      key={cls.roman}
                      className="sticky top-0 z-10 px-2 py-2 text-center min-w-[92px] align-top"
                      style={{
                        backgroundColor: 'var(--bg-surface, #16161c)',
                        borderBottom: '1px solid var(--border-subtle)',
                        borderLeft: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="font-mono text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                        {cls.roman}
                      </div>
                      <div
                        className="text-[13px] whitespace-nowrap leading-snug"
                        style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                      >
                        {cls.tangut}
                      </div>
                      <div className="text-[10.5px] font-normal" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'en' ? cls.en : cls.zh}
                      </div>
                      {onsets.length > 0 && (
                        <div className="text-[9.5px] font-mono font-normal opacity-75" style={{ color: 'var(--text-muted)' }}>
                          {onsets.join(' ')}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => {
                const showToneDivider = !adjacentTones && (idx === 0 || filteredRows[idx - 1].tone !== row.tone);
                const chineseList = bundle.chinese[String(row.rhyme)];
                const fins = finalsByKey.get(row.key) ?? (bundle.gong[String(row.rhyme)] ? [bundle.gong[String(row.rhyme)]] : []);
                const isChineseOpen = openedChineseKey === row.key;
                const tibRow = bundle.tibetan[row.key];

                return (
                  <Fragment key={row.key}>
                    {showToneDivider && (
                      <tr>
                        <th
                          colSpan={GROUPS.length + 1}
                          className="sticky left-0 px-3 py-1 text-left text-[11px] uppercase tracking-wider"
                          style={{
                            backgroundColor: 'rgba(231, 201, 138, 0.1)',
                            color: 'var(--accent)',
                            borderTop: '1px solid var(--border-subtle)',
                          }}
                        >
                          {toneLabel(row.tone)}
                        </th>
                      </tr>
                    )}
                    <tr>
                      <th
                        className="sticky left-0 z-10 px-2.5 py-1.5 text-right align-top whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--bg-surface, #16161c)',
                          borderTop: '1px solid var(--border-hairline)',
                          borderRight: '1px solid var(--border-hairline)',
                        }}
                      >
                        <div className="flex items-center justify-end gap-1">
                          {chineseList?.length ? (
                            <button
                              type="button"
                              onClick={() => setOpenedChineseKey(isChineseOpen ? null : row.key)}
                              className="px-1.5 py-0.5 rounded font-mono text-[12px] font-semibold cursor-pointer transition"
                              style={{
                                backgroundColor: isChineseOpen ? 'rgba(231, 201, 138, 0.22)' : 'rgba(255,255,255,0.06)',
                                color: isChineseOpen ? 'var(--accent)' : 'var(--text-primary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                              title={t('點擊展開黑水城醫藥文獻漢字對音', 'Toggle Chinese transcription characters')}
                            >
                              {row.rhyme}
                            </button>
                          ) : (
                            <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {row.rhyme}
                            </span>
                          )}
                        </div>
                        {adjacentTones && (
                          <div className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>
                            {toneLabel(row.tone)}
                          </div>
                        )}
                        {fins.length > 0 && (
                          <div className="text-[10.5px] font-mono font-normal" style={{ color: 'var(--accent)' }}>
                            {fins.join(' ')}
                          </div>
                        )}
                        <div className="text-[9.5px] font-mono font-normal opacity-60" style={{ color: 'var(--text-muted)' }}>
                          {row.count}
                        </div>
                      </th>

                      {GROUPS.map((g) => {
                        const chars = row.columns.get(g) ?? [];
                        const tibSpells = showTibetan ? tibRow?.[g] ?? [] : [];
                        return (
                          <td
                            key={g}
                            className="p-1.5 align-top"
                            style={{
                              borderTop: '1px solid var(--border-hairline)',
                              borderLeft: '1px solid var(--border-hairline)',
                            }}
                          >
                            {chars.length > 0 && (
                              <div className="flex flex-wrap gap-0.5">
                                {chars.map((ch) => (
                                  <button
                                    key={ch}
                                    type="button"
                                    onClick={() => onSelectChar(ch)}
                                    title={charTitle(ch)}
                                    className="px-1 py-0.5 rounded text-[19px] leading-tight cursor-pointer hover:bg-amber-400/20 transition"
                                    style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
                                  >
                                    {ch}
                                  </button>
                                ))}
                              </div>
                            )}
                            {tibSpells.length > 0 && (
                              <div
                                className="mt-1 pt-0.5 flex flex-wrap gap-x-1.5 text-[11px]"
                                style={{
                                  borderTop: chars.length ? '1px dotted var(--border-hairline)' : 'none',
                                  color: 'var(--text-secondary)',
                                  fontFamily: "'Noto Serif Tibetan', Kailasa, serif",
                                }}
                              >
                                {tibSpells.map(([script, wylie], i) => (
                                  <span key={i} title={wylie}>
                                    {script}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {isChineseOpen && chineseList && (
                      <tr>
                        <td
                          colSpan={GROUPS.length + 1}
                          className="px-3 py-2 text-[12px]"
                          style={{
                            backgroundColor: 'rgba(231, 201, 138, 0.06)',
                            borderTop: '1px solid var(--border-hairline)',
                          }}
                        >
                          <span className="text-[11px] mr-2" style={{ color: 'var(--accent)' }}>
                            {t(`第 ${row.rhyme} 韻漢字對音：`, `Rhyme ${row.rhyme} Chinese transcriptions:`)}
                          </span>
                          <span className="inline-flex flex-wrap gap-x-2.5 gap-y-1" style={{ color: 'var(--text-primary)' }}>
                            {chineseList.map(([han, fin], i) => (
                              <span key={i}>
                                {han}
                                {fin && (
                                  <small className="ml-0.5 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    {fin}
                                  </small>
                                )}
                              </span>
                            ))}
                          </span>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Mode 2: Fanqie Upper × Lower Spelling Grid */
        <div
          className="rounded-xl overflow-auto max-h-[560px]"
          style={{
            border: '1px solid var(--border-hairline)',
            backgroundColor: 'rgba(12, 12, 16, 0.5)',
          }}
        >
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead>
              <tr>
                <th
                  className="sticky top-0 left-0 z-20 px-2.5 py-2 text-left whitespace-nowrap font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface, #16161c)',
                    borderBottom: '1px solid var(--border-subtle)',
                    borderRight: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {t('下字 ╲ 上字', 'Lower \\ Upper')}
                </th>
                {spellingView.pageUppers.map((u) => {
                  const m = charMeta.get(u);
                  return (
                    <th
                      key={u}
                      className="sticky top-0 z-10 px-2 py-1.5 text-center min-w-[66px]"
                      style={{
                        backgroundColor: 'var(--bg-surface, #16161c)',
                        borderBottom: '1px solid var(--border-subtle)',
                        borderLeft: '1px solid var(--border-hairline)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectChar(u)}
                        title={charTitle(u)}
                        className="text-[20px] leading-tight cursor-pointer hover:text-amber-300"
                        style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                      >
                        {u}
                      </button>
                      {(m?.gx || m?.ghc) && (
                        <div className="text-[9.5px] font-mono font-normal" style={{ color: 'var(--accent)' }}>
                          {readingKey === 'gx' ? m?.gx || m?.ghc : m?.ghc || m?.gx}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {spellingView.visibleLowers.map((l) => {
                const row = spellingGrid.get(l);
                const lm = charMeta.get(l);
                return (
                  <tr key={l}>
                    <th
                      className="sticky left-0 z-10 px-2.5 py-1.5 text-right whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface, #16161c)',
                        borderTop: '1px solid var(--border-hairline)',
                        borderRight: '1px solid var(--border-hairline)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectChar(l)}
                        title={charTitle(l)}
                        className="text-[20px] leading-tight cursor-pointer hover:text-amber-300"
                        style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                      >
                        {l}
                      </button>
                      {(lm?.gx || lm?.ghc) && (
                        <div className="text-[9.5px] font-mono font-normal" style={{ color: 'var(--accent)' }}>
                          {readingKey === 'gx' ? lm?.gx || lm?.ghc : lm?.ghc || lm?.gx}
                        </div>
                      )}
                    </th>
                    {spellingView.pageUppers.map((u) => {
                      const chars = row?.get(u) ?? [];
                      return (
                        <td
                          key={u}
                          className="p-1 text-center align-top"
                          style={{
                            borderTop: '1px solid var(--border-hairline)',
                            borderLeft: '1px solid var(--border-hairline)',
                          }}
                        >
                          {chars.map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => onSelectChar(ch)}
                              title={charTitle(ch)}
                              className="px-1 py-0.5 rounded text-[19px] leading-tight cursor-pointer hover:bg-amber-400/20"
                              style={{ fontFamily: "'TangutN4694', serif", color: 'var(--text-primary)' }}
                            >
                              {ch}
                            </button>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Legend & Attribution */}
      <div
        className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{ borderTop: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <span>
          {t(
            '九聲類據《同音》分部（孫伯君 2017），韻類、反切與藏漢對音資料整合自 mkpoli/tangut-input（MIT；參龔煌城、李範文、郭抒遠）。點擊韻號可展開漢字對音，點擊字形即查辭書。',
            '9 initial classes from Tongyin; rhymes, fanqie & Tibetan/Chinese transcriptions from mkpoli/tangut-input (MIT). Click rhyme numbers for Chinese transcriptions; click any glyph to lookup.',
          )}
        </span>
        <a
          href="https://tangut.mkpo.li/chart"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          <span>tangut.mkpo.li/chart</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
