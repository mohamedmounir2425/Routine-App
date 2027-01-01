import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  WORK_WINDOW_COMPACT_BREAKPOINT,
  WORK_WINDOW_MIN_H,
  WORK_WINDOW_MIN_W,
  clampWindowRect,
  computeCenteredWindowRect,
  computeInitialWindowRect,
  computeSnapRect,
  nextSnapModeFromArrow,
  type WorkSnapDirection,
  type WorkSnapMode,
  type WorkWindowRect,
} from './workWindowMath';

export interface WorkFloatingWindowControls {
  isActive: boolean;
  compactMode: boolean;
  snapMode: WorkSnapMode;
  isModified: boolean;
  onHeaderPointerDown: (e: React.PointerEvent) => void;
  onToggleMaximize: () => void;
  onMinimize: () => void;
  onSnap: (mode: WorkSnapMode) => void;
  onReset: () => void;
}

interface WorkFloatingWindowProps {
  windowId: string;
  zIndex: number;
  isActive: boolean;
  minimized: boolean;
  cascadeIndex: number;
  onFocus: () => void;
  onMinimize: () => void;
  registerSnapHandler: (id: string, handler: ((dir: WorkSnapDirection) => void) | null) => void;
  renderContent: (controls: WorkFloatingWindowControls) => React.ReactNode;
}

type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const RESIZE_HANDLES: Array<{ edge: ResizeEdge; className: string }> = [
  { edge: 'n', className: 'top-0 inset-x-2 h-1.5 cursor-ns-resize' },
  { edge: 's', className: 'bottom-0 inset-x-2 h-1.5 cursor-ns-resize' },
  { edge: 'e', className: 'right-0 inset-y-2 w-1.5 cursor-ew-resize' },
  { edge: 'w', className: 'left-0 inset-y-2 w-1.5 cursor-ew-resize' },
  { edge: 'ne', className: 'top-0 right-0 w-3 h-3 cursor-nesw-resize' },
  { edge: 'nw', className: 'top-0 left-0 w-3 h-3 cursor-nwse-resize' },
  { edge: 'se', className: 'bottom-0 right-0 w-3 h-3 cursor-nwse-resize' },
  { edge: 'sw', className: 'bottom-0 left-0 w-3 h-3 cursor-nesw-resize' },
];

export const WorkFloatingWindow: React.FC<WorkFloatingWindowProps> = React.memo(({
  windowId,
  zIndex,
  isActive,
  minimized,
  cascadeIndex,
  onFocus,
  onMinimize,
  registerSnapHandler,
  renderContent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rect, setRect] = useState<WorkWindowRect>(() =>
    computeInitialWindowRect(window.innerWidth, window.innerHeight, cascadeIndex)
  );
  const [snapMode, setSnapMode] = useState<WorkSnapMode>('floating');
  const [isModified, setIsModified] = useState(false);
  const [compactMode, setCompactMode] = useState(() => rect.width < WORK_WINDOW_COMPACT_BREAKPOINT);

  const savedFloatingRectRef = useRef<WorkWindowRect>(rect);
  const rectRef = useRef<WorkWindowRect>(rect);
  rectRef.current = rect;
  const snapModeRef = useRef<WorkSnapMode>(snapMode);
  snapModeRef.current = snapMode;

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originRect: WorkWindowRect;
    wasSnapped: boolean;
  } | null>(null);

  const resizeStateRef = useRef<{
    pointerId: number;
    edge: ResizeEdge;
    startX: number;
    startY: number;
    originRect: WorkWindowRect;
  } | null>(null);

  const applySnap = useCallback((mode: WorkSnapMode) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (mode !== 'floating' && snapModeRef.current === 'floating') {
      savedFloatingRectRef.current = rectRef.current;
    }
    const nextRect = computeSnapRect(mode, vw, vh, savedFloatingRectRef.current);
    setSnapMode(mode);
    setRect(nextRect);
    setIsModified(mode !== 'floating');
  }, []);

  const handleReset = useCallback(() => {
    const next = computeCenteredWindowRect(window.innerWidth, window.innerHeight);
    savedFloatingRectRef.current = next;
    setSnapMode('floating');
    setRect(next);
    setIsModified(false);
  }, []);

  const handleToggleMaximize = useCallback(() => {
    if (snapModeRef.current === 'maximized') {
      applySnap('floating');
    } else {
      applySnap('maximized');
    }
  }, [applySnap]);

  // Register arrow-snap handler for Alt+Arrows keyboard control
  useEffect(() => {
    const handler = (direction: WorkSnapDirection) => {
      const next = nextSnapModeFromArrow(snapModeRef.current, direction);
      applySnap(next);
    };
    registerSnapHandler(windowId, handler);
    return () => registerSnapHandler(windowId, null);
  }, [windowId, registerSnapHandler, applySnap]);

  // Keep window inside viewport when browser window resizes
  useEffect(() => {
    const onWindowResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (snapModeRef.current !== 'floating') {
        setRect(computeSnapRect(snapModeRef.current, vw, vh, savedFloatingRectRef.current));
      } else {
        setRect((prev) => clampWindowRect(prev, vw, vh));
      }
    };
    window.addEventListener('resize', onWindowResize);
    return () => window.removeEventListener('resize', onWindowResize);
  }, []);

  // Container-based responsiveness (half/quarter screen adapts cleanly)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || minimized) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect?.width || el.offsetWidth;
        if (width > 50) {
          setCompactMode(width < WORK_WINDOW_COMPACT_BREAKPOINT);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [minimized]);

  const dragRafRef = useRef<number | null>(null);
  const pendingDragRectRef = useRef<WorkWindowRect | null>(null);
  const pendingResizeRectRef = useRef<WorkWindowRect | null>(null);
  const resizeUnsnappedRef = useRef(false);

  const cancelPendingRaf = useCallback(() => {
    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
  }, []);

  // Global pointer move/up handlers for smooth zero-re-render drag & resize
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (drag && e.pointerId === drag.pointerId) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && !pendingDragRectRef.current) return;

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let baseRect = drag.originRect;
        if (drag.wasSnapped) {
          const restored = clampWindowRect(savedFloatingRectRef.current, vw, vh);
          baseRect = {
            ...restored,
            x: Math.round(e.clientX - restored.width / 2),
            y: Math.max(0, Math.round(e.clientY - 22)),
          };
          drag.originRect = baseRect;
          drag.startX = e.clientX;
          drag.startY = e.clientY;
          drag.wasSnapped = false;
          rectRef.current = baseRect;
          pendingDragRectRef.current = baseRect;
          setSnapMode('floating');
          setRect(baseRect);
          setIsModified(true);
          return;
        }
        const nextRect = clampWindowRect(
          {
            ...baseRect,
            x: baseRect.x + dx,
            y: baseRect.y + dy,
          },
          vw,
          vh
        );
        pendingDragRectRef.current = nextRect;
        if (dragRafRef.current === null) {
          dragRafRef.current = window.requestAnimationFrame(() => {
            dragRafRef.current = null;
            const el = containerRef.current;
            const target = pendingDragRectRef.current;
            if (!el || !target) return;
            const tx = target.x - rectRef.current.x;
            const ty = target.y - rectRef.current.y;
            el.style.willChange = 'transform';
            el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
          });
        }
        return;
      }

      const resize = resizeStateRef.current;
      if (resize && e.pointerId === resize.pointerId) {
        const dx = e.clientX - resize.startX;
        const dy = e.clientY - resize.startY;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const o = resize.originRect;
        let { x, y, width, height } = o;

        if (resize.edge.includes('e')) {
          width = Math.max(WORK_WINDOW_MIN_W, Math.min(o.width + dx, vw - o.x));
        }
        if (resize.edge.includes('s')) {
          height = Math.max(WORK_WINDOW_MIN_H, Math.min(o.height + dy, vh - o.y));
        }
        if (resize.edge.includes('w')) {
          const rawW = o.width - dx;
          const clampedW = Math.max(WORK_WINDOW_MIN_W, Math.min(rawW, o.x + o.width));
          x = o.x + (o.width - clampedW);
          width = clampedW;
        }
        if (resize.edge.includes('n')) {
          const rawH = o.height - dy;
          const clampedH = Math.max(WORK_WINDOW_MIN_H, Math.min(rawH, o.y + o.height));
          y = o.y + (o.height - clampedH);
          height = clampedH;
        }

        if (snapModeRef.current !== 'floating' && !resizeUnsnappedRef.current) {
          resizeUnsnappedRef.current = true;
          setSnapMode('floating');
        }
        const next = clampWindowRect({ x, y, width, height }, vw, vh);
        pendingResizeRectRef.current = next;
        if (dragRafRef.current === null) {
          dragRafRef.current = window.requestAnimationFrame(() => {
            dragRafRef.current = null;
            const el = containerRef.current;
            const target = pendingResizeRectRef.current;
            if (!el || !target) return;
            el.style.left = `${target.x}px`;
            el.style.top = `${target.y}px`;
            el.style.width = `${target.width}px`;
            el.style.height = `${target.height}px`;
          });
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragStateRef.current?.pointerId === e.pointerId) {
        dragStateRef.current = null;
        cancelPendingRaf();
        const el = containerRef.current;
        if (el) {
          el.style.transform = '';
          el.style.willChange = '';
        }
        const committed = pendingDragRectRef.current;
        pendingDragRectRef.current = null;
        if (committed) {
          rectRef.current = committed;
          savedFloatingRectRef.current = committed;
          setRect(committed);
          setIsModified(true);
        }
      }
      if (resizeStateRef.current?.pointerId === e.pointerId) {
        resizeStateRef.current = null;
        resizeUnsnappedRef.current = false;
        cancelPendingRaf();
        const committed = pendingResizeRectRef.current;
        pendingResizeRectRef.current = null;
        if (committed) {
          rectRef.current = committed;
          savedFloatingRectRef.current = committed;
          setRect(committed);
          setIsModified(true);
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      cancelPendingRaf();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [cancelPendingRaf]);

  const handleHeaderPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, [role="button"], [data-no-drag="true"]')) {
        return;
      }
      onFocus();
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originRect: rectRef.current,
        wasSnapped: snapModeRef.current !== 'floating',
      };
    },
    [onFocus]
  );

  const handleResizePointerDown = (edge: ResizeEdge, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    resizeStateRef.current = {
      pointerId: e.pointerId,
      edge,
      startX: e.clientX,
      startY: e.clientY,
      originRect: rectRef.current,
    };
  };

  if (minimized) return null;

  const isSnapped = snapMode !== 'floating';

  return createPortal(
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14, ease: 'easeOut' }}
      onPointerDownCapture={onFocus}
      data-work-floating-window="true"
      style={{
        position: 'fixed',
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        zIndex,
      }}
      className={`pointer-events-auto flex flex-col overflow-hidden bg-[var(--cu-bg-elevated)] border transition-shadow ${
        isSnapped ? 'rounded-none' : 'rounded-xl'
      } ${
        isActive
          ? 'border-[var(--cu-border-strong)] shadow-[0_18px_48px_rgba(0,0,0,0.28)]'
          : 'border-[var(--cu-border)] shadow-[0_10px_30px_rgba(0,0,0,0.16)]'
      }`}
    >
      {renderContent({
        isActive,
        compactMode,
        snapMode,
        isModified,
        onHeaderPointerDown: handleHeaderPointerDown,
        onToggleMaximize: handleToggleMaximize,
        onMinimize,
        onSnap: applySnap,
        onReset: handleReset,
      })}

      {/* 8-direction invisible edge/corner resize handles */}
      {snapMode !== 'maximized' &&
        RESIZE_HANDLES.map(({ edge, className }) => (
          <div
            key={edge}
            onPointerDown={(e) => handleResizePointerDown(edge, e)}
            className={`absolute ${className} z-20 touch-none`}
            aria-hidden="true"
          />
        ))}
    </motion.div>,
    document.body
  );
});
WorkFloatingWindow.displayName = 'WorkFloatingWindow';
