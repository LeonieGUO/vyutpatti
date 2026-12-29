import { useEffect } from 'react';

/**
 * Dismisses an open modal dialog when the user presses the Escape key,
 * unless `disabled` is true (e.g. while an inline input edit or blocking operation is active).
 */
export function useModalEscape(open: boolean, onClose: () => void, disabled = false): void {
  useEffect(() => {
    if (!open || disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, disabled]);
}
