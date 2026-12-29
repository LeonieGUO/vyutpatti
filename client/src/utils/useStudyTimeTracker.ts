import { useEffect, useRef } from 'react';
import { postStudyTimeHeartbeat } from '../api';

export interface ActiveStudyTarget {
  /** Current workspace view ID ('home' is not logged as study time) */
  view: string;
  docId?: string | null;
  docTitle?: string | null;
  docAuthor?: string | null;
}

const IDLE_TIMEOUT_MS = 120_000; // Stop counting after 2 minutes of zero interaction
const FLUSH_INTERVAL_SEC = 15;

export function getLocalYmd(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Visibility- and idle-aware active reading/study time tracker.
 * Accumulates active seconds per workspace module & open paper, flushing
 * every 15s and immediately upon switching modules/documents or hiding the tab.
 */
export function useStudyTimeTracker(
  target: ActiveStudyTarget,
  onFlushed?: () => void,
): void {
  const targetRef = useRef<ActiveStudyTarget>(target);
  const onFlushedRef = useRef(onFlushed);
  const lastActivityMsRef = useRef<number>(Date.now());
  const accSecondsRef = useRef<number>(0);

  onFlushedRef.current = onFlushed;

  const flush = (snapshot: ActiveStudyTarget, useKeepalive = false) => {
    const secs = Math.floor(accSecondsRef.current);
    accSecondsRef.current = 0;
    if (secs <= 0) return;
    if (!snapshot.view || snapshot.view === 'home') return;

    const payload = {
      date: getLocalYmd(),
      module: snapshot.view,
      seconds: secs,
      ...(snapshot.view === 'reader' && snapshot.docId
        ? {
            docId: snapshot.docId,
            docTitle: snapshot.docTitle || undefined,
            docAuthor: snapshot.docAuthor || undefined,
          }
        : {}),
    };

    if (useKeepalive && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
        if (navigator.sendBeacon('/api/study-time/heartbeat', blob)) return;
      } catch {
        // fall back to keepalive fetch
      }
    }

    postStudyTimeHeartbeat(payload, useKeepalive)
      .then(() => {
        onFlushedRef.current?.();
      })
      .catch(() => {
        // ignore offline/transient errors
      });
  };

  // When switching views or switching documents, flush previous bucket immediately
  const { view, docId, docTitle, docAuthor } = target;
  useEffect(() => {
    const nextTarget = { view, docId, docTitle, docAuthor };
    const prev = targetRef.current;
    const changed = prev.view !== view || (prev.view === 'reader' && prev.docId !== docId);
    if (changed) {
      flush(prev, false);
    }
    targetRef.current = nextTarget;
    lastActivityMsRef.current = Date.now();
  }, [view, docId, docTitle, docAuthor]);

  useEffect(() => {
    const markActive = () => {
      lastActivityMsRef.current = Date.now();
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'scroll',
      'touchstart',
    ];
    for (const ev of events) {
      window.addEventListener(ev, markActive, { passive: true });
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flush(targetRef.current, true);
      } else {
        lastActivityMsRef.current = Date.now();
      }
    };
    const handlePageHide = () => {
      flush(targetRef.current, true);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    const tick = window.setInterval(() => {
      const cur = targetRef.current;
      if (!cur.view || cur.view === 'home') return;
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastActivityMsRef.current > IDLE_TIMEOUT_MS) return;

      accSecondsRef.current += 1;
      if (accSecondsRef.current >= FLUSH_INTERVAL_SEC) {
        flush(cur, false);
      }
    }, 1000);

    return () => {
      window.clearInterval(tick);
      for (const ev of events) {
        window.removeEventListener(ev, markActive);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      flush(targetRef.current, true);
    };
  }, []);
}
