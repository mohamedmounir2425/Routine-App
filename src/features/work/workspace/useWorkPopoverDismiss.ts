import { useEffect, type RefObject } from 'react';

/**
 * Reliable capture-phase dismissal for floating popovers/dropdowns inside
 * portaled modals where Radix's bubble-phase handlers may be blocked.
 */
export function useWorkPopoverDismiss(
  open: boolean,
  onClose: () => void,
  refs: Array<RefObject<HTMLElement | null>>
): void {
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (target instanceof Element && target.closest('[data-work-nested-popover="true"]')) {
        return;
      }
      for (const ref of refs) {
        if (ref.current && ref.current.contains(target)) {
          return;
        }
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose]);
}
