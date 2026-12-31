import { useEffect, useState } from 'react';
import {
  BookOpen,
  Columns,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Languages,
  Layers,
  Loader2,
  MessageSquareText,
  Search,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { fetchParallelEditionDetailApi, fetchParallelEditionsApi } from '../api';
import type {
  ParallelEditionDetailResponse,
  ParallelEditionSummary,
  ParallelLang,
  ParallelWitness,
} from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

const LANG_META: Record<
  ParallelLang,
  { label: string; short: string; color: string; bg: string; border: string }
> = {
  tangut: {
    label: '西夏文 Tangut',
    short: '夏',
    color: '#e7c98a',
    bg: 'rgba(231, 201, 138, 0.12)',
    border: 'rgba(231, 201, 138, 0.28)',
  },
  tibetan: {
    label: '古典藏文 Tibetan',
    short: '藏',
    color: '#93c5fd',
    bg: 'rgba(96, 165, 250, 0.12)',
    border: 'rgba(96, 165, 250, 0.28)',
  },
  chinese: {
    label: '漢文 Chinese',
    short: '漢',
    color: '#6ee7b7',
    bg: 'rgba(52, 211, 153, 0.12)',
    border: 'rgba(52, 211, 153, 0.26)',
  },
  sanskrit: {
    label: '梵文 Sanskrit',
    short: '梵',
    color: '#f9a8d4',
    bg: 'rgba(244, 114, 182, 0.12)',
    border: 'rgba(244, 114, 182, 0.26)',
  },
  uyghur: {
    label: '回鶻語 Old Uyghur',
    short: '回鶻',
    color: '#c4b5fd',
    bg: 'rgba(167, 139, 250, 0.12)',
    border: 'rgba(167, 139, 250, 0.26)',
  },
  english: {
    label: '英譯 English',
    short: '英',
    color: '#a1a1aa',
    bg: 'rgba(161, 161, 170, 0.12)',
    border: 'rgba(161, 161, 170, 0.24)',
  },
  other: {
    label: '其他語言',
    short: '他',
    color: '#a1a1aa',
    bg: 'rgba(255, 255, 255, 0.06)',
    border: 'rgba(255, 255, 255, 0.12)',
  },
};

const LANG_ORDER: ParallelLang[] = ['chinese', 'tangut', 'tibetan', 'sanskrit', 'uyghur', 'english', 'other'];

interface ParallelEditionPanelProps {
  onSendToGloss?: (text: string) => void;
}

export function ParallelEditionPanel({ onSendToGloss }: ParallelEditionPanelProps) {
  const [editions, setEditions] = useState<ParallelEditionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<ParallelEditionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'collated' | 'trilingual' | 'notes'>('collated');
  const [section, setSection] = useState('all');
  const [layoutMode, setLayoutMode] = useState<'columns' | 'stacked'>('columns');
  const [showGloss, setShowGloss] = useState(true);
  const [visibleLangs, setVisibleLangs] = useState<Record<ParallelLang, boolean>>({
    tangut: true,
    tibetan: true,
    chinese: true,
    sanskrit: true,
    uyghur: true,
    english: true,
    other: true,
  });
  const [activeAppendixId, setActiveAppendixId] = useState<string | null>(null);
  const [limit, setLimit] = useState(60);
  const [showRubbingPanel, setShowRubbingPanel] = useState(false);
  const [localRubbingUrl, setLocalRubbingUrl] = useState<string | null>(null);
  const [rubbingZoom, setRubbingZoom] = useState(100);

  const CAFA_JUYONGGUAN_URL =
    'http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=';
  const isJuyongguanEdition = Boolean(
    detail && /居庸|juyongguan|造塔功德/i.test(`${detail.edition.id} ${detail.edition.title}`),
  );

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    void fetchParallelEditionsApi().then((res) => {
      const list = res.editions || [];
      setEditions(list);
      if (list.length > 0) {
        setSelectedId(list[0].id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoading(true);
    void fetchParallelEditionDetailApi(selectedId, {
      q: debouncedQuery,
      filter,
      section,
      limit,
    })
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, debouncedQuery, filter, section, limit]);

  const toggleLang = (lang: ParallelLang) => {
    setVisibleLangs((prev) => ({ ...prev, [lang]: !prev[lang] }));
  };

  const activeAppendix =
    detail?.referenceAppendices.find((a) => a.id === activeAppendixId) || null;

  const renderWitnessCard = (w: ParallelWitness) => {
    const meta = LANG_META[w.lang] || LANG_META.other;
    const hasGloss = Boolean(w.glossMarkdown && showGloss);

    return (
      <div
        key={`${w.lang}-${w.label}-${w.text.slice(0, 12)}`}
        className="rounded-xl p-3.5 space-y-2 min-w-0 flex flex-col justify-between"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.025)',
          border: `1px solid ${meta.border}`,
        }}
      >
        <div className="space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0"
                style={{ backgroundColor: meta.bg, color: meta.color }}
              >
                {meta.short} · {w.label}
              </span>
            </div>
            {onSendToGloss && (w.lang === 'tangut' || w.lang === 'tibetan') && (
              <button
                type="button"
                onClick={() => onSendToGloss(w.text)}
                className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title="送往萊比錫標註工作台"
              >
                <Sparkles className="w-3 h-3" />
                <span>Gloss</span>
              </button>
            )}
          </div>

          {hasGloss && w.glossMarkdown ? (
            <div className="overflow-x-auto">
              <MarkdownRenderer content={w.glossMarkdown} />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div
                className="script-safe leading-relaxed break-words"
                lang={w.lang === 'tibetan' ? 'bo' : undefined}
                style={{
                  fontSize: w.lang === 'tangut' ? '20px' : w.lang === 'tibetan' ? '16px' : '14.5px',
                  fontFamily:
                    w.lang === 'tangut'
                      ? "'TangutN4694', 'BabelStone Tangut', serif"
                      : w.lang === 'tibetan'
                        ? "'Qomolangma-Ume', 'Noto Serif Tibetan', serif"
                        : 'var(--font-zh-stack)',
                  color: 'var(--text-primary)',
                }}
              >
                {w.text}
              </div>
              {w.translation && (
                <div className="text-[12px] italic" style={{ color: 'var(--text-secondary)' }}>
                  譯：{w.translation}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Edition Selector Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {editions.map((ed) => {
          const active = ed.id === selectedId;
          return (
            <button
              key={ed.id}
              type="button"
              onClick={() => {
                setSelectedId(ed.id);
                setSection('all');
                setActiveAppendixId(null);
                setLimit(60);
              }}
              className="text-left rounded-xl p-3.5 transition cursor-pointer space-y-1.5"
              style={{
                backgroundColor: active ? 'rgba(231, 201, 138, 0.09)' : 'rgba(255, 255, 255, 0.025)',
                border: active
                  ? '1px solid rgba(231, 201, 138, 0.36)'
                  : '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {ed.languages.map((l) => {
                    const m = LANG_META[l] || LANG_META.other;
                    return (
                      <span
                        key={l}
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                        style={{ backgroundColor: m.bg, color: m.color }}
                      >
                        {m.short}
                      </span>
                    );
                  })}
                </div>
                <span className="text-[10.5px] font-mono text-zinc-400">
                  {ed.collatedUnitCount} 勘同 / {ed.unitCount} 條
                </span>
              </div>
              <div
                className="text-[13px] font-semibold leading-snug line-clamp-2"
                style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
              >
                {ed.title}
              </div>
              {ed.curator && (
                <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {ed.curator}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Edition Banner & Controls */}
      {detail && (
        <div
          className="rounded-2xl p-4 space-y-3"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <h2 className="text-sm font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  {detail.edition.title}
                </h2>
              </div>
              {detail.edition.description && (
                <p className="text-[12px] m-0" style={{ color: 'var(--text-secondary)' }}>
                  {detail.edition.description}
                </p>
              )}
              {detail.edition.citation && (
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  出處：{detail.edition.citation}
                </div>
              )}
            </div>

            {/* Layout Mode Switcher */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg text-[11px] shrink-0"
              style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}
            >
              <button
                type="button"
                onClick={() => setLayoutMode('columns')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition"
                style={{
                  backgroundColor: layoutMode === 'columns' ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: layoutMode === 'columns' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
                title="多語並排對勘（夏｜藏｜漢分欄比較）"
              >
                <Columns className="w-3.5 h-3.5" />
                <span>並排對勘</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('stacked')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition"
                style={{
                  backgroundColor: layoutMode === 'stacked' ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: layoutMode === 'stacked' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
                title="逐句疊排詳解（完整展開長句萊比錫標註）"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>疊排詳解</span>
              </button>
            </div>
          </div>

          {isJuyongguanEdition && (
            <div
              className="rounded-xl p-3 space-y-2.5"
              style={{
                background: 'linear-gradient(135deg, rgba(231, 201, 138, 0.08), rgba(255, 255, 255, 0.02))',
                border: '1px solid rgba(231, 201, 138, 0.28)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <ImageIcon className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>居庸關雲台券洞六種文字石刻（東側石壁）高清拓片</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'rgba(52, 211, 153, 0.14)',
                        color: '#6ee7b7',
                        border: '1px solid rgba(52, 211, 153, 0.28)',
                      }}
                    >
                      Open Access
                    </span>
                  </div>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    來源：中央美術學院圖書館自建數字資源（<span className="font-mono text-[11px]">dlib.cafa.edu.cn/viewer/5216</span>）
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={CAFA_JUYONGGUAN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition hover:opacity-90"
                    style={{
                      backgroundColor: 'rgba(231, 201, 138, 0.16)',
                      border: '1px solid rgba(231, 201, 138, 0.34)',
                      color: 'var(--accent)',
                    }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>開啟中央美院高清拓片檢視器</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowRubbingPanel((v) => !v)}
                    className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{showRubbingPanel ? '收合對讀檢視器' : '本頁展開對讀'}</span>
                  </button>
                </div>
              </div>

              {showRubbingPanel && (
                <div
                  className="rounded-lg overflow-hidden"
                  style={{ border: '1px solid var(--border-hairline)', backgroundColor: 'rgba(0, 0, 0, 0.35)' }}
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px] border-b"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                  >
                    <span>
                      {typeof window !== 'undefined' && window.location.protocol === 'https:' && !localRubbingUrl
                        ? '因原館網址為 HTTP，HTTPS 瀏覽器會阻擋跨協定 iframe；請點擊上方連結於新分頁檢視，或載入已下載之拓片圖檔於本頁縮放對讀。'
                        : '中央美術學院圖書館高清拓片對讀視窗（支援直接內嵌或載入本地高清圖檔無級縮放）'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        <Upload className="w-3 h-3" />
                        <span>載入本地拓片圖檔</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            if (!f) return;
                            if (localRubbingUrl) URL.revokeObjectURL(localRubbingUrl);
                            setLocalRubbingUrl(URL.createObjectURL(f));
                            setRubbingZoom(100);
                          }}
                        />
                      </label>
                      {localRubbingUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRubbingZoom((z) => Math.max(50, z - 25))}
                            className="ghost-btn p-1 cursor-pointer"
                            title="縮小"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRubbingZoom(100)}
                            className="ghost-btn px-1.5 py-0.5 text-[10.5px] font-mono cursor-pointer"
                          >
                            {rubbingZoom}%
                          </button>
                          <button
                            type="button"
                            onClick={() => setRubbingZoom((z) => Math.min(400, z + 25))}
                            className="ghost-btn p-1 cursor-pointer"
                            title="放大"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {localRubbingUrl ? (
                    <div className="h-[520px] overflow-auto flex justify-center items-start bg-[#090a0d]">
                      <img
                        src={localRubbingUrl}
                        alt="居庸關雲台券洞六種文字石刻（東側石壁）高清拓片"
                        style={{ width: `${rubbingZoom}%`, maxWidth: 'none' }}
                      />
                    </div>
                  ) : typeof window !== 'undefined' && window.location.protocol === 'http:' ? (
                    <iframe
                      src={CAFA_JUYONGGUAN_URL}
                      title="居庸關雲台券洞六種文字石刻（東側石壁）高清拓片"
                      className="w-full h-[540px] border-0 bg-[#090a0d]"
                    />
                  ) : (
                    <div className="p-6 text-center space-y-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      <div>中央美術學院圖書館自建數字資源：《居庸關雲台券洞六種文字石刻（東側石壁）》</div>
                      <a
                        href={CAFA_JUYONGGUAN_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium"
                        style={{
                          backgroundColor: 'rgba(231, 201, 138, 0.16)',
                          border: '1px solid rgba(231, 201, 138, 0.34)',
                          color: 'var(--accent)',
                        }}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>於新分頁開啟中央美院高清拓片檢視器</span>
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Search + Filter Pills + Section Dropdown */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg flex-1 min-w-[200px]"
              style={{
                backgroundColor: 'rgba(0,0,0,0.28)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="跨語種檢索西夏文、藏文 Unicode/Wylie、漢文銘文或按語…"
                className="w-full bg-transparent text-xs outline-none script-safe"
                style={{ color: 'var(--text-primary)' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="ghost-btn p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {(
              [
                { id: 'collated', label: `多語勘同 (${detail.edition.collatedUnitCount})` },
                { id: 'trilingual', label: `三語俱全 (${detail.edition.trilingualUnitCount})` },
                { id: 'notes', label: '含校勘按語' },
                { id: 'all', label: `全部單元 (${detail.edition.unitCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilter(f.id);
                  setActiveAppendixId(null);
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                style={
                  filter === f.id && !activeAppendixId
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255,255,255,0.04)', color: 'var(--text-secondary)' }
                }
              >
                {f.label}
              </button>
            ))}

            {detail.sections.length > 1 && (
              <select
                value={section}
                onChange={(e) => {
                  setSection(e.target.value);
                  setActiveAppendixId(null);
                }}
                className="rounded-lg px-2.5 py-1.5 text-[11.5px] focus:outline-none"
                style={{
                  backgroundColor: 'rgba(24, 24, 28, 0.92)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <option value="all">全部章節</option>
                {detail.sections.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Language Track Toggles + Gloss Toggle + Reference Appendices */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span style={{ color: 'var(--text-muted)' }}>顯示語言軌道：</span>
              {detail.edition.languages
                .filter((l) => l !== 'uyghur')
                .map((lang) => {
                  const meta = LANG_META[lang] || LANG_META.other;
                  return (
                    <label
                      key={lang}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer"
                      style={{
                        backgroundColor: visibleLangs[lang] ? meta.bg : 'rgba(255,255,255,0.03)',
                        color: visibleLangs[lang] ? meta.color : 'var(--text-muted)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={visibleLangs[lang]}
                        onChange={() => toggleLang(lang)}
                        className="accent-[#e7c98a]"
                      />
                      <span>{meta.label}</span>
                    </label>
                  );
                })}
              <label
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer"
                style={{ backgroundColor: 'rgba(255,255,255,0.04)', color: 'var(--text-secondary)' }}
              >
                <input
                  type="checkbox"
                  checked={showGloss}
                  onChange={(e) => setShowGloss(e.target.checked)}
                  className="accent-[#e7c98a]"
                />
                <span>展開萊比錫逐詞標註</span>
              </label>
            </div>

            {detail.referenceAppendices.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span style={{ color: 'var(--text-muted)' }}>參照附錄：</span>
                {detail.referenceAppendices.map((app) => {
                  const isOpen = activeAppendixId === app.id;
                  const meta = LANG_META[app.language] || LANG_META.other;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setActiveAppendixId(isOpen ? null : app.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition"
                      style={{
                        backgroundColor: isOpen ? meta.bg : 'rgba(255,255,255,0.045)',
                        color: isOpen ? meta.color : 'var(--text-secondary)',
                        border: isOpen ? `1px solid ${meta.border}` : '1px solid transparent',
                      }}
                    >
                      <FileText className="w-3 h-3" />
                      <span>{app.language === 'tibetan' ? '藏文東西壁全錄' : '回鶻語石刻譯注'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Reference Appendix Viewer (East/West Wall Tibetan Wylie or Old Uyghur) */}
      {activeAppendix && (
        <div
          className="rounded-2xl p-5 space-y-3"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.028)',
            border: '1px solid rgba(231, 201, 138, 0.28)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-sm font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  {activeAppendix.title}
                </h3>
              </div>
              {activeAppendix.citation && (
                <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  {activeAppendix.citation}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveAppendixId(null)}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>返回三語勘同</span>
            </button>
          </div>
          <div className="max-h-[65vh] overflow-y-auto pr-2 text-xs leading-relaxed">
            <MarkdownRenderer content={activeAppendix.content} />
          </div>
        </div>
      )}

      {/* Parallel Collation Units */}
      {!activeAppendix && (
        <>
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
              <span>正在載入多語勘同平行語料…</span>
            </div>
          ) : !detail || detail.units.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              目前篩選條件下沒有符合的勘同單元，可切換至「全部單元」或清除關鍵字。
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="text-[11.5px] text-zinc-400 flex items-center justify-between">
                <span>
                  顯示 <strong className="text-zinc-200">{detail.units.length}</strong> /{' '}
                  {detail.totalMatched} 條對勘單元
                </span>
              </div>

              {detail.units.map((unit) => {
                const shownWitnesses = [...unit.witnesses]
                  .filter((w) => visibleLangs[w.lang] !== false)
                  .toSorted(
                    (a, b) =>
                      (LANG_ORDER.indexOf(a.lang) === -1 ? 99 : LANG_ORDER.indexOf(a.lang)) -
                      (LANG_ORDER.indexOf(b.lang) === -1 ? 99 : LANG_ORDER.indexOf(b.lang)),
                  );
                if (shownWitnesses.length === 0) return null;

                const gridColsClass =
                  layoutMode === 'stacked' || shownWitnesses.length === 1
                    ? 'grid-cols-1'
                    : shownWitnesses.length === 2
                      ? 'grid-cols-1 lg:grid-cols-2'
                      : 'grid-cols-1 xl:grid-cols-3';

                return (
                  <div
                    key={unit.id}
                    className="rounded-2xl p-4 space-y-3"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.022)',
                      border:
                        unit.languages.length >= 3
                          ? '1px solid rgba(231, 201, 138, 0.28)'
                          : '1px solid var(--border-hairline)',
                    }}
                  >
                    {/* Unit Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono px-2 py-0.5 rounded bg-white/[0.06] text-zinc-300">
                          #{unit.index + 1} · {unit.id}
                        </span>
                        {unit.section && (
                          <span className="text-zinc-500">{unit.section}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {unit.languages.length >= 3 && (
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-semibold"
                            style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                          >
                            三語勘同
                          </span>
                        )}
                        {unit.languages.map((l) => {
                          const m = LANG_META[l] || LANG_META.other;
                          return (
                            <span
                              key={l}
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                              style={{ backgroundColor: m.bg, color: m.color }}
                            >
                              {m.short}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Multi-Lingual Witnesses Grid */}
                    <div className={`grid ${gridColsClass} gap-3`}>
                      {shownWitnesses.map((w) => renderWitnessCard(w))}
                    </div>

                    {/* Comparative Philological Notes */}
                    {unit.notes && unit.notes.length > 0 && (
                      <div
                        className="rounded-xl px-3.5 py-2.5 text-[12px] space-y-1"
                        style={{
                          backgroundColor: 'rgba(245, 158, 11, 0.05)',
                          border: '1px solid rgba(245, 158, 11, 0.16)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                          <MessageSquareText className="w-3.5 h-3.5" />
                          <span>語文學對勘按語</span>
                        </div>
                        {unit.notes.map((n, i) => (
                          <div key={i} className="script-safe leading-relaxed">
                            <MarkdownRenderer content={n} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {detail.units.length < detail.totalMatched && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setLimit((v) => v + 60)}
                    className="px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/10 text-zinc-200 cursor-pointer"
                  >
                    載入更多對勘單元（目前 {detail.units.length} / {detail.totalMatched}）
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
