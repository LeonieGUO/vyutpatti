import { useState, type DragEvent } from 'react';
import {
  BookMarked,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  GripVertical,
  Library,
  Link2,
  ListTree,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import { normalizeForSearch, tokenizeSearchQuery } from '../utils/searchNormalize';
import {
  getTagStyle,
  type DocumentRecord,
  type DocumentSummary,
  type FolderRecord,
  type NotesMap,
  type TagRecord,
} from '../types';

export type ParagraphFilter = 'all' | 'notes' | 'bookmarks';

const FOLDER_DRAG_MIME = 'application/x-vyutpatti-folder';
const DOC_DRAG_MIME = 'application/x-vyutpatti-doc';

function computeReorderedIds(
  ids: string[],
  draggedId: string,
  targetId: string,
  position: 'before' | 'after',
): string[] | null {
  if (draggedId === targetId) return null;
  const without = ids.filter((id) => id !== draggedId);
  if (without.length === ids.length) return null;
  const targetIdx = without.indexOf(targetId);
  if (targetIdx === -1) return null;
  const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx;
  const next = [...without];
  next.splice(insertIdx, 0, draggedId);
  if (next.every((id, i) => id === ids[i])) return null;
  return next;
}

interface SidebarProps {
  documents: DocumentSummary[];
  folders: FolderRecord[];
  tags: TagRecord[];
  activeDoc: DocumentRecord | null;
  notes: NotesMap;
  searchQuery: string;
  filter: ParagraphFilter;
  onSearchChange: (q: string) => void;
  onFilterChange: (f: ParagraphFilter) => void;
  onSelectDocument: (id: string) => void;
  onRenameDocument: (id: string, newTitle: string) => Promise<void>;
  onDeleteDocument: (id: string) => void;
  onMoveDocumentToFolder: (docId: string, folderId: string | null) => Promise<void>;
  onReorderFolders: (orderedIds: string[]) => Promise<void>;
  onReorderDocuments: (orderedIds: string[]) => Promise<void>;
  onCreateFolder: (name: string) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onAddFolderLink: (folderId: string, title: string, url: string) => Promise<void>;
  onDeleteFolderLink: (folderId: string, linkId: string) => Promise<void>;
  onJumpToParagraph: (paragraphId: string) => void;
  onOpenImport: (defaultFolderId?: string) => void;
  onOpenDwBlogs: () => void;
  isDwBlogsView: boolean;
  onOpenNotesHub: () => void;
  isNotesHubView: boolean;
  notesHubTotalCount: number;
  onOpenTagManager: () => void;
  onOpenGlobalSearch: (initialQuery?: string, scope?: 'all' | 'metadata' | 'fulltext') => void;
  widthPx?: number;
}

export function Sidebar({
  documents,
  folders,
  tags,
  activeDoc,
  notes,
  searchQuery,
  filter,
  onSearchChange,
  onFilterChange,
  onSelectDocument,
  onRenameDocument,
  onDeleteDocument,
  onMoveDocumentToFolder,
  onReorderFolders,
  onReorderDocuments,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onAddFolderLink,
  onDeleteFolderLink,
  onJumpToParagraph,
  onOpenImport,
  onOpenDwBlogs,
  isDwBlogsView,
  onOpenNotesHub,
  isNotesHubView,
  notesHubTotalCount,
  onOpenTagManager,
  onOpenGlobalSearch,
  widthPx,
}: SidebarProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [tab, setTab] = useState<'library' | 'outline'>('library');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('all'); // 'all' | 'uncategorized' | folderId
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  // Inline create folder
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Inline rename folder
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Inline rename document
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [docRenameDraft, setDocRenameDraft] = useState('');

  // Inline add web link to a folder
  const [addingLinkFolderId, setAddingLinkFolderId] = useState<string | null>(null);
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Internal drag-to-reorder & drag-doc-to-folder state
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
  const [folderDropState, setFolderDropState] = useState<{
    targetId: string;
    position: 'before' | 'after';
  } | null>(null);
  const [draggingDocId, setDraggingDocId] = useState<string | null>(null);
  const [docDropState, setDocDropState] = useState<{
    targetId: string;
    position: 'before' | 'after';
  } | null>(null);
  const [folderDocTargetId, setFolderDocTargetId] = useState<string | null>(null);

  const clearDragState = () => {
    setDraggingFolderId(null);
    setFolderDropState(null);
    setDraggingDocId(null);
    setDocDropState(null);
    setFolderDocTargetId(null);
  };

  const handleFolderDragStart = (e: DragEvent, folderId: string) => {
    setDraggingFolderId(folderId);
    setDraggingDocId(null);
    setFolderDocTargetId(null);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(FOLDER_DRAG_MIME, folderId);
    e.dataTransfer.setData('text/plain', folderId);
  };

  const handleFolderDragOver = (e: DragEvent, targetFolderId: string) => {
    if (draggingFolderId) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (draggingFolderId === targetFolderId) {
        setFolderDropState(null);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const position: 'before' | 'after' =
        e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setFolderDropState((prev) =>
        prev?.targetId === targetFolderId && prev.position === position
          ? prev
          : { targetId: targetFolderId, position },
      );
      return;
    }

    if (draggingDocId) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (folderDocTargetId !== targetFolderId) {
        setFolderDocTargetId(targetFolderId);
      }
    }
  };

  const handleFolderDrop = (e: DragEvent, targetFolderId: string) => {
    if (draggingFolderId) {
      e.preventDefault();
      e.stopPropagation();
      const draggedId = e.dataTransfer.getData(FOLDER_DRAG_MIME) || draggingFolderId;
      const rect = e.currentTarget.getBoundingClientRect();
      const position: 'before' | 'after' =
        folderDropState?.targetId === targetFolderId
          ? folderDropState.position
          : e.clientY < rect.top + rect.height / 2
            ? 'before'
            : 'after';
      const nextIds = computeReorderedIds(
        folders.map((f) => f.id),
        draggedId,
        targetFolderId,
        position,
      );
      clearDragState();
      if (nextIds) {
        void onReorderFolders(nextIds);
      }
      return;
    }

    if (draggingDocId) {
      e.preventDefault();
      e.stopPropagation();
      const docId = e.dataTransfer.getData(DOC_DRAG_MIME) || draggingDocId;
      clearDragState();
      const currentDoc = documents.find((d) => d.id === docId);
      if (currentDoc && currentDoc.folderId !== targetFolderId) {
        void onMoveDocumentToFolder(docId, targetFolderId);
      }
    }
  };

  const handleUncategorizedDragOver = (e: DragEvent) => {
    if (!draggingDocId) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (folderDocTargetId !== 'uncategorized') {
      setFolderDocTargetId('uncategorized');
    }
  };

  const handleUncategorizedDrop = (e: DragEvent) => {
    if (!draggingDocId) return;
    e.preventDefault();
    e.stopPropagation();
    const docId = e.dataTransfer.getData(DOC_DRAG_MIME) || draggingDocId;
    clearDragState();
    const currentDoc = documents.find((d) => d.id === docId);
    if (currentDoc && currentDoc.folderId) {
      void onMoveDocumentToFolder(docId, null);
    }
  };

  const handleDocDragStart = (e: DragEvent, docId: string) => {
    setDraggingDocId(docId);
    setDraggingFolderId(null);
    setFolderDropState(null);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(DOC_DRAG_MIME, docId);
    e.dataTransfer.setData('text/plain', docId);
  };

  const handleDocDragOver = (e: DragEvent, targetDocId: string) => {
    if (!draggingDocId) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setFolderDocTargetId(null);
    if (draggingDocId === targetDocId) {
      setDocDropState(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    setDocDropState((prev) =>
      prev?.targetId === targetDocId && prev.position === position
        ? prev
        : { targetId: targetDocId, position },
    );
  };

  const handleDocDrop = (e: DragEvent, targetDocId: string) => {
    if (!draggingDocId) return;
    e.preventDefault();
    e.stopPropagation();
    const draggedId = e.dataTransfer.getData(DOC_DRAG_MIME) || draggingDocId;
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      docDropState?.targetId === targetDocId
        ? docDropState.position
        : e.clientY < rect.top + rect.height / 2
          ? 'before'
          : 'after';

    const visibleIds = visibleDocuments.map((d) => d.id);
    const nextVisibleIds = computeReorderedIds(visibleIds, draggedId, targetDocId, position);
    clearDragState();
    if (!nextVisibleIds) return;

    // Merge reordered visible slice back into full document order, preserving other folders' order
    const visibleSet = new Set(visibleIds);
    let cursor = 0;
    const mergedFullIds = documents.map((d) =>
      visibleSet.has(d.id) ? nextVisibleIds[cursor++] : d.id,
    );
    void onReorderDocuments(mergedFullIds);
  };

  const headings = (activeDoc?.paragraphs || []).filter((p) => p.kind === 'heading');
  const noteParaCount = Object.values(notes).filter((thread) => thread.messages.length > 0).length;
  const bookmarkCount = (activeDoc?.paragraphs || []).filter((p) => p.bookmarked).length;

  const uncategorizedCount = documents.filter((d) => !d.folderId).length;

  const tagColorByName = new Map(tags.map((tag) => [tag.name, tag.color]));
  const docCountByTag = new Map<string, number>();
  for (const d of documents) {
    for (const tag of d.tags || []) {
      docCountByTag.set(tag, (docCountByTag.get(tag) || 0) + 1);
    }
  }

  const folderNameById = new Map(folders.map((f) => [f.id, f.name]));
  const libTrimmed = libraryQuery.trim();
  const libTerms = libTrimmed ? tokenizeSearchQuery(libTrimmed) : [];
  const libNormFull = libTrimmed ? normalizeForSearch(libTrimmed) : '';

  const librarySearchMatches = libTrimmed
    ? documents.filter((d) => {
        const hay = normalizeForSearch(
          [
            d.title,
            d.authors || '',
            d.citation || '',
            (d.tags || []).join(' '),
            d.folderId ? folderNameById.get(d.folderId) || '' : '',
          ].join(' '),
        );
        if (libNormFull && hay.includes(libNormFull)) return true;
        return libTerms.length > 0 && libTerms.every((term) => hay.includes(term));
      })
    : [];

  const visibleDocuments = documents.filter((d) => {
    if (selectedTagFilter && !(d.tags || []).includes(selectedTagFilter)) return false;
    if (selectedFolderFilter === 'all') return true;
    if (selectedFolderFilter === 'uncategorized') return !d.folderId;
    if (d.folderId === selectedFolderFilter) return true;
    // Include documents inside any subfolder of the selected parent folder
    const childIds = new Set(
      folders.filter((f) => f.parentId === selectedFolderFilter).map((f) => f.id),
    );
    return Boolean(d.folderId && childIds.has(d.folderId));
  });

  const toggleExpand = (folderId: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const handleCreateFolderSubmit = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    await onCreateFolder(trimmed);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingFolderId(null);
      return;
    }
    await onRenameFolder(id, trimmed);
    setRenamingFolderId(null);
  };

  const handleDocRenameSubmit = async (id: string) => {
    const trimmed = docRenameDraft.trim();
    if (!trimmed) {
      setRenamingDocId(null);
      return;
    }
    await onRenameDocument(id, trimmed);
    setRenamingDocId(null);
  };

  const handleAddLinkSubmit = async (folderId: string) => {
    const rawUrl = newLinkUrl.trim();
    if (!rawUrl) return;
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    await onAddFolderLink(folderId, newLinkTitle.trim(), normalizedUrl);
    setNewLinkTitle('');
    setNewLinkUrl('');
    setAddingLinkFolderId(null);
    setExpandedFolders((prev) => ({ ...prev, [folderId]: true }));
  };

  return (
    <aside
      className="chrome-surface flex flex-col h-full border-r shrink-0 select-none"
      style={{
        width: widthPx ? `${widthPx}px` : '276px',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Minimalist Top Controls (No duplicate brand card — space returned to content) */}
      <div
        className="px-3 pt-3 pb-2.5 border-b space-y-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <button
          type="button"
          onClick={() =>
            onOpenImport(
              selectedFolderFilter !== 'all' && selectedFolderFilter !== 'uncategorized'
                ? selectedFolderFilter
                : undefined,
            )
          }
          className="soft-cta w-full h-8 inline-flex items-center justify-center gap-1.5 px-3 text-[12px] font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t('匯入論文 / PDF', 'Import Paper / PDF')}</span>
        </button>

        {/* Apple-Style Segmented Control */}
        <div className="apple-segmented grid grid-cols-2 text-[11.5px]">
          <button
            type="button"
            onClick={() => setTab('library')}
            data-active={tab === 'library'}
            className="apple-segmented-item inline-flex items-center justify-center gap-1.5 py-1 font-medium cursor-pointer"
          >
            <Library className="w-3.5 h-3.5 opacity-80" />
            <span>{t('書庫', 'Library')}</span>
            <span className="text-[10.5px] opacity-60 font-mono">{documents.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('outline')}
            data-active={tab === 'outline'}
            className="apple-segmented-item inline-flex items-center justify-center gap-1.5 py-1 font-medium cursor-pointer"
          >
            <ListTree className="w-3.5 h-3.5 opacity-80" />
            <span>{t('大綱與篩選', 'Outline & Filter')}</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {tab === 'library' ? (
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3.5">
          {/* Paper / Monograph Search + Global Full-Text Entry */}
          <div className="space-y-1.5 px-0.5">
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: libTrimmed ? 'var(--accent)' : 'var(--border-hairline)',
              }}
            >
              <Search
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: libTrimmed ? 'var(--accent)' : 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && libTrimmed) {
                    e.preventDefault();
                    onOpenGlobalSearch(libTrimmed, 'all');
                  } else if (e.key === 'Escape' && libTrimmed) {
                    setLibraryQuery('');
                  }
                }}
                placeholder={t('檢索論文、作者、題目或標籤…', 'Search papers, authors, titles…')}
                className="w-full bg-transparent text-[12px] focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {libTrimmed && (
                <button
                  type="button"
                  onClick={() => setLibraryQuery('')}
                  className="p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                  title={t('清除檢索', 'Clear')}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {libTrimmed ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => onOpenGlobalSearch(libTrimmed, 'fulltext')}
                  className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition cursor-pointer border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'rgba(231, 201, 138, 0.35)',
                    color: 'var(--accent)',
                  }}
                >
                  <span className="truncate inline-flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {t(`全庫全文檢索「${libTrimmed}」`, `Full-text search "${libTrimmed}"`)}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono shrink-0">↵</span>
                </button>

                <div
                  className="text-[10.5px] px-1.5 flex items-center justify-between"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    {t(
                      `題目／作者匹配：${librarySearchMatches.length} 篇`,
                      `Title/Author matches: ${librarySearchMatches.length}`,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenGlobalSearch(libTrimmed, 'metadata')}
                    className="hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    {t('含章節標題 ↗', 'Include headings ↗')}
                  </button>
                </div>

                {librarySearchMatches.length === 0 ? (
                  <div
                    className="text-[11.5px] px-2 py-2 rounded-lg text-center"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {t(
                      '書名與作者無直接匹配，請點上方按鈕檢索全庫正文',
                      'No title/author match — click above to search full text',
                    )}
                  </div>
                ) : (
                  <div className="space-y-1 max-h-[54vh] overflow-y-auto pr-0.5">
                    {librarySearchMatches.map((doc) => {
                      const isActive = activeDoc?.id === doc.id && !isDwBlogsView && !isNotesHubView;
                      const fName = doc.folderId ? folderNameById.get(doc.folderId) : undefined;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => onSelectDocument(doc.id)}
                          data-active={isActive}
                          className="nav-row w-full text-left px-2 py-2 rounded-lg cursor-pointer transition"
                        >
                          <div className="flex items-start gap-1.5">
                            <FileText
                              className="w-3.5 h-3.5 shrink-0 mt-0.5"
                              style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
                            />
                            <div className="min-w-0 flex-1">
                              <div
                                className="text-[12px] leading-snug line-clamp-2 font-medium"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {doc.title}
                              </div>
                              <div
                                className="text-[10.5px] mt-0.5 truncate"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {[doc.authors, fName].filter(Boolean).join(' · ') || `${doc.paragraphCount} 段`}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenGlobalSearch('', 'all')}
                className="w-full flex items-center justify-between px-2.5 py-1 rounded-md text-[11px] transition hover:bg-white/[0.04] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  <span>{t('全庫全文關鍵詞檢索（如 阿底峽 / Atisa）', 'Global full-text search (e.g. Atisa)')}</span>
                </span>
                <span className="font-mono text-[10px] opacity-75">⌘K</span>
              </button>
            )}
          </div>

          {!libTrimmed && (
            <>
          {/* Folders / Collections Section (Borderless Apple Finder × Linear Hierarchy) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 pb-1">
              <span
                className="text-[10.5px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {t('分類收藏夾', 'Collections')}
              </span>
              <button
                type="button"
                onClick={() => setCreatingFolder((v) => !v)}
                className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] cursor-pointer"
                title={t('新建文獻分類收藏夾', 'Create New Folder')}
              >
                <FolderPlus className="w-3 h-3" />
                <span>{t('新建', 'New')}</span>
              </button>
            </div>

            {creatingFolder && (
              <div
                className="flex items-center gap-1 px-2 py-1 rounded-lg border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateFolderSubmit();
                    if (e.key === 'Escape') setCreatingFolder(false);
                  }}
                  placeholder="資料夾名稱（如：中觀、西夏）"
                  className="flex-1 min-w-0 bg-transparent text-xs px-1 py-0.5 focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={() => void handleCreateFolderSubmit()}
                  className="soft-cta p-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingFolder(false)}
                  className="ghost-btn p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* All Documents & Uncategorized — Borderless Rows */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setSelectedFolderFilter('all')}
                data-active={selectedFolderFilter === 'all'}
                className="nav-row flex items-center justify-between px-2.5 py-1.5 text-[12px] cursor-pointer"
                style={{
                  color:
                    selectedFolderFilter === 'all' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span className="truncate font-medium">{t('全部文獻', 'All Papers')}</span>
                <span className="text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                  {documents.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedFolderFilter('uncategorized')}
                onDragOver={handleUncategorizedDragOver}
                onDragLeave={() => {
                  if (folderDocTargetId === 'uncategorized') setFolderDocTargetId(null);
                }}
                onDrop={handleUncategorizedDrop}
                data-active={selectedFolderFilter === 'uncategorized'}
                className="nav-row flex items-center justify-between px-2.5 py-1.5 text-[12px] cursor-pointer"
                style={{
                  backgroundColor:
                    folderDocTargetId === 'uncategorized' ? 'var(--accent-soft)' : undefined,
                  color:
                    folderDocTargetId === 'uncategorized'
                      ? 'var(--accent)'
                      : selectedFolderFilter === 'uncategorized'
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                }}
                title={t('點擊篩選未分類文獻，或將文獻拖至此處移出資料夾', 'Filter uncategorized papers or drop a paper here to remove from folder')}
              >
                <span className="truncate font-medium">
                  {folderDocTargetId === 'uncategorized' ? t('放開移出', 'Drop to remove') : t('未分類', 'Uncategorized')}
                </span>
                <span className="text-[10.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
                  {uncategorizedCount}
                </span>
              </button>
            </div>

            {/* Folder Tree Items — Completely Borderless */}
            <div className="space-y-0.5 pt-0.5">
              {/* Pinned Dedicated Notes & Bookmarks Item */}
              <button
                type="button"
                onClick={onOpenNotesHub}
                data-active={isNotesHubView}
                className="nav-row w-full flex items-center gap-2 px-2.5 py-2 text-left cursor-pointer"
              >
                <StickyNote
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: isNotesHubView ? 'var(--accent)' : 'var(--text-muted)' }}
                />
                <span
                  className="text-[12.5px] font-medium truncate flex-1"
                  style={{ color: isNotesHubView ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                >
                  我的筆記與書籤
                </span>
                <span
                  className="text-[10.5px] font-mono"
                  style={{ color: isNotesHubView ? 'var(--accent)' : 'var(--text-muted)' }}
                >
                  {notesHubTotalCount}
                </span>
              </button>

              {folders
                .filter((f) => !f.parentId)
                .map((folder) => {
                const childFolders = folders.filter((cf) => cf.parentId === folder.id);
                const childFolderIds = new Set(childFolders.map((cf) => cf.id));
                const isExpanded = Boolean(expandedFolders[folder.id]);
                const isSelected = selectedFolderFilter === folder.id;
                const folderDocs = documents.filter(
                  (d) => d.folderId === folder.id || (d.folderId && childFolderIds.has(d.folderId)),
                );
                const totalItems = folderDocs.length + folder.links.length;
                const isRenaming = renamingFolderId === folder.id;
                const isDraggingThis = draggingFolderId === folder.id;
                const isDocHovering = folderDocTargetId === folder.id;
                const dropPos =
                  folderDropState?.targetId === folder.id ? folderDropState.position : null;

                return (
                  <div
                    key={folder.id}
                    onDragOver={(e) => handleFolderDragOver(e, folder.id)}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        if (folderDropState?.targetId === folder.id) setFolderDropState(null);
                        if (folderDocTargetId === folder.id) setFolderDocTargetId(null);
                      }
                    }}
                    onDrop={(e) => handleFolderDrop(e, folder.id)}
                    className="rounded-lg transition"
                    style={{
                      opacity: isDraggingThis ? 0.45 : 1,
                      backgroundColor: isDocHovering ? 'var(--accent-soft)' : 'transparent',
                      boxShadow:
                        dropPos === 'before'
                          ? '0 -2px 0 0 var(--accent)'
                          : dropPos === 'after'
                            ? '0 2px 0 0 var(--accent)'
                            : undefined,
                    }}
                  >
                    <div
                      draggable={!isRenaming}
                      onDragStart={(e) => handleFolderDragStart(e, folder.id)}
                      onDragEnd={clearDragState}
                      data-active={isSelected}
                      className="nav-row group flex items-center gap-1 px-1.5 py-1.5"
                      title={isRenaming ? undefined : '上下拖動可調整資料夾順序，亦可將下方文獻拖入'}
                    >
                      {!isRenaming && (
                        <span
                          className="cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-60 transition-opacity shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <GripVertical className="w-3 h-3" />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleExpand(folder.id)}
                        className="p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                        title={isExpanded ? '收合資料夾' : '展開資料夾'}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {isRenaming ? (
                        <div className="flex-1 flex items-center gap-1 min-w-0">
                          <input
                            type="text"
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRenameSubmit(folder.id);
                              if (e.key === 'Escape') setRenamingFolderId(null);
                            }}
                            className="flex-1 min-w-0 bg-transparent text-xs px-1 border-b focus:outline-none"
                            style={{
                              borderColor: 'var(--accent)',
                              color: 'var(--text-primary)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => void handleRenameSubmit(folder.id)}
                            className="p-0.5 cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFolderFilter(folder.id);
                            setExpandedFolders((prev) => ({ ...prev, [folder.id]: true }));
                          }}
                          className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <FolderOpen
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}
                            />
                          ) : (
                            <Folder
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}
                            />
                          )}
                          <span
                            className="text-[12.5px] font-medium truncate"
                            style={{
                              color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            {folder.name}
                          </span>
                          <span
                            className="text-[10.5px] font-mono ml-auto shrink-0 pr-0.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {totalItems}
                          </span>
                        </button>
                      )}

                      {!isRenaming && (
                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingLinkFolderId(
                                addingLinkFolderId === folder.id ? null : folder.id,
                              );
                              setExpandedFolders((prev) => ({ ...prev, [folder.id]: true }));
                            }}
                            className="ghost-btn p-1 cursor-pointer"
                            title="收藏網站／博客連結至此資料夾"
                          >
                            <Link2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingFolderId(folder.id);
                              setRenameDraft(folder.name);
                            }}
                            className="ghost-btn p-1 cursor-pointer"
                            title="重新命名資料夾"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: t('刪除收藏夾', 'Delete Folder'),
                                  message: t(
                                    `確定要刪除收藏夾「${folder.name}」嗎？（夾內的論文將移回「未分類」，不會刪除）`,
                                    `Delete folder "${folder.name}"? Documents inside will be moved back to Uncategorized.`,
                                  ),
                                  confirmLabel: t('刪除', 'Delete'),
                                })
                              ) {
                                if (selectedFolderFilter === folder.id) {
                                  setSelectedFolderFilter('all');
                                }
                                void onDeleteFolder(folder.id);
                              }
                            }}
                            className="ghost-btn p-1 cursor-pointer"
                            title="刪除資料夾"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Expanded Folder Body: Indented Hairline Guide, Zero Heavy Borders */}
                    {isExpanded && (
                      <div
                        className="ml-4 pl-2.5 pr-1 py-1 space-y-1 border-l"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {folder.id === 'folder-advisor-blogs' && (
                          <button
                            type="button"
                            onClick={onOpenDwBlogs}
                            data-active={isDwBlogsView}
                            className="nav-row w-full flex items-center gap-2 px-2 py-1.5 text-[11.5px] font-medium cursor-pointer"
                            style={{
                              color: isDwBlogsView ? 'var(--accent)' : 'var(--text-secondary)',
                            }}
                          >
                            <Sparkles
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: 'var(--accent)' }}
                            />
                            <span className="truncate">瀏覽並一鍵翻譯博客文章</span>
                          </button>
                        )}
                        {childFolders.map((sub) => {
                          const subDocs = documents.filter((d) => d.folderId === sub.id);
                          const subSelected = selectedFolderFilter === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => setSelectedFolderFilter(sub.id)}
                              data-active={subSelected}
                              className="nav-row w-full flex items-center justify-between gap-1.5 px-2 py-1.5 text-[11.5px] cursor-pointer"
                              style={{
                                color: subSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                              }}
                              title={`篩選子資料夾「${sub.name}」`}
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                <Folder
                                  className="w-3 h-3 shrink-0"
                                  style={{
                                    color: subSelected ? 'var(--accent)' : 'var(--text-muted)',
                                  }}
                                />
                                <span className="truncate font-medium">{sub.name}</span>
                              </span>
                              <span
                                className="text-[10px] font-mono shrink-0"
                                style={{
                                  color: subSelected ? 'var(--accent)' : 'var(--text-muted)',
                                }}
                              >
                                {subDocs.length}
                              </span>
                            </button>
                          );
                        })}
                        {folder.links.map((link) => (
                          <div
                            key={link.id}
                            className="nav-row group/link flex items-center justify-between gap-1.5 px-2 py-1.5"
                          >
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 min-w-0 flex-1 no-underline"
                              title={link.url}
                            >
                              <Globe
                                className="w-3 h-3 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                              <div className="min-w-0">
                                <div
                                  className="text-[11.5px] font-medium truncate"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  {link.title}
                                </div>
                                <div
                                  className="text-[10px] truncate"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {link.url.replace(/^https?:\/\//, '')}
                                </div>
                              </div>
                            </a>
                            <div className="opacity-0 group-hover/link:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ghost-btn p-1"
                                title="在新分頁打開網站"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => void onDeleteFolderLink(folder.id, link.id)}
                                className="ghost-btn p-1 cursor-pointer"
                                title="移除此連結"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {addingLinkFolderId === folder.id && (
                          <div
                            className="p-2 rounded-lg border space-y-1.5"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <input
                              type="text"
                              value={newLinkTitle}
                              onChange={(e) => setNewLinkTitle(e.target.value)}
                              placeholder="網站名稱（選填）"
                              className="w-full bg-transparent text-[11px] px-1.5 py-1 rounded border focus:outline-none"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                            <input
                              type="url"
                              value={newLinkUrl}
                              onChange={(e) => setNewLinkUrl(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleAddLinkSubmit(folder.id);
                              }}
                              placeholder="https://..."
                              className="w-full bg-transparent text-[11px] px-1.5 py-1 rounded border focus:outline-none"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setAddingLinkFolderId(null)}
                                className="ghost-btn px-2 py-0.5 text-[10.5px] cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleAddLinkSubmit(folder.id)}
                                className="soft-cta px-2.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
                              >
                                加入收藏
                              </button>
                            </div>
                          </div>
                        )}

                        {folder.links.length === 0 &&
                          folderDocs.length === 0 &&
                          addingLinkFolderId !== folder.id && (
                            <div
                              className="text-[10.5px] px-2 py-1"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              尚無文獻或網址，可從下方拖入。
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom User Tags Section — Unified Quiet Dark Pill + Colored Dot Indicator */}
          <div
            className="pt-3 border-t space-y-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between px-2">
              <span
                className="inline-flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                <Tag className="w-3 h-3 opacity-75" />
                <span>我的標籤</span>
              </span>
              <button
                type="button"
                onClick={onOpenTagManager}
                className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                title="管理、新增、收藏與編輯自訂標籤"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>管理</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 px-1">
              {tags.map((tag) => {
                const st = getTagStyle(tag.color);
                const active = selectedTagFilter === tag.name;
                const count = docCountByTag.get(tag.name) || 0;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setSelectedTagFilter((prev) => (prev === tag.name ? null : tag.name))}
                    data-active={active}
                    className="dot-tag inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium cursor-pointer"
                    title={`點擊篩選「#${tag.name}」標籤文獻（${count} 篇）`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: st.text }}
                    />
                    <span className="truncate max-w-[138px]">{tag.name}</span>
                    {tag.starred && (
                      <Star
                        className="w-2.5 h-2.5 shrink-0 opacity-60"
                        fill="currentColor"
                        style={{ color: 'var(--accent)' }}
                      />
                    )}
                    {count > 0 && (
                      <span
                        className="font-mono text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
              {tags.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenTagManager}
                  className="ghost-btn text-[11px] px-2 py-1 cursor-pointer"
                >
                  ＋ 建立第一個自訂標籤
                </button>
              )}
            </div>
          </div>

          {/* Documents List — Clean Borderless Rows */}
          <div
            className="pt-3 border-t space-y-1"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between px-2 pb-1 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="text-[10.5px] font-medium uppercase tracking-wider truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {selectedTagFilter
                    ? `#${selectedTagFilter} · ${visibleDocuments.length}`
                    : selectedFolderFilter === 'all'
                      ? `全部文獻 · ${visibleDocuments.length}`
                      : selectedFolderFilter === 'uncategorized'
                        ? `未分類 · ${visibleDocuments.length}`
                        : `${folders.find((f) => f.id === selectedFolderFilter)?.name || '資料夾'} · ${visibleDocuments.length}`}
                </span>
                {selectedTagFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter(null)}
                    className="ghost-btn p-0.5 cursor-pointer shrink-0"
                    title="清除標籤篩選"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {visibleDocuments.length > 1 && (
                <span className="text-[10px] opacity-55" style={{ color: 'var(--text-muted)' }}>
                  拖動排序
                </span>
              )}
            </div>

            {visibleDocuments.length === 0 ? (
              <div
                className="rounded-lg py-5 px-3 text-center text-[11.5px]"
                style={{ color: 'var(--text-muted)' }}
              >
                此分類尚無已匯入論文
              </div>
            ) : (
              visibleDocuments.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                const isDraggingDoc = draggingDocId === doc.id;
                const docDropPos =
                  docDropState?.targetId === doc.id ? docDropState.position : null;
                const pdfProgress = doc.pdfInfo
                  ? `${doc.pdfInfo.translatedUntilPage}/${doc.pdfInfo.totalPages}p`
                  : null;
                const textProgress =
                  doc.textQueue && doc.textQueue.totalSections > 0
                    ? `${doc.textQueue.translatedSections}/${doc.textQueue.totalSections}節`
                    : null;

                return (
                  <div
                    key={doc.id}
                    draggable={renamingDocId !== doc.id}
                    onDragStart={(e) => handleDocDragStart(e, doc.id)}
                    onDragOver={(e) => handleDocDragOver(e, doc.id)}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        if (docDropState?.targetId === doc.id) setDocDropState(null);
                      }
                    }}
                    onDrop={(e) => handleDocDrop(e, doc.id)}
                    onDragEnd={clearDragState}
                    onClick={() => onSelectDocument(doc.id)}
                    data-active={isSelected}
                    className="nav-row group relative px-2.5 py-2 cursor-pointer"
                    style={{
                      opacity: isDraggingDoc ? 0.45 : 1,
                      boxShadow:
                        docDropPos === 'before'
                          ? '0 -2px 0 0 var(--accent)'
                          : docDropPos === 'after'
                            ? '0 2px 0 0 var(--accent)'
                            : undefined,
                    }}
                    title={
                      renamingDocId === doc.id
                        ? undefined
                        : '上下拖動可調整文獻順序，或拖至上方資料夾進行歸類'
                    }
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <FileText
                          className="w-3.5 h-3.5 mt-0.5 shrink-0"
                          style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}
                        />
                        {renamingDocId === doc.id ? (
                          <div
                            className="flex-1 min-w-0 space-y-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <textarea
                              autoFocus
                              rows={2}
                              value={docRenameDraft}
                              onChange={(e) => setDocRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  void handleDocRenameSubmit(doc.id);
                                }
                                if (e.key === 'Escape') setRenamingDocId(null);
                              }}
                              className="w-full rounded-lg border px-2 py-1 text-xs leading-snug focus:outline-none resize-none"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--accent)',
                                color: 'var(--text-primary)',
                              }}
                            />
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setRenamingDocId(null)}
                                className="ghost-btn px-2 py-0.5 text-[10.5px] cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDocRenameSubmit(doc.id)}
                                className="soft-cta px-2.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
                              >
                                儲存
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <h3
                              className="text-[12.5px] font-medium leading-snug line-clamp-2 m-0"
                              style={{
                                color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                              }}
                            >
                              {doc.title}
                            </h3>
                            {doc.authors && (
                              <p
                                className="text-[11px] truncate mt-0.5 m-0"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {doc.authors}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                      {renamingDocId !== doc.id && (
                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingDocId(doc.id);
                              setDocRenameDraft(doc.title);
                            }}
                            className="ghost-btn p-1 cursor-pointer"
                            title="手動修改文獻命名"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (
                                await confirm({
                                  title: t('刪除文獻', 'Delete Document'),
                                  message: t(
                                    `確定要刪除《${doc.title}》及其所有筆記嗎？`,
                                    `Delete "${doc.title}" and all of its notes?`,
                                  ),
                                  confirmLabel: t('刪除', 'Delete'),
                                })
                              ) {
                                onDeleteDocument(doc.id);
                              }
                            }}
                            className="ghost-btn p-1 cursor-pointer"
                            title="刪除此文獻"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 mt-1.5 pl-5.5 text-[10.5px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 font-mono">
                        <span>{doc.paragraphCount}段</span>
                        {pdfProgress && (
                          <span style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}>
                            {pdfProgress}
                          </span>
                        )}
                        {textProgress && <span>{textProgress}</span>}
                        {doc.readingProgress &&
                          doc.readingProgress.paragraphIndex > 0 &&
                          doc.paragraphCount > 1 && (
                            <span
                              style={{ color: 'var(--emerald)' }}
                              title={`上次讀至第 ${doc.readingProgress.paragraphIndex + 1} 段`}
                            >
                              {Math.min(
                                100,
                                Math.round(
                                  (doc.readingProgress.paragraphIndex / (doc.paragraphCount - 1)) *
                                    100,
                                ),
                              )}
                              %
                            </span>
                          )}
                        {doc.noteCount > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <MessageSquareText className="w-2.5 h-2.5" />
                            {doc.noteCount}
                          </span>
                        )}
                      </div>

                      {/* Subtle Ghost Move-to-Folder Dropdown */}
                      <select
                        value={doc.folderId || ''}
                        draggable={false}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          e.stopPropagation();
                          void onMoveDocumentToFolder(doc.id, e.target.value || null);
                        }}
                        className="opacity-65 hover:opacity-100 max-w-[84px] truncate rounded px-1 py-0.5 text-[10px] bg-transparent focus:outline-none cursor-pointer transition-opacity"
                        style={{ color: 'var(--text-muted)' }}
                        title="移至分類收藏夾"
                      >
                        <option value="" style={{ background: '#141416', color: '#e4e4e7' }}>
                          未分類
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
                      </select>
                    </div>

                    {/* Minimalist Dot-Indicator Tags on Document Row */}
                    {doc.tags && doc.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5 pl-5.5">
                        {doc.tags.map((tagName) => {
                          const st = getTagStyle(tagColorByName.get(tagName));
                          return (
                            <span
                              key={tagName}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTagFilter((prev) => (prev === tagName ? null : tagName));
                              }}
                              className="dot-tag inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] leading-tight cursor-pointer"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: st.text }}
                              />
                              <span>{tagName}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {/* Search box */}
          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="搜尋原文、譯文或術語…"
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>

          {/* Filters */}
          <div className="space-y-0.5">
            <div
              className="text-[10.5px] font-medium uppercase tracking-wider px-2 pb-1"
              style={{ color: 'var(--text-muted)' }}
            >
              段落篩選
            </div>
            {(
              [
                {
                  id: 'all',
                  label: `全部段落 (${activeDoc?.paragraphs.length || 0})`,
                  icon: BookMarked,
                },
                {
                  id: 'notes',
                  label: `已有 Gemini 筆記 (${noteParaCount})`,
                  icon: MessageSquareText,
                },
                {
                  id: 'bookmarks',
                  label: `已加書籤重點 (${bookmarkCount})`,
                  icon: Bookmark,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onFilterChange(item.id)}
                  data-active={active}
                  className="nav-row w-full flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer"
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontWeight: active ? 500 : 400,
                  }}
                >
                  <Icon
                    className="w-3.5 h-3.5"
                    style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Headings Outline */}
          <div className="space-y-0.5">
            <div
              className="text-[10.5px] font-medium uppercase tracking-wider px-2 pb-1"
              style={{ color: 'var(--text-muted)' }}
            >
              章節目錄
            </div>
            {headings.length === 0 ? (
              <p className="text-xs px-2" style={{ color: 'var(--text-muted)' }}>
                本篇尚無章節標題。
              </p>
            ) : (
              headings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onJumpToParagraph(h.id)}
                  className="nav-row w-full text-left px-2.5 py-1.5 text-xs leading-snug cursor-pointer"
                  style={{
                    paddingLeft: `${Math.min((h.headingLevel || 1) - 1, 3) * 12 + 10}px`,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div className="line-clamp-2">{h.translation || h.source}</div>
                  {h.source && h.translation && (
                    <div
                      className="text-[10px] truncate mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {h.source}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
