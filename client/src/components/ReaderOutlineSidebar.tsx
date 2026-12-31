import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  IndentDecrease,
  IndentIncrease,
  Loader2,
  ListTree,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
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
  retryCountdownSec: number | null;
  onCancelAutoRetry: () => void;
  onGenerateAiOutline: (forceManualClick?: boolean) => Promise<void>;
  onSaveManualOutline: (outline: OutlineItem[]) => Promise<void>;
  onJumpToParagraph: (paragraphId: string) => void;
  onRemoveBookmark: (paragraphId: string) => Promise<void>;
  onClose: () => void;
  onOpenSettings: () => void;
  onSwitchToLibrary?: () => void;
  widthPx?: number;
}

const LEVEL_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: '章',
  2: '小節',
  3: '次節',
  4: '細目',
};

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
  if (
    /^(?:（[一二三四五六七八九十\d]+）|第[一二三四五六七八九十\d]+節|\([a-z0-9]+\)\s+|[αβγδεζηθ]\.\s+)/i.test(
      s,
    ) &&
    s.length <= 90
  ) {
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
  retryCountdownSec,
  onCancelAutoRetry,
  onGenerateAiOutline,
  onSaveManualOutline,
  onJumpToParagraph,
  onRemoveBookmark,
  onClose,
  onOpenSettings,
  onSwitchToLibrary,
  widthPx,
}: ReaderOutlineSidebarProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [tab, setTab] = useState<'toc' | 'bookmarks'>('toc');
  const [bookmarkFilter, setBookmarkFilter] = useState<'bookmarks' | 'all_marked'>('bookmarks');
  const [bookmarkQuery, setBookmarkQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const activeTocRef = useRef<HTMLButtonElement | null>(null);

  // Manual outline editing state
  const [editMode, setEditMode] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSourceTitle, setDraftSourceTitle] = useState('');
  const [draftLevel, setDraftLevel] = useState<1 | 2 | 3 | 4>(1);
  const [draftParaNum, setDraftParaNum] = useState(1);

  // Add new outline item form
  const [addingItem, setAddingItem] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSourceTitle, setNewSourceTitle] = useState('');
  const [newLevel, setNewLevel] = useState<1 | 2 | 3 | 4>(2);
  const [newParaNum, setNewParaNum] = useState(1);

  // Reset per-doc UI state when switching document
  useEffect(() => {
    setCollapsedIds({});
    setEditMode(false);
    setEditingItemId(null);
    setAddingItem(false);
  }, [doc.id]);

  const outlineItems = useMemo(() => {
    if (doc.outline && doc.outline.length > 0) {
      return doc.outline;
    }
    return buildLocalHeuristicOutline(doc);
  }, [doc]);

  const isManualOutline = Boolean(
    doc.outlineManuallyEdited || (doc.outline && doc.outline.some((i) => i.source === 'manual')),
  );
  const isAiOutline = Boolean(
    !isManualOutline && doc.outline && doc.outline.some((i) => i.source === 'ai'),
  );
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
    totalParagraphs > 1
      ? Math.round((currentParaIndex / (totalParagraphs - 1)) * 100)
      : totalParagraphs === 1
        ? 100
        : 0;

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
        (p.tags || []).some((tag) => tag.toLowerCase().includes(q)),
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

  const persistManualList = async (nextList: OutlineItem[]) => {
    setSavingManual(true);
    try {
      const sorted = [...nextList].toSorted((a, b) => a.paragraphIndex - b.paragraphIndex);
      await onSaveManualOutline(sorted);
    } finally {
      setSavingManual(false);
    }
  };

  const startEditingItem = (item: OutlineItem) => {
    setAddingItem(false);
    setEditingItemId(item.id);
    setDraftTitle(item.title);
    setDraftSourceTitle(item.sourceTitle || '');
    setDraftLevel(item.level);
    setDraftParaNum(item.paragraphIndex + 1);
  };

  const handleSaveEditedItem = async (itemId: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed || totalParagraphs === 0) return;
    const clampedIdx = Math.max(0, Math.min(draftParaNum - 1, totalParagraphs - 1));
    const targetPara = doc.paragraphs[clampedIdx];
    if (!targetPara) return;

    const next = outlineItems.map((it) =>
      it.id === itemId
        ? {
            ...it,
            title: trimmed,
            sourceTitle: draftSourceTitle.trim() || undefined,
            level: draftLevel,
            paragraphId: targetPara.id,
            paragraphIndex: targetPara.index,
            source: 'manual' as const,
          }
        : it,
    );
    setEditingItemId(null);
    await persistManualList(next);
  };

  const handleAdjustLevel = async (itemId: string, delta: -1 | 1) => {
    const next = outlineItems.map((it) => {
      if (it.id !== itemId) return it;
      const nextLvl = Math.min(Math.max(it.level + delta, 1), 4) as 1 | 2 | 3 | 4;
      return { ...it, level: nextLvl, source: 'manual' as const };
    });
    await persistManualList(next);
  };

  const handleDeleteItem = async (itemId: string) => {
    const next = outlineItems.filter((it) => it.id !== itemId);
    if (editingItemId === itemId) setEditingItemId(null);
    await persistManualList(next);
  };

  const openAddCurrentParagraphForm = () => {
    setEditingItemId(null);
    const para = doc.paragraphs[currentParaIndex] || doc.paragraphs[0];
    const defaultZh = para ? cleanText(para.translation || para.source).slice(0, 42) : '';
    const defaultSrc =
      para && para.source && para.translation ? cleanText(para.source).slice(0, 48) : '';
    setNewTitle(defaultZh || `段落 §${currentParaIndex + 1}`);
    setNewSourceTitle(defaultSrc);
    setNewLevel(outlineItems.length === 0 ? 1 : 2);
    setNewParaNum(currentParaIndex + 1);
    setAddingItem(true);
  };

  const handleCreateNewOutlineItem = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed || totalParagraphs === 0) return;
    const clampedIdx = Math.max(0, Math.min(newParaNum - 1, totalParagraphs - 1));
    const targetPara = doc.paragraphs[clampedIdx];
    if (!targetPara) return;

    const created: OutlineItem = {
      id: `manual-ol-${targetPara.id}-${Date.now().toString(36)}`,
      paragraphId: targetPara.id,
      paragraphIndex: targetPara.index,
      title: trimmed,
      sourceTitle: newSourceTitle.trim() || undefined,
      level: newLevel,
      source: 'manual',
    };
    setAddingItem(false);
    await persistManualList([...outlineItems, created]);
  };

  const handleRequestAiRecognize = async () => {
    if (
      isManualOutline &&
      !(await confirm({
        title: t('重新識別並覆蓋目錄', 'Overwrite Manual Outline'),
        message: t(
          '此目錄包含您手動修改的內容，確定要由 AI 重新識別並覆蓋嗎？',
          'This outline contains manual edits. Re-generate with AI and overwrite them?',
        ),
        confirmLabel: t('覆蓋重算', 'Overwrite'),
      }))
    ) {
      return;
    }
    void onGenerateAiOutline(true);
  };

  const renderTreeNodes = (nodes: OutlineTreeNode[], depth = 0) => {
    return nodes.map((node) => {
      const { item, children } = node;
      const hasChildren = children.length > 0;
      const isCollapsed = Boolean(collapsedIds[item.id]);
      const isActive = activeOutlineId === item.id;
      const isEditingThis = editingItemId === item.id;

      return (
        <div key={item.id} className="select-none">
          {isEditingThis ? (
            <div
              className="my-1 p-2 rounded-xl border space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--accent)',
              }}
            >
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSaveEditedItem(item.id);
                  if (e.key === 'Escape') setEditingItemId(null);
                }}
                placeholder="章節／小節標題"
                className="w-full bg-transparent text-xs px-2 py-1 rounded-lg border focus:outline-none"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
              <input
                type="text"
                value={draftSourceTitle}
                onChange={(e) => setDraftSourceTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSaveEditedItem(item.id);
                  if (e.key === 'Escape') setEditingItemId(null);
                }}
                placeholder="原文標題（選填）"
                className="w-full bg-transparent text-[11px] px-2 py-1 rounded-lg border focus:outline-none"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              />
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-0.5">
                  {([1, 2, 3, 4] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDraftLevel(lvl)}
                      className="px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer border"
                      style={{
                        backgroundColor:
                          draftLevel === lvl ? 'var(--accent-soft)' : 'transparent',
                        borderColor:
                          draftLevel === lvl ? 'var(--accent)' : 'var(--border-subtle)',
                        color: draftLevel === lvl ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {LEVEL_LABELS[lvl]}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span>§</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, totalParagraphs)}
                    value={draftParaNum}
                    onChange={(e) => setDraftParaNum(Number(e.target.value) || 1)}
                    className="w-12 bg-transparent text-[10.5px] font-mono px-1 py-0.5 rounded border text-center focus:outline-none"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setEditingItemId(null)}
                  className="px-2 py-0.5 rounded text-[10.5px] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={savingManual || !draftTitle.trim()}
                  onClick={() => void handleSaveEditedItem(item.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <Check className="w-3 h-3" />
                  <span>儲存</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              data-active={isActive}
              className="nav-row group flex items-start gap-1"
              style={{
                paddingLeft: `${depth * 11 + 6}px`,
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
                className="flex-1 min-w-0 text-left py-1.5 pr-1 cursor-pointer"
                title={item.summary || item.title}
              >
                <div className="flex items-baseline justify-between gap-1">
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
                  {!editMode && (
                    <span
                      className="text-[9.5px] font-mono shrink-0 opacity-60 group-hover:hidden"
                      style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      §{item.paragraphIndex + 1}
                    </span>
                  )}
                </div>
                {item.sourceTitle && (
                  <div
                    className="text-[10px] script-safe truncate mt-0.5 opacity-75"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {item.sourceTitle}
                  </div>
                )}
                {item.summary && !editMode && (
                  <div
                    className="text-[10px] line-clamp-1 mt-0.5 opacity-70"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {item.summary}
                  </div>
                )}
              </button>

              {/* Inline Manual Controls (always visible in editMode, on hover otherwise) */}
              <div
                className={`${
                  editMode ? 'flex' : 'hidden group-hover:flex'
                } items-center gap-0.5 pt-1 pr-1 shrink-0`}
              >
                <button
                  type="button"
                  disabled={savingManual || item.level <= 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleAdjustLevel(item.id, -1);
                  }}
                  className="p-0.5 rounded hover:opacity-80 cursor-pointer disabled:opacity-25"
                  style={{ color: 'var(--text-muted)' }}
                  title="升級層級（例如：小節 → 章）"
                >
                  <IndentDecrease className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={savingManual || item.level >= 4}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleAdjustLevel(item.id, 1);
                  }}
                  className="p-0.5 rounded hover:opacity-80 cursor-pointer disabled:opacity-25"
                  style={{ color: 'var(--text-muted)' }}
                  title="降級層級（例如：章 → 小節）"
                >
                  <IndentIncrease className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditingItem(item);
                  }}
                  className="p-0.5 rounded hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                  title="編輯標題、層級與對應段落"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={savingManual}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteItem(item.id);
                  }}
                  className="p-0.5 rounded hover:opacity-80 cursor-pointer disabled:opacity-30"
                  style={{ color: 'var(--text-muted)' }}
                  title="從目錄移除此節點"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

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
      className="chrome-surface flex flex-col h-full border-r shrink-0"
      style={{
        width: widthPx ? `${widthPx}px` : '268px',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Header + Apple Segmented Tabs */}
      <div
        className="px-3 pt-3 pb-2.5 border-b space-y-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-80" style={{ color: 'var(--accent)' }} />
            <span
              className="text-[12px] font-medium tracking-wide truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              本文導覽與書籤
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {onSwitchToLibrary && (
              <button
                type="button"
                onClick={onSwitchToLibrary}
                className="ghost-btn px-1.5 py-0.5 text-[11px] font-medium cursor-pointer"
                title="切換回左側書庫欄"
              >
                書庫
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ghost-btn p-1 cursor-pointer"
              title="收合本文側邊欄"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Apple Segmented Control */}
        <div className="apple-segmented grid grid-cols-2 text-[11px]">
          <button
            type="button"
            onClick={() => setTab('toc')}
            data-active={tab === 'toc'}
            className="apple-segmented-item inline-flex items-center justify-center gap-1 py-1 font-medium cursor-pointer"
          >
            <ListTree className="w-3 h-3 opacity-80" />
            <span>目錄</span>
            <span className="font-mono text-[10px] opacity-60">{outlineItems.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bookmarks')}
            data-active={tab === 'bookmarks'}
            className="apple-segmented-item inline-flex items-center justify-center gap-1 py-1 font-medium cursor-pointer"
          >
            <Bookmark className="w-3 h-3 opacity-80" />
            <span>書籤</span>
            <span className="font-mono text-[10px] opacity-60">{bookmarkedParagraphs.length}</span>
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
          {/* AI Recognition & Manual Edit Action Bar */}
          <div
            className="px-2.5 py-2 border-b space-y-1.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                  style={{
                    backgroundColor:
                      isManualOutline || isAiOutline ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    color: isManualOutline || isAiOutline ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {isManualOutline ? '已手動編輯' : isAiOutline ? 'AI 結構' : '自動偵測'}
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

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={totalParagraphs === 0}
                  onClick={() => {
                    setEditMode((v) => !v);
                    setEditingItemId(null);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium border transition cursor-pointer disabled:opacity-40"
                  style={
                    editMode
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'rgba(231, 201, 138, 0.5)',
                          color: 'var(--accent)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                  title="手動修改章節名稱、升級／降級小節層級或增刪目錄項目"
                >
                  <Pencil className="w-2.5 h-2.5" />
                  <span>{editMode ? '完成' : '編輯'}</span>
                </button>

                <button
                  type="button"
                  disabled={generatingOutline || totalParagraphs === 0}
                  onClick={handleRequestAiRecognize}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold transition cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: isAiOutline || isManualOutline ? 'var(--bg-subtle)' : 'var(--cta-bg)',
                    color: isAiOutline || isManualOutline ? 'var(--accent)' : 'var(--cta-fg)',
                    border:
                      isAiOutline || isManualOutline
                        ? '1px solid rgba(231, 201, 138, 0.3)'
                        : 'none',
                  }}
                  title="使用 Gemini AI 深度分析全文結構，自動建立章節與小節的階層關係"
                >
                  {generatingOutline ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : isAiOutline || isManualOutline ? (
                    <RefreshCw className="w-2.5 h-2.5" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>
                    {generatingOutline ? '識別中…' : isAiOutline || isManualOutline ? 'AI 重識' : 'AI 識別'}
                  </span>
                </button>
              </div>
            </div>

            {/* Quick Add Current Paragraph Button in Edit Mode */}
            {editMode && totalParagraphs > 0 && !addingItem && (
              <button
                type="button"
                onClick={openAddCurrentParagraphForm}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-dashed text-[11px] font-medium cursor-pointer hover:opacity-85 transition"
                style={{
                  borderColor: 'rgba(231, 201, 138, 0.45)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>將目前位置 (§{currentParaIndex + 1}) 新增為章節</span>
              </button>
            )}
          </div>

          {/* Inline Add New Outline Entry Form */}
          {addingItem && (
            <div
              className="mx-2.5 mt-2 p-2.5 rounded-xl border space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--accent)',
              }}
            >
              <div className="text-[10.5px] font-semibold" style={{ color: 'var(--accent)' }}>
                新增章節／小節項目
              </div>
              <input
                type="text"
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreateNewOutlineItem();
                  if (e.key === 'Escape') setAddingItem(false);
                }}
                placeholder="輸入章節標題"
                className="w-full bg-transparent text-xs px-2 py-1 rounded-lg border focus:outline-none"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
              <input
                type="text"
                value={newSourceTitle}
                onChange={(e) => setNewSourceTitle(e.target.value)}
                placeholder="原文標題（選填）"
                className="w-full bg-transparent text-[11px] px-2 py-1 rounded-lg border focus:outline-none"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              />
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-0.5">
                  {([1, 2, 3, 4] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setNewLevel(lvl)}
                      className="px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer border"
                      style={{
                        backgroundColor: newLevel === lvl ? 'var(--accent-soft)' : 'transparent',
                        borderColor: newLevel === lvl ? 'var(--accent)' : 'var(--border-subtle)',
                        color: newLevel === lvl ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {LEVEL_LABELS[lvl]}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span>§</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, totalParagraphs)}
                    value={newParaNum}
                    onChange={(e) => setNewParaNum(Number(e.target.value) || 1)}
                    className="w-12 bg-transparent text-[10.5px] font-mono px-1 py-0.5 rounded border text-center focus:outline-none"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setAddingItem(false)}
                  className="px-2 py-0.5 rounded text-[10.5px] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={savingManual || !newTitle.trim()}
                  onClick={() => void handleCreateNewOutlineItem()}
                  className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  加入目錄
                </button>
              </div>
            </div>
          )}

          {/* Friendly Auto-Retry / Error Banner */}
          {(outlineError || retryCountdownSec !== null) && !generatingOutline && (
            <div
              className="mx-2.5 mt-2 p-2.5 rounded-xl border text-[11px] space-y-1.5"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.08)',
                borderColor: 'rgba(231, 201, 138, 0.35)',
                color: 'var(--text-secondary)',
              }}
            >
              <div className="leading-snug">
                {retryCountdownSec !== null
                  ? `AI 識別暫時遇到波動，將於 ${retryCountdownSec} 秒後自動重試（期間仍可瀏覽或手動編輯目錄）。`
                  : outlineError}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {hasApiKey ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void onGenerateAiOutline(true)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>立即重試</span>
                    </button>
                    {retryCountdownSec !== null && (
                      <button
                        type="button"
                        onClick={onCancelAutoRetry}
                        className="text-[10.5px] cursor-pointer hover:opacity-80"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        暫停自動重試
                      </button>
                    )}
                  </>
                ) : (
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
                  尚未建立章節目錄
                </div>
                <p className="text-[11px] leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
                  可點擊「AI 識別」讓 Gemini 自動梳理章節與小節，或手動新增自訂章節。
                </p>
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={generatingOutline || totalParagraphs === 0}
                    onClick={() => void onGenerateAiOutline(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI 識別章節</span>
                  </button>
                  <button
                    type="button"
                    disabled={totalParagraphs === 0}
                    onClick={() => {
                      setEditMode(true);
                      openAddCurrentParagraphForm();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>手動新增</span>
                  </button>
                </div>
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

                    {p.translation && (
                      <p
                        className="text-[11.5px] leading-relaxed line-clamp-3 m-0 script-safe"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {cleanText(p.translation)}
                      </p>
                    )}

                    {p.source && (
                      <p
                        className="text-[10.5px] leading-snug line-clamp-2 m-0 script-safe opacity-80"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {cleanText(p.source)}
                      </p>
                    )}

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
