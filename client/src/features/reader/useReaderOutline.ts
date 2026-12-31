import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { generateDocumentOutline, saveManualDocumentOutline } from '../../api';
import type { MainViewId } from '../../config/featureTiers';
import type { AppSettings, DocumentRecord, OutlineItem } from '../../types';

export interface UseReaderOutlineParams {
  mainView: MainViewId;
  activeDoc: DocumentRecord | null;
  activeDocIdRef: MutableRefObject<string | null>;
  generatingOutline: boolean;
  translating: boolean;
  settings: AppSettings;
  setActiveDoc: Dispatch<SetStateAction<DocumentRecord | null>>;
  setGeneratingOutline: Dispatch<SetStateAction<boolean>>;
  setOutlineError: Dispatch<SetStateAction<string>>;
  setRetryCountdownSec: Dispatch<SetStateAction<number | null>>;
}

export function useReaderOutline({
  mainView,
  activeDoc,
  activeDocIdRef,
  generatingOutline,
  translating,
  settings,
  setActiveDoc,
  setGeneratingOutline,
  setOutlineError,
  setRetryCountdownSec,
}: UseReaderOutlineParams) {
  const autoOutlineAttemptedRef = useRef<Set<string>>(new Set());
  const outlineRetryCountRef = useRef<Record<string, number>>({});
  const outlineRetryPausedRef = useRef<Set<string>>(new Set());
  const outlineFailedDocsRef = useRef<Set<string>>(new Set());
  const outlineRetryIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearOutlineRetryTimer = useCallback(() => {
    if (outlineRetryIntervalRef.current) {
      clearInterval(outlineRetryIntervalRef.current);
      outlineRetryIntervalRef.current = null;
    }
    setRetryCountdownSec(null);
  }, [setRetryCountdownSec]);

  const handleCancelAutoRetry = useCallback(() => {
    clearOutlineRetryTimer();
    if (activeDocIdRef.current) outlineRetryPausedRef.current.add(activeDocIdRef.current);
  }, [activeDocIdRef, clearOutlineRetryTimer]);

  const handleGenerateAiOutline = useCallback(
    async (docId?: string, forceManualClick = false) => {
      const targetId = docId || activeDoc?.id;
      if (!targetId || generatingOutline) return;

      clearOutlineRetryTimer();
      if (forceManualClick) {
        outlineRetryPausedRef.current.delete(targetId);
        outlineRetryCountRef.current[targetId] = 0;
      }

      setGeneratingOutline(true);
      setOutlineError('');
      try {
        const res = await generateDocumentOutline(targetId, {
          model: settings.translationModel || 'gemini-4-hydrogen',
        });
        outlineFailedDocsRef.current.delete(targetId);
        outlineRetryCountRef.current[targetId] = 0;
        if (activeDocIdRef.current === targetId) setActiveDoc(res.document);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 章節結構識別失敗。';
        setOutlineError(msg);
        outlineFailedDocsRef.current.add(targetId);

        const isMissingKey = /API Key/i.test(msg);
        const attemptsSoFar = outlineRetryCountRef.current[targetId] || 0;
        const retryDelaysSec = [15, 45, 90];

        if (
          !isMissingKey &&
          settings.hasApiKey &&
          !outlineRetryPausedRef.current.has(targetId) &&
          attemptsSoFar < retryDelaysSec.length &&
          activeDocIdRef.current === targetId
        ) {
          const delaySec = retryDelaysSec[attemptsSoFar];
          outlineRetryCountRef.current[targetId] = attemptsSoFar + 1;
          let remaining = delaySec;
          setRetryCountdownSec(remaining);
          outlineRetryIntervalRef.current = setInterval(() => {
            remaining -= 1;
            if (activeDocIdRef.current !== targetId || outlineRetryPausedRef.current.has(targetId)) {
              clearOutlineRetryTimer();
              return;
            }
            if (remaining <= 0) {
              clearOutlineRetryTimer();
              if (document.visibilityState === 'visible' && navigator.onLine !== false) {
                void handleGenerateAiOutline(targetId, false);
              }
            } else {
              setRetryCountdownSec(remaining);
            }
          }, 1000);
        }
      } finally {
        setGeneratingOutline(false);
      }
    },
    [
      activeDoc?.id,
      activeDocIdRef,
      clearOutlineRetryTimer,
      generatingOutline,
      setActiveDoc,
      setGeneratingOutline,
      setOutlineError,
      setRetryCountdownSec,
      settings.hasApiKey,
      settings.translationModel,
    ],
  );

  const handleSaveManualOutline = useCallback(
    async (nextOutline: OutlineItem[]) => {
      if (!activeDoc) return;
      const targetId = activeDoc.id;
      clearOutlineRetryTimer();
      setOutlineError('');
      outlineFailedDocsRef.current.delete(targetId);
      outlineRetryPausedRef.current.add(targetId);
      setActiveDoc((prev) =>
        prev && prev.id === targetId
          ? { ...prev, outline: nextOutline, outlineManuallyEdited: true }
          : prev,
      );
      const res = await saveManualDocumentOutline(targetId, nextOutline);
      if (activeDocIdRef.current === targetId) setActiveDoc(res.document);
    },
    [activeDoc, activeDocIdRef, clearOutlineRetryTimer, setActiveDoc, setOutlineError],
  );

  useEffect(() => {
    const maybeRetryCurrent = () => {
      const targetId = activeDocIdRef.current;
      if (
        mainView !== 'reader' ||
        !targetId ||
        !settings.hasApiKey ||
        generatingOutline ||
        translating ||
        !outlineFailedDocsRef.current.has(targetId) ||
        outlineRetryPausedRef.current.has(targetId) ||
        activeDoc?.outlineManuallyEdited
      ) {
        return;
      }
      if (outlineRetryIntervalRef.current) return;
      void handleGenerateAiOutline(targetId, false);
    };
    const onOnline = () => maybeRetryCurrent();
    const onVisible = () => {
      if (document.visibilityState === 'visible') maybeRetryCurrent();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    activeDoc?.outlineManuallyEdited,
    activeDocIdRef,
    generatingOutline,
    handleGenerateAiOutline,
    mainView,
    settings.hasApiKey,
    translating,
  ]);

  useEffect(() => {
    clearOutlineRetryTimer();
    return () => clearOutlineRetryTimer();
  }, [activeDoc?.id, clearOutlineRetryTimer]);

  useEffect(() => {
    if (
      mainView !== 'reader' ||
      !activeDoc ||
      !settings.hasApiKey ||
      generatingOutline ||
      translating ||
      activeDoc.outlineManuallyEdited ||
      activeDoc.paragraphs.length < 3 ||
      (activeDoc.outline && activeDoc.outline.length > 0) ||
      autoOutlineAttemptedRef.current.has(activeDoc.id)
    ) {
      return;
    }
    autoOutlineAttemptedRef.current.add(activeDoc.id);
    void handleGenerateAiOutline(activeDoc.id, false);
  }, [activeDoc, mainView, settings.hasApiKey, generatingOutline, translating, handleGenerateAiOutline]);

  const resetOutlineRetryForDoc = useCallback((docId: string) => {
    autoOutlineAttemptedRef.current.delete(docId);
    outlineRetryPausedRef.current.delete(docId);
    outlineRetryCountRef.current[docId] = 0;
  }, []);

  return {
    handleCancelAutoRetry,
    handleGenerateAiOutline,
    handleSaveManualOutline,
    resetOutlineRetryForDoc,
  };
}
