import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { saveDocumentReadingProgress } from '../../api';
import type { MainViewId } from '../../config/featureTiers';
import type { DocumentRecord, DocumentSummary, ReadingProgress } from '../../types';
import {
  OUTLINE_SIDEBAR_OPEN_KEY,
  pickFreshestProgress,
  readLocalProgress,
  writeLocalProgress,
} from '../../utils/readerHelpers';

export interface UseReadingProgressParams {
  mainView: MainViewId;
  activeDoc: DocumentRecord | null;
  activeDocRef: MutableRefObject<DocumentRecord | null>;
  readerMainRef: MutableRefObject<HTMLElement | null>;
  explicitJumpTargetRef: MutableRefObject<{ docId: string; paragraphId: string } | null>;
  outlineSidebarOpen: boolean;
  setDocuments: Dispatch<SetStateAction<DocumentSummary[]>>;
  setActiveParagraphId: Dispatch<SetStateAction<string | null>>;
  setCurrentVisibleParaId: Dispatch<SetStateAction<string | null>>;
  setRestoredToast: Dispatch<
    SetStateAction<{ paragraphIndex: number; paragraphId: string } | null>
  >;
}

export function useReadingProgress({
  mainView,
  activeDoc,
  activeDocRef,
  readerMainRef,
  explicitJumpTargetRef,
  outlineSidebarOpen,
  setDocuments,
  setActiveParagraphId,
  setCurrentVisibleParaId,
  setRestoredToast,
}: UseReadingProgressParams) {
  const isRestoringScrollRef = useRef(false);
  const progressSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollSpyRafRef = useRef<number | null>(null);
  const restoredToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestProgressRef = useRef<{
    docId: string;
    paragraphId: string;
    paragraphIndex: number;
    scrollRatio: number;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(OUTLINE_SIDEBAR_OPEN_KEY, outlineSidebarOpen ? '1' : '0');
    } catch {
      // ignore
    }
  }, [outlineSidebarOpen]);

  const flushReadingProgress = useCallback((keepalive = false) => {
    if (progressSaveTimerRef.current) {
      clearTimeout(progressSaveTimerRef.current);
      progressSaveTimerRef.current = null;
    }
    const pending = latestProgressRef.current;
    if (!pending) return;
    latestProgressRef.current = null;
    void saveDocumentReadingProgress(
      pending.docId,
      {
        paragraphId: pending.paragraphId,
        paragraphIndex: pending.paragraphIndex,
        scrollRatio: pending.scrollRatio,
      },
      keepalive,
    ).catch(() => {});
  }, []);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushReadingProgress(true);
    };
    const onUnload = () => flushReadingProgress(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [flushReadingProgress]);

  const recordReadingPosition = useCallback(
    (docId: string, paragraphId: string, paragraphIndex: number, scrollRatio: number) => {
      const progress: ReadingProgress = {
        paragraphId,
        paragraphIndex,
        scrollRatio,
        updatedAt: new Date().toISOString(),
      };
      writeLocalProgress(docId, progress);
      latestProgressRef.current = { docId, paragraphId, paragraphIndex, scrollRatio };
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, readingProgress: progress } : d)),
      );
      if (progressSaveTimerRef.current) clearTimeout(progressSaveTimerRef.current);
      progressSaveTimerRef.current = setTimeout(() => {
        flushReadingProgress(false);
      }, 1200);
    },
    [flushReadingProgress, setDocuments],
  );

  const handleReaderScroll = useCallback(() => {
    if (mainView !== 'reader' || !activeDoc || isRestoringScrollRef.current) return;
    if (scrollSpyRafRef.current !== null) return;

    scrollSpyRafRef.current = requestAnimationFrame(() => {
      scrollSpyRafRef.current = null;
      const container = readerMainRef.current;
      if (!container || !activeDoc) return;

      const containerTop = container.getBoundingClientRect().top;
      const articles = container.querySelectorAll<HTMLElement>('article[data-para-id]');
      if (articles.length === 0) return;

      let visibleEl: HTMLElement = articles[0];
      for (const el of articles) {
        if (el.getBoundingClientRect().top - containerTop <= 130) visibleEl = el;
        else break;
      }

      const pid = visibleEl.dataset.paraId;
      const pidx = Number(visibleEl.dataset.paraIndex || '0');
      if (!pid) return;

      setCurrentVisibleParaId((prev) => (prev === pid ? prev : pid));
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const scrollRatio =
        maxScroll > 0 ? Math.min(1, Math.max(0, container.scrollTop / maxScroll)) : 0;
      recordReadingPosition(activeDoc.id, pid, Number.isFinite(pidx) ? pidx : 0, scrollRatio);
    });
  }, [activeDoc, mainView, readerMainRef, recordReadingPosition, setCurrentVisibleParaId]);

  const activeDocId = activeDoc?.id;
  useEffect(() => {
    const doc = activeDocRef.current;
    if (mainView !== 'reader' || !doc || doc.paragraphs.length === 0) return;

    const docId = doc.id;
    const explicit = explicitJumpTargetRef.current;
    if (explicit && explicit.docId === docId) {
      explicitJumpTargetRef.current = null;
      isRestoringScrollRef.current = true;
      const targetPid = explicit.paragraphId;
      const timer = setTimeout(() => {
        const el = document.getElementById(`para-${targetPid}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setActiveParagraphId(targetPid);
        setCurrentVisibleParaId(targetPid);
        setTimeout(() => {
          isRestoringScrollRef.current = false;
        }, 400);
      }, 90);
      return () => clearTimeout(timer);
    }

    const saved = pickFreshestProgress(doc.readingProgress, readLocalProgress(docId));
    const hasSavedTarget =
      saved &&
      doc.paragraphs.some((p) => p.id === saved.paragraphId) &&
      (saved.paragraphIndex > 0 || (saved.scrollRatio ?? 0) > 0.03);

    isRestoringScrollRef.current = true;
    const timer = setTimeout(() => {
      const container = readerMainRef.current;
      if (hasSavedTarget && saved && container) {
        const el = document.getElementById(`para-${saved.paragraphId}`);
        if (el) {
          const offsetTop =
            el.getBoundingClientRect().top -
            container.getBoundingClientRect().top +
            container.scrollTop -
            20;
          container.scrollTo({ top: Math.max(0, offsetTop), behavior: 'auto' });
          setActiveParagraphId(saved.paragraphId);
          setCurrentVisibleParaId(saved.paragraphId);
          setRestoredToast({
            paragraphIndex: saved.paragraphIndex,
            paragraphId: saved.paragraphId,
          });
          if (restoredToastTimerRef.current) clearTimeout(restoredToastTimerRef.current);
          restoredToastTimerRef.current = setTimeout(() => setRestoredToast(null), 4200);
        }
      } else if (container) {
        container.scrollTo({ top: 0, behavior: 'auto' });
        setCurrentVisibleParaId(doc.paragraphs[0]?.id || null);
      }
      setTimeout(() => {
        isRestoringScrollRef.current = false;
      }, 250);
    }, 60);

    return () => clearTimeout(timer);
  }, [
    activeDocId,
    activeDocRef,
    explicitJumpTargetRef,
    mainView,
    readerMainRef,
    setActiveParagraphId,
    setCurrentVisibleParaId,
    setRestoredToast,
  ]);

  return { flushReadingProgress, recordReadingPosition, handleReaderScroll };
}
