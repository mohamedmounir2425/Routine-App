import { useEffect, useRef } from 'react';

interface StackEntry {
  id: string;
  close: () => void;
}

const overlayStack: StackEntry[] = [];
let seq = 0;
let pendingBackId: string | null = null;
let ignoringPopCount = 0;
let popListenerAttached = false;

function getOverlayId(state: unknown): string | undefined {
  if (state && typeof state === 'object' && '__overlayId' in state) {
    const val = (state as { __overlayId?: unknown }).__overlayId;
    return typeof val === 'string' ? val : undefined;
  }
  return undefined;
}

function handlePopState() {
  if (ignoringPopCount > 0) {
    ignoringPopCount -= 1;
    return;
  }
  if (overlayStack.length === 0) return;
  const top = overlayStack[overlayStack.length - 1];
  const currentId = getOverlayId(window.history.state);
  if (top.id !== currentId) {
    overlayStack.pop();
    top.close();
  }
}

function ensurePopListener() {
  if (popListenerAttached || typeof window === 'undefined') return;
  window.addEventListener('popstate', handlePopState);
  popListenerAttached = true;
}

/**
 * Synchronizes an overlay (Bottom Sheet, Modal, Drawer, Search Bar) with browser
 * history so pressing the mobile Back button closes ONLY the topmost overlay
 * instead of navigating away from the current page.
 */
export function useBackClose(open: boolean, onClose: () => void, enabled = true): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || !enabled) return;
    if (typeof window === 'undefined' || typeof window.history?.pushState !== 'function') {
      return;
    }

    ensurePopListener();

    const entryId = `overlay_${++seq}`;
    const baseState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};

    // Reuse a pending history entry (handles React StrictMode double-effect
    // and seamless Details -> Edit overlay transitions without extra history hops).
    if (pendingBackId && getOverlayId(window.history.state) === pendingBackId) {
      pendingBackId = null;
      window.history.replaceState({ ...baseState, __overlayId: entryId }, '', window.location.href);
    } else {
      window.history.pushState({ ...baseState, __overlayId: entryId }, '', window.location.href);
    }

    let closedByPop = false;
    const entry: StackEntry = {
      id: entryId,
      close: () => {
        closedByPop = true;
        onCloseRef.current();
      },
    };
    overlayStack.push(entry);

    return () => {
      const idx = overlayStack.findIndex(item => item.id === entryId);
      if (idx >= 0) overlayStack.splice(idx, 1);

      if (!closedByPop && getOverlayId(window.history.state) === entryId) {
        pendingBackId = entryId;
        queueMicrotask(() => {
          if (pendingBackId === entryId && getOverlayId(window.history.state) === entryId) {
            pendingBackId = null;
            ignoringPopCount += 1;
            window.history.back();
          }
        });
      }
    };
  }, [open, enabled]);
}
