import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { fetchDocuments, streamSsePost } from '../../api';
import type { DocumentRecord, DocumentSummary } from '../../types';

export interface UseBatchTranslationParams {
  translating: boolean;
  translationModel?: string;
  activeDocIdRef: MutableRefObject<string | null>;
  setActiveDoc: Dispatch<SetStateAction<DocumentRecord | null>>;
  setActiveParagraphId: Dispatch<SetStateAction<string | null>>;
  setDocuments: Dispatch<SetStateAction<DocumentSummary[]>>;
  setTranslating: Dispatch<SetStateAction<boolean>>;
  setTranslateStatus: Dispatch<SetStateAction<string>>;
  setTranslatePreview: Dispatch<SetStateAction<string>>;
  setTranslateError: Dispatch<SetStateAction<string>>;
}

export function useBatchTranslation({
  translating,
  translationModel,
  activeDocIdRef,
  setActiveDoc,
  setActiveParagraphId,
  setDocuments,
  setTranslating,
  setTranslateStatus,
  setTranslatePreview,
  setTranslateError,
}: UseBatchTranslationParams) {
  const translateAbortRef = useRef<AbortController | null>(null);

  const abortTranslation = useCallback(() => {
    translateAbortRef.current?.abort();
  }, []);

  const runNextBatchTranslation = useCallback(
    async (targetDoc: DocumentRecord, translateAll = true) => {
      if (translating) return;
      setTranslating(true);
      setTranslateError('');
      setTranslatePreview('');
      setTranslateStatus('正在連線 Gemini 啟動全文自動分批轉譯…');

      const controller = new AbortController();
      translateAbortRef.current = controller;

      let currentDoc = targetDoc;

      try {
        while (true) {
          const endpoint =
            currentDoc.originType === 'pdf'
              ? `/api/documents/${encodeURIComponent(currentDoc.id)}/translate-pdf-batch`
              : `/api/documents/${encodeURIComponent(currentDoc.id)}/translate-text-batch`;

          let updatedDoc: DocumentRecord | null = null;
          let streamErr = '';

          await streamSsePost(
            endpoint,
            { model: translationModel || 'gemini-4-neon' },
            {
              signal: controller.signal,
              onEvent: (eventName, data) => {
                const payload = data as Record<string, unknown>;
                if (eventName === 'status' && typeof payload.message === 'string') {
                  setTranslateStatus(payload.message);
                } else if (eventName === 'delta' && typeof payload.text === 'string') {
                  setTranslatePreview((prev) => prev + payload.text);
                } else if (eventName === 'done' && payload.document) {
                  updatedDoc = payload.document as DocumentRecord;
                  if (activeDocIdRef.current === updatedDoc.id) {
                    setActiveDoc(updatedDoc);
                    setActiveParagraphId((prev) => prev || updatedDoc?.paragraphs[0]?.id || null);
                  }
                  void fetchDocuments().then(setDocuments);
                } else if (eventName === 'error' && typeof payload.error === 'string') {
                  streamErr = payload.error;
                  setTranslateError(payload.error);
                }
              },
            },
          );

          if (streamErr || !updatedDoc || !translateAll || controller.signal.aborted) {
            break;
          }

          currentDoc = updatedDoc as DocumentRecord;

          if (currentDoc.originType === 'pdf') {
            const pdf = currentDoc.pdfInfo;
            if (!pdf || pdf.translatedUntilPage >= pdf.totalPages) {
              break;
            }
            const nextStart = pdf.translatedUntilPage + 1;
            const nextEnd = Math.min(pdf.translatedUntilPage + (pdf.pagesPerBatch || 5), pdf.totalPages);
            setTranslatePreview('');
            setTranslateStatus(
              `已完成至第 ${pdf.translatedUntilPage} / ${pdf.totalPages} 頁，自動接續翻譯第 ${nextStart}–${nextEnd} 頁…`,
            );
            await new Promise((r) => setTimeout(r, 350));
            if (controller.signal.aborted) break;
            continue;
          }

          const remainingText =
            currentDoc.textQueue?.remainingSections?.length ??
            currentDoc.textQueue?.remainingCount ??
            0;
          if (currentDoc.originType !== 'text' || remainingText <= 0) {
            break;
          }
          setTranslatePreview('');
          setTranslateStatus(
            `已完成 ${currentDoc.textQueue?.translatedSections || 0} / ${currentDoc.textQueue?.totalSections || 0} 節，自動接續下一節…`,
          );
          await new Promise((r) => setTimeout(r, 350));
          if (controller.signal.aborted) break;
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setTranslateError(
            err instanceof Error
              ? err.message
              : '自動分批翻譯過程發生錯誤，已保存先前譯完的頁面。',
          );
        }
      } finally {
        translateAbortRef.current = null;
        setTranslating(false);
        setTranslateStatus('');
        setTranslatePreview('');
      }
    },
    [
      activeDocIdRef,
      setActiveDoc,
      setActiveParagraphId,
      setDocuments,
      setTranslateError,
      setTranslatePreview,
      setTranslateStatus,
      setTranslating,
      translating,
      translationModel,
    ],
  );

  return { runNextBatchTranslation, abortTranslation };
}
