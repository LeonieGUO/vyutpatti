import { useEffect, useMemo, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import { BookOpen, Edit3, Layers, Loader2, ScrollText, Sparkles, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import {
  deleteAncientBookApi,
  fetchAncientBookDetailApi,
  fetchAncientBooksApi,
  fetchGlossCorpus,
} from '../api';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  AncientBookSummary,
  GlossCorpusEntry,
} from '../types';
import { AncientBookTypesetterStudio } from './AncientBookTypesetterStudio';
import { AncientBookVerticalViewer } from './AncientBookVerticalViewer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { TangutCorpusTierBadge, TangutCorpusTierNotice } from './TangutCorpusTierBadge';
import { classifyTangutCorpusTier } from '../utils/tangutCorpusTier';

interface AncientBookCorpusPanelProps {
  query?: string;
}

export function AncientBookCorpusPanel({ query = '' }: AncientBookCorpusPanelProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [st, setters] = useFieldState({
    books: [] as AncientBookSummary[], selectedBookId: '', book: null as AncientBookEdition | null,
    entries: [] as GlossCorpusEntry[], loading: true, activeFolioIndex: 0,
    glossScope: 'all' as 'folio' | 'all',
    selectedColumn: null as { col: AncientBookColumn; folio: AncientBookFolio } | null,
    studioOpen: false, studioEditBook: null as AncientBookEdition | null, deletingBookId: null as string | null,
  });
  const { books, selectedBookId, book, entries, loading, activeFolioIndex, glossScope, selectedColumn, studioOpen, studioEditBook, deletingBookId } = st;
  const { setBooks, setSelectedBookId, setBook, setEntries, setLoading, setActiveFolioIndex, setGlossScope, setSelectedColumn, setStudioOpen, setStudioEditBook, setDeletingBookId } = setters;

  const glossListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchAncientBooksApi()
      .then((res) => {
        if (cancelled) return;
        const list = res.books || [];
        setBooks(list);
        if (list.length > 0) {
          setSelectedBookId(list[0].id);
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [setBooks, setLoading, setSelectedBookId]);

  useEffect(() => {
    if (!selectedBookId) return;
    let cancelled = false;
    setLoading(true);
    setSelectedColumn(null);
    void fetchAncientBookDetailApi(selectedBookId)
      .then(async (res) => {
        if (cancelled) return;
        const loadedBook = res.book;
        setBook(loadedBook);
        setActiveFolioIndex(0);
        const corpusRes = await fetchGlossCorpus({
          lang: 'tangut',
          source: loadedBook.sourceDoc,
          limit: 200,
          offset: 0,
        });
        if (!cancelled) {
          setEntries(corpusRes.entries || []);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBookId, setActiveFolioIndex, setBook, setEntries, setLoading, setSelectedColumn]);

  const entryByKey = useMemo(() => {
    const map = new Map<string, GlossCorpusEntry>();
    for (const e of entries) {
      map.set(e.key, e);
    }
    return map;
  }, [entries]);

  // Preserve exact book reading order using the column order from folios
  const orderedBookEntries = useMemo(() => {
    if (!book) return entries;
    const seen = new Set<string>();
    const ordered: GlossCorpusEntry[] = [];
    for (const f of book.folios) {
      for (const col of [...f.rightHalf, ...f.leftHalf]) {
        for (const key of col.entryKeys) {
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
    if (!book || activeFolioIndex < 0) return null;
    const folio = book.folios[activeFolioIndex];
    if (!folio) return null;
    const keys = new Set<string>();
    for (const col of [...folio.rightHalf, ...folio.leftHalf]) {
      for (const k of col.entryKeys) keys.add(k);
    }
    return keys;
  }, [book, activeFolioIndex]);

  const displayedEntries = useMemo(() => {
    let list = orderedBookEntries;
    if (selectedColumn && selectedColumn.col.entryKeys.length > 0) {
      const targetSet = new Set(selectedColumn.col.entryKeys);
      list = list.filter((e) => targetSet.has(e.key));
    } else if (glossScope === 'folio' && currentFolioEntryKeys && currentFolioEntryKeys.size > 0) {
      list = list.filter((e) => currentFolioEntryKeys.has(e.key));
    }
    const q = query.trim().toLowerCase();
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
            ...(s.tokens || []).flatMap((tok) => [tok.gla, tok.glb, tok.glc]),
          ]),
        ]
          .join(' ')
          .toLowerCase();
        return terms.every((term) => blob.includes(term));
      });
    }
    return list;
  }, [orderedBookEntries, selectedColumn, glossScope, currentFolioEntryKeys, query]);

  const handleSelectColumn = (col: AncientBookColumn, folio: AncientBookFolio) => {
    if (selectedColumn?.col.id === col.id) {
      setSelectedColumn(null);
      return;
    }
    setSelectedColumn({ col, folio });
    window.setTimeout(() => {
      glossListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleOpenNewTypesetter = () => {
    setStudioEditBook(null);
    setStudioOpen(true);
  };

  const handleEditCurrentBook = () => {
    if (!book) return;
    setStudioEditBook(book);
    setStudioOpen(true);
  };

  const handleDeleteCurrentBook = async () => {
    if (!book?.isCustom || deletingBookId) return;
    if (
      !(await confirm({
        title: t('刪除自訂古籍排印本', 'Delete Custom Woodblock Edition'),
        message: t(
          `確定要刪除自訂古籍排印本「${book.title}」嗎？`,
          `Delete custom woodblock edition "${book.title}"?`,
        ),
        confirmLabel: t('刪除', 'Delete'),
      }))
    ) {
      return;
    }
    setDeletingBookId(book.id);
    try {
      const res = await deleteAncientBookApi(book.id);
      const nextList = res.books || [];
      setBooks(nextList);
      setSelectedBookId(nextList[0]?.id || '');
      if (nextList.length === 0) setBook(null);
    } finally {
      setDeletingBookId(null);
    }
  };

  if (studioOpen) {
    return (
      <AncientBookTypesetterStudio
        initialBook={studioEditBook}
        onSaved={(saved, updatedBooks) => {
          setBooks(updatedBooks);
          setBook(saved);
          setSelectedBookId(saved.id);
          setActiveFolioIndex(0);
          setSelectedColumn(null);
          setStudioOpen(false);
        }}
        onClose={() => setStudioOpen(false)}
      />
    );
  }

  if (loading && !book) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>載入古籍豎排語料…</span>
      </div>
    );
  }

  if (!book) {
    return (
      <div
        className="rounded-xl p-10 text-center space-y-3 text-xs"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid var(--border-hairline)',
          color: 'var(--text-muted)',
        }}
      >
        <div>尚未匯入古籍豎排典籍。</div>
        <button
          type="button"
          onClick={handleOpenNewTypesetter}
          className="soft-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>自訂錄文排印（古籍豎排調試）</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Book Selector + Custom Typesetter Studio Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {books.map((b) => {
            const active = b.id === selectedBookId;
            const bTier = classifyTangutCorpusTier({ bookId: b.id, sourceDoc: b.title });
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBookId(b.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] cursor-pointer transition"
                style={
                  active
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                }
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span>{b.title}</span>
                <TangutCorpusTierBadge tier={bTier} compact />
                {b.isCustom && (
                  <span
                    className="text-[9.5px] px-1.5 py-0.2 rounded"
                    style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
                  >
                    自訂
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {book.isCustom && (
            <>
              <button
                type="button"
                onClick={handleEditCurrentBook}
                className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
                title="重新開啟排印工作台調整版式或修改錄文"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>編輯排版</span>
              </button>
              <button
                type="button"
                disabled={deletingBookId === book.id}
                onClick={() => void handleDeleteCurrentBook()}
                className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
                style={{ color: '#fca5a5' }}
                title="刪除此自訂古籍排印本"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>刪除</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleOpenNewTypesetter}
            className="soft-cta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer"
            title="無須命令列或 Python 腳本：匯入 .md/.docx/.pdf/.txt 或貼上錄文，即時豎排調試"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>自訂錄文排印</span>
          </button>
        </div>
      </div>

      {/* Verifiability Tier Notice for Selected Vertical Classic */}
      <TangutCorpusTierNotice
        tier={classifyTangutCorpusTier({ bookId: book.id, sourceDoc: `${book.title} ${book.sourceDoc || ''}` })}
        sourceName={book.title}
      />

      {/* 1. Original Text in Traditional Vertical Ancient-Book Format (先展示豎排古籍原文) */}
      <AncientBookVerticalViewer
        book={book}
        activeFolioIndex={activeFolioIndex}
        onChangeFolioIndex={(idx) => {
          setActiveFolioIndex(idx);
          setSelectedColumn(null);
        }}
        selectedColumnId={selectedColumn?.col.id || null}
        onSelectColumn={handleSelectColumn}
      />

      {/* 2. Leipzig Interlinear Glosses Below (下面再正常萊比錫標注法) */}
      <div ref={glossListRef} className="space-y-3 pt-1">
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h3 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
              萊比錫逐詞標註（Leipzig Interlinear Glossing）
            </h3>
            <span className="text-[11.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
              {displayedEntries.length} / {orderedBookEntries.length} 條
            </span>
            {selectedColumn && (
              <button
                type="button"
                onClick={() => setSelectedColumn(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] cursor-pointer"
                style={{
                  backgroundColor: 'rgba(231, 201, 138, 0.16)',
                  color: 'var(--accent)',
                }}
              >
                <span>
                  已定位：葉{selectedColumn.folio.folioLabel} · {selectedColumn.col.label || selectedColumn.col.id}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11.5px]">
            <button
              type="button"
              onClick={() => {
                setSelectedColumn(null);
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
              <span>當前葉標註</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedColumn(null);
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
              <span>全書全部標註 ({orderedBookEntries.length})</span>
            </button>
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
            此條件下尚無對應之萊比錫標註條目。
          </div>
        ) : (
          <div className="space-y-4">
            {displayedEntries.map((entry) => (
              <div
                key={entry.key}
                className="rounded-xl p-4 space-y-2.5"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-medium" style={{ color: 'var(--accent)' }}>
                      {entry.sentences[0]?.num || entry.sourceDoc}
                    </span>
                    {entry.reviewerNote && (
                      <span className="truncate max-w-[460px]" style={{ color: 'var(--text-muted)' }}>
                        · {entry.reviewerNote}
                      </span>
                    )}
                  </div>
                </div>

                <MarkdownRenderer content={entry.markdown} />

                {entry.syntaxNote && (
                  <div
                    className="text-[12px] leading-relaxed px-3 py-2 rounded-lg"
                    style={{
                      backgroundColor: 'rgba(231, 201, 138, 0.05)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span className="font-medium mr-1.5" style={{ color: 'var(--accent)' }}>
                      語法與語文學簡析：
                    </span>
                    {entry.syntaxNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
