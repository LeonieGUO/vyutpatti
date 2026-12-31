import { useEffect, useState, type MutableRefObject } from 'react';
import { fetchDocument, fetchDocuments, fetchFolders, fetchTags } from '../api';
import type { DocumentRecord, DocumentSummary, FolderRecord, NotesMap, TagRecord } from '../types';

export interface UseRealtimeSyncOptions {
  enabled: boolean;
  activeDocIdRef: MutableRefObject<string | null>;
  translatingRef: MutableRefObject<boolean>;
  onRefreshNotesCounts: () => void | Promise<void>;
  onDocumentsLoaded: (docs: DocumentSummary[]) => void;
  onFoldersLoaded: (folders: FolderRecord[]) => void;
  onTagsLoaded: (tags: TagRecord[]) => void;
  onActiveDocRefreshed: (doc: DocumentRecord, notes: NotesMap) => void;
}

export interface UseRealtimeSyncResult {
  syncRevision: number;
  setSyncRevision: React.Dispatch<React.SetStateAction<number>>;
  syncState: 'connected' | 'syncing' | 'reconnecting';
  setSyncState: (state: 'connected' | 'syncing' | 'reconnecting') => void;
}

/**
 * Manages real-time multi-device sync via Server-Sent Events (`/api/events`)
 * and automatic visibility-change resync when the browser tab wakes up.
 */
export function useRealtimeSync({
  enabled,
  activeDocIdRef,
  translatingRef,
  onRefreshNotesCounts,
  onDocumentsLoaded,
  onFoldersLoaded,
  onTagsLoaded,
  onActiveDocRefreshed,
}: UseRealtimeSyncOptions): UseRealtimeSyncResult {
  const [syncRevision, setSyncRevision] = useState(0);
  const [syncState, setSyncState] = useState<'connected' | 'syncing' | 'reconnecting'>('connected');

  useEffect(() => {
    if (!enabled) return;

    const pullLatest = async (kind: string, changedDocId?: string) => {
      try {
        setSyncState('syncing');
        const [list, folderList, tagList] = await Promise.all([
          fetchDocuments(),
          fetchFolders().catch(() => null),
          fetchTags().catch(() => null),
        ]);
        onDocumentsLoaded(list);
        if (folderList) onFoldersLoaded(folderList);
        if (tagList) onTagsLoaded(tagList);
        void onRefreshNotesCounts();

        const currentId = activeDocIdRef.current;
        if (
          currentId &&
          !translatingRef.current &&
          (kind === 'all' ||
            kind === 'notes' ||
            (kind === 'document' && (!changedDocId || changedDocId === currentId)))
        ) {
          if (list.some((d) => d.id === currentId)) {
            const { document, notes: loadedNotes } = await fetchDocument(currentId);
            onActiveDocRefreshed(document, loadedNotes);
          }
        }
        setSyncRevision((r) => r + 1);
      } catch {
        // ignore transient network errors
      } finally {
        setSyncState('connected');
      }
    };

    const es = new EventSource('/api/events');

    es.addEventListener('open', () => {
      setSyncState('connected');
    });

    es.addEventListener('sync', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          kind?: string;
          docId?: string;
        };
        void pullLatest(data.kind || 'all', data.docId);
      } catch {
        void pullLatest('all');
      }
    });

    es.addEventListener('status', (ev) => {
      try {
        const st = JSON.parse((ev as MessageEvent).data) as {
          cloudBucketSync?: { state?: string };
        };
        if (st.cloudBucketSync?.state === 'syncing') {
          setSyncState('syncing');
        } else {
          setSyncState('connected');
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('error', () => {
      setSyncState('reconnecting');
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pullLatest('all');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      es.close();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    enabled,
    activeDocIdRef,
    translatingRef,
    onRefreshNotesCounts,
    onDocumentsLoaded,
    onFoldersLoaded,
    onTagsLoaded,
    onActiveDocRefreshed,
  ]);

  return { syncRevision, setSyncRevision, syncState, setSyncState };
}
