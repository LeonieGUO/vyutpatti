import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import {
  ArrowDown,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Copy,
  Edit3,
  FolderUp,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Printer,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  fetchCollationManuscriptDetailApi,
  fetchCollationManuscriptsApi,
  fetchGlossCorpus,
  updateCollationColumnApi,
  uploadCollationPlatesApi,
} from '../api';
import { useI18n } from '../i18n';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  CollationManuscriptSummary,
  GlossCorpusEntry,
  ManuscriptPlateEntry,
  ManuscriptPlateManifest,
} from '../types';
import { buildPrintableAncientBookHtml } from '../utils/ancientBookTypesetter';
import { WoodblockFolioSpread } from './AncientBookVerticalViewer';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ManuscriptCollationViewProps {
  onOpenTangutGloss?: (prefill?: string) => void;
}

type VerticalPaperTheme = 'paper' | 'dark' | 'red' | 'bamboo';

const PAPER_THEMES: Array<{ id: VerticalPaperTheme; labelZh: string; labelEn: string; cls: string }> = [
  { id: 'paper', labelZh: '宣紙古刻', labelEn: 'Xuan Paper', cls: 'ancient-folio-paper' },
  { id: 'dark', labelZh: '墨箋暗色', labelEn: 'Dark Ink', cls: 'ancient-folio-dark' },
  { id: 'red', labelZh: '硃絲欄', labelEn: 'Vermilion', cls: 'ancient-folio-red' },
  { id: 'bamboo', labelZh: '仿古竹紙', labelEn: 'Bamboo', cls: 'ancient-folio-bamboo' },
];

export function ManuscriptCollationView({ onOpenTangutGloss }: ManuscriptCollationViewProps) {
  const { t } = useI18n();

  // Manuscript list & selected manuscript
  const [manuscripts, setManuscripts] = useState<CollationManuscriptSummary[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [book, setBook] = useState<AncientBookEdition | null>(null);
  const [manifest, setManifest] = useState<ManuscriptPlateManifest | null>(null);
  const [entries, setEntries] = useState<GlossCorpusEntry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Navigation & layout state
  const [tocOpen, setTocOpen] = useState(true);
  const [tocFilter, setTocFilter] = useState('');
  const [activeFolioIndex, setActiveFolioIndex] = useState(0);
  const [activeSubPlateIdx, setActiveSubPlateIdx] = useState(0);
  const [splitRatio, setSplitRatio] = useState(49); // center plate % vs right vertical %
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Center plate viewer state (Shidian-Guji–inspired)
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [highContrast, setHighContrast] = useState(false);
  const [invertPlate, setInvertPlate] = useState(false);
  const [fullscreenPlate, setFullscreenPlate] = useState(false);

  // Right vertical pane state
  const [paperTheme, setPaperTheme] = useState<VerticalPaperTheme>('paper');
  const [halfFilter, setHalfFilter] = useState<'both' | 'right' | 'left'>('both');
  const [selectedColumn, setSelectedColumn] = useState<{
    col: AncientBookColumn;
    folio: AncientBookFolio;
  } | null>(null);

  // Inline column collation editing state
  const [editingCol, setEditingCol] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftSubText, setDraftSubText] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const [savingCol, setSavingCol] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copiedColId, setCopiedColId] = useState<string | null>(null);

  // Plate upload state
  const [uploadingPlates, setUploadingPlates] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Bottom Leipzig Gloss state
  const [glossScope, setGlossScope] = useState<'folio' | 'all'>('folio');
  const [glossQuery, setGlossQuery] = useState('');
  const glossSectionRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  // Load manuscript catalog
  useEffect(() => {
    let alive = true;
    setLoadingList(true);
    void fetchCollationManuscriptsApi()
      .then((res) => {
        if (!alive) return;
        const list = res.manuscripts || [];
        setManuscripts(list);
        if (list.length > 0) {
          // Prefer inv6776 or first manuscript with plates
          const preferred = list.find((m) => m.id === 'inv6776') || list.find((m) => m.hasPlates) || list[0];
          setSelectedBookId(preferred.id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingList(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Load selected manuscript + plates + Leipzig gloss corpus entries
  useEffect(() => {
    if (!selectedBookId) return;
    let alive = true;
    setLoadingDetail(true);
    setSelectedColumn(null);
    setEditingCol(false);
    setSaveFeedback(null);
    setUploadError(null);
    void fetchCollationManuscriptDetailApi(selectedBookId)
      .then(async (res) => {
        if (!alive) return;
        setBook(res.book);
        setManifest(res.manifest || null);
        setActiveFolioIndex(0);
        setActiveSubPlateIdx(0);
        setHalfFilter('both');
        setZoomMode('fit');
        setZoomScale(1);
        setPan({ x: 0, y: 0 });
        try {
          const corpusRes = await fetchGlossCorpus({
            lang: 'tangut',
            source: res.book.sourceDoc,
            limit: 400,
            offset: 0,
          });
          if (alive) setEntries(corpusRes.entries || []);
        } catch {
          if (alive) setEntries([]);
        }
      })
      .catch(() => {
        if (alive) {
          setBook(null);
          setManifest(null);
          setEntries([]);
        }
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedBookId]);

  const folios = book?.folios || [];
  const clampedFolioIdx = Math.max(0, Math.min(Math.max(0, folios.length - 1), activeFolioIndex));
  const currentFolio: AncientBookFolio | null = folios[clampedFolioIdx] || null;

  // Plates for current folio
  const currentFolioPlates: ManuscriptPlateEntry[] = useMemo(() => {
    if (!currentFolio || !manifest) return [];
    const byNum = manifest.folios[String(currentFolio.folioNumber)];
    if (byNum && byNum.length > 0) return byNum;
    const byIdx = manifest.folios[String(clampedFolioIdx + 1)];
    return byIdx || [];
  }, [currentFolio, manifest, clampedFolioIdx]);

  const currentPlate: ManuscriptPlateEntry | null =
    currentFolioPlates[Math.min(activeSubPlateIdx, Math.max(0, currentFolioPlates.length - 1))] || null;

  // Reset pan/zoom/sub-plate when switching folio
  const goToFolio = useCallback(
    (nextIdx: number) => {
      if (folios.length === 0) return;
      const bounded = Math.max(0, Math.min(folios.length - 1, nextIdx));
      setActiveFolioIndex(bounded);
      setActiveSubPlateIdx(0);
      setSelectedColumn(null);
      setEditingCol(false);
      setSaveFeedback(null);
      setHalfFilter('both');
      setZoomMode('fit');
      setZoomScale(1);
      setPan({ x: 0, y: 0 });
    },
    [folios.length],
  );

  // Keyboard shortcuts for fast collation page turning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === 'Escape') {
        if (fullscreenPlate) {
          setFullscreenPlate(false);
          return;
        }
        if (editingCol) {
          setEditingCol(false);
          return;
        }
      }
      if (isInput) return;
      if (e.key === 'ArrowLeft' && !e.metaKey && !e.altKey) {
        e.preventDefault();
        goToFolio(clampedFolioIdx - 1);
      } else if (e.key === 'ArrowRight' && !e.metaKey && !e.altKey) {
        e.preventDefault();
        goToFolio(clampedFolioIdx + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clampedFolioIdx, editingCol, fullscreenPlate, goToFolio]);

  // Resizable split drag handling
  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: MouseEvent) => {
      const rect = splitContainerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(30, Math.min(70, pct)));
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingSplit]);

  // Filtered TOC folios
  const filteredFolios = useMemo(() => {
    const q = tocFilter.trim().toLowerCase();
    return folios
      .map((f, idx) => ({ folio: f, idx }))
      .filter(({ folio }) => {
        if (!q) return true;
        const colLabels = [...folio.rightHalf, ...folio.leftHalf]
          .map((c) => `${c.label || ''} ${c.text || ''}`)
          .join(' ');
        const hay = `${folio.folioNumber} ${folio.folioLabel} ${folio.section} ${colLabels}`.toLowerCase();
        return hay.includes(q);
      });
  }, [folios, tocFilter]);

  // Map entryKey -> column & folio index (for bi-directional click linking)
  const entryMetaByKey = useMemo(() => {
    const map = new Map<string, { folioIdx: number; folio: AncientBookFolio; col: AncientBookColumn }>();
    folios.forEach((f, idx) => {
      for (const col of [...f.rightHalf, ...f.leftHalf]) {
        for (const k of col.entryKeys || []) {
          if (!map.has(k)) map.set(k, { folioIdx: idx, folio: f, col });
        }
      }
    });
    return map;
  }, [folios]);

  const entryByKey = useMemo(() => {
    const map = new Map<string, GlossCorpusEntry>();
    for (const e of entries) map.set(e.key, e);
    return map;
  }, [entries]);

  const orderedBookEntries = useMemo(() => {
    if (!book) return entries;
    const seen = new Set<string>();
    const ordered: GlossCorpusEntry[] = [];
    for (const f of book.folios) {
      for (const col of [...f.rightHalf, ...f.leftHalf]) {
        for (const key of col.entryKeys || []) {
          if (!seen.has(key)) {
            const found = entryByKey.get(key);
            if (found) {
              seen.add(key);
              ordered.push(found);
            }
          }
        }
      }
    }
    for (const e of entries) {
      if (!seen.has(e.key)) ordered.push(e);
    }
    return ordered;
  }, [book, entries, entryByKey]);

  const currentFolioEntryKeys = useMemo(() => {
    if (!currentFolio) return null;
    const keys = new Set<string>();
    for (const col of [...currentFolio.rightHalf, ...currentFolio.leftHalf]) {
      for (const k of col.entryKeys || []) keys.add(k);
    }
    return keys;
  }, [currentFolio]);

  const displayedEntries = useMemo(() => {
    let list = orderedBookEntries;
    if (selectedColumn && selectedColumn.col.entryKeys.length > 0) {
      const set = new Set(selectedColumn.col.entryKeys);
      list = list.filter((e) => set.has(e.key));
    } else if (glossScope === 'folio' && currentFolioEntryKeys && currentFolioEntryKeys.size > 0) {
      list = list.filter((e) => currentFolioEntryKeys.has(e.key));
    }
    const q = glossQuery.trim().toLowerCase();
    if (q) {
      const terms = q.split(/\s+/).filter(Boolean);
      list = list.filter((e) => {
        const blob = [
          e.textSnippet,
          e.markdown,
          e.syntaxNote || '',
          e.reviewerNote || '',
          ...(e.sentences || []).flatMap((s) => [
            s.num || '',
            s.ex,
            s.ft,
            ...(s.tokens || []).flatMap((tk) => [tk.gla, tk.glb, tk.glc]),
          ]),
        ]
          .join(' ')
          .toLowerCase();
        return terms.every((term) => blob.includes(term));
      });
    }
    return list;
  }, [orderedBookEntries, selectedColumn, glossScope, currentFolioEntryKeys, glossQuery]);

  // Select vertical column
  const handleSelectColumn = (col: AncientBookColumn, folio: AncientBookFolio) => {
    if (selectedColumn?.col.id === col.id && !editingCol) {
      setSelectedColumn(null);
      return;
    }
    setSelectedColumn({ col, folio });
    setDraftText(col.text || '');
    setDraftSubText(col.subText || '');
    setDraftLabel(col.label || '');
    setSaveFeedback(null);
  };

  const handleSaveColumnEdit = async () => {
    if (!book || !selectedColumn) return;
    setSavingCol(true);
    setSaveFeedback(null);
    try {
      const res = await updateCollationColumnApi(book.id, selectedColumn.col.id, {
        text: draftText,
        subText: draftSubText,
        label: draftLabel,
      });
      setBook(res.book);
      const updatedFolio = res.book.folios[clampedFolioIdx] || selectedColumn.folio;
      setSelectedColumn({ col: res.column, folio: updatedFolio });
      setEditingCol(false);
      setSaveFeedback(t('已儲存至本機古籍錄文', 'Saved to local manuscript edition'));
      window.setTimeout(() => setSaveFeedback(null), 2600);
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : t('儲存失敗', 'Save failed'));
    } finally {
      setSavingCol(false);
    }
  };

  const handleCopyColumn = async (col: AncientBookColumn) => {
    try {
      await navigator.clipboard.writeText(col.text || '');
      setCopiedColId(col.id);
      window.setTimeout(() => setCopiedColId(null), 1600);
    } catch {
      // ignore
    }
  };

  // Zoom & Pan helpers
  const adjustZoom = (delta: number) => {
    setZoomMode('manual');
    setZoomScale((prev) => {
      const next = Math.round(Math.max(0.25, Math.min(4, prev + delta)) * 100) / 100;
      return next;
    });
  };

  const resetZoomFit = () => {
    setZoomMode('fit');
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
  };

  const setZoomActual = () => {
    setZoomMode('manual');
    setZoomScale(1.35);
    setPan({ x: 0, y: 0 });
  };

  const handlePlateWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    adjustZoom(delta);
  };

  const handlePlatePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePlatePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
  };

  const handlePlatePointerUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleUploadPlates = async (files: FileList | null) => {
    if (!files || files.length === 0 || !book) return;
    setUploadingPlates(true);
    setUploadError(null);
    try {
      const res = await uploadCollationPlatesApi(book.id, Array.from(files), {
        startFolio: 1,
        replaceExisting: true,
      });
      setManifest(res.manifest);
      setManuscripts(res.manuscripts || manuscripts);
      setActiveSubPlateIdx(0);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t('圖版匯入失敗', 'Failed to import plates'));
    } finally {
      setUploadingPlates(false);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const handlePrintPdf = () => {
    if (!book) return;
    const html = buildPrintableAncientBookHtml(book);
    const win = window.open('', '_blank', 'width=1180,height=820');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const activeThemeMeta = PAPER_THEMES.find((p) => p.id === paperTheme) || PAPER_THEMES[0];
  const plateFilterCss = [
    highContrast ? 'contrast(1.32) brightness(1.04)' : '',
    invertPlate ? 'invert(0.92) hue-rotate(180deg)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const hasBothHalves = Boolean(
    currentFolio && currentFolio.rightHalf.length > 0 && currentFolio.leftHalf.length > 0,
  );

  if (loadingList) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{t('正在載入寫本校勘工作台…', 'Loading Manuscript Collation Workbench…')}</span>
      </div>
    );
  }

  return (
    <div className="max-w-[1680px] mx-auto space-y-5 pb-12">
      {/* Hidden Plate Upload Input */}
      <input
        ref={uploadInputRef}
        type="file"
        accept=".pdf,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => void handleUploadPlates(e.target.files)}
      />

      {/* Top Workbench Header Bar */}
      <div
        className="rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
          backdropFilter: 'blur(var(--glass-blur))',
          WebkitBackdropFilter: 'blur(var(--glass-blur))',
        }}
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }}
            >
              <ScrollText className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[14.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  {t('寫本校勘', 'Manuscript Collation')}
                </h1>
                <span
                  className="text-[10.5px] font-mono px-1.5 py-0.5 rounded"
                  style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
                >
                  {t('本機圖版對校', 'Local Plates')}
                </span>
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '左列卷葉 · 中置高解析原件圖版 · 右接 Vyutpatti 逐列豎排 · 下方同步萊比錫標註',
                  'Folio TOC · High-Res Plate Viewer · Vyutpatti Vertical Collation · Synced Leipzig Glosses',
                )}
              </div>
            </div>
          </div>

          {/* Manuscript Picker */}
          <div className="flex items-center gap-2 min-w-0">
            <select
              value={selectedBookId}
              onChange={(e) => setSelectedBookId(e.target.value)}
              className="rounded-lg px-2.5 py-1.5 text-[12px] border max-w-[360px] truncate cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              aria-label={t('選擇校勘寫本', 'Select manuscript')}
            >
              {manuscripts.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.hasPlates ? `🖼 [${m.plateCount}圖版] ` : '📄 [無圖版] '}
                  {m.title}（{m.folioCount} 葉）
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Paper Theme Pills */}
          <div
            className="inline-flex items-center rounded-lg p-0.5 border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {PAPER_THEMES.map((pt) => {
              const active = pt.id === paperTheme;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => setPaperTheme(pt.id)}
                  className="px-2 py-1 rounded-md text-[11px] cursor-pointer transition"
                  style={
                    active
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  {t(pt.labelZh, pt.labelEn)}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!book || uploadingPlates}
            onClick={() => uploadInputRef.current?.click()}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-40"
            title={t('為目前典籍上傳本機 PDF 或圖版圖片序列', 'Upload local PDF or plate images for this manuscript')}
          >
            {uploadingPlates ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderUp className="w-3.5 h-3.5" />}
            <span>{t('匯入圖版', 'Import Plates')}</span>
          </button>

          <button
            type="button"
            disabled={!book}
            onClick={handlePrintPdf}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-40"
            title={t('開啟豎排古籍列印視窗', 'Print / Export Vertical Edition PDF')}
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('列印豎排', 'Print')}</span>
          </button>
        </div>
      </div>

      {uploadError && (
        <div
          className="rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
          }}
        >
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ====================================================================
          UPPER STAGE: Shidian-Guji–inspired 3-Pane Collation Stage
          Left: Collapsible Folio TOC | Center: Plate Viewer | Right: Vyutpatti Vertical
         ==================================================================== */}
      {loadingDetail || !book ? (
        <div
          className="rounded-2xl border h-[620px] flex items-center justify-center gap-2 text-xs"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          {loadingDetail ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('載入寫本圖版與豎排錄文…', 'Loading plates & vertical transcription…')}</span>
            </>
          ) : (
            <span>{t('尚未找到可用的古籍寫本資料。', 'No manuscript editions found.')}</span>
          )}
        </div>
      ) : (
        <div
          className="rounded-2xl border overflow-hidden flex relative"
          style={{
            height: 'clamp(580px, 74vh, 880px)',
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {/* 1. LEFT PANE: Collapsible Folio Directory Sidebar (Shidian Guji Style) */}
          {tocOpen && (
            <aside
              className="w-[235px] xl:w-[255px] shrink-0 border-r flex flex-col min-h-0"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'rgba(255, 255, 255, 0.018)',
              }}
            >
              <div className="p-3 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className="text-[12.5px] font-semibold leading-snug line-clamp-2 script-safe"
                      style={{ color: 'var(--text-primary)' }}
                      title={book.title}
                    >
                      {book.title}
                    </div>
                    <div className="text-[10.5px] mt-0.5 font-mono" style={{ color: 'var(--text-muted)' }}>
                      {folios.length} {t('葉', 'folios')}
                      {manifest ? ` · ${manifest.totalPlates} ${t('幅圖版', 'plates')}` : ''}
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="search"
                    value={tocFilter}
                    onChange={(e) => setTocFilter(e.target.value)}
                    placeholder={t('篩選葉次、列號或科判…', 'Filter folios or sections…')}
                    className="w-full rounded-lg pl-8 pr-2.5 py-1.5 text-[11.5px] border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              {/* Scrollable Folio List */}
              <div className="flex-1 overflow-y-auto py-1.5 px-1.5 space-y-0.5">
                {filteredFolios.map(({ folio, idx }) => {
                  const active = idx === clampedFolioIdx;
                  const fPlates = manifest?.folios[String(folio.folioNumber)] || [];
                  const colCount = folio.rightHalf.length + folio.leftHalf.length;
                  return (
                    <button
                      key={folio.folioNumber}
                      type="button"
                      onClick={() => goToFolio(idx)}
                      className="w-full text-left rounded-lg px-2.5 py-2 transition cursor-pointer relative"
                      style={
                        active
                          ? {
                              backgroundColor: 'rgba(231, 201, 138, 0.16)',
                              color: 'var(--accent)',
                            }
                          : {
                              backgroundColor: 'transparent',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      {active && (
                        <span
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r"
                          style={{ backgroundColor: 'var(--accent)' }}
                        />
                      )}
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="text-[12px] font-medium truncate"
                          style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                        >
                          第 {folio.folioLabel} 葉
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {fPlates.length > 0 && (
                            <span
                              className="text-[9.5px] font-mono px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor: active
                                  ? 'rgba(231, 201, 138, 0.22)'
                                  : 'rgba(255, 255, 255, 0.05)',
                                color: active ? 'var(--accent)' : 'var(--text-muted)',
                              }}
                            >
                              {fPlates.length > 1
                                ? `${fPlates.length}圖`
                                : fPlates[0].label || `#${folio.folioNumber}`}
                            </span>
                          )}
                          <span className="text-[9.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            {colCount}列
                          </span>
                        </div>
                      </div>
                      {folio.section && (
                        <div
                          className="text-[10.5px] mt-0.5 line-clamp-1 script-safe"
                          style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)', opacity: active ? 0.88 : 0.78 }}
                          title={folio.section}
                        >
                          {folio.section}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Floating Shidian-style Left TOC Collapse Toggle Button */}
          <button
            type="button"
            onClick={() => setTocOpen((v) => !v)}
            className="absolute top-1/2 -translate-y-1/2 z-20 w-5 h-12 rounded-r-lg border border-l-0 flex items-center justify-center cursor-pointer transition hover:opacity-100 opacity-85"
            style={{
              left: tocOpen ? '235px' : '0px',
              backgroundColor: 'var(--bg-elevated, #1c1d22)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
              boxShadow: '2px 0 8px rgba(0,0,0,0.2)',
            }}
            title={tocOpen ? t('收合左側卷葉目錄', 'Collapse folio directory') : t('展開左側卷葉目錄', 'Expand folio directory')}
          >
            {tocOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {/* 2 + 3. CENTER PLATE + RIGHT VYUTPATTI VERTICAL SPLIT CONTAINER */}
          <div ref={splitContainerRef} className="flex-1 flex min-w-0 min-h-0">
            {/* 2. CENTER PANE: Shidian-Guji–inspired Manuscript Plate Viewer */}
            <section
              className="flex flex-col min-w-0 min-h-0 relative"
              style={{
                width: `${splitRatio}%`,
                backgroundColor: paperTheme === 'dark' ? '#131418' : '#efeae0',
              }}
            >
              {/* Multi-plate sub-bar (e.g. Folio 19 with 6 illustration plates 24-19..24-24) */}
              {currentFolioPlates.length > 1 && (
                <div
                  className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
                  style={{
                    borderColor: 'rgba(128,128,128,0.2)',
                    backgroundColor: paperTheme === 'dark' ? 'rgba(20,21,26,0.9)' : 'rgba(246,242,233,0.92)',
                  }}
                >
                  <span
                    className="text-[10.5px] font-medium shrink-0 mr-1"
                    style={{ color: paperTheme === 'dark' ? '#a1a1aa' : '#6b5f4f' }}
                  >
                    {t('本葉附圖版：', 'Sub-plates:')}
                  </span>
                  {currentFolioPlates.map((pl, idx) => {
                    const active = idx === activeSubPlateIdx;
                    return (
                      <button
                        key={pl.filename}
                        type="button"
                        onClick={() => {
                          setActiveSubPlateIdx(idx);
                          resetZoomFit();
                        }}
                        className="px-2 py-0.5 rounded-md text-[11px] shrink-0 cursor-pointer transition"
                        style={
                          active
                            ? {
                                backgroundColor: paperTheme === 'dark' ? 'rgba(231,201,138,0.22)' : '#8a5a2b',
                                color: paperTheme === 'dark' ? '#e7c98a' : '#fffaf0',
                                fontWeight: 600,
                              }
                            : {
                                backgroundColor: paperTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                                color: paperTheme === 'dark' ? '#d4d4d8' : '#4a4033',
                              }
                        }
                      >
                        {pl.label || pl.plateCode || `#${idx + 1}`}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Image Viewport (Drag to pan, Ctrl+Wheel to zoom, Double-click to toggle 1:1 / Fit) */}
              <div
                onWheel={handlePlateWheel}
                onPointerDown={currentPlate ? handlePlatePointerDown : undefined}
                onPointerMove={currentPlate ? handlePlatePointerMove : undefined}
                onPointerUp={currentPlate ? handlePlatePointerUp : undefined}
                onDoubleClick={() => (zoomMode === 'fit' ? setZoomActual() : resetZoomFit())}
                className="flex-1 overflow-hidden relative flex items-center justify-center select-none"
                style={{
                  cursor: currentPlate ? (isPanning ? 'grabbing' : 'grab') : 'default',
                }}
              >
                {currentPlate ? (
                  <>
                    {/* Top-left floating subtle archival plate badge */}
                    <div
                      className="absolute top-2.5 left-3 z-10 px-2.5 py-1 rounded-md text-[10.5px] font-mono pointer-events-none"
                      style={{
                        backgroundColor: 'rgba(18, 18, 22, 0.72)',
                        color: '#f4efe4',
                        backdropFilter: 'blur(6px)',
                      }}
                    >
                      {currentPlate.plateCode || currentPlate.filename}
                      {currentPlate.label ? ` · ${currentPlate.label}` : ''}
                    </div>

                    <img
                      src={currentPlate.url}
                      alt={currentPlate.plateCode || book.title}
                      draggable={false}
                      className="transition-transform duration-75 rounded-sm shadow-lg"
                      style={{
                        maxWidth: zoomMode === 'fit' ? '95%' : 'none',
                        maxHeight: zoomMode === 'fit' ? '94%' : 'none',
                        width: zoomMode === 'fit' ? 'auto' : undefined,
                        height: zoomMode === 'fit' ? 'auto' : undefined,
                        objectFit: 'contain',
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomMode === 'fit' ? 1 : zoomScale})`,
                        filter: plateFilterCss || undefined,
                      }}
                    />
                  </>
                ) : (
                  <div className="p-8 text-center max-w-sm space-y-3">
                    <div
                      className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                      style={{ backgroundColor: 'rgba(138, 90, 43, 0.14)', color: '#9a6b38' }}
                    >
                      <ImageIcon className="w-6 h-6" />
                    </div>
                    <div
                      className="text-[13px] font-semibold"
                      style={{ color: paperTheme === 'dark' ? '#f4f4f5' : '#2d241b' }}
                    >
                      {t('本典籍尚未綁定原件圖版', 'No Manuscript Plates Bound Yet')}
                    </div>
                    <p
                      className="text-[11.5px] leading-relaxed m-0"
                      style={{ color: paperTheme === 'dark' ? '#a1a1aa' : '#5e5243' }}
                    >
                      {t(
                        '可直接上傳本機 PDF（將自動轉為高解析圖版）或選取多張掃描圖檔，與右側 Vyutpatti 豎排逐葉對應校勘。',
                        'Upload a local PDF or scanned plate images to align folio-by-folio with Vyutpatti vertical text.',
                      )}
                    </p>
                    <button
                      type="button"
                      disabled={uploadingPlates}
                      onClick={() => uploadInputRef.current?.click()}
                      className="soft-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      {uploadingPlates ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FolderUp className="w-3.5 h-3.5" />
                      )}
                      <span>{t('匯入圖版 PDF / 圖片', 'Import Plates (PDF / Images)')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Shidian-Guji–style Bottom Control Bar */}
              <div
                className="h-11 px-3 border-t flex items-center justify-between gap-2 shrink-0 text-[12px]"
                style={{
                  borderColor: 'rgba(128,128,128,0.22)',
                  backgroundColor: paperTheme === 'dark' ? '#191a1f' : '#f7f4ee',
                  color: paperTheme === 'dark' ? '#d4d4d8' : '#3d342a',
                }}
              >
                {/* Folio Pager: < 2/19 > */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clampedFolioIdx <= 0}
                    onClick={() => goToFolio(clampedFolioIdx - 1)}
                    className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
                    title={t('上一葉（←）', 'Previous folio (←)')}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-[12px] px-1 tabular-nums">
                    {clampedFolioIdx + 1} / {folios.length}
                  </span>
                  <button
                    type="button"
                    disabled={clampedFolioIdx >= folios.length - 1}
                    onClick={() => goToFolio(clampedFolioIdx + 1)}
                    className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
                    title={t('下一葉（→）', 'Next folio (→)')}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Zoom & Display Controls: - 100% + | 1:1 | Fit | Contrast | Fullscreen */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!currentPlate}
                    onClick={() => adjustZoom(-0.15)}
                    className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
                    title={t('縮小圖版', 'Zoom out')}
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[11.5px] min-w-[44px] text-center tabular-nums">
                    {zoomMode === 'fit' ? t('適應', 'Fit') : `${Math.round(zoomScale * 100)}%`}
                  </span>
                  <button
                    type="button"
                    disabled={!currentPlate}
                    onClick={() => adjustZoom(0.15)}
                    className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
                    title={t('放大圖版', 'Zoom in')}
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>

                  <span className="w-px h-4 bg-current opacity-15 mx-1" />

                  <button
                    type="button"
                    disabled={!currentPlate}
                    onClick={() => (zoomMode === 'fit' ? setZoomActual() : resetZoomFit())}
                    className="px-1.5 py-0.5 rounded border text-[10.5px] font-mono hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
                    style={{ borderColor: 'rgba(128,128,128,0.35)' }}
                    title={t('切換 1:1 放大檢視 / 適應視窗（亦可雙擊圖版）', 'Toggle 1:1 / Fit (or double-click)')}
                  >
                    {zoomMode === 'fit' ? '1:1' : <RotateCcw className="w-3 h-3" />}
                  </button>

                  <button
                    type="button"
                    disabled={!currentPlate}
                    onClick={() => setHighContrast((v) => !v)}
                    className="px-1.5 py-1 rounded-md text-[10.5px] inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-30"
                    style={
                      highContrast
                        ? { backgroundColor: 'rgba(217, 119, 6, 0.22)', color: '#d97706', fontWeight: 600 }
                        : undefined
                    }
                    title={t('增強墨跡對比度（便於辨識漫漶筆畫）', 'Boost ink contrast for faded strokes')}
                  >
                    <Contrast className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">{t('增強', 'Ink')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!currentPlate}
                    onClick={() => setInvertPlate((v) => !v)}
                    className="px-1.5 py-1 rounded-md text-[10.5px] cursor-pointer transition disabled:opacity-30"
                    style={
                      invertPlate
                        ? { backgroundColor: 'rgba(99, 102, 241, 0.22)', color: '#818cf8', fontWeight: 600 }
                        : undefined
                    }
                    title={t('反相檢視（黑底白字）', 'Invert colors')}
                  >
                    {t('反相', 'Inv')}
                  </button>

                  <button
                    type="button"
                    disabled={!currentPlate}
                    onClick={() => setFullscreenPlate(true)}
                    className="p-1.5 rounded-md hover:bg-black/10 disabled:opacity-30 cursor-pointer transition"
                    title={t('全螢幕檢視原件圖版', 'Fullscreen plate viewer')}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </section>

            {/* Resizable Split Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              onMouseDown={() => setDraggingSplit(true)}
              className="w-1.5 shrink-0 cursor-col-resize relative group transition-colors"
              style={{
                backgroundColor: draggingSplit ? 'var(--accent)' : 'var(--border-hairline)',
              }}
              title={t('左右拖曳調整圖版與豎排比例', 'Drag to resize plate & vertical panes')}
            >
              <div className="absolute inset-y-0 -left-1 -right-1" />
            </div>

            {/* 3. RIGHT PANE: Vyutpatti Native Vertical Ancient-Book Edition (逐列對應古籍原文) */}
            <section
              className="flex-1 flex flex-col min-w-0 min-h-0"
              style={{ backgroundColor: 'var(--bg-surface, rgba(16,17,22,0.55))' }}
            >
              {/* Right Pane Header */}
              <div
                className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {currentFolio ? `第 ${currentFolio.folioLabel} 葉 · Vyutpatti 豎排` : 'Vyutpatti 豎排'}
                    </span>
                    <span
                      className="text-[10.5px] px-1.5 py-0.5 rounded font-mono"
                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                    >
                      {t('右起逐列對應', 'RTL Column-Aligned')}
                    </span>
                  </div>
                  {currentFolio?.section && (
                    <div
                      className="text-[11px] mt-0.5 truncate script-safe"
                      style={{ color: 'var(--text-muted)' }}
                      title={currentFolio.section}
                    >
                      {currentFolio.section}
                    </div>
                  )}
                </div>

                {/* Half-leaf filter (full spread vs a面 vs b面) */}
                {hasBothHalves && (
                  <div
                    className="inline-flex items-center rounded-lg p-0.5 border text-[11px] shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {(
                      [
                        { id: 'both', label: t('全葉 a+b', 'Full') },
                        { id: 'right', label: t('右半 a', 'Right a') },
                        { id: 'left', label: t('左半 b', 'Left b') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setHalfFilter(opt.id)}
                        className="px-2 py-0.5 rounded-md cursor-pointer transition"
                        style={
                          halfFilter === opt.id
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                            : { color: 'var(--text-muted)' }
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Vyutpatti Vertical Canvas */}
              <div className={`flex-1 overflow-auto p-4 flex flex-col justify-center ${activeThemeMeta.cls}`}>
                {currentFolio ? (
                  <div className="w-full overflow-x-auto pb-1">
                    <WoodblockFolioSpread
                      book={book}
                      folio={currentFolio}
                      selectedColumnId={selectedColumn?.col.id || null}
                      onSelectColumn={handleSelectColumn}
                      alwaysShowColumnBadges
                      halfFilter={halfFilter}
                      compact
                    />
                  </div>
                ) : null}

                <div
                  className="text-center text-[11px] mt-2.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t(
                    '點擊任一豎列即可高亮校勘、即時修訂錄文，並自動定位下方對應之萊比錫標註',
                    'Click any vertical column to inspect/edit transcription and filter the Leipzig glosses below',
                  )}
                </div>
              </div>

              {/* Selected Column Collation Inspector & Quick-Edit Drawer */}
              {selectedColumn && (
                <div
                  className="border-t px-4 py-3 space-y-2.5 shrink-0"
                  style={{
                    borderColor: 'var(--border-accent)',
                    backgroundColor: 'rgba(231, 201, 138, 0.06)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded"
                        style={{ backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }}
                      >
                        {selectedColumn.col.label || selectedColumn.col.id}
                      </span>
                      {selectedColumn.col.folioRef && (
                        <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {selectedColumn.col.folioRef}
                        </span>
                      )}
                      {saveFeedback && (
                        <span className="text-[11px] font-medium" style={{ color: '#6ee7b7' }}>
                          ✓ {saveFeedback}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyColumn(selectedColumn.col)}
                        className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                      >
                        {copiedColId === selectedColumn.col.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{t('複製', 'Copy')}</span>
                      </button>

                      {onOpenTangutGloss && (
                        <button
                          type="button"
                          onClick={() => onOpenTangutGloss(selectedColumn.col.text)}
                          className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                          title={t('將本列西夏文送入萊比錫標註器重新分析', 'Send this column to Tangut Glosser')}
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{t('標註器', 'Gloss')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (!editingCol) {
                            setDraftText(selectedColumn.col.text || '');
                            setDraftSubText(selectedColumn.col.subText || '');
                            setDraftLabel(selectedColumn.col.label || '');
                          }
                          setEditingCol((v) => !v);
                        }}
                        className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                        style={
                          editingCol
                            ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }
                            : undefined
                        }
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{editingCol ? t('取消編輯', 'Cancel') : t('修訂錄文', 'Edit')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          glossSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }
                        className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                        title={t('捲動至下方對應之萊比錫標註', 'Scroll to Leipzig gloss below')}
                      >
                        <ArrowDown className="w-3 h-3" />
                        <span>{t('看標註', 'Glosses')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedColumn(null);
                          setEditingCol(false);
                        }}
                        className="ghost-btn p-1 cursor-pointer"
                        title={t('關閉列檢視', 'Close inspector')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {editingCol ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          className="flex-1 min-w-[200px] rounded-lg px-3 py-1.5 text-[16px] border outline-none script-safe"
                          style={{
                            fontFamily: '"TangutN4694", "VyutpattiCJKExt", serif',
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-accent)',
                            color: 'var(--text-primary)',
                          }}
                          placeholder={t('輸入校訂後的西夏文錄文…', 'Edit Tangut column transcription…')}
                        />
                        <input
                          type="text"
                          value={draftLabel}
                          onChange={(e) => setDraftLabel(e.target.value)}
                          className="w-20 rounded-lg px-2 py-1.5 text-[12px] font-mono border outline-none"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-primary)',
                          }}
                          placeholder="列號"
                          title={t('列次標籤（如 2a1）', 'Column label (e.g. 2a1)')}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                          <span style={{ color: 'var(--text-muted)' }}>{t('校勘符號：', 'Marks:')}</span>
                          {[
                            { sym: '□', tip: '殘缺字框' },
                            { sym: '【】', tip: '雙行小注' },
                            { sym: '〈〉', tip: '擬補字' },
                            { sym: '〔〕', tip: '衍文刪削' },
                          ].map((m) => (
                            <button
                              key={m.sym}
                              type="button"
                              onClick={() => setDraftText((prev) => prev + m.sym)}
                              className="px-1.5 py-0.5 rounded border cursor-pointer hover:opacity-100 opacity-85"
                              style={{
                                borderColor: 'var(--border-hairline)',
                                backgroundColor: 'var(--bg-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                              title={m.tip}
                            >
                              {m.sym}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={savingCol}
                          onClick={() => void handleSaveColumnEdit()}
                          className="soft-cta inline-flex items-center gap-1.5 px-3 py-1 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {savingCol ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                          <span>{t('儲存至本機錄文', 'Save Collation')}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="text-[19px] tracking-wider leading-relaxed script-safe select-text"
                      style={{
                        fontFamily: '"TangutN4694", "VyutpattiCJKExt", serif',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {selectedColumn.col.text}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ====================================================================
          LOWER FULL-WIDTH REGION: Leipzig Interlinear Glossing (萊比錫標注法)
         ==================================================================== */}
      {book && (
        <section
          ref={glossSectionRef}
          className="rounded-2xl border p-4 sm:p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            backdropFilter: 'blur(var(--glass-blur))',
            WebkitBackdropFilter: 'blur(var(--glass-blur))',
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h2 className="text-[14.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                {t('萊比錫逐詞標註（Leipzig Interlinear Glossing）', 'Leipzig Interlinear Glossing')}
              </h2>
              <span className="text-[11.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                {displayedEntries.length} / {orderedBookEntries.length} {t('條', 'entries')}
              </span>

              {selectedColumn && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedColumn(null);
                    setEditingCol(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.18)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>
                    {t('已定位：', 'Focused: ')}葉{selectedColumn.folio.folioLabel} ·{' '}
                    {selectedColumn.col.label || selectedColumn.col.id}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  value={glossQuery}
                  onChange={(e) => setGlossQuery(e.target.value)}
                  placeholder={t('檢索西夏字、擬音或譯文…', 'Filter glosses…')}
                  className="rounded-lg pl-8 pr-2.5 py-1 text-[11.5px] border outline-none w-48 sm:w-56"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="flex items-center gap-1 text-[11.5px]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedColumn(null);
                    setEditingCol(false);
                    setGlossScope('folio');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition"
                  style={
                    !selectedColumn && glossScope === 'folio'
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                      : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                  }
                >
                  <BookOpen className="w-3 h-3" />
                  <span>
                    {t('當前葉', 'Current Folio')}
                    {currentFolio ? `（葉${currentFolio.folioLabel}）` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedColumn(null);
                    setEditingCol(false);
                    setGlossScope('all');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition"
                  style={
                    !selectedColumn && glossScope === 'all'
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                      : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                  }
                >
                  <Layers className="w-3 h-3" />
                  <span>
                    {t('全書全部', 'All')} ({orderedBookEntries.length})
                  </span>
                </button>
              </div>
            </div>
          </div>

          {displayedEntries.length === 0 ? (
            <div
              className="rounded-xl p-8 text-center text-xs"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              {t('此葉或篩選條件下尚無對應之萊比錫標註條目。', 'No matching Leipzig gloss entries for this selection.')}
            </div>
          ) : (
            <div className="space-y-3.5">
              {displayedEntries.map((entry) => {
                const meta = entryMetaByKey.get(entry.key);
                const isSelectedEntry = Boolean(
                  selectedColumn && selectedColumn.col.entryKeys.includes(entry.key),
                );
                return (
                  <div
                    key={entry.key}
                    className="rounded-xl p-4 space-y-2.5 transition"
                    style={{
                      backgroundColor: isSelectedEntry
                        ? 'rgba(231, 201, 138, 0.07)'
                        : 'rgba(255, 255, 255, 0.022)',
                      border: `1px solid ${isSelectedEntry ? 'var(--border-accent)' : 'var(--border-hairline)'}`,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {meta && (
                          <button
                            type="button"
                            onClick={() => {
                              if (meta.folioIdx !== clampedFolioIdx) {
                                setActiveFolioIndex(meta.folioIdx);
                                setActiveSubPlateIdx(0);
                                resetZoomFit();
                              }
                              setSelectedColumn({ col: meta.col, folio: meta.folio });
                              setDraftText(meta.col.text || '');
                              setDraftSubText(meta.col.subText || '');
                              setDraftLabel(meta.col.label || '');
                              setEditingCol(false);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="font-mono font-semibold px-2 py-0.5 rounded cursor-pointer transition hover:opacity-90"
                            style={{
                              backgroundColor: 'rgba(231, 201, 138, 0.16)',
                              color: 'var(--accent)',
                            }}
                            title={t('點擊跳回上方寫本圖版與豎排對應列', 'Jump to matching plate & vertical column above')}
                          >
                            葉{meta.folio.folioLabel} · {meta.col.label || meta.col.id}
                          </button>
                        )}
                        <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {entry.sentences[0]?.num || entry.sourceDoc}
                        </span>
                        {entry.status && (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded font-mono"
                            style={
                              entry.status === 'verified'
                                ? { backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }
                                : { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }
                            }
                          >
                            {entry.status === 'verified' ? 'Verified' : 'Draft'}
                          </span>
                        )}
                        {entry.reviewerNote && (
                          <span className="truncate max-w-[520px]" style={{ color: 'var(--text-muted)' }}>
                            · {entry.reviewerNote}
                          </span>
                        )}
                      </div>
                    </div>

                    <MarkdownRenderer content={entry.markdown} />
                  </div>
                );
              })}
            </div>
          )}

          {book.citation && (
            <div
              className="text-[11px] pt-2 border-t"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            >
              {book.citation}
            </div>
          )}
        </section>
      )}

      {/* Fullscreen Plate Lightbox Modal */}
      {fullscreenPlate && currentPlate && (
        <div
          className="fixed inset-0 z-50 flex flex-col"
          style={{ backgroundColor: 'rgba(10, 11, 14, 0.94)', backdropFilter: 'blur(8px)' }}
        >
          <div
            className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0"
            style={{ borderColor: 'rgba(255,255,255,0.1)', color: '#f4f4f5' }}
          >
            <div className="flex items-center gap-3 min-w-0 text-[12.5px]">
              <span className="font-semibold truncate">{book?.title}</span>
              <span className="font-mono text-[11.5px] opacity-75">
                {currentPlate.plateCode || currentPlate.filename}
                {currentPlate.label ? ` · ${currentPlate.label}` : ''}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={clampedFolioIdx <= 0}
                onClick={() => goToFolio(clampedFolioIdx - 1)}
                className="px-2 py-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer inline-flex items-center gap-1 text-xs"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{t('上一葉', 'Prev')}</span>
              </button>
              <span className="font-mono text-xs px-1">
                {clampedFolioIdx + 1} / {folios.length}
              </span>
              <button
                type="button"
                disabled={clampedFolioIdx >= folios.length - 1}
                onClick={() => goToFolio(clampedFolioIdx + 1)}
                className="px-2 py-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer inline-flex items-center gap-1 text-xs"
              >
                <span>{t('下一葉', 'Next')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="w-px h-4 bg-white/15 mx-1" />
              <button
                type="button"
                onClick={() => adjustZoom(-0.2)}
                className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetZoomFit}
                className="px-2 py-1 rounded hover:bg-white/10 text-xs font-mono cursor-pointer"
              >
                {zoomMode === 'fit' ? 'Fit' : `${Math.round(zoomScale * 100)}%`}
              </button>
              <button
                type="button"
                onClick={() => adjustZoom(0.2)}
                className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFullscreenPlate(false)}
                className="ml-2 p-1.5 rounded hover:bg-white/10 cursor-pointer"
                title={t('退出全螢幕（Esc）', 'Exit fullscreen (Esc)')}
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onWheel={handlePlateWheel}
            onPointerDown={handlePlatePointerDown}
            onPointerMove={handlePlatePointerMove}
            onPointerUp={handlePlatePointerUp}
            onDoubleClick={() => (zoomMode === 'fit' ? setZoomActual() : resetZoomFit())}
            className="flex-1 overflow-hidden flex items-center justify-center select-none"
            style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
          >
            <img
              src={currentPlate.url}
              alt={currentPlate.plateCode || 'Manuscript Plate'}
              draggable={false}
              style={{
                maxWidth: zoomMode === 'fit' ? '94vw' : 'none',
                maxHeight: zoomMode === 'fit' ? '88vh' : 'none',
                objectFit: 'contain',
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomMode === 'fit' ? 1 : zoomScale})`,
                filter: plateFilterCss || undefined,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
