import { useEffect, useRef, useState } from 'react';

export interface VisualViewportState {
  keyboardInset: number;
  viewportHeight: number | null;
  isKeyboardOpen: boolean;
}

const DEFAULT_STATE: VisualViewportState = {
  keyboardInset: 0,
  viewportHeight: null,
  isKeyboardOpen: false,
};

/**
 * Cleanly blurs the currently focused input/textarea so the virtual keyboard
 * dismisses smoothly before a mobile sheet or sub-sheet closes.
 */
export function blurActiveElement(): void {
  if (typeof document === 'undefined') return;
  const active = document.activeElement;
  if (active instanceof HTMLElement && typeof active.blur === 'function') {
    active.blur();
  }
}

/**
 * Scrolls ONLY the given sheet body so the currently focused input (or its
 * `[data-focus-card]` wrapper) sits cleanly in view above the virtual keyboard.
 */
export function scrollFocusedFieldIntoView(
  container: HTMLElement | null,
  behavior: ScrollBehavior = 'auto'
): void {
  if (!container || typeof document === 'undefined') return;
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return;
  if (!container.contains(active)) return;
  const target = active.closest<HTMLElement>('[data-focus-card]') ?? active;
  const cRect = container.getBoundingClientRect();
  const tRect = target.getBoundingClientRect();
  if (
    tRect.bottom > cRect.bottom - 8 ||
    tRect.top < cRect.top + 8 ||
    (cRect.height < 360 && tRect.top - cRect.top > 96)
  ) {
    const nextTop = container.scrollTop + (tRect.top - cRect.top) - 12;
    container.scrollTo({ top: Math.max(0, nextTop), behavior });
  }
}

/**
 * Tracks the mobile virtual keyboard inset and visible viewport height via
 * `window.visualViewport` (RAF-throttled) so Bottom Sheets and Sub-Sheets
 * stay anchored flush above the keyboard with zero empty gap.
 */
export function useVisualViewport(enabled = true): VisualViewportState {
  const [state, setState] = useState<VisualViewportState>(DEFAULT_STATE);
  const baselineRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setState(DEFAULT_STATE);
      return;
    }

    const vv = window.visualViewport;
    baselineRef.current = Math.max(window.innerHeight, vv?.height ?? window.innerHeight);

    let raf = 0;
    const measure = () => {
      raf = 0;
      const currentVv = window.visualViewport;
      const vh = currentVv ? Math.round(currentVv.height) : window.innerHeight;
      const offsetTop = currentVv ? currentVv.offsetTop : 0;
      const inset = currentVv
        ? Math.max(0, Math.round(window.innerHeight - (currentVv.height + offsetTop)))
        : 0;

      // Update baseline when viewport grows (e.g., orientation change or keyboard closed)
      if (vh > baselineRef.current) {
        baselineRef.current = vh;
      }

      const open = inset > 80 || baselineRef.current - vh > 120;
      setState(prev =>
        prev.keyboardInset === inset &&
        prev.viewportHeight === vh &&
        prev.isKeyboardOpen === open
          ? prev
          : {
              keyboardInset: inset,
              viewportHeight: vh,
              isKeyboardOpen: open,
            }
      );
    };

    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('resize', schedule);
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
    };
  }, [enabled]);

  return state;
}
