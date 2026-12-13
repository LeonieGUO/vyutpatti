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
}: SidebarProps) {
  const [tab, setTab] = useState<'library' | 'outline'>('library');
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('all'); // 'all' | 'uncategorized' | folderId
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    'folder-advisor-blogs': true,
  });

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
  const noteParaCount = Object.values(notes).filter((t) => t.messages.length > 0).length;
  const bookmarkCount = (activeDoc?.paragraphs || []).filter((p) => p.bookmarked).length;

  const uncategorizedCount = documents.filter((d) => !d.folderId).length;

  const tagColorByName = new Map(tags.map((t) => [t.name, t.color]));
  const docCountByTag = new Map<string, number>();
  for (const d of documents) {
    for (const t of d.tags || []) {
      docCountByTag.set(t, (docCountByTag.get(t) || 0) + 1);
    }
  }

  const visibleDocuments = documents.filter((d) => {
    if (selectedTagFilter && !(d.tags || []).includes(selectedTagFilter)) return false;
    if (selectedFolderFilter === 'all') return true;
    if (selectedFolderFilter === 'uncategorized') return !d.folderId;
    return d.folderId === selectedFolderFilter;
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
      className="glass-panel flex flex-col h-full border-r w-[285px] shrink-0 select-none"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Vyutpatti App Cover Banner + CTA */}
      <div className="p-3.5 border-b space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div
          className="relative rounded-2xl overflow-hidden border"
          style={{
            borderColor: 'rgba(231, 201, 138, 0.25)',
            backgroundColor: '#0b1020',
          }}
        >
          <div className="flex items-center gap-3 p-2.5">
            <img
              src="/vyutpatti-cover.jpg"
              alt="Vyutpatti Cover"
              className="w-14 h-14 rounded-xl object-cover shrink-0 border"
              style={{ borderColor: 'rgba(231, 201, 138, 0.35)' }}
            />
            <div className="min-w-0">
              <div
                className="text-sm font-bold tracking-tight"
                style={{ fontFamily: 'var(--font-display)', color: '#fafafa' }}
              >
                Vyutpatti
              </div>
              <div
                className="text-[11px] script-safe truncate mt-0.5"
                style={{ color: '#e7c98a' }}
              >
                संस्कृत · བོད་ཡིག · 𗼇𗟲
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenImport(
              selectedFolderFilter !== 'all' && selectedFolderFilter !== 'uncategorized'
                ? selectedFolderFilter
                : undefined,
            )
          }
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full text-xs font-semibold transition hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
        >
          <Plus className="w-4 h-4" />
          <span>匯入論文 / PDF 翻譯</span>
        </button>

        {/* Tabs */}
        <div
          className="grid grid-cols-2 p-1 rounded-full text-xs border"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setTab('library')}
            className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full font-medium transition cursor-pointer"
            style={{
              backgroundColor: tab === 'library' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'library' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <Library className="w-3.5 h-3.5" />
            <span>文獻書庫 ({documents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('outline')}
            className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full font-medium transition cursor-pointer"
            style={{
              backgroundColor: tab === 'outline' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'outline' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            <ListTree className="w-3.5 h-3.5" />
            <span>大綱與篩選</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {tab === 'library' ? (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {/* Folders / Collections Section */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-1.5 pb-0.5">
              <span
                className="text-[11px] font-semibold tracking-wide"
                style={{ color: 'var(--text-muted)' }}
              >
                分類收藏夾
              </span>
              <button
                type="button"
                onClick={() => setCreatingFolder((v) => !v)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--accent)' }}
                title="新建文獻分類收藏夾"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>新建</span>
              </button>
            </div>

            {creatingFolder && (
              <div
                className="flex items-center gap-1 p-1.5 rounded-xl border"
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
                  placeholder="輸入資料夾名稱（如：中觀、西夏）"
                  className="flex-1 min-w-0 bg-transparent text-xs px-1.5 py-1 focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={() => void handleCreateFolderSubmit()}
                  className="p-1 rounded-md cursor-pointer"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingFolder(false)}
                  className="p-1 rounded-md cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* All Documents & Uncategorized Filter Pills */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setSelectedFolderFilter('all')}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition cursor-pointer border"
                style={{
                  backgroundColor:
                    selectedFolderFilter === 'all' ? 'var(--bg-active)' : 'transparent',
                  borderColor:
                    selectedFolderFilter === 'all' ? 'var(--border-strong)' : 'transparent',
                  color:
                    selectedFolderFilter === 'all' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span className="truncate font-medium">全部文獻</span>
                <span className="text-[10px] opacity-75">{documents.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedFolderFilter('uncategorized')}
                onDragOver={handleUncategorizedDragOver}
                onDragLeave={() => {
                  if (folderDocTargetId === 'uncategorized') setFolderDocTargetId(null);
                }}
                onDrop={handleUncategorizedDrop}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition cursor-pointer border"
                style={{
                  backgroundColor:
                    folderDocTargetId === 'uncategorized'
                      ? 'var(--accent-soft)'
                      : selectedFolderFilter === 'uncategorized'
                        ? 'var(--bg-active)'
                        : 'transparent',
                  borderColor:
                    folderDocTargetId === 'uncategorized'
                      ? 'rgba(231, 201, 138, 0.85)'
                      : selectedFolderFilter === 'uncategorized'
                        ? 'var(--border-strong)'
                        : 'transparent',
                  color:
                    folderDocTargetId === 'uncategorized'
                      ? 'var(--accent)'
                      : selectedFolderFilter === 'uncategorized'
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                }}
                title="點擊篩選未分類文獻，或將文獻拖至此處移出資料夾"
              >
                <span className="truncate font-medium">
                  {folderDocTargetId === 'uncategorized' ? '放開移出' : '未分類'}
                </span>
                <span className="text-[10px] opacity-75">{uncategorizedCount}</span>
              </button>
            </div>

            {/* Folder Tree Items */}
            <div className="space-y-1 pt-0.5">
              {/* Pinned Dedicated Notes & Bookmarks Folder */}
              <button
                type="button"
                onClick={onOpenNotesHub}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition cursor-pointer"
                style={{
                  backgroundColor: isNotesHubView ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  borderColor: isNotesHubView
                    ? 'rgba(231, 201, 138, 0.45)'
                    : 'var(--border-subtle)',
                }}
              >
                <StickyNote className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span
                  className="text-xs font-semibold truncate flex-1"
                  style={{ color: isNotesHubView ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  我的筆記與書籤
                </span>
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full font-mono"
                  style={{
                    backgroundColor: isNotesHubView ? 'var(--cta-bg)' : 'var(--bg-elevated)',
                    color: isNotesHubView ? 'var(--cta-fg)' : 'var(--accent)',
                  }}
                >
                  {notesHubTotalCount}
                </span>
              </button>

              {folders.map((folder) => {
                const isExpanded = Boolean(expandedFolders[folder.id]);
                const isSelected = selectedFolderFilter === folder.id;
                const folderDocs = documents.filter((d) => d.folderId === folder.id);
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
                    className="rounded-xl border transition"
                    style={{
                      opacity: isDraggingThis ? 0.45 : 1,
                      backgroundColor: isDocHovering
                        ? 'var(--accent-soft)'
                        : isSelected
                          ? 'var(--bg-active)'
                          : 'var(--bg-subtle)',
                      borderColor: isDocHovering
                        ? 'rgba(231, 201, 138, 0.85)'
                        : isSelected
                          ? 'rgba(231, 201, 138, 0.35)'
                          : 'var(--border-subtle)',
                      boxShadow:
                        dropPos === 'before'
                          ? '0 -2px 0 0 #e7c98a'
                          : dropPos === 'after'
                            ? '0 2px 0 0 #e7c98a'
                            : undefined,
                    }}
                  >
                    <div
                      draggable={!isRenaming}
                      onDragStart={(e) => handleFolderDragStart(e, folder.id)}
                      onDragEnd={clearDragState}
                      className="group flex items-center gap-1 px-1.5 py-1.5"
                      title={isRenaming ? undefined : '上下拖動可調整資料夾順序，亦可將下方文獻拖入'}
                    >
                      {!isRenaming && (
                        <span
                          className="cursor-grab active:cursor-grabbing opacity-35 group-hover:opacity-85 transition-opacity shrink-0"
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
                          className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <FolderOpen
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: 'var(--accent)' }}
                            />
                          ) : (
                            <Folder
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: 'var(--accent)' }}
                            />
                          )}
                          <span
                            className="text-xs font-medium truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {folder.name}
                          </span>
                          <span
                            className="text-[10px] ml-auto shrink-0 pr-0.5"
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
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--accent)' }}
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
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            title="重新命名資料夾"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `確定要刪除收藏夾「${folder.name}」嗎？（夾內的論文將移回「未分類」，不會刪除）`,
                                )
                              ) {
                                if (selectedFolderFilter === folder.id) {
                                  setSelectedFolderFilter('all');
                                }
                                void onDeleteFolder(folder.id);
                              }
                            }}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            title="刪除資料夾"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Expanded Folder Body: DW's Blogs Translation Entry + External Links */}
                    {isExpanded && (
                      <div
                        className="px-2 pb-2 pt-1 space-y-1.5 border-t"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {folder.id === 'folder-advisor-blogs' && (
                          <button
                            type="button"
                            onClick={onOpenDwBlogs}
                            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11.5px] font-semibold transition cursor-pointer border"
                            style={
                              isDwBlogsView
                                ? {
                                    backgroundColor: 'var(--cta-bg)',
                                    color: 'var(--cta-fg)',
                                    borderColor: 'var(--cta-bg)',
                                  }
                                : {
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent)',
                                    borderColor: 'rgba(231, 201, 138, 0.32)',
                                  }
                            }
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>瀏覽並一鍵翻譯博客文章</span>
                          </button>
                        )}
                        {folder.links.map((link) => (
                          <div
                            key={link.id}
                            className="group/link flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg hover:opacity-95 transition"
                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                          >
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 min-w-0 flex-1 no-underline"
                              title={link.url}
                            >
                              <Globe
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--accent)' }}
                              />
                              <div className="min-w-0">
                                <div
                                  className="text-[11.5px] font-medium truncate"
                                  style={{ color: 'var(--text-primary)' }}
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
                            <div className="flex items-center gap-0.5 shrink-0">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded hover:opacity-80"
                                style={{ color: 'var(--text-muted)' }}
                                title="在新分頁打開網站"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => void onDeleteFolderLink(folder.id, link.id)}
                                className="opacity-0 group-hover/link:opacity-100 p-1 rounded hover:opacity-80 cursor-pointer"
                                style={{ color: 'var(--text-muted)' }}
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
                                className="px-2 py-0.5 rounded text-[10px] cursor-pointer"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleAddLinkSubmit(folder.id)}
                                className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer"
                                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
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
                              尚無文獻或網址，可從下方文獻選單移入。
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom User Tags Section */}
          <div
            className="pt-2.5 border-t space-y-1.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between px-1.5">
              <span
                className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide"
                style={{ color: 'var(--text-muted)' }}
              >
                <Tag className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                <span>我的標籤</span>
              </span>
              <button
                type="button"
                onClick={onOpenTagManager}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--accent)' }}
                title="管理、新增、收藏與編輯自訂標籤"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>管理</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1 px-0.5">
              {tags.map((t) => {
                const st = getTagStyle(t.color);
                const active = selectedTagFilter === t.name;
                const count = docCountByTag.get(t.name) || 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTagFilter((prev) => (prev === t.name ? null : t.name))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] transition cursor-pointer"
                    style={
                      active
                        ? {
                            backgroundColor: st.text,
                            borderColor: st.text,
                            color: '#09090b',
                            fontWeight: 600,
                          }
                        : {
                            backgroundColor: st.bg,
                            borderColor: st.border,
                            color: st.text,
                          }
                    }
                    title={`點擊篩選「#${t.name}」標籤文獻（${count} 篇）`}
                  >
                    {t.starred && (
                      <Star
                        className="w-2.5 h-2.5 shrink-0"
                        fill="currentColor"
                      />
                    )}
                    <span className="truncate max-w-[140px]">#{t.name}</span>
                    {count > 0 && <span className="opacity-75 font-mono text-[9.5px]">{count}</span>}
                  </button>
                );
              })}
              {tags.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenTagManager}
                  className="text-[11px] px-2 py-1 rounded-lg border border-dashed cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                >
                  ＋ 建立第一個自訂標籤
                </button>
              )}
            </div>
          </div>

          {/* Documents List */}
          <div
            className="pt-2.5 border-t space-y-1.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between px-1.5 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="text-[11px] font-semibold tracking-wide truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {selectedTagFilter
                    ? `#${selectedTagFilter} (${visibleDocuments.length})`
                    : selectedFolderFilter === 'all'
                      ? `全部文獻 (${visibleDocuments.length})`
                      : selectedFolderFilter === 'uncategorized'
                        ? `未分類文獻 (${visibleDocuments.length})`
                        : `${folders.find((f) => f.id === selectedFolderFilter)?.name || '資料夾'} (${visibleDocuments.length})`}
                </span>
                {selectedTagFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter(null)}
                    className="p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0"
                    style={{ color: 'var(--accent)' }}
                    title="清除標籤篩選"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {visibleDocuments.length > 1 && (
                <span className="text-[10px] opacity-60" style={{ color: 'var(--text-muted)' }}>
                  拖動排序
                </span>
              )}
            </div>

            {visibleDocuments.length === 0 ? (
              <div
                className="rounded-xl border p-3.5 text-center text-[11px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                此分類尚無已匯入論文。
              </div>
            ) : (
              visibleDocuments.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                const isDraggingDoc = draggingDocId === doc.id;
                const docDropPos =
                  docDropState?.targetId === doc.id ? docDropState.position : null;
                const pdfProgress = doc.pdfInfo
                  ? `${doc.pdfInfo.translatedUntilPage}/${doc.pdfInfo.totalPages}頁`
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
                    className="group relative rounded-xl p-2.5 border transition cursor-pointer"
                    style={{
                      opacity: isDraggingDoc ? 0.45 : 1,
                      backgroundColor: isSelected ? 'var(--bg-active)' : 'transparent',
                      borderColor: isSelected ? 'var(--border-strong)' : 'transparent',
                      boxShadow:
                        docDropPos === 'before'
                          ? '0 -2px 0 0 #e7c98a'
                          : docDropPos === 'after'
                            ? '0 2px 0 0 #e7c98a'
                            : undefined,
                    }}
                    title={
                      renamingDocId === doc.id
                        ? undefined
                        : '上下拖動可調整文獻順序，或拖至上方資料夾進行歸類'
                    }
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-start gap-1.5 min-w-0 flex-1">
                        {renamingDocId !== doc.id && (
                          <span
                            className="mt-0.5 cursor-grab active:cursor-grabbing opacity-30 group-hover:opacity-85 transition-opacity shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <FileText
                          className="w-4 h-4 mt-0.5 shrink-0"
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
                                className="px-2 py-0.5 rounded text-[10px] cursor-pointer"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDocRenameSubmit(doc.id)}
                                className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer"
                                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                              >
                                儲存
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <h3
                              className="text-xs font-semibold leading-snug line-clamp-2 m-0"
                              style={{ color: 'var(--text-primary)' }}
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
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                            title="手動修改文獻命名"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(`確定要刪除《${doc.title}》及其所有筆記嗎？`)) {
                                onDeleteDocument(doc.id);
                              }
                            }}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            title="刪除此文獻"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      className="flex flex-wrap items-center justify-between gap-1.5 mt-2 text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                        >
                          {doc.paragraphCount} 段
                        </span>
                        {doc.readingProgress &&
                          doc.readingProgress.paragraphIndex > 0 &&
                          doc.paragraphCount > 1 && (
                            <span
                              className="px-1.5 py-0.5 rounded font-mono"
                              style={{
                                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                color: 'var(--emerald)',
                              }}
                              title={`上次讀至第 ${doc.readingProgress.paragraphIndex + 1} 段`}
                            >
                              §{doc.readingProgress.paragraphIndex + 1} (
                              {Math.min(
                                100,
                                Math.round(
                                  (doc.readingProgress.paragraphIndex / (doc.paragraphCount - 1)) *
                                    100,
                                ),
                              )}
                              %)
                            </span>
                          )}
                        {pdfProgress && (
                          <span
                            className="px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }}
                          >
                            PDF {pdfProgress}
                          </span>
                        )}
                        {textProgress && (
                          <span
                            className="px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }}
                          >
                            分節 {textProgress}
                          </span>
                        )}
                        {doc.noteCount > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
                          >
                            <MessageSquareText className="w-2.5 h-2.5" />
                            {doc.noteCount}
                          </span>
                        )}
                      </div>

                      {/* Quick Move-to-Folder Dropdown */}
                      <select
                        value={doc.folderId || ''}
                        draggable={false}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          e.stopPropagation();
                          void onMoveDocumentToFolder(doc.id, e.target.value || null);
                        }}
                        className="max-w-[96px] truncate rounded px-1.5 py-0.5 text-[10px] border focus:outline-none cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                        title="移至分類收藏夾"
                      >
                        <option value="">未分類</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            📁 {f.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Custom User Tags on Document Card */}
                    {doc.tags && doc.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {doc.tags.map((tagName) => {
                          const st = getTagStyle(tagColorByName.get(tagName));
                          return (
                            <span
                              key={tagName}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTagFilter((prev) => (prev === tagName ? null : tagName));
                              }}
                              className="px-1.5 py-0.2 rounded-full border text-[9.5px] leading-tight cursor-pointer hover:opacity-85"
                              style={{
                                backgroundColor: st.bg,
                                borderColor: st.border,
                                color: st.text,
                              }}
                            >
                              #{tagName}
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
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Search box */}
          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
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
          <div className="space-y-1">
            <div className="text-[11px] font-medium px-1" style={{ color: 'var(--text-muted)' }}>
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
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Headings Outline */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium px-1" style={{ color: 'var(--text-muted)' }}>
              章節目錄
            </div>
            {headings.length === 0 ? (
              <p className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>
                本篇尚無章節標題。
              </p>
            ) : (
              headings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onJumpToParagraph(h.id)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs leading-snug hover:opacity-80 transition cursor-pointer"
                  style={{
                    paddingLeft: `${Math.min((h.headingLevel || 1) - 1, 3) * 12 + 10}px`,
                    color: 'var(--text-primary)',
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
