import { useCallback, useEffect, useRef } from 'react';
import { appFeedback } from '../../../shared/ui/appFeedback';

function hasKey(state: unknown, key: string): boolean {
  return Boolean(state && typeof state === 'object' && key in state && (state as Record<string, unknown>)[key]);
}

/**
 * Prevents accidental hardware/browser Back presses from exiting `/work` to `/spaces`.
 * Cooperates cleanly with `useBackClose`: overlays close normally first, and only
 * a Back press that tries to leave `/work` itself is intercepted with a subtle toast.
 * Explicit navigation (e.g. clicking "All Spaces" or "Settings") should call `allowExit()`.
 */
export function useWorkExitGuard(
  enabled: boolean,
  message: string
): { allowExit: () => void } {
  const allowExitRef = useRef(false);
  const lastToastAtRef = useRef(0);
  const messageRef = useRef(message);
  messageRef.current = message;

  const allowExit = useCallback(() => {
    allowExitRef.current = true;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined' || typeof window.history?.pushState !== 'function') {
      return;
    }

    allowExitRef.current = false;

    const pushSentinel = () => {
      const baseState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      if (!baseState.__workGuard) {
        window.history.pushState({ ...baseState, __workGuard: true }, '', window.location.href);
      }
    };

    pushSentinel();

    const handlePopState = () => {
      if (allowExitRef.current) return;
      const state = window.history.state;
      // Let overlays close normally without firing the exit guard.
      if (hasKey(state, '__overlayId') || hasKey(state, '__workGuard')) return;

      pushSentinel();
      const now = Date.now();
      if (now - lastToastAtRef.current >= 3500) {
        lastToastAtRef.current = now;
        appFeedback.info(messageRef.current);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [enabled]);

  return { allowExit };
}
