import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FileText,
  FolderOpen,
  FolderUp,
  GitCompareArrows,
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
  compileCollationTexPdfApi,
  exportCollationTexApi,
  exportCollationTxtApi,
  fetchCollationManuscriptDetailApi,
  fetchCollationManuscriptsApi,
  fetchGlossCorpus,
  runPlateDualCollateOcrApi,
  updateCollationColumnApi,
  updateCollationColumnsBatchApi,
  uploadCollationPlatesApi,
  type CollationTexExportStats,
} from '../api';
import { useI18n } from '../i18n';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  CollationManuscriptSummary,
  DualCollateResult,
  GlossCorpusEntry,
  ManuscriptPlateEntry,
  ManuscriptPlateManifest,
} from '../types';
import { buildPrintableAncientBookHtml } from '../utils/ancientBookTypesetter';
import { classifyTangutCorpusTier } from '../utils/tangutCorpusTier';
import { WoodblockFolioSpread } from './AncientBookVerticalViewer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { TangutCorpusTierBadge } from './TangutCorpusTierBadge';
import { TangutOcrCollationModal } from './TangutOcrCollationModal';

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

  // Directory view state (Corpus-style catalog shelf)
  const [dirSearch, setDirSearch] = useState('');
  const [dirPlateFilter, setDirPlateFilter] = useState<'all' | 'bound' | 'unbound'>('all');

  // Plate upload state
  const [uploadingPlates, setUploadingPlates] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetBookIdRef = useRef<string>('');

  // Bottom Leipzig Gloss state
  const [glossScope, setGlossScope] = useState<'folio' | 'all'>('folio');
  const [glossQuery, setGlossQuery] = useState('');
  const glossSectionRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  // Dual-Engine OCR (Vyutpatti-Tangut-OCR v4.0 × tangut-mixocr) & XeLaTeX (.tex) export state
  const [runningDualOcr, setRunningDualOcr] = useState(false);
  const [dualOcrResult, setDualOcrResult] = useState<DualCollateResult | null>(null);
  const [dualOcrPlateName, setDualOcrPlateName] = useState('');
  const [dualOcrModalOpen, setDualOcrModalOpen] = useState(false);
  const [dualOcrBanner, setDualOcrBanner] = useState<string | null>(null);
  const [texMenuOpen, setTexMenuOpen] = useState(false);
  const [texMenuPos, setTexMenuPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const texTriggerRef = useRef<HTMLButtonElement | null>(null);
  const texMenuRef = useRef<HTMLDivElement | null>(null);
  const [exportingTex, setExportingTex] = useState(false);
  const [texPreview, setTexPreview] = useState<{
    format: 'tex' | 'txt';
    filename: string;
    tex: string;
    label: string;
    stats?: CollationTexExportStats;
    xelatexAvailable?: boolean;
    config: {
      scope: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute';
      layoutStyle: 'woodblock' | 'table' | 'horizontal' | 'leipzig';
      borderTheme: 'black' | 'red' | 'bamboo';
      fontPreset: 'auto' | 'macos' | 'overleaf' | 'babelstone';
      glossPkg: 'expex' | 'gb4e';
      includeGlosses: boolean;
      includeSubText: boolean;
      showExampleHeader: boolean;
      pageBreakPerFolio: boolean;
      standalone: boolean;
      includeTranslation: boolean;
      includeFolioHeaders: boolean;
      columnGap: number;
      customLines?: Array<{
        page?: number;
        vertical: boolean;
        bbox: [number, number, number, number];
        pageWidth?: number;
        pageHeight?: number;
        text: string;
      }>;
    };
  } | null>(null);
  const [copiedTex, setCopiedTex] = useState(false);
  const [downloadedTex, setDownloadedTex] = useState(false);
  const [compilingPdf, setCompilingPdf] = useState(false);
  const [pdfCompileStatus, setPdfCompileStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // Load manuscript catalog (lands on Corpus-style Catalog Directory by default)
  useEffect(() => {
    let alive = true;
    setLoadingList(true);
    void fetchCollationManuscriptsApi()
      .then((res) => {
        if (!alive) return;
        setManuscripts(res.manuscripts || []);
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
            limit: 5000,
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
      setSaveFeedback(t('已儲存至本機古籍錄文', 'Saved to local vertical edition'));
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

  const triggerPlateUploadForBook = (targetBookId: string) => {
    uploadTargetBookIdRef.current = targetBookId;
    uploadInputRef.current?.click();
  };

  const handleUploadPlates = async (files: FileList | null) => {
    const targetId = uploadTargetBookIdRef.current || book?.id || selectedBookId;
    if (!files || files.length === 0 || !targetId) return;
    setUploadingPlates(true);
    setUploadError(null);
    try {
      const res = await uploadCollationPlatesApi(targetId, Array.from(files), {
        startFolio: 1,
        replaceExisting: true,
      });
      setManuscripts(res.manuscripts || manuscripts);
      if (selectedBookId === targetId) {
        setManifest(res.manifest);
        setActiveSubPlateIdx(0);
      } else {
        setSelectedBookId(targetId);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t('圖版匯入失敗', 'Failed to import plates'));
    } finally {
      setUploadingPlates(false);
      uploadTargetBookIdRef.current = '';
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const returnToDirectory = () => {
    setSelectedBookId('');
    setBook(null);
    setManifest(null);
    setEntries([]);
    setSelectedColumn(null);
    setEditingCol(false);
    setSaveFeedback(null);
    setUploadError(null);
    setFullscreenPlate(false);
  };

  const directoryData = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    const filtered = manuscripts.filter((m) => {
      if (dirPlateFilter === 'bound' && !m.hasPlates) return false;
      if (dirPlateFilter === 'unbound' && m.hasPlates) return false;
      if (!q) return true;
      const hay = [m.id, m.title, m.tangutTitle || '', m.subtitle || '', m.sourceDoc || '', m.citation || '']
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    const bound = filtered.filter((m) => m.hasPlates);
    const unbound = filtered.filter((m) => !m.hasPlates);
    const totalBoundCount = manuscripts.filter((m) => m.hasPlates).length;
    const totalUnboundCount = manuscripts.length - totalBoundCount;
    const totalPlatesAll = manuscripts.reduce((s, m) => s + (m.plateCount || 0), 0);
    return {
      filtered,
      bound,
      unbound,
      totalBoundCount,
      totalUnboundCount,
      totalPlatesAll,
    };
  }, [manuscripts, dirSearch, dirPlateFilter]);

  const handlePrintPdf = () => {
    if (!book) return;
    const html = buildPrintableAncientBookHtml(book);
    const win = window.open('', '_blank', 'width=1180,height=820');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const triggerDownloadBlob = (filename: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Defer revocation so Safari/WebKit never aborts the pending download stream
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const triggerDownloadTex = (filename: string, tex: string) => {
    const isTxt = filename.toLowerCase().endsWith('.txt');
    const blob = new Blob([tex], {
      type: isTxt ? 'text/plain;charset=utf-8' : 'application/x-tex;charset=utf-8',
    });
    triggerDownloadBlob(filename, blob);
    setDownloadedTex(true);
    window.setTimeout(() => setDownloadedTex(false), 1800);
  };

  // Position & dismiss the floating portal-based XeLaTeX export dropdown
  useEffect(() => {
    if (!texMenuOpen) return;
    const updatePosition = () => {
      const btn = texTriggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 336;
      const margin = 12;
      const left = Math.max(margin, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - margin));
      const top = rect.bottom + 8;
      const maxHeight = Math.max(240, window.innerHeight - top - margin);
      setTexMenuPos({ top, left, maxHeight });
    };
    updatePosition();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (texTriggerRef.current?.contains(target) || texMenuRef.current?.contains(target)) return;
      setTexMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTexMenuOpen(false);
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [texMenuOpen]);

  // Allow Escape to close the XeLaTeX Preview Modal
  useEffect(() => {
    if (!texPreview) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTexPreview(null);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [texPreview]);

  const handleRunPlateDualOcr = async () => {
    if (!book || !currentPlate) return;
    setRunningDualOcr(true);
    setUploadError(null);
    try {
      const res = await runPlateDualCollateOcrApi(book.id, currentPlate.filename, {
        mode: 'dual',
        direction: 'v',
        script: 'tangut',
      });
      setDualOcrResult(res);
      setDualOcrPlateName(currentPlate.plateCode || currentPlate.filename);
      setDualOcrModalOpen(true);
      setDualOcrBanner(
        `${res.engine} · 辨識 ${res.summary.lineCount} 列 / ${res.summary.totalChars} 字（共識 ${(res.summary.agreementRate * 100).toFixed(1)}%，待校 ${res.summary.diffChars} 字，耗時 ${res.summary.seconds}s）`,
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t('雙引擎辨識失敗', 'Dual-engine OCR failed'));
    } finally {
      setRunningDualOcr(false);
    }
  };

  const handleApplyDualOcrToFolio = async (
    finalText: string,
    stats: { totalChars: number; agreeChars: number; resolvedDiffs: number; savedFeedback?: number },
  ) => {
    setDualOcrModalOpen(false);
    if (!book || !currentFolio) return;
    const finalizedLines = finalText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const folioCols = [
      ...(halfFilter === 'left' ? [] : currentFolio.rightHalf || []),
      ...(halfFilter === 'right' ? [] : currentFolio.leftHalf || []),
    ];
    if (finalizedLines.length > 0 && folioCols.length > 0) {
      const updates = finalizedLines.slice(0, folioCols.length).map((lineTxt, idx) => ({
        colId: folioCols[idx].id,
        text: lineTxt,
      }));
      try {
        const res = await updateCollationColumnsBatchApi(book.id, updates);
        setBook(res.book);
        setDualOcrBanner(
          `已將雙引擎定稿寫回第 ${currentFolio.folioLabel} 葉（更新 ${res.updatedCount} 列 · 解決 ${stats.resolvedDiffs} 處分歧${stats.savedFeedback ? ` · 已存 ${stats.savedFeedback} 列至本機私密校對集` : ''}）`,
        );
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : t('寫回豎排列失敗', 'Failed to apply columns'));
      }
    }
  };

  const defaultBorderThemeFromPaper = (): 'black' | 'red' | 'bamboo' => {
    if (paperTheme === 'red') return 'red';
    if (paperTheme === 'bamboo') return 'bamboo';
    return 'black';
  };

  const handleExportCollationTex = async (
    scope: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute',
    options?: {
      includeGlosses?: boolean;
      includeSubText?: boolean;
      showExampleHeader?: boolean;
      pageBreakPerFolio?: boolean;
      standalone?: boolean;
      layoutStyle?: 'woodblock' | 'table' | 'horizontal' | 'leipzig';
      borderTheme?: 'black' | 'red' | 'bamboo';
      fontPreset?: 'auto' | 'macos' | 'overleaf' | 'babelstone';
      glossPkg?: 'expex' | 'gb4e';
      directDownload?: boolean;
      customLines?: Array<{
        page?: number;
        vertical: boolean;
        bbox: [number, number, number, number];
        pageWidth?: number;
        pageHeight?: number;
        text: string;
      }>;
      label?: string;
    },
  ) => {
    if (!book) return;
    setTexMenuOpen(false);
    setExportingTex(true);
    setUploadError(null);
    setPdfCompileStatus(null);
    try {
      let ocrLines = options?.customLines;
      if ((scope === 'dual-ocr-flow' || scope === 'dual-ocr-absolute') && !ocrLines) {
        if (!dualOcrResult) {
          setUploadError(t('請先執行「雙引擎對校本葉」再匯出雙引擎排版 .tex。', 'Run Dual-Engine OCR on this plate first.'));
          return;
        }
        ocrLines = dualOcrResult.lines.map((ln) => ({
          page: ln.page,
          vertical: ln.vertical,
          bbox: ln.bbox,
          pageWidth: ln.pageWidth,
          pageHeight: ln.pageHeight,
          text: ln.tokens.map((tk) => tk.selected).join(''),
        }));
      }
      const layoutStyle = options?.layoutStyle || 'woodblock';
      const borderTheme = options?.borderTheme || defaultBorderThemeFromPaper();
      const fontPreset = options?.fontPreset || 'auto';
      const glossPkg = options?.glossPkg || 'expex';
      const includeGlosses = layoutStyle === 'leipzig' ? true : (options?.includeGlosses ?? (scope !== 'book'));
      const includeSubText = options?.includeSubText ?? true;
      const showExampleHeader = options?.showExampleHeader ?? true;
      const pageBreakPerFolio =
        typeof options?.pageBreakPerFolio === 'boolean' ? options.pageBreakPerFolio : layoutStyle !== 'leipzig';
      const standalone = options?.standalone ?? true;

      const res = await exportCollationTexApi(book.id, {
        scope,
        folioNumber: currentFolio?.folioNumber,
        halfFilter: scope === 'book' ? 'both' : halfFilter,
        includeGlosses,
        includeSubText,
        showExampleHeader,
        pageBreakPerFolio,
        standalone,
        layoutStyle,
        borderTheme,
        fontPreset,
        glossPkg,
        sourceName: dualOcrPlateName || currentPlate?.filename || book.id,
        lines: ocrLines,
      });

      if (options?.directDownload) {
        triggerDownloadTex(res.filename, res.tex);
        setDualOcrBanner(
          t(
            `已下載 XeLaTeX 排版檔 ${res.filename}（${res.stats ? `${res.stats.glossCount ? `${res.stats.glossCount} 條標註 · ` : ''}${res.stats.lineCount} 行 · ${res.stats.tangutChars} 西夏字` : '可直接以 xelatex 編譯'}）`,
            `Downloaded ${res.filename}`,
          ),
        );
        return;
      }

      const defaultLabel =
        layoutStyle === 'leipzig'
          ? scope === 'book'
            ? t('全書所有行 · 萊比錫標註 XeLaTeX', 'Full Manuscript Leipzig Glosses XeLaTeX')
            : t('本葉萊比錫標註 XeLaTeX', 'Current Folio Leipzig Glosses XeLaTeX')
          : scope === 'book'
            ? t('全書古籍 XeLaTeX 排版', 'Full Edition XeLaTeX')
            : scope === 'dual-ocr-absolute'
              ? t('雙引擎 1:1 TikZ 座標排版 XeLaTeX', 'Dual-OCR 1:1 TikZ Coordinate XeLaTeX')
              : scope === 'dual-ocr-flow'
                ? t('雙引擎結構化豎排 XeLaTeX', 'Dual-OCR Structured Vertical XeLaTeX')
                : layoutStyle === 'horizontal'
                  ? t('本葉橫排逐列校錄 XeLaTeX', 'Current Folio Horizontal Transcription XeLaTeX')
                  : layoutStyle === 'table'
                    ? t('本葉學術表格豎排 XeLaTeX', 'Current Folio Table Vertical XeLaTeX')
                    : t('本葉古籍版心豎排 XeLaTeX', 'Current Folio Woodblock Spread XeLaTeX');

      setTexPreview({
        format: 'tex',
        filename: res.filename,
        tex: res.tex,
        label: options?.label || defaultLabel,
        stats: res.stats,
        xelatexAvailable: res.xelatexAvailable,
        config: {
          scope,
          layoutStyle,
          borderTheme,
          fontPreset,
          glossPkg,
          includeGlosses,
          includeSubText,
          showExampleHeader,
          pageBreakPerFolio,
          standalone,
          includeTranslation: true,
          includeFolioHeaders: true,
          columnGap: 2,
          customLines: ocrLines,
        },
      });
      setCopiedTex(false);
      setDownloadedTex(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t('匯出 XeLaTeX (.tex) 失敗', 'Failed to export XeLaTeX'));
    } finally {
      setExportingTex(false);
    }
  };

  const handleExportCollationTxt = async (
    scope: 'folio' | 'book',
    options?: {
      showExampleHeader?: boolean;
      includeTranslation?: boolean;
      includeFolioHeaders?: boolean;
      columnGap?: number;
      directDownload?: boolean;
      label?: string;
    },
  ) => {
    if (!book) return;
    setTexMenuOpen(false);
    setExportingTex(true);
    setUploadError(null);
    setPdfCompileStatus(null);
    try {
      const showExampleHeader = options?.showExampleHeader ?? true;
      const includeTranslation = options?.includeTranslation ?? true;
      const includeFolioHeaders = options?.includeFolioHeaders ?? true;
      const columnGap = options?.columnGap ?? 2;

      const res = await exportCollationTxtApi(book.id, {
        scope,
        folioNumber: currentFolio?.folioNumber,
        halfFilter: scope === 'book' ? 'both' : halfFilter,
        showExampleHeader,
        includeTranslation,
        includeFolioHeaders,
        columnGap,
      });

      if (options?.directDownload) {
        triggerDownloadTex(res.filename, res.txt);
        setDualOcrBanner(
          t(
            `已下載空格對齊純文字檔 ${res.filename}（${res.stats ? `${res.stats.glossCount} 條標註 · ${res.stats.lineCount} 行 · ${res.stats.tangutChars} 西夏字` : 'UTF-8'}）`,
            `Downloaded ${res.filename}`,
          ),
        );
        return;
      }

      const defaultLabel =
        scope === 'book'
          ? t('全書所有行 · 空格對齊純文字 (.txt)', 'Full Manuscript · Space-Aligned Text (.txt)')
          : t('本葉 · 空格對齊純文字 (.txt)', 'Current Folio · Space-Aligned Text (.txt)');

      setTexPreview({
        format: 'txt',
        filename: res.filename,
        tex: res.txt,
        label: options?.label || defaultLabel,
        stats: res.stats,
        xelatexAvailable: false,
        config: {
          scope,
          layoutStyle: 'leipzig',
          borderTheme: defaultBorderThemeFromPaper(),
          fontPreset: 'auto',
          glossPkg: 'expex',
          includeGlosses: true,
          includeSubText: true,
          showExampleHeader,
          pageBreakPerFolio: false,
          standalone: true,
          includeTranslation,
          includeFolioHeaders,
          columnGap,
        },
      });
      setCopiedTex(false);
      setDownloadedTex(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t('匯出純文字對齊檔 (.txt) 失敗', 'Failed to export aligned .txt'));
    } finally {
      setExportingTex(false);
    }
  };

  const handleUpdateTexPreviewConfig = (
    patch: Partial<NonNullable<typeof texPreview>['config']> & { format?: 'tex' | 'txt' },
  ) => {
    if (!texPreview) return;
    const nextFormat = patch.format || texPreview.format;
    const next = { ...texPreview.config, ...patch };
    if (nextFormat === 'txt') {
      const txtScope: 'folio' | 'book' = next.scope === 'book' ? 'book' : 'folio';
      void handleExportCollationTxt(txtScope, {
        showExampleHeader: next.showExampleHeader,
        includeTranslation: next.includeTranslation,
        includeFolioHeaders: next.includeFolioHeaders,
        columnGap: next.columnGap,
      });
      return;
    }
    if (patch.layoutStyle === 'leipzig') {
      next.includeGlosses = true;
      if (patch.pageBreakPerFolio === undefined) next.pageBreakPerFolio = false;
    }
    void handleExportCollationTex(next.scope, {
      layoutStyle: next.layoutStyle,
      borderTheme: next.borderTheme,
      fontPreset: next.fontPreset,
      glossPkg: next.glossPkg,
      includeGlosses: next.includeGlosses,
      includeSubText: next.includeSubText,
      showExampleHeader: next.showExampleHeader,
      pageBreakPerFolio: next.pageBreakPerFolio,
      standalone: next.standalone,
      customLines: next.customLines,
    });
  };

  const handleCompileTexPdf = async () => {
    if (!book || !texPreview) return;
    if (!texPreview.config.standalone) {
      setPdfCompileStatus({
        ok: false,
        message: t('目前為「可嵌入片段」模式，請先切換為「完整獨立文檔」後再執行 XeLaTeX 編譯。', 'Switch to Standalone Document mode before compiling PDF.'),
      });
      return;
    }
    setCompilingPdf(true);
    setPdfCompileStatus(null);
    try {
      const { blob, filename, compileMs } = await compileCollationTexPdfApi(book.id, {
        tex: texPreview.tex,
        filename: texPreview.filename,
      });
      triggerDownloadBlob(filename, blob);
      const sec = compileMs ? `${(compileMs / 1000).toFixed(1)}s` : '';
      setPdfCompileStatus({
        ok: true,
        message: t(
          `XeLaTeX 編譯成功，已下載 ${filename}${sec ? `（耗時 ${sec}）` : ''}`,
          `Compiled and downloaded ${filename}${sec ? ` (${sec})` : ''}`,
        ),
      });
    } catch (err) {
      setPdfCompileStatus({
        ok: false,
        message: err instanceof Error ? err.message : t('XeLaTeX 編譯 PDF 失敗', 'XeLaTeX compilation failed'),
      });
    } finally {
      setCompilingPdf(false);
    }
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
        <span>{t('正在載入圖版對校工作台…', 'Loading Plate Collation Workbench…')}</span>
      </div>
    );
  }

  // =========================================================================
  // DIRECTORY SHELF VIEW (Corpus-Style Catalog — when no edition is open)
  // =========================================================================
  if (!selectedBookId) {
    return (
      <div className="max-w-6xl mx-auto space-y-5 pb-12">
        <input
          ref={uploadInputRef}
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => void handleUploadPlates(e.target.files)}
        />

        {/* Directory Header & Search */}
        <div
          className="rounded-2xl p-5 border space-y-4"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            backdropFilter: 'blur(var(--glass-blur))',
            WebkitBackdropFilter: 'blur(var(--glass-blur))',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }}
              >
                <ScrollText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[17px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                    {t('圖版對校 · 典籍目錄', 'Plate Collation · Edition Directory')}
                  </h1>
                  <span
                    className="text-[10.5px] font-mono px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
                  >
                    {t('本機圖版 · 寫本／刻本通用', 'Local Plates · Manuscripts & Prints')}
                  </span>
                </div>
                <p className="text-[12px] mt-1 mb-0" style={{ color: 'var(--text-muted)' }}>
                  {t(
                    `共 ${manuscripts.length} 部古籍豎排典籍 · ${directoryData.totalBoundCount} 部已綁定原件圖版（共 ${directoryData.totalPlatesAll} 幅高解析圖版）。點選任一典籍即可進入三欄圖版對校與下方萊比錫標註。`,
                    `${manuscripts.length} vertical editions · ${directoryData.totalBoundCount} with local plates (${directoryData.totalPlatesAll} high-res plates). Select any edition to open the 3-pane collation workbench.`,
                  )}
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-72 shrink-0">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                placeholder={t('篩選典籍名稱、特藏號或西夏題名…', 'Filter editions, shelfmarks, or Tangut titles…')}
                className="w-full rounded-xl pl-8 pr-3 py-2 text-[12px] border outline-none"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: t('全部典籍', 'All Editions'), count: manuscripts.length, dot: 'var(--accent)' },
                { id: 'bound', label: t('已綁定原件圖版', 'Plates Bound'), count: directoryData.totalBoundCount, dot: '#34d399' },
                { id: 'unbound', label: t('待綁定圖版', 'Awaiting Plates'), count: directoryData.totalUnboundCount, dot: '#a1a1aa' },
              ] as const
            ).map((tab) => {
              const active = dirPlateFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDirPlateFilter(tab.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                  style={
                    active
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                      : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                  }
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: tab.dot }} />
                  <span>{tab.label}</span>
                  <span className="font-mono opacity-75">{tab.count}</span>
                </button>
              );
            })}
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

        {directoryData.filtered.length === 0 ? (
          <div
            className="rounded-2xl p-10 text-center text-xs border"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-muted)',
            }}
          >
            {t(`找不到名稱符合「${dirSearch}」的典籍。`, `No editions match "${dirSearch}".`)}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Shelf 1: Bound with High-Res Plates */}
            {directoryData.bound.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#34d399' }} />
                    <h2 className="text-[13.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                      {t('已綁定原件圖版（開卷即校）', 'Ready for Plate Collation (Plates Bound)')}
                    </h2>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {t('高解析圖版已與葉次逐一對應', 'High-resolution plates aligned folio-by-folio')}
                    </span>
                  </div>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {directoryData.bound.length} {t('部', 'editions')}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {directoryData.bound.map((m) => {
                    const tier = classifyTangutCorpusTier({ bookId: m.id, sourceDoc: `${m.title} ${m.sourceDoc || ''}` });
                    return (
                      <div
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedBookId(m.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedBookId(m.id);
                          }
                        }}
                        className="group rounded-2xl p-4 border flex gap-4 cursor-pointer transition-all hover:-translate-y-[1px]"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'rgba(231, 201, 138, 0.28)',
                          boxShadow: 'var(--shadow-card)',
                        }}
                      >
                        {/* Plate Thumbnail Preview */}
                        <div
                          className="w-24 sm:w-28 h-32 rounded-xl overflow-hidden shrink-0 border flex items-center justify-center"
                          style={{
                            backgroundColor: '#ebe5d8',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          {m.coverPlateUrl ? (
                            <img
                              src={m.coverPlateUrl}
                              alt={m.title}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              loading="lazy"
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 opacity-40" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                className="text-[14px] font-semibold leading-snug m-0 script-safe group-hover:underline"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {m.title}
                              </h3>
                              <ArrowUpRight
                                className="w-4 h-4 shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                                style={{ color: 'var(--accent)' }}
                              />
                            </div>
                            {m.tangutTitle && (
                              <div
                                className="text-[14px] script-safe"
                                style={{ fontFamily: '"TangutN4694", serif', color: 'var(--accent)' }}
                              >
                                {m.tangutTitle}
                              </div>
                            )}
                            {m.subtitle && (
                              <p
                                className="text-[11.5px] leading-relaxed line-clamp-2 m-0"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {m.subtitle}
                              </p>
                            )}
                          </div>

                          <div
                            className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[10.5px]"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="inline-flex items-center gap-1 font-mono font-semibold px-2 py-0.5 rounded"
                                style={{ backgroundColor: 'rgba(52, 211, 153, 0.15)', color: '#6ee7b7' }}
                              >
                                <ImageIcon className="w-3 h-3" />
                                <span>{m.plateCount} 幅圖版</span>
                              </span>
                              <span
                                className="font-mono px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                              >
                                {m.folioCount} 葉 · {m.columnCount} 列
                              </span>
                              {m.entryCount > 0 && (
                                <span
                                  className="font-mono px-1.5 py-0.5 rounded"
                                  style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                                >
                                  {m.entryCount} 條標註
                                </span>
                              )}
                              <TangutCorpusTierBadge tier={tier} compact />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Shelf 2: Corpus Vertical Editions Awaiting Plates */}
            {directoryData.unbound.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent)' }} />
                    <h2 className="text-[13.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                      {t('語料庫豎排典籍（待匯入圖版）', 'Corpus Vertical Editions (Awaiting Plates)')}
                    </h2>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {t('已有豎排錄文與萊比錫標註，可隨時匯入本機 PDF／掃描圖版綁定對校', 'Vertical text & glosses ready; import local PDF or plate images anytime')}
                    </span>
                  </div>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {directoryData.unbound.length} {t('部', 'editions')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {directoryData.unbound.map((m) => {
                    const tier = classifyTangutCorpusTier({ bookId: m.id, sourceDoc: `${m.title} ${m.sourceDoc || ''}` });
                    return (
                      <div
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedBookId(m.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedBookId(m.id);
                          }
                        }}
                        className="group rounded-xl p-4 border flex flex-col justify-between gap-3 cursor-pointer transition hover:-translate-y-[1px]"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.026)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3
                              className="text-[13px] font-semibold leading-snug line-clamp-2 m-0 script-safe group-hover:underline"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {m.title}
                            </h3>
                            <ArrowUpRight
                              className="w-3.5 h-3.5 shrink-0 opacity-35 group-hover:opacity-90 transition mt-0.5"
                              style={{ color: 'var(--accent)' }}
                            />
                          </div>
                          {m.tangutTitle && (
                            <div
                              className="text-[13.5px] truncate script-safe"
                              style={{ fontFamily: '"TangutN4694", serif', color: 'var(--accent)' }}
                            >
                              {m.tangutTitle}
                            </div>
                          )}
                          {m.subtitle && (
                            <p
                              className="text-[11px] leading-relaxed line-clamp-2 m-0"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {m.subtitle}
                            </p>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t text-[10.5px]"
                          style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TangutCorpusTierBadge tier={tier} compact />
                            <span
                              className="font-mono px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                            >
                              {m.folioCount} 葉 · {m.columnCount} 列
                            </span>
                            {m.entryCount > 0 && (
                              <span
                                className="font-mono px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: 'rgba(231, 201, 138, 0.12)', color: 'var(--accent)' }}
                              >
                                {m.entryCount} 條
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={uploadingPlates}
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerPlateUploadForBook(m.id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition hover:opacity-100 opacity-85"
                            style={{
                              backgroundColor: 'rgba(255, 255, 255, 0.06)',
                              color: 'var(--text-primary)',
                            }}
                            title={t('為此典籍匯入本機 PDF 或掃描圖版', 'Import local PDF or plate images for this edition')}
                          >
                            <FolderUp className="w-3 h-3" />
                            <span>{t('匯入圖版', 'Import')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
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

      {/* Top Workbench Breadcrumb & Controls Bar */}
      <div
        className="relative z-20 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
          backdropFilter: 'blur(var(--glass-blur))',
          WebkitBackdropFilter: 'blur(var(--glass-blur))',
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={returnToDirectory}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition hover:opacity-90 shrink-0"
            style={{
              backgroundColor: 'rgba(231, 201, 138, 0.14)',
              color: 'var(--accent)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('返回典籍目錄', 'Edition Directory')}</span>
          </button>

          <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />

          <div className="min-w-0 flex flex-wrap items-center gap-2">
            <h1
              className="text-[13.5px] font-semibold m-0 truncate max-w-[420px] script-safe"
              style={{ color: 'var(--text-primary)' }}
              title={book?.title || ''}
            >
              {book?.title || t('載入中…', 'Loading…')}
            </h1>
            {book?.tangutTitle && (
              <span
                className="text-[14px] hidden md:inline script-safe"
                style={{ fontFamily: '"TangutN4694", serif', color: 'var(--accent)' }}
              >
                {book.tangutTitle}
              </span>
            )}
            {book && (
              <span
                className="text-[10.5px] font-mono px-1.5 py-0.5 rounded shrink-0"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
              >
                {book.folios.length} 葉
                {manifest ? ` · ${manifest.totalPlates} 幅圖版` : ''}
              </span>
            )}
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
            disabled={!book || !currentPlate || runningDualOcr}
            onClick={() => void handleRunPlateDualOcr()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer transition disabled:opacity-40"
            style={{
              backgroundColor: 'rgba(231, 201, 138, 0.18)',
              border: '1px solid var(--border-accent)',
              color: 'var(--accent)',
            }}
            title={t(
              '啟動雙引擎（Vyutpatti-Tangut-OCR v4.0 × tangut-mixocr）對目前原件圖版逐列機器校勘',
              'Run Dual-Engine OCR (Vyutpatti-Tangut-OCR v4.0 × tangut-mixocr) on current plate',
            )}
          >
            {runningDualOcr ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <GitCompareArrows className="w-3.5 h-3.5" />
            )}
            <span>{runningDualOcr ? t('雙引擎校勘中…', 'Collating…') : t('雙引擎對校本葉', 'Dual-OCR Plate')}</span>
          </button>

          <div className="relative">
            <button
              ref={texTriggerRef}
              type="button"
              disabled={!book || exportingTex}
              aria-expanded={texMenuOpen}
              aria-haspopup="menu"
              onClick={() => setTexMenuOpen((v) => !v)}
              className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-40"
              style={
                texMenuOpen
                  ? {
                      borderColor: 'var(--border-accent)',
                      backgroundColor: 'rgba(231, 201, 138, 0.14)',
                      color: 'var(--accent)',
                    }
                  : undefined
              }
              title={t('匯出對齊純文字 (.txt) 或可編譯 XeLaTeX (.tex)', 'Export Space-Aligned Text (.txt) or Standalone XeLaTeX (.tex)')}
            >
              {exportingTex ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCode2 className="w-3.5 h-3.5" />}
              <span>{exportingTex ? t('匯出中…', 'Exporting…') : t('匯出 .tex / .txt', 'Export')}</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${texMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {texMenuOpen &&
              texMenuPos &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  ref={texMenuRef}
                  role="menu"
                  className="fixed w-[336px] rounded-xl border p-1.5 space-y-0.5 text-xs overflow-y-auto"
                  style={{
                    top: `${texMenuPos.top}px`,
                    left: `${texMenuPos.left}px`,
                    maxHeight: `${texMenuPos.maxHeight}px`,
                    zIndex: 9999,
                    backgroundColor: 'var(--bg-surface, #161821)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    boxShadow: '0 22px 54px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(255, 255, 255, 0.05)',
                  }}
                >
                  <div
                    className="px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-semibold"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>{t('空格對齊純文字匯出 (.txt)', 'Space-Aligned Plain Text (.txt)')}</span>
                    <span className="font-mono opacity-80">{t('預覽 / 直下', 'Preview / DL')}</span>
                  </div>

                  {[
                    {
                      key: 'book-aligned-txt',
                      title: t('全書所有行 · 空格對齊純文字 (.txt)', 'Full Manuscript · Aligned Text (.txt)'),
                      desc: t(
                        `原文／分詞／IPA／字義逐欄空格對齊（全本 ${book?.folios.length || 0} 葉 · ${orderedBookEntries.length || '全部'} 條）`,
                        `Space-aligned raw / tokens / IPA / gloss (${book?.folios.length || 0} folios)`,
                      ),
                      badge: 'TXT',
                      run: (directDownload: boolean) =>
                        void handleExportCollationTxt('book', {
                          showExampleHeader: true,
                          includeTranslation: true,
                          includeFolioHeaders: true,
                          columnGap: 2,
                          directDownload,
                        }),
                    },
                    {
                      key: 'folio-aligned-txt',
                      title: t('本葉 · 空格對齊純文字 (.txt)', 'Current Folio · Aligned Text (.txt)'),
                      desc: t('僅匯出目前葉次之原文／分詞／IPA／字義對齊文本', 'Export space-aligned 4-tier text for current folio'),
                      run: (directDownload: boolean) =>
                        void handleExportCollationTxt('folio', {
                          showExampleHeader: true,
                          includeTranslation: true,
                          includeFolioHeaders: true,
                          columnGap: 2,
                          directDownload,
                        }),
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-stretch gap-1 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => item.run(false)}
                        className="flex-1 min-w-0 text-left px-2.5 py-2 cursor-pointer flex flex-col gap-0.5"
                      >
                        <span className="font-medium flex items-center gap-1.5">
                          <span className="truncate">{item.title}</span>
                          {item.badge && (
                            <span
                              className="text-[9.5px] px-1.5 py-0.5 rounded font-semibold shrink-0"
                              style={{
                                backgroundColor: 'rgba(16, 185, 129, 0.18)',
                                color: '#6ee7b7',
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </span>
                        <span className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {item.desc}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.run(true);
                        }}
                        className="px-2 my-1 mr-1 rounded-md hover:bg-white/15 cursor-pointer flex items-center justify-center shrink-0"
                        style={{ color: 'var(--text-secondary)' }}
                        title={t('直接下載 .txt 檔案', 'Download .txt immediately')}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />

                  <div
                    className="px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-semibold"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>{t('可編譯 XeLaTeX 排版匯出', 'Compilable XeLaTeX Export')}</span>
                    <span className="font-mono opacity-80">{t('預覽 / 直下', 'Preview / DL')}</span>
                  </div>

                  {[
                    {
                      key: 'book-all-leipzig-expex',
                      title: t('全書所有行 · 萊比錫標註 (.tex)', 'Full Manuscript · All Leipzig Glosses'),
                      desc: t(
                        `依葉次匯出全本 ${book?.folios.length || 0} 葉 · ${orderedBookEntries.length || '全部'} 條萊比錫逐詞標註`,
                        `Export all ${book?.folios.length || 0} folios · ${orderedBookEntries.length || 'all'} Leipzig glosses in reading order`,
                      ),
                      badge: t('全書標註', 'Full Gloss'),
                      run: (directDownload: boolean) =>
                        void handleExportCollationTex('book', {
                          layoutStyle: 'leipzig',
                          includeGlosses: true,
                          glossPkg: 'expex',
                          showExampleHeader: true,
                          pageBreakPerFolio: false,
                          directDownload,
                        }),
                    },
                    {
                      key: 'folio-woodblock-expex',
                      title: t('本葉古籍版心豎排 + expex (.tex)', 'Folio Woodblock Spread + expex'),
                      desc: t('四周雙邊・魚尾版心・對齊萊比錫標註', 'Double border, banxin spine & Leipzig glosses'),
                      badge: t('版心', 'Spread'),
                      run: (directDownload: boolean) =>
                        void handleExportCollationTex('folio', {
                          layoutStyle: 'woodblock',
                          includeGlosses: true,
                          glossPkg: 'expex',
                          directDownload,
                        }),
                    },
                    {
                      key: 'folio-woodblock-gb4e',
                      title: t('本葉豎排 + 萊比錫 gb4e (.tex)', 'Folio Vertical + gb4e (.tex)'),
                      desc: t('自動於導言區末載入 gb4e + \\noautomath', 'Safe gb4e + \\noautomath preamble order'),
                      run: (directDownload: boolean) =>
                        void handleExportCollationTex('folio', {
                          layoutStyle: 'woodblock',
                          includeGlosses: true,
                          glossPkg: 'gb4e',
                          directDownload,
                        }),
                    },
                    {
                      key: 'folio-horizontal',
                      title: t('本葉橫排逐列校錄 (.tex)', 'Folio Horizontal Critical Edition'),
                      desc: t('論文引文適用 · longtable 逐列編號錄文', 'Numbered longtable lines for papers & theses'),
                      run: (directDownload: boolean) =>
                        void handleExportCollationTex('folio', {
                          layoutStyle: 'horizontal',
                          includeGlosses: true,
                          glossPkg: 'expex',
                          directDownload,
                        }),
                    },
                    {
                      key: 'book-woodblock',
                      title: t('全書古籍版心豎排 (.tex)', 'Full Edition Woodblock (.tex)'),
                      desc: t(
                        `匯出全本 ${book?.folios.length || 0} 葉右起古籍版心豎排`,
                        `Export all ${book?.folios.length || 0} folios RTL woodblock`,
                      ),
                      run: (directDownload: boolean) =>
                        void handleExportCollationTex('book', {
                          layoutStyle: 'woodblock',
                          includeGlosses: false,
                          directDownload,
                        }),
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-stretch gap-1 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => item.run(false)}
                        className="flex-1 min-w-0 text-left px-2.5 py-2 cursor-pointer flex flex-col gap-0.5"
                      >
                        <span className="font-medium flex items-center gap-1.5">
                          <span className="truncate">{item.title}</span>
                          {item.badge && (
                            <span
                              className="text-[9.5px] px-1.5 py-0.5 rounded font-semibold shrink-0"
                              style={{
                                backgroundColor: 'rgba(231, 201, 138, 0.18)',
                                color: 'var(--accent)',
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </span>
                        <span className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {item.desc}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.run(true);
                        }}
                        className="px-2 my-1 mr-1 rounded-md hover:bg-white/15 cursor-pointer flex items-center justify-center shrink-0"
                        style={{ color: 'var(--text-secondary)' }}
                        title={t('直接下載 .tex 檔案', 'Download .tex immediately')}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />

                  <button
                    type="button"
                    role="menuitem"
                    disabled={!dualOcrResult}
                    onClick={() => void handleExportCollationTex('dual-ocr-flow')}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex flex-col gap-0.5"
                  >
                    <span className="font-medium">
                      {t('雙引擎結果 · 結構化豎排 (.tex)', 'Dual-OCR · Structured Vertical (.tex)')}
                    </span>
                    <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {dualOcrResult
                        ? t('由 Vyutpatti-Tangut-OCR v4.4 tex_exporter 生成', 'Generated by Vyutpatti-Tangut-OCR v4.4 tex_exporter')
                        : t('請先點擊左側「雙引擎對校本葉」', 'Run Dual-OCR on this plate first')}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!dualOcrResult}
                    onClick={() => void handleExportCollationTex('dual-ocr-absolute')}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex flex-col gap-0.5"
                  >
                    <span className="font-medium">
                      {t('雙引擎結果 · 1:1 TikZ 座標版面 (.tex)', 'Dual-OCR · 1:1 TikZ Coordinate (.tex)')}
                    </span>
                    <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t('依原圖 bbox 座標 1:1 覆蓋排版', 'Exact pixel bbox positioning via TikZ overlay')}
                    </span>
                  </button>
                </div>,
                document.body,
              )}
          </div>

          <button
            type="button"
            disabled={!book || uploadingPlates}
            onClick={() => book && triggerPlateUploadForBook(book.id)}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-40"
            title={t('為目前典籍上傳本機 PDF 或圖版圖片序列', 'Upload local PDF or plate images for this edition')}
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

      {dualOcrBanner && (
        <div
          className="rounded-xl px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: 'rgba(231, 201, 138, 0.1)',
            border: '1px solid var(--border-accent)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <GitCompareArrows className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate">{dualOcrBanner}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {dualOcrResult && (
              <>
                <button
                  type="button"
                  onClick={() => setDualOcrModalOpen(true)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }}
                >
                  {t('重開校勘台', 'Open Collation Workbench')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportCollationTex('dual-ocr-flow')}
                  className="ghost-btn px-2 py-1 text-[11px] cursor-pointer"
                >
                  {t('流式 .tex', 'Flow .tex')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportCollationTex('dual-ocr-absolute')}
                  className="ghost-btn px-2 py-1 text-[11px] cursor-pointer"
                >
                  {t('1:1 座標 .tex', '1:1 TikZ .tex')}
                </button>
              </>
            )}
            <button type="button" onClick={() => setDualOcrBanner(null)} className="cursor-pointer p-0.5 opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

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
              <span>{t('載入原件圖版與豎排錄文…', 'Loading plates & vertical transcription…')}</span>
            </>
          ) : (
            <span>{t('尚未找到可用的古籍典籍資料。', 'No editions found.')}</span>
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
                      {t('本典籍尚未綁定原件圖版', 'No Original Plates Bound Yet')}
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
                      onClick={() => book && triggerPlateUploadForBook(book.id)}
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
                <button
                  type="button"
                  disabled={exportingTex || orderedBookEntries.length === 0}
                  onClick={() =>
                    void handleExportCollationTex('book', {
                      layoutStyle: 'leipzig',
                      includeGlosses: true,
                      glossPkg: 'expex',
                      showExampleHeader: true,
                      pageBreakPerFolio: false,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition disabled:opacity-40 hover:opacity-90 ml-1"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.16)',
                    border: '1px solid var(--border-accent)',
                    color: 'var(--accent)',
                  }}
                  title={t(
                    `將整部寫本共 ${orderedBookEntries.length} 行萊比錫逐詞標註匯出為可編譯 XeLaTeX (.tex) 或 PDF`,
                    `Export all ${orderedBookEntries.length} Leipzig interlinear glosses of this manuscript to XeLaTeX (.tex) / PDF`,
                  )}
                >
                  {exportingTex ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileCode2 className="w-3 h-3" />}
                  <span>{t('匯出全書萊比錫 .tex', 'Export All Leipzig .tex')}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingTex || orderedBookEntries.length === 0}
                  onClick={() =>
                    void handleExportCollationTxt('book', {
                      showExampleHeader: true,
                      includeTranslation: true,
                      includeFolioHeaders: true,
                      columnGap: 2,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition disabled:opacity-40 hover:opacity-90"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#6ee7b7',
                  }}
                  title={t(
                    `將整部寫本共 ${orderedBookEntries.length} 行萊比錫標註匯出為空格排版對齊純文字檔 (.txt：原文／分詞／IPA／字義)`,
                    `Export all ${orderedBookEntries.length} Leipzig glosses as space-aligned plain text (.txt)`,
                  )}
                >
                  {exportingTex ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
                  <span>{t('匯出全書對齊 .txt', 'Export Aligned .txt')}</span>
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
                            title={t('點擊跳回上方原件圖版與豎排對應列', 'Jump to matching plate & vertical column above')}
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
              alt={currentPlate.plateCode || 'Original Plate'}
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

      {/* Dual-Engine Tangut Machine Collation Workbench Modal */}
      <TangutOcrCollationModal
        open={dualOcrModalOpen}
        sourceName={dualOcrPlateName || currentPlate?.filename || book?.title || 'plate'}
        data={dualOcrResult}
        referenceLines={
          currentFolio
            ? [
                ...(halfFilter === 'left' ? [] : currentFolio.rightHalf || []),
                ...(halfFilter === 'right' ? [] : currentFolio.leftHalf || []),
              ].map((c) => ({ label: c.label || c.id, text: c.text }))
            : undefined
        }
        confirmLabel={t('確認定稿並寫回本葉豎排列', 'Apply Finalized Lines to Current Folio')}
        exportingTex={exportingTex}
        onExportTex={(layoutMode, lines) =>
          void handleExportCollationTex(layoutMode === 'absolute' ? 'dual-ocr-absolute' : 'dual-ocr-flow', {
            customLines: lines,
          })
        }
        onClose={() => setDualOcrModalOpen(false)}
        onConfirm={(finalText, stats) => void handleApplyDualOcrToFolio(finalText, stats)}
      />

      {/* Standalone XeLaTeX (.tex) Export Studio & Local PDF Compiler Modal (Portal) */}
      {texPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 flex items-center justify-center p-4"
            style={{
              zIndex: 9999,
              backgroundColor: 'rgba(15, 23, 42, 0.68)',
              backdropFilter: 'blur(6px)',
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTexPreview(null);
            }}
          >
            <div
              className="w-full max-w-5xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {/* Header */}
              <div
                className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {texPreview.format === 'txt' ? (
                      <FileText className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                      <FileCode2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    )}
                    <h2 className="text-sm font-bold m-0">{texPreview.label}</h2>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/10">
                      {texPreview.filename}
                    </span>
                    {exportingTex && <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent)' }} />}
                  </div>
                  <p className="text-[11px] m-0 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {texPreview.format === 'txt'
                      ? t(
                          '依西夏文全形（2 欄）、東亞漢字（2 欄）與 GX2024.11 組合附加符號（0 欄）精確計算字寬並以空格對齊：一行西夏原文、一行分詞、一行 IPA、一行字義。',
                          'Exact visual-width space alignment (Tangut/CJK=2, combining marks=0, IPA/Latin=1): raw text, segmented tokens, IPA, and gloss.',
                        )
                      : t(
                          '含西夏文 / 藏文 / CJK / IPA 字體自動回退、自動適配頁寬防溢出與萊比錫對齊轉義；可即時切換排版參數，或直接於本機 XeLaTeX 編譯為 PDF。',
                          'Auto Tangut/Tibetan/CJK/IPA font fallbacks, auto-fit width, and brace-safe Leipzig glossing. Tweak options live or compile directly to PDF.',
                        )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTexPreview(null)}
                  className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  title={t('關閉 (Esc)', 'Close (Esc)')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Live Configuration Toolbar (for Folio / Book scopes) */}
              {(texPreview.config.scope === 'folio' || texPreview.config.scope === 'book') && (
                <div
                  className="px-5 py-2.5 border-b flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'rgba(255,255,255,0.025)' }}
                >
                  {/* Output Format (.txt / .tex) */}
                  <div className="inline-flex items-center gap-1.5">
                    <span style={{ color: 'var(--text-muted)' }}>{t('格式', 'Format')}</span>
                    <div
                      className="inline-flex rounded-lg p-0.5 border"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      {(
                        [
                          { id: 'txt', label: '對齊 .txt' },
                          { id: 'tex', label: 'XeLaTeX .tex' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={exportingTex}
                          onClick={() => handleUpdateTexPreviewConfig({ format: opt.id })}
                          className="px-2 py-0.5 rounded-md cursor-pointer transition font-mono"
                          style={
                            texPreview.format === opt.id
                              ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                              : { color: 'var(--text-secondary)' }
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Scope */}
                  <div className="inline-flex items-center gap-1.5">
                    <span style={{ color: 'var(--text-muted)' }}>{t('範圍', 'Scope')}</span>
                    <div
                      className="inline-flex rounded-lg p-0.5 border"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      {(
                        [
                          { id: 'folio', zh: '本葉', en: 'Folio' },
                          { id: 'book', zh: `全書 (${book?.folios.length || 0}葉)`, en: `All (${book?.folios.length || 0})` },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={exportingTex}
                          onClick={() => handleUpdateTexPreviewConfig({ scope: opt.id })}
                          className="px-2 py-0.5 rounded-md cursor-pointer transition"
                          style={
                            texPreview.config.scope === opt.id
                              ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                              : { color: 'var(--text-secondary)' }
                          }
                        >
                          {t(opt.zh, opt.en)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {texPreview.format === 'txt' ? (
                    <>
                      {/* Column Gap */}
                      <div className="inline-flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>{t('欄間空格', 'Gap')}</span>
                        <div
                          className="inline-flex rounded-lg p-0.5 border"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                        >
                          {([2, 3, 4] as const).map((g) => (
                            <button
                              key={g}
                              type="button"
                              disabled={exportingTex}
                              onClick={() => handleUpdateTexPreviewConfig({ columnGap: g })}
                              className="px-2 py-0.5 rounded-md font-mono cursor-pointer transition"
                              style={
                                texPreview.config.columnGap === g
                                  ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                                  : { color: 'var(--text-secondary)' }
                              }
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={texPreview.config.showExampleHeader}
                          disabled={exportingTex}
                          onChange={(e) => handleUpdateTexPreviewConfig({ showExampleHeader: e.target.checked })}
                        />
                        <span>{t('含行號標題', 'Line ID')}</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={texPreview.config.includeFolioHeaders}
                          disabled={exportingTex}
                          onChange={(e) => handleUpdateTexPreviewConfig({ includeFolioHeaders: e.target.checked })}
                        />
                        <span>{t('含葉次標題', 'Folio Headers')}</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={texPreview.config.includeTranslation}
                          disabled={exportingTex}
                          onChange={(e) => handleUpdateTexPreviewConfig({ includeTranslation: e.target.checked })}
                        />
                        <span>{t('含譯文 (\\ft)', 'Translation')}</span>
                      </label>
                    </>
                  ) : (
                    <>
                      {/* Layout Style */}
                      <div className="inline-flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>{t('版式', 'Layout')}</span>
                        <div
                          className="inline-flex rounded-lg p-0.5 border"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                        >
                          {(
                            [
                              { id: 'leipzig', zh: '純萊比錫標註', en: 'Leipzig Only' },
                              { id: 'woodblock', zh: '古籍版心', en: 'Woodblock' },
                              { id: 'table', zh: '學術表格', en: 'Table' },
                              { id: 'horizontal', zh: '橫排校錄', en: 'Horizontal' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={exportingTex}
                              onClick={() => handleUpdateTexPreviewConfig({ layoutStyle: opt.id })}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition"
                              style={
                                texPreview.config.layoutStyle === opt.id
                                  ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                                  : { color: 'var(--text-secondary)' }
                              }
                            >
                              {t(opt.zh, opt.en)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Border Theme (woodblock only) */}
                      {texPreview.config.layoutStyle === 'woodblock' && (
                        <div className="inline-flex items-center gap-1.5">
                          <span style={{ color: 'var(--text-muted)' }}>{t('欄色', 'Ruling')}</span>
                          <div
                            className="inline-flex rounded-lg p-0.5 border"
                            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                          >
                            {(
                              [
                                { id: 'black', zh: '烏絲欄', en: 'Ink' },
                                { id: 'red', zh: '硃絲欄', en: 'Vermilion' },
                                { id: 'bamboo', zh: '竹青欄', en: 'Bamboo' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={exportingTex}
                                onClick={() => handleUpdateTexPreviewConfig({ borderTheme: opt.id })}
                                className="px-2 py-0.5 rounded-md cursor-pointer transition"
                                style={
                                  texPreview.config.borderTheme === opt.id
                                    ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                                    : { color: 'var(--text-secondary)' }
                                }
                              >
                                {t(opt.zh, opt.en)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Font Preset */}
                      <label className="inline-flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>{t('字體', 'Fonts')}</span>
                        <select
                          value={texPreview.config.fontPreset}
                          disabled={exportingTex}
                          onChange={(e) =>
                            handleUpdateTexPreviewConfig({
                              fontPreset: e.target.value as 'auto' | 'macos' | 'overleaf' | 'babelstone',
                            })
                          }
                          className="rounded-md px-2 py-0.5 border text-[11px] cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <option value="auto">{t('自動回退 (通用)', 'Auto Fallback')}</option>
                          <option value="macos">{t('macOS (Noto西夏 + 宋體)', 'macOS (Noto Tangut + Songti)')}</option>
                          <option value="overleaf">{t('Overleaf / TeX Live', 'Overleaf / TeX Live')}</option>
                          <option value="babelstone">{t('BabelStone 專業字體', 'BabelStone Tangut')}</option>
                        </select>
                      </label>

                      {/* Gloss Package */}
                      <div className="inline-flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>{t('標註', 'Gloss')}</span>
                        <div
                          className="inline-flex rounded-lg p-0.5 border"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                        >
                          {(['expex', 'gb4e'] as const).map((pkg) => (
                            <button
                              key={pkg}
                              type="button"
                              disabled={exportingTex}
                              onClick={() => handleUpdateTexPreviewConfig({ glossPkg: pkg })}
                              className="px-2 py-0.5 rounded-md font-mono cursor-pointer transition"
                              style={
                                texPreview.config.glossPkg === pkg
                                  ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)', fontWeight: 600 }
                                  : { color: 'var(--text-secondary)' }
                              }
                            >
                              {pkg}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Toggles */}
                      {texPreview.config.layoutStyle !== 'leipzig' && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={texPreview.config.includeGlosses}
                            disabled={exportingTex}
                            onChange={(e) => handleUpdateTexPreviewConfig({ includeGlosses: e.target.checked })}
                          />
                          <span>{t('附萊比錫標註', 'Include Glosses')}</span>
                        </label>
                      )}
                      {(texPreview.config.layoutStyle === 'leipzig' || texPreview.config.includeGlosses) && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={texPreview.config.showExampleHeader}
                            disabled={exportingTex}
                            onChange={(e) => handleUpdateTexPreviewConfig({ showExampleHeader: e.target.checked })}
                          />
                          <span>{t('含行號原句', 'Line Header')}</span>
                        </label>
                      )}
                      {texPreview.config.layoutStyle !== 'leipzig' && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={texPreview.config.includeSubText}
                            disabled={exportingTex}
                            onChange={(e) => handleUpdateTexPreviewConfig({ includeSubText: e.target.checked })}
                          />
                          <span>{t('含小字夾註', 'Sub-notes')}</span>
                        </label>
                      )}
                      {texPreview.config.scope === 'book' && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={texPreview.config.pageBreakPerFolio}
                            disabled={exportingTex}
                            onChange={(e) => handleUpdateTexPreviewConfig({ pageBreakPerFolio: e.target.checked })}
                          />
                          <span>{t('每葉換頁', 'Pagebreak/Folio')}</span>
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={texPreview.config.standalone}
                          disabled={exportingTex}
                          onChange={(e) => handleUpdateTexPreviewConfig({ standalone: e.target.checked })}
                        />
                        <span>{t('完整獨立文檔', 'Standalone')}</span>
                      </label>
                    </>
                  )}
                </div>
              )}

              {/* Stats & PDF Compile Feedback Bar */}
              {(texPreview.stats || pdfCompileStatus) && (
                <div
                  className="px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'rgba(0,0,0,0.14)' }}
                >
                  {texPreview.stats && (
                    <div className="flex flex-wrap items-center gap-3 font-mono" style={{ color: 'var(--text-secondary)' }}>
                      <span>{texPreview.stats.folioCount} {t('葉', 'folios')}</span>
                      <span>{texPreview.stats.columnCount} {t('列', 'cols')}</span>
                      <span>{texPreview.stats.tangutChars} {t('西夏字', 'Tangut')}</span>
                      <span>{texPreview.stats.glossCount} {t('條標註', 'glosses')}</span>
                      <span>{texPreview.stats.lineCount} {t('行', 'lines')}</span>
                      <span>{(texPreview.stats.byteLength / 1024).toFixed(1)} KB</span>
                    </div>
                  )}
                  <div className="text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                    {texPreview.format === 'txt'
                      ? `UTF-8 Monospace · ${texPreview.filename}`
                      : texPreview.config.standalone
                        ? `xelatex ${texPreview.filename}`
                        : `\\input{${texPreview.filename.replace(/\.tex$/, '')}}`}
                  </div>
                </div>
              )}

              {pdfCompileStatus && (
                <div
                  className="px-5 py-2 border-b text-xs whitespace-pre-wrap max-h-32 overflow-y-auto"
                  style={
                    pdfCompileStatus.ok
                      ? {
                          borderColor: 'rgba(16, 185, 129, 0.3)',
                          backgroundColor: 'rgba(16, 185, 129, 0.12)',
                          color: '#6ee7b7',
                        }
                      : {
                          borderColor: 'rgba(239, 68, 68, 0.3)',
                          backgroundColor: 'rgba(239, 68, 68, 0.12)',
                          color: '#fca5a5',
                        }
                  }
                >
                  {pdfCompileStatus.message}
                </div>
              )}

              {/* Code Preview */}
              <div className="flex-1 overflow-auto p-4" style={{ backgroundColor: 'rgba(0,0,0,0.24)' }}>
                <pre
                  className={
                    texPreview.format === 'txt'
                      ? 'text-[12.5px] leading-relaxed font-mono whitespace-pre m-0'
                      : 'text-[12px] leading-relaxed font-mono whitespace-pre-wrap break-words m-0'
                  }
                  style={{ color: 'var(--text-primary)' }}
                >
                  {texPreview.tex}
                </pre>
              </div>

              {/* Footer Actions */}
              <div
                className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {texPreview.format === 'txt'
                    ? t('建議以等寬字體（如 Sarasa Mono / Noto Sans Mono + Noto Serif Tangut）開啟檢視最佳空格對齊效果。', 'Open with a monospace + Tangut font (e.g. Sarasa Mono / Noto Serif Tangut) for exact column alignment.')
                    : texPreview.xelatexAvailable
                      ? t('已偵測到本機 XeLaTeX，支援一鍵即時編譯 PDF。', 'Local XeLaTeX detected — one-click PDF compilation ready.')
                      : t('下載 .tex 後可上傳 Overleaf（選擇 XeLaTeX 編譯器）或於本機編譯。', 'Upload .tex to Overleaf (XeLaTeX compiler) or compile locally.')}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(texPreview.tex);
                      setCopiedTex(true);
                      window.setTimeout(() => setCopiedTex(false), 1800);
                    }}
                    className="ghost-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
                  >
                    {copiedTex ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>
                      {copiedTex
                        ? t('已複製', 'Copied')
                        : texPreview.format === 'txt'
                          ? t('複製對齊純文字', 'Copy Aligned Text')
                          : t('複製原始碼', 'Copy Source')}
                    </span>
                  </button>

                  {texPreview.format === 'tex' && texPreview.xelatexAvailable && (
                    <button
                      type="button"
                      disabled={compilingPdf || exportingTex || !texPreview.config.standalone}
                      onClick={() => void handleCompileTexPdf()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold cursor-pointer disabled:opacity-45 hover:opacity-90"
                      style={{
                        backgroundColor: 'rgba(231, 201, 138, 0.16)',
                        borderColor: 'var(--border-accent)',
                        color: 'var(--accent)',
                      }}
                      title={
                        texPreview.config.standalone
                          ? t('使用本機 XeLaTeX 安全編譯並下載 PDF', 'Compile locally with XeLaTeX and download PDF')
                          : t('請先勾選「完整獨立文檔」', 'Enable Standalone mode first')
                      }
                    >
                      {compilingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                      <span>{compilingPdf ? t('XeLaTeX 編譯中…', 'Compiling PDF…') : t('編譯並下載 PDF', 'Compile PDF')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => triggerDownloadTex(texPreview.filename, texPreview.tex)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    {downloadedTex ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    <span>
                      {downloadedTex
                        ? t(texPreview.format === 'txt' ? '已下載 .txt' : '已下載 .tex', 'Downloaded')
                        : t(texPreview.format === 'txt' ? '下載 .txt 檔案' : '下載 .tex 檔案', texPreview.format === 'txt' ? 'Download .txt' : 'Download .tex')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
