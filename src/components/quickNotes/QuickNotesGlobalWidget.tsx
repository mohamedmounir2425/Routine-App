import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, EyeOff, StickyNote } from 'lucide-react';
import { db } from '../../db/database';
import { useIsMobile } from '../../hooks/useIsMobile';
import { triggerHaptic } from '../../utils/haptics';
import { isQuickNoteEmpty } from './quickNotesEngine';
import {
  QUICK_NOTES_BUBBLE_PREFS_EVENT,
  QUICK_NOTES_BUBBLE_SIZE,
  QUICK_NOTES_DRAG_THRESHOLD_PX,
  QUICK_NOTES_HANDLE_HEIGHT,
  QUICK_NOTES_HANDLE_PULL_THRESHOLD_PX,
  QUICK_NOTES_HANDLE_WIDTH,
  bubbleRatioFromY,
  bubbleRestX,
  bubbleYFromRatio,
  getBubbleVerticalBounds,
  isOverBottomTuckZone,
  loadQuickNotesBubblePrefs,
  resolveBubbleDrop,
  saveQuickNotesBubblePrefs,
  shouldTuckAtEdge,
  updateQuickNotesBubblePrefs,
  type QuickNotesBubbleEdge,
  type QuickNotesBubblePrefs,
} from './quickNotesBubblePrefs';
import {
  loadQuickNotesWindowPrefs,
  saveQuickNotesWindowPrefs,
  type QuickNotesDockLayout,
  type QuickNotesWindowPrefs,
} from './quickNotesWindowPrefs';

const QuickNotesPanel = lazy(() =>
  import('./QuickNotesPanel').then((m) => ({ default: m.QuickNotesPanel }))
);

export interface QuickNotesGlobalWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPathname: string;
  enabledSpaces?: string[];
  language: 'ar' | 'en';
  userId?: string | null;
  hidden?: boolean;
  onDockLayoutChange?: (layout: QuickNotesDockLayout) => void;
}

interface BubbleDragState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  lastClientX: number;
  lastTime: number;
  velocityX: number;
  moved: boolean;
  element: HTMLButtonElement | null;
}

interface HandleDragState {
  pointerId: number;
  edge: QuickNotesBubbleEdge;
  startClientX: number;
  startClientY: number;
  originY: number;
  moved: boolean;
  element: HTMLButtonElement | null;
}

function getViewportSize(): { vw: number; vh: number } {
  if (typeof window === 'undefined') return { vw: 1280, vh: 800 };
  return { vw: window.innerWidth || 1280, vh: window.innerHeight || 800 };
}

function safeReleasePointerCapture(el: HTMLElement | null, pointerId: number): void {
  if (!el) return;
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // ignore release errors on synthetic or detached pointers
  }
}

export const QuickNotesGlobalWidget: React.FC<QuickNotesGlobalWidgetProps> = ({
  open,
  onOpenChange,
  currentPathname,
  enabledSpaces,
  language,
  userId,
  hidden = false,
  onDockLayoutChange,
}) => {
  const isMobile = useIsMobile();
  const ar = language === 'ar';
  const dir = ar ? 'rtl' : 'ltr';
  const [hasBeenOpened, setHasBeenOpened] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [isResizing, setIsResizing] = useState(false);
  const [windowPrefs, setWindowPrefs] = useState<QuickNotesWindowPrefs>(() =>
    loadQuickNotesWindowPrefs(ar ? 'dock-left' : 'dock-right')
  );
  const [bubblePrefs, setBubblePrefs] = useState<QuickNotesBubblePrefs>(() =>
    loadQuickNotesBubblePrefs()
  );
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() => getViewportSize());
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingBubble, setIsDraggingBubble] = useState(false);
  const [handleDragY, setHandleDragY] = useState<number | null>(null);
  const [isDraggingHandle, setIsDraggingHandle] = useState(false);

  const bubbleDragRef = useRef<BubbleDragState | null>(null);
  const handleDragRef = useRef<HandleDragState | null>(null);
  const bubblePrefsRef = useRef(bubblePrefs);
  bubblePrefsRef.current = bubblePrefs;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;
  const openRef = useRef(open);
  openRef.current = open;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const handleChangeWindowPrefs = useCallback((next: QuickNotesWindowPrefs) => {
    setWindowPrefs(next);
    saveQuickNotesWindowPrefs(next);
  }, []);

  useEffect(() => {
    if (open) setHasBeenOpened(true);
  }, [open]);

  // Sync bubble preferences across Settings, QuickNotesPanel menu, and this widget
  useEffect(() => {
    const syncPrefs = () => setBubblePrefs(loadQuickNotesBubblePrefs());
    window.addEventListener(QUICK_NOTES_BUBBLE_PREFS_EVENT, syncPrefs);
    return () => window.removeEventListener(QUICK_NOTES_BUBBLE_PREFS_EVENT, syncPrefs);
  }, []);

  // Track viewport size for bubble bounds & edge snapping
  useEffect(() => {
    const handleResize = () => setViewport(getViewportSize());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let active = true;
    const refreshBadge = () => {
      void db.quickNotes
        .toArray()
        .then((rows) => {
          if (!active) return;
          setActiveCount(rows.filter((n) => !n.isArchived && !isQuickNoteEmpty(n)).length);
        })
        .catch(() => {
          // Non-fatal on initial boot
        });
    };
    refreshBadge();
    window.addEventListener('lifeos:sync-pulled', refreshBadge);
    return () => {
      active = false;
      window.removeEventListener('lifeos:sync-pulled', refreshBadge);
    };
  }, []);

  useEffect(() => {
    if (!onDockLayoutChange) return;
    if (
      open &&
      !hidden &&
      !isMobile &&
      (windowPrefs.mode === 'dock-right' || windowPrefs.mode === 'dock-left')
    ) {
      onDockLayoutChange({
        side: windowPrefs.mode === 'dock-right' ? 'right' : 'left',
        width: windowPrefs.dockWidth,
        isResizing,
      });
    } else {
      onDockLayoutChange(null);
    }
    return () => {
      onDockLayoutChange(null);
    };
  }, [open, hidden, isMobile, windowPrefs.mode, windowPrefs.dockWidth, isResizing, onDockLayoutChange]);

  // Global pointer listeners for smooth Messenger-style bubble & edge-handle dragging
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const bDrag = bubbleDragRef.current;
      if (bDrag && e.pointerId === bDrag.pointerId) {
        const dx = e.clientX - bDrag.startClientX;
        const dy = e.clientY - bDrag.startClientY;
        if (!bDrag.moved && Math.hypot(dx, dy) > QUICK_NOTES_DRAG_THRESHOLD_PX) {
          bDrag.moved = true;
          setIsDraggingBubble(true);
        }
        if (!bDrag.moved) return;

        const { vw, vh } = viewportRef.current;
        const { minY, maxY } = getBubbleVerticalBounds(vh, isMobileRef.current);
        const now = performance.now();
        const dt = Math.max(1, now - bDrag.lastTime);
        bDrag.velocityX = (e.clientX - bDrag.lastClientX) / dt;
        bDrag.lastClientX = e.clientX;
        bDrag.lastTime = now;

        const nextX = Math.max(
          -36,
          Math.min(vw - QUICK_NOTES_BUBBLE_SIZE + 36, bDrag.originX + dx)
        );
        const nextY = Math.max(
          minY - 12,
          Math.min(Math.max(maxY + 80, vh - 56), bDrag.originY + dy)
        );
        setDragPos({ x: nextX, y: nextY });
        return;
      }

      const hDrag = handleDragRef.current;
      if (hDrag && e.pointerId === hDrag.pointerId) {
        const dx = e.clientX - hDrag.startClientX;
        const dy = e.clientY - hDrag.startClientY;
        if (!hDrag.moved && Math.hypot(dx, dy) > QUICK_NOTES_DRAG_THRESHOLD_PX) {
          hDrag.moved = true;
          setIsDraggingHandle(true);
        }
        if (!hDrag.moved) return;

        const { vh } = viewportRef.current;
        const { minY, maxY } = getBubbleVerticalBounds(vh, isMobileRef.current);
        const nextY = Math.max(minY, Math.min(maxY, hDrag.originY + dy));
        setHandleDragY(nextY);
      }
    };

    const finishPointer = (e: PointerEvent) => {
      const bDrag = bubbleDragRef.current;
      if (bDrag && e.pointerId === bDrag.pointerId) {
        bubbleDragRef.current = null;
        safeReleasePointerCapture(bDrag.element, e.pointerId);
        const wasMoved = bDrag.moved;
        setIsDraggingBubble(false);

        if (!wasMoved) {
          setDragPos(null);
          onOpenChangeRef.current(!openRef.current);
          return;
        }

        const { vw, vh } = viewportRef.current;
        const { minY, maxY } = getBubbleVerticalBounds(vh, isMobileRef.current);
        const finalX = Math.max(
          -36,
          Math.min(vw - QUICK_NOTES_BUBBLE_SIZE + 36, bDrag.originX + (e.clientX - bDrag.startClientX))
        );
        const finalY = Math.max(
          minY - 12,
          Math.min(Math.max(maxY + 80, vh - 56), bDrag.originY + (e.clientY - bDrag.startClientY))
        );
        const current = bubblePrefsRef.current;
        const dropped = resolveBubbleDrop({
          x: finalX,
          y: finalY,
          startX: bDrag.originX,
          startY: bDrag.originY,
          startEdge: current.edge,
          vw,
          vh,
          isMobile: isMobileRef.current,
          velocityX: bDrag.velocityX,
        });
        if (dropped.isEdgeHidden) {
          triggerHaptic(12);
        }
        setDragPos(null);
        saveQuickNotesBubblePrefs({
          ...current,
          edge: dropped.edge,
          yRatio: dropped.yRatio,
          isEdgeHidden: dropped.isEdgeHidden,
        });
        return;
      }

      const hDrag = handleDragRef.current;
      if (hDrag && e.pointerId === hDrag.pointerId) {
        handleDragRef.current = null;
        safeReleasePointerCapture(hDrag.element, e.pointerId);
        const wasMoved = hDrag.moved;
        setIsDraggingHandle(false);
        setHandleDragY(null);

        const { vh } = viewportRef.current;
        const { minY, maxY } = getBubbleVerticalBounds(vh, isMobileRef.current);
        const dx = e.clientX - hDrag.startClientX;
        const dy = e.clientY - hDrag.startClientY;
        const nextY = Math.max(minY, Math.min(maxY, hDrag.originY + dy));
        const pulledInward =
          hDrag.edge === 'right'
            ? dx <= -QUICK_NOTES_HANDLE_PULL_THRESHOLD_PX
            : dx >= QUICK_NOTES_HANDLE_PULL_THRESHOLD_PX;

        if (!wasMoved || pulledInward) {
          triggerHaptic(10);
          updateQuickNotesBubblePrefs({
            isEdgeHidden: false,
            ...(wasMoved ? { yRatio: bubbleRatioFromY(nextY, vh, isMobileRef.current) } : {}),
          });
        } else {
          updateQuickNotesBubblePrefs({
            yRatio: bubbleRatioFromY(nextY, vh, isMobileRef.current),
          });
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishPointer);
    window.addEventListener('pointercancel', finishPointer);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishPointer);
      window.removeEventListener('pointercancel', finishPointer);
    };
  }, []);

  if (hidden) return null;

  const isDockedDesktop = !isMobile && open && windowPrefs.mode !== 'floating';
  const hideTrigger = !bubblePrefs.visible || (isMobile && open) || isDockedDesktop;

  const restX = bubbleRestX(bubblePrefs.edge, viewport.vw);
  const restY = bubbleYFromRatio(bubblePrefs.yRatio, viewport.vh, isMobile);
  const activeBubblePos = dragPos ?? { x: restX, y: restY };
  const activeHandleY = handleDragY ?? restY;

  const pendingEdgeTuck =
    isDraggingBubble && dragPos
      ? shouldTuckAtEdge({
          x: dragPos.x,
          startX: restX,
          startEdge: bubblePrefs.edge,
          vw: viewport.vw,
          velocityX: bubbleDragRef.current?.velocityX ?? 0,
        })
      : null;
  const overBottomZone =
    isDraggingBubble && dragPos
      ? isOverBottomTuckZone(dragPos.x, dragPos.y, viewport.vw, viewport.vh, isMobile)
      : false;
  const willTuckOnDrop = Boolean(pendingEdgeTuck || overBottomZone);

  const handleBubblePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-tuck-btn="true"]')) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues on synthetic pointers
    }
    bubbleDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: restX,
      originY: restY,
      lastClientX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      moved: false,
      element: e.currentTarget,
    };
  };

  const handleEdgeTabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues on synthetic pointers
    }
    handleDragRef.current = {
      pointerId: e.pointerId,
      edge: bubblePrefs.edge,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originY: restY,
      moved: false,
      element: e.currentTarget,
    };
  };

  const handleQuickTuckClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    triggerHaptic(10);
    updateQuickNotesBubblePrefs({ isEdgeHidden: true });
  };

  const edgeGlowTop = dragPos
    ? Math.max(16, Math.min(viewport.vh - 96, dragPos.y + QUICK_NOTES_BUBBLE_SIZE / 2 - 40))
    : 0;
  const handleCenterOffset = Math.round((QUICK_NOTES_BUBBLE_SIZE - QUICK_NOTES_HANDLE_HEIGHT) / 2);

  return (
    <>
      {!hideTrigger && !bubblePrefs.isEdgeHidden && (
        <>
          {/* Dragging visual feedback: side edge tuck glow + bottom-center Messenger tuck zone */}
          {isDraggingBubble && pendingEdgeTuck && (
            <div
              aria-hidden="true"
              style={{ top: edgeGlowTop }}
              className={`fixed z-[89] w-1.5 h-20 rounded-full bg-amber-500/85 shadow-[0_0_18px_rgba(245,158,11,0.75)] pointer-events-none transition-opacity ${
                pendingEdgeTuck === 'left' ? 'left-0.5' : 'right-0.5'
              }`}
            />
          )}

          {isDraggingBubble && (
            <div
              aria-hidden="true"
              className={`fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[89] pointer-events-none px-4 py-2 rounded-full border backdrop-blur-md flex items-center gap-2 text-xs font-bold shadow-xl transition-all duration-150 ${
                overBottomZone
                  ? 'border-amber-400 bg-amber-500 text-white scale-110 shadow-[0_0_24px_rgba(245,158,11,0.55)]'
                  : 'border-border-strong bg-bg-surface-elevated/92 text-text-secondary scale-100'
              }`}
            >
              <EyeOff className="size-3.5 shrink-0" />
              <span>{ar ? 'إخفاء عند الحافة' : 'Tuck to edge'}</span>
            </div>
          )}

          <button
            type="button"
            data-no-swipe=""
            onPointerDown={handleBubblePointerDown}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenChange(!open);
              }
            }}
            aria-pressed={open}
            aria-label={
              open
                ? ar
                  ? 'إغلاق المفكرة السريعة'
                  : 'Close Quick Notes'
                : ar
                ? 'فتح المفكرة السريعة (Alt+N) — اسحب للتحريك أو الإخفاء عند الحافة'
                : 'Open Quick Notes (Alt+N) — drag to move or tuck to edge'
            }
            title={
              ar
                ? 'المفكرة السريعة (Alt+N) — اسحب للتحريك أو للحافة لإخفائها'
                : 'Quick Notes (Alt+N) — drag to move or tuck to edge'
            }
            style={{
              width: QUICK_NOTES_BUBBLE_SIZE,
              height: QUICK_NOTES_BUBBLE_SIZE,
              transform: `translate3d(${activeBubblePos.x}px, ${activeBubblePos.y}px, 0)`,
            }}
            className={`group fixed left-0 top-0 z-[90] rounded-full flex items-center justify-center touch-none select-none ${
              isDraggingBubble ? 'cursor-grabbing duration-0' : 'cursor-pointer transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
          >
            <span
              className={`pointer-events-none size-full rounded-full border shadow-lg backdrop-blur-md flex items-center justify-center transition-[transform,border-color,opacity] duration-150 ${
                open
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-border-strong bg-bg-surface-elevated/95 text-amber-600 dark:text-amber-400 group-hover:border-amber-500/60'
              } ${!isDraggingBubble ? 'group-hover:scale-105' : ''} ${
                willTuckOnDrop ? 'scale-90 opacity-65' : 'opacity-100'
              }`}
            >
              <StickyNote className="size-5 pointer-events-none" />
            </span>
            {!open && activeCount > 0 && !isDraggingBubble && (
              <span className="absolute -top-1 -start-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-mono font-extrabold leading-none flex items-center justify-center shadow-sm pointer-events-none">
                {activeCount > 99 ? '99+' : activeCount}
              </span>
            )}

            {/* Desktop 1-click quick-tuck micro-button on hover */}
            {!isMobile && !isDraggingBubble && (
              <span
                role="button"
                tabIndex={-1}
                data-tuck-btn="true"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={handleQuickTuckClick}
                title={ar ? 'إخفاء عند الحافة' : 'Tuck to edge'}
                aria-label={ar ? 'إخفاء الأيقونة عند الحافة' : 'Tuck button to edge'}
                className={`hidden md:flex absolute -bottom-1 size-[18px] rounded-full border border-border-strong bg-bg-surface text-text-muted hover:text-amber-600 hover:border-amber-500/60 shadow-sm items-center justify-center cursor-pointer opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity ${
                  bubblePrefs.edge === 'right' ? '-right-1' : '-left-1'
                }`}
              >
                {bubblePrefs.edge === 'right' ? (
                  <ChevronRight className="size-3 pointer-events-none" />
                ) : (
                  <ChevronLeft className="size-3 pointer-events-none" />
                )}
              </span>
            )}
          </button>
        </>
      )}

      {!hideTrigger && bubblePrefs.visible && bubblePrefs.isEdgeHidden && (
        <button
          type="button"
          data-no-swipe=""
          onPointerDown={handleEdgeTabPointerDown}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerHaptic(10);
              updateQuickNotesBubblePrefs({ isEdgeHidden: false });
            }
          }}
          aria-label={ar ? 'إظهار أيقونة المفكرة السريعة' : 'Show Quick Notes button'}
          title={
            ar
              ? 'اضغط أو اسحب للداخل لإظهار أيقونة المفكرة السريعة'
              : 'Tap or swipe inward to show Quick Notes button'
          }
          style={{
            transform: `translate3d(0, ${activeHandleY + handleCenterOffset}px, 0)`,
          }}
          className={`group fixed top-0 z-[90] w-9 h-16 flex items-center touch-none select-none ${
            bubblePrefs.edge === 'right' ? 'right-0 justify-end' : 'left-0 justify-start'
          } ${
            isDraggingHandle
              ? 'cursor-grabbing duration-0'
              : 'cursor-pointer transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
          }`}
        >
          <span
            style={{ width: QUICK_NOTES_HANDLE_WIDTH, height: QUICK_NOTES_HANDLE_HEIGHT }}
            className={`pointer-events-none group-hover:!w-[26px] bg-bg-surface-elevated/92 backdrop-blur-md border border-amber-500/45 shadow-lg flex flex-col items-center justify-center gap-1 text-amber-600 dark:text-amber-400 transition-[width,background-color] duration-150 ${
              bubblePrefs.edge === 'right'
                ? 'rounded-l-xl border-r-0'
                : 'rounded-r-xl border-l-0'
            }`}
          >
            {bubblePrefs.edge === 'right' ? (
              <ChevronLeft className="size-3.5 shrink-0 pointer-events-none" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 pointer-events-none" />
            )}
            {activeCount > 0 && (
              <span className="size-1.5 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.8)] pointer-events-none" />
            )}
          </span>
        </button>
      )}

      {hasBeenOpened && (
        <Suspense fallback={null}>
          <QuickNotesPanel
            open={open}
            onClose={() => onOpenChange(false)}
            currentPathname={currentPathname}
            enabledSpaces={enabledSpaces}
            dir={dir}
            language={language}
            userId={userId}
            windowPrefs={windowPrefs}
            onChangeWindowPrefs={handleChangeWindowPrefs}
            onResizingChange={setIsResizing}
            onActiveCountChange={setActiveCount}
          />
        </Suspense>
      )}
    </>
  );
};
