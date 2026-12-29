import { useEffect, useRef, useState } from 'react';
import type { MainViewId } from '../config/featureTiers';

export interface UseGlobalFileDropOptions {
  importOpen: boolean;
  mainView: MainViewId;
  onClearSelectionPopover: () => void;
  onDropForConverter: (file: File) => void;
  onDropForImport: (file: File) => void;
}

/**
 * Freeze-proof global window drag-and-drop handler using a 350ms dragover
 * heartbeat so the drop overlay can never stay stuck if a drag leaves the window.
 */
export function useGlobalFileDrop({
  importOpen,
  mainView,
  onClearSelectionPopover,
  onDropForConverter,
  onDropForImport,
}: UseGlobalFileDropOptions): {
  windowDragActive: boolean;
  setWindowDragActive: (active: boolean) => void;
} {
  const [windowDragActive, setWindowDragActive] = useState(false);
  const importOpenRef = useRef(importOpen);
  const mainViewRef = useRef(mainView);
  const dragHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacksRef = useRef({
    onClearSelectionPopover,
    onDropForConverter,
    onDropForImport,
  });

  useEffect(() => {
    importOpenRef.current = importOpen;
  }, [importOpen]);

  useEffect(() => {
    mainViewRef.current = mainView;
  }, [mainView]);

  useEffect(() => {
    callbacksRef.current = {
      onClearSelectionPopover,
      onDropForConverter,
      onDropForImport,
    };
  }, [onClearSelectionPopover, onDropForConverter, onDropForImport]);

  useEffect(() => {
    const isExternalFileDrag = (e: DragEvent): boolean => {
      const dt = e.dataTransfer;
      if (!dt) return false;
      const types = Array.from(dt.types || []);
      if (!types.includes('Files')) return false;
      const items = Array.from(dt.items || []);
      if (items.length > 0 && !items.some((i) => i.kind === 'file')) return false;
      return true;
    };

    const dismissOverlay = () => {
      if (dragHideTimerRef.current) {
        clearTimeout(dragHideTimerRef.current);
        dragHideTimerRef.current = null;
      }
      setWindowDragActive(false);
    };

    const onDragOver = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      callbacksRef.current.onClearSelectionPopover();
      if (!importOpenRef.current) {
        setWindowDragActive(true);
      }
      if (dragHideTimerRef.current) clearTimeout(dragHideTimerRef.current);
      dragHideTimerRef.current = setTimeout(() => {
        setWindowDragActive(false);
        dragHideTimerRef.current = null;
      }, 350);
    };

    const onDrop = (e: DragEvent) => {
      dismissOverlay();
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        if (mainViewRef.current === 'converter' && !importOpenRef.current) {
          callbacksRef.current.onDropForConverter(file);
        } else {
          callbacksRef.current.onDropForImport(file);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissOverlay();
    };

    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', dismissOverlay);
    window.addEventListener('blur', dismissOverlay);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      dismissOverlay();
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', dismissOverlay);
      window.removeEventListener('blur', dismissOverlay);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return { windowDragActive, setWindowDragActive };
}
