import { useEffect, useMemo, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  Archive,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Command,
  Database,
  FileText,
  Folder,
  GitBranch,
  Hash,
  Keyboard,
  Languages,
  Library,
  Loader2,
  Maximize2,
  Network,
  ScrollText,
  Search,
  Sparkles,
  StickyNote,
  Sun,
  Type,
  User,
  X,
} from 'lucide-react';
import { searchReaderLibraryApi } from '../api';
import { useI18n } from '../i18n';
import type {
  FolderRecord,
  ReaderDocMetaHit,
  ReaderDocPassageGroup,
  ReaderSearchResult,
} from '../types';
import { splitHighlightSegments } from '../utils/searchNormalize';

interface ReaderSearchModalProps {
  open: boolean;
  initialQuery?: string;
  initialScope?: 'all' | 'metadata' | 'fulltext';
  folders: FolderRecord[];
  onClose: () => void;
  onJumpToDoc: (docId: string, paragraphId?: string) => void;
  onNavigateView?: (viewId: string) => void;
  onCycleTheme?: () => void;
  onToggleFocusMode?: () => void;
}

const MATCH_FIELD_LABELS: Record<
  ReaderDocMetaHit['matchedFields'][number],
  { zh: string; en: string }
> = {
  authors: { zh: '作者', en: 'Author' },
  title: { zh: '題目', en: 'Title' },
  citation: { zh: '書目', en: 'Citation' },
  tags: { zh: '標籤', en: 'Tag' },
  outline: { zh: '章節標題', en: 'Heading' },
};

const MATCH_IN_LABELS: Record<
  ReaderDocPassageGroup['matches'][number]['matchIn'],
  { zh: string; en: string }
> = {
  source: { zh: '原文', en: 'Source' },
  translation: { zh: '譯文', en: 'Translation' },
  gloss: { zh: '萊比錫標註', en: 'Gloss' },
  user_note: { zh: '個人筆記', en: 'My Note' },
  note: { zh: 'Gemini 筆記', en: 'AI Note' },
};

const QUICK_EXAMPLES = [
  '阿底峽',
  'Atisa',
  '十二國',
  '八千頌',
  '名物化',
  'Solonin',
  '姬越',
  '馬洲洋',
];

function HighlightedText({
  text,
  terms,
}: {
  text: string;
  terms: string[];
}) {
  const segs = useMemo(() => splitHighlightSegments(text, terms), [text, terms]);
  return (
    <>
      {segs.map((seg, i) =>
        seg.highlight ? (
          <mark
            key={i}
            className="rounded px-0.5 font-medium"
            style={{
              backgroundColor: 'rgba(231, 201, 138, 0.34)',
              color: 'inherit',
            }}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

export function ReaderSearchModal({
  open,
  initialQuery = '',
  initialScope = 'all',
  folders,
  onClose,
  onJumpToDoc,
  onNavigateView,
  onCycleTheme,
  onToggleFocusMode,
}: ReaderSearchModalProps) {
  const { t } = useI18n();
  const [st, setters] = useFieldState(() => ({
    query: initialQuery, scope: initialScope as 'all' | 'metadata' | 'fulltext', folderId: 'all', loading: false, error: '', result: null as ReaderSearchResult | null,
  }));
  const { query, scope, folderId, loading, error, result } = st;
  const { setQuery, setScope, setFolderId, setLoading, setError, setResult } = setters;
  const inputRef = useRef<HTMLInputElement | null>(null);

  const folderNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of folders) m.set(f.id, f.name);
    return m;
  }, [folders]);

  const quickCommands = useMemo(() => {
    const cmds: Array<{
      id: string;
      label: string;
      hint: string;
      keywords: string;
      icon: typeof BookOpen;
      run: () => void;
    }> = [];
    if (onNavigateView) {
      cmds.push(
        {
          id: 'view-reader',
          label: t('文本閱讀器', 'Bilingual Academic Reader'),
          hint: t('閱讀', 'Reader'),
          keywords: 'reader 閱讀 論文 精讀 pdf',
          icon: BookOpenText,
          run: () => onNavigateView('reader'),
        },
        {
          id: 'view-lexicon',
          label: t('西夏語字詞檢索', 'Tangut Lexicon & Verbinator'),
          hint: t('辭書・佛教・動詞・文海', 'Lexicon · Buddhist · Verbs'),
          keywords: 'lexicon dict dictionary verbinator buddhist 字詞 辭書 詞典 字典 佛教 動詞 文海 反切 韻圖 手寫 韓小忙 李範文 wenhai rhyme',
          icon: BookOpen,
          run: () => onNavigateView('lexicon'),
        },
        {
          id: 'view-corpus',
          label: t('西夏語語料庫', 'Tangut Corpus & Grammar KB'),
          hint: t('語料・豎排・語法', 'Corpus · Classics'),
          keywords: 'corpus 語料 語料庫 古籍 豎排 語法 勘同',
          icon: Library,
          run: () => onNavigateView('corpus'),
        },
        {
          id: 'view-collation',
          label: t('圖版對校', 'Plate Collation'),
          hint: t('原件圖版・豎排・萊比錫', 'Plates · Vertical · Leipzig'),
          keywords: 'collation plate manuscript woodblock 圖版 對校 校勘 寫本 刻本 刊本 豎排 識典 6776',
          icon: ScrollText,
          run: () => onNavigateView('collation'),
        },
        {
          id: 'view-syntax',
          label: t('UD 句法與依存樹', 'UD Syntax & Dependency Trees'),
          hint: 'Grew-match · SVG',
          keywords: 'syntax ud tree grew 句法 依存樹 統計',
          icon: GitBranch,
          run: () => onNavigateView('syntax'),
        },
        {
          id: 'view-catalog',
          label: t('存世西夏文獻總目', 'Extant Tangut Catalogs'),
          hint: t('11 大目錄體系', '11 Catalogs'),
          keywords: 'catalog catalogue 目錄 總目 黑水城 俄藏 babelstone tang inv',
          icon: Archive,
          run: () => onNavigateView('catalog'),
        },
        {
          id: 'view-ime',
          label: t('西夏文在線輸入法', 'Online Tangut IME'),
          hint: t('四角・夏漢・擬音', 'Four-Corner · GHC'),
          keywords: 'ime input 輸入法 四角號碼 夏漢序號',
          icon: Keyboard,
          run: () => onNavigateView('ime'),
        },
        {
          id: 'view-converter',
          label: t('西夏語字體轉換器', 'Tangut Font Converter'),
          hint: 'JYS / TW ↔ Unicode',
          keywords: 'converter font 轉換 轉碼 字體 景永時 jys unicode',
          icon: Type,
          run: () => onNavigateView('converter'),
        },
        {
          id: 'view-gloss',
          label: t('萊比錫標註工作室', 'OCR & Leipzig Gloss Studio'),
          hint: 'Gloss · LaTeX',
          keywords: 'gloss leipzig ocr 標註 萊比錫 梵語 藏語',
          icon: Languages,
          run: () => onNavigateView('gloss'),
        },
        {
          id: 'view-notes',
          label: t('筆記與書籤中心', 'Notes & Bookmarks Hub'),
          hint: t('筆記', 'Notes'),
          keywords: 'notes bookmarks 筆記 書籤',
          icon: StickyNote,
          run: () => onNavigateView('notes'),
        },
        {
          id: 'view-kb',
          label: t('跨文獻知識庫', 'Cross-Document Knowledge Base'),
          hint: 'Citation-Grounded KB',
          keywords: 'kb knowledge 知識庫 問答',
          icon: Database,
          run: () => onNavigateView('kb'),
        },
        {
          id: 'view-review',
          label: t('文獻綜述工作室', 'Literature Review Studio'),
          hint: 'Forschungsgeschichte',
          keywords: 'review 綜述 考釋史',
          icon: Network,
          run: () => onNavigateView('review'),
        },
      );
    }
    if (onToggleFocusMode) {
      cmds.push({
        id: 'action-focus',
        label: t('切換專注精讀模式', 'Toggle Focus Reading Mode'),
        hint: '⌘.',
        keywords: 'focus zen 專注 沉浸 全屏',
        icon: Maximize2,
        run: onToggleFocusMode,
      });
    }
    if (onCycleTheme) {
      cmds.push({
        id: 'action-theme',
        label: t('切換閱讀主題（曜石 / 象牙 / 羊皮）', 'Switch Theme (Obsidian / Ivory / Sepia)'),
        hint: t('主題', 'Theme'),
        keywords: 'theme dark light obsidian ivory sepia 主題 深色 淺色 曜石 象牙 羊皮',
        icon: Sun,
        run: onCycleTheme,
      });
    }
    return cmds;
  }, [onNavigateView, onCycleTheme, onToggleFocusMode, t]);

  const matchedCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quickCommands.slice(0, 8);
    return quickCommands
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.hint.toLowerCase().includes(q) ||
          c.keywords.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [query, quickCommands]);

  useEffect(() => {
    if (!open) return;
    if (initialQuery) setQuery(initialQuery);
    setScope(initialScope);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, initialQuery, initialScope, setQuery, setScope]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResult(null);
      setError('');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchReaderLibraryApi({
          query: trimmed,
          scope,
          folderId: folderId === 'all' ? undefined : folderId,
          maxMatchesPerDoc: scope === 'fulltext' ? 8 : 4,
        });
        if (!cancelled) {
          setResult(res);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '檢索失敗');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, scope, folderId, setError, setLoading, setResult]);

  if (!open) return null;

  const terms = result?.normalizedTerms || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[7vh] px-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.56)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="chrome-surface w-full max-w-3xl max-h-[82vh] rounded-2xl border flex flex-col overflow-hidden"
        style={{
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Bar */}
        <div
          className="flex items-center gap-2.5 px-4 py-3 border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {loading ? (
            <Loader2
              className="w-4 h-4 shrink-0 animate-spin"
              style={{ color: 'var(--accent)' }}
            />
          ) : (
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              '檢索論文、作者、全文關鍵詞，或輸入工具名（如：文海、辭書、主題、專注）…',
              'Search papers, authors, full text, or jump to tools (e.g. Wenhai, Lexicon, Theme, Focus)…',
            )}
            className="flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="ghost-btn p-1 cursor-pointer"
              title={t('清空', 'Clear')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            ESC
          </button>
        </div>

        {/* Scope Tabs + Folder Filter */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b text-xs"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-subtle)',
          }}
        >
          <div className="apple-segmented inline-flex items-center text-[11.5px]">
            {(
              [
                {
                  id: 'all',
                  label: t('全部結果', 'All'),
                  count: result
                    ? result.totalDocumentMatches + result.totalPassageDocs
                    : undefined,
                },
                {
                  id: 'metadata',
                  label: t('論文與專著（作者／題目／標題）', 'Papers & Monographs'),
                  count: result?.totalDocumentMatches,
                },
                {
                  id: 'fulltext',
                  label: t('全庫全文關鍵詞', 'Full-Text Keywords'),
                  count: result?.totalPassageDocs,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setScope(item.id)}
                data-active={scope === item.id}
                className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="text-[10px] opacity-70 font-mono">{item.count}</span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <Folder className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="text-[11.5px] rounded-md px-2 py-1 border bg-transparent focus:outline-none cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <option value="all" style={{ background: '#141416', color: '#e4e4e7' }}>
                {t('全部資料夾', 'All Collections')}
              </option>
              {folders.map((f) => (
                <option
                  key={f.id}
                  value={f.id}
                  style={{ background: '#141416', color: '#e4e4e7' }}
                >
                  {f.name}
                </option>
              ))}
              <option value="uncategorized" style={{ background: '#141416', color: '#e4e4e7' }}>
                {t('未分類', 'Uncategorized')}
              </option>
            </select>
          </div>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
          {error && (
            <div className="text-xs px-3 py-2 rounded-lg bg-rose-500/10 text-rose-400">
              {error}
            </div>
          )}

          {!query.trim() ? (
            <div className="py-4 space-y-5">
              {matchedCommands.length > 0 && (
                <section className="space-y-2">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Command className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>{t('快速跳轉與指令', 'Quick Jump & Commands')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {matchedCommands.map((cmd) => {
                      const Icon = cmd.icon;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          onClick={() => {
                            cmd.run();
                            onClose();
                          }}
                          className="nav-row flex items-center justify-between gap-2 px-3 py-2 text-left border cursor-pointer"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-card)',
                          }}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span
                              className="text-[12.5px] font-medium truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {cmd.label}
                            </span>
                          </span>
                          <span
                            className="text-[10.5px] font-mono shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {cmd.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <div className="text-center space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                <div
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t('跨文獻學術檢索 · 繁簡互通與梵藏變音符號容錯', 'Cross-Library Academic Search · Script & Diacritic Folding')}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  <span className="text-[11px] mr-1" style={{ color: 'var(--text-muted)' }}>
                    {t('快速試搜：', 'Try:')}
                  </span>
                  {QUICK_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setQuery(ex)}
                      className="px-2.5 py-1 rounded-full text-xs border transition hover:opacity-90 cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : result &&
            result.documents.length === 0 &&
            result.groupedPassages.length === 0 &&
            matchedCommands.length === 0 &&
            !loading ? (
            <div className="py-12 text-center space-y-2">
              <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {t(`找不到與「${query.trim()}」相符的論文或全文段落`, `No matches found for "${query.trim()}"`)}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '可嘗試切換「全部資料夾」、縮短關鍵詞，或以英文／拉丁轉寫與中文分別檢索。',
                  'Try searching across All Collections or using shorter keywords.',
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Section 0: Matching Quick Navigation Commands */}
              {matchedCommands.length > 0 && (
                <section className="space-y-1.5">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Command className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>{t('快速跳轉與指令', 'Quick Jump & Commands')}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {matchedCommands.map((cmd) => {
                      const Icon = cmd.icon;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          onClick={() => {
                            cmd.run();
                            onClose();
                          }}
                          className="nav-row inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[12px] font-medium cursor-pointer"
                          style={{
                            borderColor: 'var(--border-accent)',
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                          <span>{cmd.label}</span>
                          <span className="text-[10.5px] font-mono opacity-70">{cmd.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
              {/* Section 1: Matching Papers & Monographs */}
              {(scope === 'all' || scope === 'metadata') &&
                result &&
                result.documents.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        <span>
                          {t(
                            `論文與專著命中（${result.totalDocumentMatches} 篇）`,
                            `Papers & Monographs (${result.totalDocumentMatches})`,
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {result.documents.map((doc) => {
                        const fName = doc.folderId ? folderNameById.get(doc.folderId) : undefined;
                        return (
                          <div
                            key={doc.docId}
                            className="rounded-xl border p-3 transition hover:border-amber-400/40"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-elevated)',
                            }}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  onJumpToDoc(doc.docId);
                                  onClose();
                                }}
                                className="flex-1 text-left cursor-pointer group min-w-0"
                              >
                                <div
                                  className="text-[13px] font-medium leading-snug group-hover:underline"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <HighlightedText text={doc.title} terms={terms} />
                                </div>
                                <div
                                  className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11.5px]"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {doc.authors && (
                                    <span className="inline-flex items-center gap-1">
                                      <User className="w-3 h-3 opacity-75" />
                                      <HighlightedText text={doc.authors} terms={terms} />
                                    </span>
                                  )}
                                  {fName && (
                                    <span className="inline-flex items-center gap-1">
                                      <Folder className="w-3 h-3 opacity-75" />
                                      <span>{fName}</span>
                                    </span>
                                  )}
                                  <span>{doc.paragraphCount} 段</span>
                                </div>
                              </button>

                              <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                                {doc.matchedFields.map((fld) => (
                                  <span
                                    key={fld}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--accent-soft)',
                                      color: 'var(--accent)',
                                    }}
                                  >
                                    {t(MATCH_FIELD_LABELS[fld].zh, MATCH_FIELD_LABELS[fld].en)}
                                  </span>
                                ))}
                              </div>
                            </div>

                            {doc.matchedHeadings.length > 0 && (
                              <div
                                className="mt-2 pt-2 border-t space-y-1"
                                style={{ borderColor: 'var(--border-hairline)' }}
                              >
                                {doc.matchedHeadings.map((h) => (
                                  <button
                                    key={h.paragraphId}
                                    type="button"
                                    onClick={() => {
                                      onJumpToDoc(doc.docId, h.paragraphId);
                                      onClose();
                                    }}
                                    className="w-full text-left flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] transition hover:bg-white/5 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    <Hash
                                      className="w-3 h-3 shrink-0"
                                      style={{ color: 'var(--accent)' }}
                                    />
                                    <span className="truncate flex-1">
                                      <HighlightedText text={h.title} terms={terms} />
                                    </span>
                                    <span
                                      className="text-[10px] font-mono shrink-0"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      §{h.paragraphIndex + 1}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

              {/* Section 2: Full-Text Keyword Matches Grouped by Paper */}
              {(scope === 'all' || scope === 'fulltext') &&
                result &&
                result.groupedPassages.length > 0 && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        <span>
                          {t(
                            `全庫全文關鍵詞命中（涵蓋 ${result.totalPassageDocs} 篇文獻 · 共 ${result.totalPassageHits} 處）`,
                            `Full-Text Matches (${result.totalPassageDocs} documents · ${result.totalPassageHits} occurrences)`,
                          )}
                        </span>
                      </div>
                      <span className="text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        {result.elapsedMs} ms
                      </span>
                    </div>

                    <div className="space-y-3">
                      {result.groupedPassages.map((group) => {
                        const fName = group.folderId
                          ? folderNameById.get(group.folderId)
                          : undefined;
                        return (
                          <div
                            key={group.docId}
                            className="rounded-xl border overflow-hidden"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-elevated)',
                            }}
                          >
                            {/* Document Group Header */}
                            <div
                              className="flex items-center justify-between gap-2 px-3 py-2 border-b"
                              style={{
                                borderColor: 'var(--border-hairline)',
                                backgroundColor: 'var(--bg-subtle)',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onJumpToDoc(group.docId, group.matches[0]?.paragraphId);
                                  onClose();
                                }}
                                className="flex items-center gap-2 min-w-0 text-left cursor-pointer group flex-1"
                              >
                                <FileText
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: 'var(--accent)' }}
                                />
                                <span
                                  className="text-[12.5px] font-medium truncate group-hover:underline"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <HighlightedText text={group.title} terms={terms} />
                                </span>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {fName && (
                                  <span
                                    className="hidden sm:inline text-[10.5px] px-1.5 py-0.5 rounded"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {fName}
                                  </span>
                                )}
                                <span
                                  className="text-[10.5px] font-mono px-1.5 py-0.5 rounded-full font-medium"
                                  style={{
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  {group.totalHits} {t('處', 'hits')}
                                </span>
                              </div>
                            </div>

                            {/* Individual Passage Snippets */}
                            <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                              {group.matches.map((m) => (
                                <button
                                  key={`${group.docId}-${m.paragraphId}-${m.matchIn}`}
                                  type="button"
                                  onClick={() => {
                                    onJumpToDoc(group.docId, m.paragraphId);
                                    onClose();
                                  }}
                                  className="w-full text-left px-3 py-2.5 transition hover:bg-white/[0.04] cursor-pointer group flex items-start gap-2.5"
                                >
                                  <div className="flex flex-col items-start gap-1 shrink-0 pt-0.5 w-16">
                                    <span
                                      className="text-[10.5px] font-mono font-medium"
                                      style={{ color: 'var(--accent)' }}
                                    >
                                      §{m.paragraphIndex + 1}
                                    </span>
                                    <span
                                      className="text-[9.5px] px-1.5 py-0.5 rounded"
                                      style={{
                                        backgroundColor: 'var(--bg-subtle)',
                                        color: 'var(--text-muted)',
                                      }}
                                    >
                                      {t(MATCH_IN_LABELS[m.matchIn].zh, MATCH_IN_LABELS[m.matchIn].en)}
                                    </span>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div
                                      className="text-[12.5px] leading-relaxed break-words"
                                      style={{ color: 'var(--text-secondary)' }}
                                    >
                                      <HighlightedText text={m.snippet} terms={terms} />
                                    </div>
                                    {m.pageRange && (
                                      <div
                                        className="text-[10.5px] mt-1 font-mono"
                                        style={{ color: 'var(--text-muted)' }}
                                      >
                                        {m.pageRange}
                                      </div>
                                    )}
                                  </div>
                                  <ArrowRight
                                    className="w-3.5 h-3.5 shrink-0 mt-1 opacity-0 group-hover:opacity-80 transition-opacity"
                                    style={{ color: 'var(--accent)' }}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
            </>
          )}
        </div>

        {/* Footer Hints */}
        <div
          className="px-4 py-2 border-t flex items-center justify-between text-[11px]"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-muted)',
            backgroundColor: 'var(--bg-subtle)',
          }}
        >
          <span>
            {t(
              '點擊任一結果即可在閱讀器中直接開啟該文獻並跳轉至命中段落',
              'Click any hit to open the paper and jump directly to the matched paragraph',
            )}
          </span>
          <span className="font-mono hidden sm:inline">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
