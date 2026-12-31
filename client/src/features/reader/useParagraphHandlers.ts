import type { Dispatch, SetStateAction } from 'react';
import {
  deleteParagraphApi,
  fetchDocuments,
  generateParagraphLeipzigGlossApi,
  updateParagraph,
  updateParagraphDetailed,
} from '../../api';
import type {
  AppSettings,
  DocumentRecord,
  DocumentSummary,
  NotesMap,
  ParagraphNotes,
} from '../../types';

interface UseParagraphHandlersParams {
  activeDoc: DocumentRecord | null;
  activeParagraphId: string | null;
  settings: AppSettings;
  setActiveDoc: Dispatch<SetStateAction<DocumentRecord | null>>;
  setDocuments: Dispatch<SetStateAction<DocumentSummary[]>>;
  setNotes: Dispatch<SetStateAction<NotesMap>>;
  setActiveParagraphId: Dispatch<SetStateAction<string | null>>;
  setCurrentVisibleParaId: Dispatch<SetStateAction<string | null>>;
  setPanelOpen: (open: boolean) => void;
  setGlossingParaIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setTranslateError: Dispatch<SetStateAction<string>>;
  recordReadingPosition: (docId: string, pid: string, index: number, ratio: number) => void;
  refreshNotesCounts: () => Promise<void>;
}

export function useParagraphHandlers({
  activeDoc,
  activeParagraphId,
  settings,
  setActiveDoc,
  setDocuments,
  setNotes,
  setActiveParagraphId,
  setCurrentVisibleParaId,
  setPanelOpen,
  setGlossingParaIds,
  setTranslateError,
  recordReadingPosition,
  refreshNotesCounts,
}: UseParagraphHandlersParams) {
  const handleSelectParagraph = (pid: string, openPanel = false) => {
    setActiveParagraphId(pid);
    setCurrentVisibleParaId(pid);
    if (activeDoc) {
      const found = activeDoc.paragraphs.find((p) => p.id === pid);
      if (found) {
        const ratio =
          activeDoc.paragraphs.length > 1
            ? found.index / (activeDoc.paragraphs.length - 1)
            : 0;
        recordReadingPosition(activeDoc.id, pid, found.index, ratio);
      }
    }
    if (openPanel) setPanelOpen(true);
  };

  const handleToggleBookmark = async (pid: string, nextValue: boolean) => {
    if (!activeDoc) return;
    await updateParagraph(activeDoc.id, pid, { bookmarked: nextValue });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) =>
              p.id === pid ? { ...p, bookmarked: nextValue } : p,
            ),
          }
        : prev,
    );
    void refreshNotesCounts();
  };

  const handleSaveUserNote = async (
    pid: string,
    userNote: string,
    tags: string[],
    bookmarked?: boolean,
  ) => {
    if (!activeDoc) return;
    const updatedPara = await updateParagraph(activeDoc.id, pid, {
      userNote,
      tags,
      ...(bookmarked !== undefined ? { bookmarked } : {}),
    });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? updatedPara : p)),
          }
        : prev,
    );
    void refreshNotesCounts();
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleSaveParagraphEdit = async (
    pid: string,
    source: string,
    translation: string,
    syncCorpus = true,
    pageRange?: string,
  ) => {
    if (!activeDoc) return;
    const res = await updateParagraphDetailed(activeDoc.id, pid, {
      source,
      translation,
      syncCorpus,
      pageRange: pageRange !== undefined ? pageRange || null : undefined,
    });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? res.paragraph : p)),
          }
        : prev,
    );
    return res.corpusSync;
  };

  const handleDeleteParagraph = async (pid: string) => {
    if (!activeDoc) return;
    const docId = activeDoc.id;
    const res = await deleteParagraphApi(docId, pid);
    setActiveDoc((prev) =>
      prev && prev.id === docId
        ? {
            ...prev,
            paragraphs: res.paragraphs,
            outline: res.outline,
            readingProgress: res.readingProgress,
          }
        : prev,
    );
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, paragraphCount: res.remainingCount } : d)),
    );
    setNotes((prev) => {
      if (!prev[pid]) return prev;
      const next = { ...prev };
      delete next[pid];
      return next;
    });
    if (activeParagraphId === pid) {
      setActiveParagraphId(res.readingProgress?.paragraphId || res.paragraphs[0]?.id || null);
    }
    void refreshNotesCounts();
  };

  const handleSaveParagraphGlossEdit = async (
    pid: string,
    glossMarkdown: string,
    syncCorpus: boolean,
    verifyGloss = false,
  ) => {
    if (!activeDoc) return;
    const res = await updateParagraphDetailed(activeDoc.id, pid, {
      glossMarkdown,
      syncCorpus,
      verifyGloss,
    });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? res.paragraph : p)),
          }
        : prev,
    );
    return res.corpusSync;
  };

  const handleGenerateParagraphGloss = async (
    pid: string,
    selectedText?: string,
    replace = true,
  ) => {
    if (!activeDoc) return;
    const docId = activeDoc.id;
    setGlossingParaIds((prev) => ({ ...prev, [pid]: true }));
    setTranslateError('');
    try {
      const res = await generateParagraphLeipzigGlossApi(docId, pid, {
        selectedText,
        model: settings.translationModel || 'gemini-4-hydrogen',
        includeSyntaxNote: false,
        replace,
      });
      setActiveDoc((prev) =>
        prev && prev.id === docId
          ? {
              ...prev,
              paragraphs: prev.paragraphs.map((p) => (p.id === pid ? res.paragraph : p)),
            }
          : prev,
      );
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : '萊比錫逐詞標註失敗。');
    } finally {
      setGlossingParaIds((prev) => {
        const next = { ...prev };
        delete next[pid];
        return next;
      });
    }
  };

  const handleClearParagraphGloss = async (pid: string) => {
    if (!activeDoc) return;
    const updatedPara = await updateParagraph(activeDoc.id, pid, { glossMarkdown: null });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? updatedPara : p)),
          }
        : prev,
    );
  };

  const handleThreadUpdated = (paragraphId: string, thread: ParagraphNotes | undefined) => {
    setNotes((prev) => {
      const next = { ...prev };
      if (!thread) delete next[paragraphId];
      else next[paragraphId] = thread;
      return next;
    });
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  return {
    handleSelectParagraph,
    handleToggleBookmark,
    handleSaveUserNote,
    handleSaveParagraphEdit,
    handleDeleteParagraph,
    handleSaveParagraphGlossEdit,
    handleGenerateParagraphGloss,
    handleClearParagraphGloss,
    handleThreadUpdated,
  };
}
