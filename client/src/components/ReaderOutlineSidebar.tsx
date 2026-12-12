import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  ListTree,
  RefreshCw,
  Search,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
import type { DocumentRecord, OutlineItem } from '../types';

interface OutlineTreeNode {
  item: OutlineItem;
  children: OutlineTreeNode[];
}

interface ReaderOutlineSidebarProps {
  doc: DocumentRecord;
  currentVisibleParaId: string | null;
  activeParagraphId: string | null;
  hasApiKey: boolean;
  generatingOutline: boolean;
  outlineError: string;
  onGenerateAiOutline: () => Promise<void>;
  onJumpToParagraph: (paragraphId: string) => void;
  onRemoveBookmark: (paragraphId: string) => Promise<void>;
  onClose: () => void;
  onOpenSettings: () => void;
}

function cleanText(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferNumberedLevel(text: string): (1 | 2 | 3 | 4) | null {
  const s = cleanText(text);
  if (!s || s.length > 140) return null;
  if (/^\d+\.\d+\.\d+\.\d+[\s.)、:：]/.test(s)) return 4;
  if (/^\d+\.\d+\.\d+[\s.)、:：]/.test(s)) return 3;
  if (/^\d+\.\d+[\s.)、:：]/.test(s)) return 2;
  if (/^(?:chapter|part|section|appendix|§)\s*[0-9ivxlcdm]+/i.test(s)) return 1;
  if (/^(?:[IVXLCDM]+\.|第[一二三四五六七八九十百\d]+[章部篇])\s*/.test(s)) return 1;
  if (/^(?:[一二三四五六七八九十]+、|\d+\.\s+\S)/.test(s) && s.length <= 90) return 1;
  if (/^(?:（[一二三四五六七八九十\d]+）|第[一二三四五六七八九十\d]+節|\([a-z0-9]+\)\s+)/i.test(s) && s.length <= 90) {
    return 2;
  }
  return null;
}

function buildLocalHeuristicOutline(doc: DocumentRecord): OutlineItem[] {
  const out: OutlineItem[] = [];
  for (const p of doc.paragraphs) {
    const zh = cleanText(p.translation || '');
    const src = cleanText(p.source || '');
    if (p.kind === 'heading') {
      const lvl = Math.min(Math.max(p.headingLevel || 1, 1), 4) as 1 | 2 | 3 | 4;
      const inferred = inferNumberedLevel(src) || inferNumberedLevel(zh);
      out.push({
        id: `local-ol-${p.id}`,
        paragraphId: p.id,
        paragraphIndex: p.index,
        title: zh || src || `段落 §${p.index + 1}`,
        sourceTitle: src && zh && src !== zh ? src : undefined,
        level: inferred ?? lvl,
        source: 'heuristic',
      });
      continue;
    }
    const primary = zh || src;
    if (primary.length > 0 && primary.length <= 100 && !/[。！？.!?]$/.test(primary)) {
      const inferred = inferNumberedLevel(src) || inferNumberedLevel(zh);
      if (inferred) {
        out.push({
          id: `local-ol-${p.id}`,
          paragraphId: p.id,
          paragraphIndex: p.index,
          title: zh || src,
          sourceTitle: src && zh && src !== zh ? src : undefined,
          level: inferred,
          source: 'heuristic',
        });
      }
    }
  }
  return out;
}

function buildOutlineTree(items: OutlineItem[]): OutlineTreeNode[] {
  const roots: OutlineTreeNode[] = [];
  const stack: OutlineTreeNode[] = [];

  for (const item of items) {
    const node: OutlineTreeNode = { item, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].item.level >= item.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }
  return roots;
}

function findAncestorIds(
  nodes: OutlineTreeNode[],
  targetId: string,
  path: string[] = [],
): string[] | null {
  for (const n of nodes) {
    if (n.item.id === targetId) return path;
    if (n.children.length > 0) {
      const found = findAncestorIds(n.children, targetId, [...path, n.item.id]);
      if (found) return found;
    }
  }
  return null;
}

export function ReaderOutlineSidebar({
  doc,
  currentVisibleParaId,
  activeParagraphId,
  hasApiKey,
  generatingOutline,
  outlineError,
  onGenerateAiOutline,
  onJumpToParagraph,
  onRemoveBookmark,
  onClose,
  onOpenSettings,
}: ReaderOutlineSidebarProps) {
  const [tab, setTab] = useState<'toc' | 'bookmarks'>('toc');
  const [bookmarkFilter, setBookmarkFilter] = useState<'bookmarks' | 'all_marked'>('bookmarks');
  const [bookmarkQuery, setBookmarkQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const activeTocRef = useRef<HTMLButtonElement | null>(null);

  // Reset collapse map when switching document
  useEffect(() => {
    setCollapsedIds({});
  }, [doc.id]);

  const outlineItems = useMemo(() => {
    if (doc.outline && doc.outline.length > 0) {
      return doc.outline;
    }
    return buildLocalHeuristicOutline(doc);
  }, [doc]);

  const isAiOutline = Boolean(doc.outline && doc.outline.some((i) => i.source === 'ai'));
  const outlineTree = useMemo(() => buildOutlineTree(outlineItems), [outlineItems]);

  const hasCollapsibleParents = useMemo(() => {
    const check = (nodes: OutlineTreeNode[]): boolean =>
      nodes.some((n) => n.children.length > 0 || check(n.children));
    return check(outlineTree);
  }, [outlineTree]);

  // Compute current reading paragraph index for Scroll-Spy & Progress bar
  const currentParaIndex = useMemo(() => {
    const targetId = currentVisibleParaId || activeParagraphId || doc.readingProgress?.paragraphId;
    if (!targetId) return 0;
    const found = doc.paragraphs.find((p) => p.id === targetId);
    return found ? found.index : 0;
  }, [doc.paragraphs, doc.readingProgress?.paragraphId, currentVisibleParaId, activeParagraphId]);

  const totalParagraphs = doc.paragraphs.length;
  const progressPercent =
    totalParagraphs > 1 ? Math.round((currentParaIndex / (totalParagraphs - 1)) * 100) : totalParagraphs === 1 ? 100 : 0;

  // Scroll-Spy: active outline item is the last section whose paragraphIndex <= currentParaIndex
  const activeOutlineId = useMemo(() => {
    let active: OutlineItem | null = null;
    for (const item of outlineItems) {
      if (item.paragraphIndex <= currentParaIndex) {
        active = item;
      } else {
        break;
      }
    }
    return active?.id || null;
  }, [outlineItems, currentParaIndex]);

  // Auto-expand ancestor chapters of the currently visible section
  useEffect(() => {
    if (!activeOutlineId) return;
    const ancestors = findAncestorIds(outlineTree, activeOutlineId);
    if (ancestors && ancestors.length > 0) {
      setCollapsedIds((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const aid of ancestors) {
          if (next[aid]) {
            delete next[aid];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [activeOutlineId, outlineTree]);

  // Helper: find which chapter/section title a paragraph belongs to
  const findSectionLabelForIndex = (paraIndex: number): string | null => {
    let label: string | null = null;
    for (const item of outlineItems) {
      if (item.paragraphIndex <= paraIndex) {
        label = item.title;
      } else {
        break;
      }
    }
    return label;
  };

  // Bookmarked & noted paragraphs for current doc
  const bookmarkedParagraphs = useMemo(
    () => doc.paragraphs.filter((p) => p.bookmarked),
    [doc.paragraphs],
  );
  const markedParagraphs = useMemo(
    () => doc.paragraphs.filter((p) => p.bookmarked || Boolean(p.userNote?.trim())),
    [doc.paragraphs],
  );

  const visibleBookmarks = useMemo(() => {
    const base = bookmarkFilter === 'bookmarks' ? bookmarkedParagraphs : markedParagraphs;
    const q = bookmarkQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.source.toLowerCase().includes(q) ||
        p.translation.toLowerCase().includes(q) ||
        (p.userNote || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [bookmarkFilter, bookmarkedParagraphs, markedParagraphs, bookmarkQuery]);

  const toggleCollapseNode = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allCollapsed = useMemo(() => {
    const parentIds: string[] = [];
    const walk = (nodes: OutlineTreeNode[]) => {
      for (const n of nodes) {
        if (n.children.length > 0) {
          parentIds.push(n.item.id);
          walk(n.children);
        }
      }
    };
    walk(outlineTree);
    return parentIds.length > 0 && parentIds.every((id) => collapsedIds[id]);
  }, [outlineTree, collapsedIds]);

  const handleToggleAllCollapse = () => {
    if (allCollapsed) {
      setCollapsedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    const walk = (nodes: OutlineTreeNode[]) => {
      for (const n of nodes) {
        if (n.children.length > 0) {
          next[n.item.id] = true;
          walk(n.children);
        }
      }
    };
    walk(outlineTree);
    setCollapsedIds(next);
  };

  const renderTreeNodes = (nodes: OutlineTreeNode[], depth = 0) => {
    return nodes.map((node) => {
      const { item, children } = node;
      const hasChildren = children.length > 0;
      const isCollapsed = Boolean(collapsedIds[item.id]);
      const isActive = activeOutlineId === item.id;

      return (
        <div key={item.id} className="select-none">
          <div
            className="group flex items-start gap-1 rounded-xl transition"
            style={{
              paddingLeft: `${depth * 12 + 4}px`,
              backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
              borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
            }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCollapseNode(item.id);
                }}
                className="mt-1.5 p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0"
                style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
                title={isCollapsed ? '展開小節' : '收合小節'}
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span
                className="mt-2.5 ml-1.5 mr-1 w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: isActive
                    ? 'var(--accent)'
                    : depth === 0
                      ? 'var(--border-strong)'
                      : 'var(--border-subtle)',
                }}
              />
            )}

            <button
              ref={isActive ? activeTocRef : undefined}
              type="button"
              onClick={() => onJumpToParagraph(item.paragraphId)}
              className="flex-1 min-w-0 text-left py-1.5 pr-2 cursor-pointer"
              title={item.summary || item.title}
            >
              <div className="flex items-baseline justify-between gap-1.5">
                <span
                  className={`script-safe leading-snug line-clamp-2 ${
                    item.level === 1
                      ? 'text-[12px] font-semibold'
                      : item.level === 2
                        ? 'text-[11.5px] font-medium'
                        : 'text-[11px]'
                  }`}
                  style={{
                    color: isActive
                      ? 'var(--accent)'
                      : item.level === 1
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {item.title}
                </span>
                <span
                  className="text-[9.5px] font-mono shrink-0 opacity-60"
                  style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
                >
                  §{item.paragraphIndex + 1}
                </span>
              </div>
              {item.sourceTitle && (
                <div
                  className="text-[10px] script-safe truncate mt-0.5 opacity-75"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.sourceTitle}
                </div>
              )}
              {item.summary && (
                <div
                  className="text-[10px] line-clamp-1 mt-0.5 opacity-70"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.summary}
                </div>
              )}
            </button>
          </div>

          {hasChildren && !isCollapsed && (
            <div
              className="ml-2.5 pl-1 border-l space-y-0.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {renderTreeNodes(children, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <aside
      className="glass-panel flex flex-col h-full border-r w-[268px] shrink-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Header + Tabs */}
      <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span
              className="text-xs font-semibold tracking-wide truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              本文導覽與書籤
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            title="收合本文側邊欄"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div
          className="grid grid-cols-2 p-0.5 rounded-full text-[11px] border"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setTab('toc')}
            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-full font-medium transition cursor-pointer"
            style={{
              backgroundColor: tab === 'toc' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'toc' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <ListTree className="w-3 h-3" />
            <span>章節目錄 ({outlineItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bookmarks')}
            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-full font-medium transition cursor-pointer"
            style={{
              backgroundColor: tab === 'bookmarks' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'bookmarks' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <Bookmark className="w-3 h-3" />
            <span>書籤 ({bookmarkedParagraphs.length})</span>
          </button>
        </div>

        {/* Reading Progress Bar */}
        {totalParagraphs > 0 && (
          <div className="space-y-1">
            <div
              className="flex items-center justify-between text-[10px]"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>
                閱讀位置 <strong style={{ color: 'var(--accent)' }}>§{currentParaIndex + 1}</strong> / {totalParagraphs}
              </span>
              <span className="font-mono">{progressPercent}% · 自動記憶</span>
            </div>
            <div
              className="h-1.5 rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(4, progressPercent)}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      {tab === 'toc' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* AI Recognition Action Bar */}
          <div
            className="px-3 py-2 border-b flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                style={{
                  backgroundColor: isAiOutline ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  color: isAiOutline ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {isAiOutline ? 'AI 層級結構' : '自動偵測'}
              </span>
              {hasCollapsibleParents && (
                <button
                  type="button"
                  onClick={handleToggleAllCollapse}
                  className="p-1 rounded hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={allCollapsed ? '展開全部小節' : '收合全部小節'}
                >
                  {allCollapsed ? (
                    <ChevronsUpDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronsDownUp className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={generatingOutline || totalParagraphs === 0}
              onClick={() => void onGenerateAiOutline()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition cursor-pointer disabled:opacity-50 shrink-0"
              style={{
                backgroundColor: isAiOutline ? 'var(--bg-subtle)' : 'var(--cta-bg)',
                color: isAiOutline ? 'var(--accent)' : 'var(--cta-fg)',
                border: isAiOutline ? '1px solid rgba(231, 201, 138, 0.3)' : 'none',
              }}
              title="使用 Gemini AI 深度分析全文結構，自動建立章節與小節的階層關係"
            >
              {generatingOutline ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : isAiOutline ? (
                <RefreshCw className="w-3 h-3" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>
                {generatingOutline ? '識別中…' : isAiOutline ? '重新識別' : 'AI 識別章節'}
              </span>
            </button>
          </div>

          {outlineError && (
            <div
              className="mx-2.5 mt-2 p-2 rounded-xl border text-[11px] space-y-1"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                borderColor: 'rgba(239, 68, 68, 0.3)',
                color: '#fca5a5',
              }}
            >
              <div>{outlineError}</div>
              {!hasApiKey && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="underline cursor-pointer font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  前往設定 Gemini API Key
                </button>
              )}
            </div>
          )}

          {/* Outline Tree List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {generatingOutline && outlineTree.length === 0 ? (
              <div className="py-10 text-center space-y-2" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="w-5 h-5 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
                <div className="text-xs">Gemini 正在梳理章節與小節從屬關係…</div>
              </div>
            ) : outlineTree.length === 0 ? (
              <div
                className="rounded-2xl border p-4 text-center space-y-2.5 mt-2"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
              >
                <ListTree className="w-6 h-6 mx-auto opacity-60" style={{ color: 'var(--accent)' }} />
                <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  尚未偵測到明確章節標題
                </div>
                <p className="text-[11px] leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
                  點擊上方「AI 識別章節」，讓 Gemini 自動分析本文脈絡，建立章節與小節階層目錄。
                </p>
                <button
                  type="button"
                  disabled={generatingOutline || totalParagraphs === 0}
                  onClick={() => void onGenerateAiOutline()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>立即 AI 識別章節</span>
                </button>
              </div>
            ) : (
              renderTreeNodes(outlineTree, 0)
            )}
          </div>
        </div>
      ) : (
        /* Bookmarks & Notes Content Tab */
        <div className="flex-1 flex flex-col min-h-0">
          <div
            className="p-2.5 border-b space-y-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={bookmarkQuery}
                onChange={(e) => setBookmarkQuery(e.target.value)}
                placeholder="篩選書籤原文、譯文或筆記…"
                className="w-full bg-transparent text-[11px] focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {bookmarkQuery && (
                <button
                  type="button"
                  onClick={() => setBookmarkQuery('')}
                  className="cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 text-[10.5px]">
              <button
                type="button"
                onClick={() => setBookmarkFilter('bookmarks')}
                className="px-2 py-1 rounded-lg border font-medium cursor-pointer transition"
                style={{
                  backgroundColor:
                    bookmarkFilter === 'bookmarks' ? 'var(--accent-soft)' : 'transparent',
                  borderColor:
                    bookmarkFilter === 'bookmarks'
                      ? 'rgba(231, 201, 138, 0.38)'
                      : 'var(--border-subtle)',
                  color:
                    bookmarkFilter === 'bookmarks' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                僅書籤 ({bookmarkedParagraphs.length})
              </button>
              <button
                type="button"
                onClick={() => setBookmarkFilter('all_marked')}
                className="px-2 py-1 rounded-lg border font-medium cursor-pointer transition"
                style={{
                  backgroundColor:
                    bookmarkFilter === 'all_marked' ? 'var(--accent-soft)' : 'transparent',
                  borderColor:
                    bookmarkFilter === 'all_marked'
                      ? 'rgba(231, 201, 138, 0.38)'
                      : 'var(--border-subtle)',
                  color:
                    bookmarkFilter === 'all_marked' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                書籤＋筆記 ({markedParagraphs.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {visibleBookmarks.length === 0 ? (
              <div
                className="rounded-2xl border p-4 text-center space-y-2 mt-2"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
              >
                <Bookmark className="w-6 h-6 mx-auto opacity-55" style={{ color: 'var(--accent)' }} />
                <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  {bookmarkQuery ? '找不到符合條件的書籤' : '本篇尚無書籤'}
                </div>
                <p className="text-[11px] leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
                  閱讀時點擊任一段落右上角的書籤圖示，即可將原文、譯文與個人筆記即時收錄至此，點擊卡片即可跳回該段。
                </p>
              </div>
            ) : (
              visibleBookmarks.map((p) => {
                const sectionLabel = findSectionLabelForIndex(p.index);
                const isActive = activeParagraphId === p.id || currentVisibleParaId === p.id;

                return (
                  <div
                    key={p.id}
                    onClick={() => onJumpToParagraph(p.id)}
                    className="group rounded-xl border p-2.5 space-y-1.5 cursor-pointer transition hover:opacity-95"
                    style={{
                      backgroundColor: isActive ? 'var(--bg-active)' : 'var(--bg-subtle)',
                      borderColor: isActive
                        ? 'rgba(231, 201, 138, 0.55)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    {/* Card Header: Para Index + Chapter Label + Remove */}
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Bookmark
                          className="w-3 h-3 shrink-0"
                          style={{
                            color: p.bookmarked ? 'var(--accent)' : 'var(--text-muted)',
                            fill: p.bookmarked ? 'var(--accent)' : 'none',
                          }}
                        />
                        <span
                          className="text-[10.5px] font-mono font-semibold shrink-0"
                          style={{ color: 'var(--accent)' }}
                        >
                          §{p.index + 1}
                        </span>
                        {sectionLabel && (
                          <span
                            className="text-[10px] truncate"
                            style={{ color: 'var(--text-muted)' }}
                            title={sectionLabel}
                          >
                            · {sectionLabel}
                          </span>
                        )}
                      </div>
                      {p.bookmarked && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onRemoveBookmark(p.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0 transition-opacity"
                          style={{ color: 'var(--text-muted)' }}
                          title="取消此段書籤"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* User Note Box (if any) */}
                    {p.userNote?.trim() && (
                      <div
                        className="rounded-lg px-2 py-1.5 text-[11px] leading-relaxed script-safe"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--text-primary)',
                          borderLeft: '2px solid var(--accent)',
                        }}
                      >
                        <div
                          className="inline-flex items-center gap-1 text-[9.5px] font-semibold mb-0.5"
                          style={{ color: 'var(--accent)' }}
                        >
                          <StickyNote className="w-2.5 h-2.5" />
                          <span>我的筆記</span>
                        </div>
                        <div className="line-clamp-4 whitespace-pre-wrap">{p.userNote.trim()}</div>
                      </div>
                    )}

                    {/* Translation Excerpt */}
                    {p.translation && (
                      <p
                        className="text-[11.5px] leading-relaxed line-clamp-3 m-0 script-safe"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {cleanText(p.translation)}
                      </p>
                    )}

                    {/* Original Source Excerpt */}
                    {p.source && (
                      <p
                        className="text-[10.5px] leading-snug line-clamp-2 m-0 script-safe opacity-80"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {cleanText(p.source)}
                      </p>
                    )}

                    {/* Tags */}
                    {p.tags && p.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {p.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded-full text-[9.5px]"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--accent)',
                            }}
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
