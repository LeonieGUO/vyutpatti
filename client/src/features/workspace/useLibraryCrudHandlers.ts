import type { Dispatch, SetStateAction } from 'react';
import {
  addFolderLink,
  createFolder,
  createTagApi,
  deleteDocument,
  deleteFolder,
  deleteFolderLink,
  deleteTagApi,
  fetchDocument,
  fetchDocuments,
  fetchFolders,
  moveDocumentToFolder,
  renameDocument,
  renameFolder,
  reorderDocumentsApi,
  reorderFoldersApi,
  updateDocumentTagsApi,
  updateTagApi,
} from '../../api';
import type { DocumentRecord, DocumentSummary, FolderRecord, TagRecord } from '../../types';

interface UseLibraryCrudParams {
  activeDoc: DocumentRecord | null;
  documents: DocumentSummary[];
  folders: FolderRecord[];
  quickTagDraft: string;
  setActiveDoc: Dispatch<SetStateAction<DocumentRecord | null>>;
  setDocuments: Dispatch<SetStateAction<DocumentSummary[]>>;
  setFolders: Dispatch<SetStateAction<FolderRecord[]>>;
  setTags: Dispatch<SetStateAction<TagRecord[]>>;
  setQuickTagDraft: Dispatch<SetStateAction<string>>;
  loadLibrary: (preferredDocId?: string) => Promise<void>;
}

export function useLibraryCrudHandlers({
  activeDoc,
  documents,
  folders,
  quickTagDraft,
  setActiveDoc,
  setDocuments,
  setFolders,
  setTags,
  setQuickTagDraft,
  loadLibrary,
}: UseLibraryCrudParams) {
  const handleRenameDocument = async (docId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const updated = await renameDocument(docId, trimmed);
    if (activeDoc?.id === docId) setActiveDoc(updated);
    setDocuments(await fetchDocuments());
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    await loadLibrary(activeDoc?.id === id ? undefined : activeDoc?.id);
  };

  const handleMoveDocumentToFolder = async (docId: string, folderId: string | null) => {
    await moveDocumentToFolder(docId, folderId);
    setDocuments(await fetchDocuments());
    if (activeDoc?.id === docId) {
      setActiveDoc((prev) => (prev ? { ...prev, folderId: folderId || undefined } : prev));
    }
  };

  const handleReorderFolders = async (orderedIds: string[]) => {
    const byId = new Map(folders.map((f) => [f.id, f]));
    const optimistic = orderedIds
      .map((id) => byId.get(id))
      .filter((f): f is FolderRecord => Boolean(f));
    for (const f of folders) {
      if (!orderedIds.includes(f.id)) optimistic.push(f);
    }
    setFolders(optimistic);
    try {
      setFolders(await reorderFoldersApi(orderedIds));
    } catch {
      setFolders(await fetchFolders());
    }
  };

  const handleReorderDocuments = async (orderedIds: string[]) => {
    const byId = new Map(documents.map((d) => [d.id, d]));
    const optimistic: DocumentSummary[] = [];
    for (const id of orderedIds) {
      const doc = byId.get(id);
      if (doc) optimistic.push({ ...doc, sortOrder: optimistic.length });
    }
    for (const d of documents) {
      if (!orderedIds.includes(d.id)) {
        optimistic.push({ ...d, sortOrder: optimistic.length });
      }
    }
    setDocuments(optimistic);
    try {
      setDocuments(await reorderDocumentsApi(orderedIds));
    } catch {
      setDocuments(await fetchDocuments());
    }
  };

  const handleCreateFolder = async (name: string) => setFolders(await createFolder(name));
  const handleRenameFolder = async (id: string, name: string) => setFolders(await renameFolder(id, name));

  const handleDeleteFolder = async (id: string) => {
    setFolders(await deleteFolder(id));
    setDocuments(await fetchDocuments());
  };

  const handleAddFolderLink = async (folderId: string, title: string, url: string) => {
    setFolders(await addFolderLink(folderId, { title, url }));
  };

  const handleDeleteFolderLink = async (folderId: string, linkId: string) => {
    setFolders(await deleteFolderLink(folderId, linkId));
  };

  const handleToggleDocTag = async (tagName: string) => {
    if (!activeDoc) return;
    const current = activeDoc.tags || [];
    const nextTags = current.includes(tagName)
      ? current.filter((t) => t !== tagName)
      : [...current, tagName];
    setActiveDoc((prev) => (prev ? { ...prev, tags: nextTags } : prev));
    const res = await updateDocumentTagsApi(activeDoc.id, nextTags);
    setActiveDoc(res.document);
    setTags(res.tags);
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleQuickCreateDocTag = async () => {
    const clean = quickTagDraft.replace(/^#+/, '').trim();
    if (!clean || !activeDoc) return;
    setQuickTagDraft('');
    const current = activeDoc.tags || [];
    const nextTags = current.includes(clean) ? current : [...current, clean];
    const res = await updateDocumentTagsApi(activeDoc.id, nextTags);
    setActiveDoc(res.document);
    setTags(res.tags);
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleCreateTag = async (payload: { name: string; starred?: boolean; color?: string }) => {
    const res = await createTagApi(payload);
    setTags(res.tags);
  };

  const handleUpdateTag = async (
    id: string,
    patch: { name?: string; starred?: boolean; color?: string },
  ) => {
    const res = await updateTagApi(id, patch);
    setTags(res.tags);
    setDocuments(await fetchDocuments());
    if (activeDoc) {
      const { document } = await fetchDocument(activeDoc.id);
      setActiveDoc(document);
    }
  };

  const handleDeleteTag = async (id: string) => {
    setTags(await deleteTagApi(id));
    setDocuments(await fetchDocuments());
    if (activeDoc) {
      const { document } = await fetchDocument(activeDoc.id);
      setActiveDoc(document);
    }
  };

  return {
    handleRenameDocument,
    handleDeleteDocument,
    handleMoveDocumentToFolder,
    handleReorderFolders,
    handleReorderDocuments,
    handleCreateFolder,
    handleRenameFolder,
    handleDeleteFolder,
    handleAddFolderLink,
    handleDeleteFolderLink,
    handleToggleDocTag,
    handleQuickCreateDocTag,
    handleCreateTag,
    handleUpdateTag,
    handleDeleteTag,
  };
}
