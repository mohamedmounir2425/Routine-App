import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { addDaysStr, diffDaysStr } from '../../shared/calendar/calendarMath';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  GANTT_ZOOM_SPECS,
  barRectForDates,
  buildHeaderTiers,
  computeBaselineDeltaDays,
  dateToColumnX,
  deltaPxToDays,
  formatRollupPct,
  getOffscreenIndicator,
  routeOrthogonalDependencyPath,
  stepZoomScale,
  xToDateStr,
} from '../../shared/gantt/ganttMath';
import {
  GANTT_ROW_HEIGHTS,
  type GanttBarRect,
  type GanttBaselineSnapshot,
  type GanttDependencyEdge,
  type GanttRow,
  type GanttTimelineWindow,
  type GanttViewConfig,
  type GanttZoomScale,
} from '../../shared/gantt/ganttTypes';
import type { LifeTask } from '../../types/tasks';
import {
  getBarColor,
  hasGanttOpenOverlay,
  isGanttEditableTarget,
  type GanttDataSource,
} from './ganttAdapter';

const ZOOM_BADGE_LABELS: Record<GanttZoomScale, string> = {
  day: 'يوم',
  week: 'أسبوع',
  month: 'شهر',
  quarter: 'ربع',
};

type BarDragMode = 'move' | 'resize-start' | 'resize-due';

interface ActiveBarDrag {
  targetKind: 'task' | 'subtask';
  taskId: string;
  subtaskId?: string;
  mode: BarDragMode;
  originClientX: number;
  origStartDate: string;
  origDueDate: string;
  previewStartDate: string;
  previewDueDate: string;
  pointerClientX: number;
  pointerClientY: number;
}

interface ActiveDepLink {
  targetKind: 'task' | 'group' | 'subtask';
  sourceId: string;
  sourceSide: 'finish' | 'start';
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  hoverTargetId: string | null;
}

interface ActiveGhostDrag {
  targetKind: 'task' | 'subtask';
  taskId: string;
  subtaskId?: string;
  anchorDate: string;
  currentDate: string;
  pointerClientX: number;
  pointerClientY: number;
}

interface SelectedEdgePopover {
  edgeKind: 'task' | 'group' | 'subtask';
  edge: GanttDependencyEdge;
  predTitle: string;
  succTitle: string;
  x: number;
  y: number;
}

interface HoveredBaselineTooltip {
  title: string;
  baselineName: string;
  startDate: string;
  dueDate: string;
  deltaDays: number;
  x: number;
  y: number;
}

interface GanttTimelinePaneProps {
  rows: GanttRow[];
  totalHeight: number;
  timelineWindow: GanttTimelineWindow;
  config: GanttViewConfig;
  todayStr: string;
  readOnly?: boolean;
  dataSource?: GanttDataSource;
  dependencyEdges: GanttDependencyEdge[];
  groupDependencyEdges?: GanttDependencyEdge[];
  subtaskDependencyEdges?: GanttDependencyEdge[];
  criticalTaskIds: Set<string>;
  slackDaysByTaskId?: Map<string, number>;
  activeBaseline?: GanttBaselineSnapshot | null;
  scrollRef: React.RefObject<HTMLDivElement>;
  onScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  onHorizontalScrollChange?: (scrollLeft: number, viewportWidth: number) => void;
  onOpenTask: (task: LifeTask) => void;
  onRescheduleTask: (taskId: string, startDate: string, dueDate: string) => void;
  onRescheduleSubtask?: (
    taskId: string,
    subtaskId: string,
    startDate: string,
    dueDate: string
  ) => void;
  onAddDependency: (predecessorId: string, successorId: string) => void;
  onRemoveDependency: (predecessorId: string, successorId: string) => void;
  onAddGroupDependency?: (predecessorId: string, successorId: string) => void;
  onRemoveGroupDependency?: (predecessorId: string, successorId: string) => void;
  onAddSubtaskDependency?: (predecessorId: string, successorId: string) => void;
  onRemoveSubtaskDependency?: (predecessorId: string, successorId: string) => void;
  onChangeZoom: (zoom: GanttZoomScale) => void;
  onAutoFit: () => void;
  onTaskContextMenu: (e: React.MouseEvent, task: LifeTask) => void;
}

export const GanttTimelinePane: React.FC<GanttTimelinePaneProps> = ({
  rows,
  totalHeight,
  timelineWindow,
  config,
  todayStr,
  readOnly,
  dataSource = 'tasks',
  dependencyEdges,
  groupDependencyEdges = [],
  subtaskDependencyEdges = [],
  criticalTaskIds,
  slackDaysByTaskId,
  activeBaseline = null,
  scrollRef,
  onScroll,
  onHorizontalScrollChange,
  onOpenTask,
  onRescheduleTask,
  onRescheduleSubtask,
  onAddDependency,
  onRemoveDependency,
  onAddGroupDependency,
  onRemoveGroupDependency,
  onAddSubtaskDependency,
  onRemoveSubtaskDependency,
  onChangeZoom,
  onAutoFit,
  onTaskContextMenu,
}) => {
  const isMobile = useIsMobile(768);
  const taskBarH = isMobile ? 28 : 24;
  const subtaskBarH = isMobile ? 22 : 20;
  const dir = config.timelineDirection;
  const isLtr = dir === 'ltr';
  const isPortfolio = dataSource === 'plans-portfolio';
  const dayWidth = GANTT_ZOOM_SPECS[config.zoomScale].dayWidth;
  const totalWidth = timelineWindow.totalDays * dayWidth;
  const canvasRef = useRef<HTMLDivElement>(null);

  const [scrollMetrics, setScrollMetrics] = useState({
    scrollLeft: 0,
    scrollTop: 0,
    viewportWidth: 800,
    viewportHeight: 500,
  });
  const [barDrag, setBarDrag] = useState<ActiveBarDrag | null>(null);
  const [depLink, setDepLink] = useState<ActiveDepLink | null>(null);
  const [ghostHover, setGhostHover] = useState<{
    key: string;
    dateStr: string;
  } | null>(null);
  const [ghostDrag, setGhostDrag] = useState<ActiveGhostDrag | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<SelectedEdgePopover | null>(null);
  const [hoveredBaseline, setHoveredBaseline] =
    useState<HoveredBaselineTooltip | null>(null);
  const [hoveredRollup, setHoveredRollup] = useState<{
    rowId: string;
    label: string;
    startDate: string;
    dueDate: string;
    progressPct: number;
    completedCount: number;
    totalCount: number;
    x: number;
    y: number;
  } | null>(null);

  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const isSpacePressedRef = useRef(false);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  } | null>(null);
  const zoomScaleRef = useRef<GanttZoomScale>(config.zoomScale);
  zoomScaleRef.current = config.zoomScale;
  const onChangeZoomRef = useRef(onChangeZoom);
  onChangeZoomRef.current = onChangeZoom;
  const lastWheelZoomAtRef = useRef(0);

  const barDragMovedRef = useRef(false);
  const barDragRef = useRef<ActiveBarDrag | null>(null);
  barDragRef.current = barDrag;
  const depLinkRef = useRef<ActiveDepLink | null>(null);
  depLinkRef.current = depLink;
  const ghostDragRef = useRef<ActiveGhostDrag | null>(null);
  ghostDragRef.current = ghostDrag;

  const isBarDragging = barDrag !== null;
  const isDepLinking = depLink !== null;
  const isGhostDraggingAny = ghostDrag !== null;

  const { topTier, bottomTier, columns } = useMemo(
    () =>
      buildHeaderTiers(
        timelineWindow.startDate,
        timelineWindow.totalDays,
        config.zoomScale,
        dayWidth,
        config.weekStartsOn,
        config.weekendDays,
        todayStr,
        dir
      ),
    [
      timelineWindow.startDate,
      timelineWindow.totalDays,
      config.zoomScale,
      dayWidth,
      config.weekStartsOn,
      config.weekendDays,
      todayStr,
      dir,
    ]
  );

  // Track viewport size & scrollLeft for off-screen indicators
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sync = () => {
      const next = {
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        viewportWidth: el.clientWidth || 800,
        viewportHeight: el.clientHeight || 500,
      };
      setScrollMetrics(next);
      onHorizontalScrollChange?.(next.scrollLeft, next.viewportWidth);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollRef, onHorizontalScrollChange, totalWidth]);

  const handleContainerScroll = (e: React.UIEvent<HTMLDivElement>) => {
    onScroll(e);
    const el = e.currentTarget;
    setScrollMetrics({
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      viewportWidth: el.clientWidth || 800,
      viewportHeight: el.clientHeight || 500,
    });
    onHorizontalScrollChange?.(el.scrollLeft, el.clientWidth || 800);
    if (selectedEdge) setSelectedEdge(null);
    if (hoveredBaseline) setHoveredBaseline(null);
  };

  // Space-to-pan modifier key (Figma-style)
  useEffect(() => {
    const clearSpace = () => {
      if (isSpacePressedRef.current) {
        isSpacePressedRef.current = false;
        setIsSpacePressed(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isGanttEditableTarget(e.target) || hasGanttOpenOverlay()) return;
      e.preventDefault();
      if (!isSpacePressedRef.current) {
        isSpacePressedRef.current = true;
        setIsSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') clearSpace();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearSpace);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearSpace);
    };
  }, []);

  // Active Space+drag or middle-click drag panning
  useEffect(() => {
    if (!isPanning) return;
    const onMove = (ev: PointerEvent) => {
      const start = panDragRef.current;
      const el = scrollRef.current;
      if (!start || !el) return;
      el.scrollLeft = start.startScrollLeft - (ev.clientX - start.startX);
      el.scrollTop = start.startScrollTop - (ev.clientY - start.startY);
    };
    const onEnd = () => {
      panDragRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [isPanning, scrollRef]);

  // Non-passive wheel gestures: Ctrl/Cmd+Wheel zooms, Shift+Wheel scrolls horizontally
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const now = performance.now();
        if (now - lastWheelZoomAtRef.current < 180) return;
        if (e.deltaY === 0) return;
        lastWheelZoomAtRef.current = now;
        const step = e.deltaY < 0 ? 1 : -1;
        onChangeZoomRef.current(stepZoomScale(zoomScaleRef.current, step));
        return;
      }
      if (e.shiftKey) {
        e.preventDefault();
        el.scrollLeft += e.deltaY !== 0 ? e.deltaY : e.deltaX;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scrollRef]);

  const handlePanPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    const isMiddle = e.button === 1;
    const isSpaceLeft = isSpacePressedRef.current && e.button === 0;
    if (!isMiddle && !isSpaceLeft) return;
    const el = scrollRef.current;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startScrollTop: el.scrollTop,
    };
    setIsPanning(true);
  };

  // Today line x coordinate
  const todayX = useMemo(() => {
    const idx = diffDaysStr(timelineWindow.startDate, todayStr);
    if (idx < 0 || idx >= timelineWindow.totalDays) return null;
    return (
      dateToColumnX(
        todayStr,
        timelineWindow.startDate,
        timelineWindow.totalDays,
        dayWidth,
        dir
      ) +
      dayWidth / 2
    );
  }, [timelineWindow, todayStr, dayWidth, dir]);

  // Compute task bar rects (including live drag preview)
  const taskRects = useMemo(() => {
    const map = new Map<
      string,
      { rect: GanttBarRect; row: Extract<GanttRow, { kind: 'task' }> }
    >();
    for (const row of rows) {
      if (row.kind !== 'task' || !row.isScheduled || !row.startDate || !row.dueDate) continue;
      const isDragging =
        barDrag?.targetKind === 'task' && barDrag.taskId === row.task.id;
      const s = isDragging ? barDrag.previewStartDate : row.startDate;
      const d = isDragging ? barDrag.previewDueDate : row.dueDate;
      const rect = barRectForDates(
        s,
        d,
        timelineWindow.startDate,
        timelineWindow.totalDays,
        dayWidth,
        row.top,
        row.height,
        dir,
        taskBarH
      );
      map.set(row.task.id, { rect, row });
    }
    return map;
  }, [rows, barDrag, timelineWindow, dayWidth, dir, taskBarH]);

  // Compute group rollup bar rects (used for portfolio group dependency edges + baselines)
  const groupRects = useMemo(() => {
    const map = new Map<
      string,
      { rect: GanttBarRect; row: Extract<GanttRow, { kind: 'group' }> }
    >();
    for (const row of rows) {
      if (row.kind !== 'group' || !row.rollup) continue;
      const rect = barRectForDates(
        row.rollup.startDate,
        row.rollup.dueDate,
        timelineWindow.startDate,
        timelineWindow.totalDays,
        dayWidth,
        row.top,
        row.height,
        dir,
        16
      );
      map.set(row.group.key, { rect, row });
    }
    return map;
  }, [rows, timelineWindow, dayWidth, dir]);

  // Compute subtask bar rects (including live drag preview, used for dependency arrows)
  const subtaskRects = useMemo(() => {
    const map = new Map<
      string,
      { rect: GanttBarRect; row: Extract<GanttRow, { kind: 'subtask' }> }
    >();
    for (const row of rows) {
      if (row.kind !== 'subtask' || !row.isScheduled || !row.startDate || !row.dueDate) continue;
      const isDragging =
        barDrag?.targetKind === 'subtask' &&
        barDrag.taskId === row.parentTaskId &&
        barDrag.subtaskId === row.subtask.id;
      const s = isDragging ? barDrag.previewStartDate : row.startDate;
      const d = isDragging ? barDrag.previewDueDate : row.dueDate;
      const rect = barRectForDates(
        s,
        d,
        timelineWindow.startDate,
        timelineWindow.totalDays,
        dayWidth,
        row.top,
        row.height,
        dir,
        subtaskBarH
      );
      map.set(row.subtask.id, { rect, row });
    }
    return map;
  }, [rows, barDrag, timelineWindow, dayWidth, dir, subtaskBarH]);

  // Title lookups for dependency edge popovers
  const taskTitleMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const row of rows) {
      if (row.kind === 'task') m.set(row.task.id, row.task.title);
    }
    return m;
  }, [rows]);

  const groupTitleMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const row of rows) {
      if (row.kind === 'group') m.set(row.group.key, row.group.label);
    }
    return m;
  }, [rows]);

  const subtaskTitleMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const row of rows) {
      if (row.kind === 'subtask') m.set(row.subtask.id, row.subtask.title);
    }
    return m;
  }, [rows]);

  // Bar drag / resize listeners (tasks & subtasks)
  useEffect(() => {
    if (!isBarDragging) return;
    const onMove = (ev: PointerEvent) => {
      const active = barDragRef.current;
      if (!active) return;
      const dx = ev.clientX - active.originClientX;
      if (Math.abs(dx) > 3) barDragMovedRef.current = true;
      const dayDelta = deltaPxToDays(dx, dayWidth, dir);
      let nextStart = active.origStartDate;
      let nextDue = active.origDueDate;

      if (active.mode === 'move') {
        nextStart = addDaysStr(active.origStartDate, dayDelta);
        nextDue = addDaysStr(active.origDueDate, dayDelta);
      } else if (active.mode === 'resize-start') {
        const candidate = addDaysStr(active.origStartDate, dayDelta);
        nextStart = candidate <= active.origDueDate ? candidate : active.origDueDate;
        nextDue = active.origDueDate;
      } else {
        const candidate = addDaysStr(active.origDueDate, dayDelta);
        nextStart = active.origStartDate;
        nextDue = candidate >= active.origStartDate ? candidate : active.origStartDate;
      }

      setBarDrag((prev) =>
        prev
          ? {
              ...prev,
              previewStartDate: nextStart,
              previewDueDate: nextDue,
              pointerClientX: ev.clientX,
              pointerClientY: ev.clientY,
            }
          : null
      );
    };

    const onUp = () => {
      const current = barDragRef.current;
      barDragRef.current = null;
      setBarDrag(null);
      if (barDragMovedRef.current) {
        // Defer reset past the synchronous click event that follows pointerup
        window.setTimeout(() => {
          barDragMovedRef.current = false;
        }, 0);
      }
      if (
        current &&
        (current.previewStartDate !== current.origStartDate ||
          current.previewDueDate !== current.origDueDate)
      ) {
        if (current.targetKind === 'subtask' && current.subtaskId && onRescheduleSubtask) {
          onRescheduleSubtask(
            current.taskId,
            current.subtaskId,
            current.previewStartDate,
            current.previewDueDate
          );
        } else {
          onRescheduleTask(
            current.taskId,
            current.previewStartDate,
            current.previewDueDate
          );
        }
      }
    };

    const onCancel = () => {
      barDragRef.current = null;
      barDragMovedRef.current = false;
      setBarDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [isBarDragging, dayWidth, dir, onRescheduleTask, onRescheduleSubtask]);

  // Dependency drag-to-connect listeners (tasks & portfolio plan groups)
  useEffect(() => {
    if (!isDepLinking) return;
    const onMove = (ev: PointerEvent) => {
      const active = depLinkRef.current;
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!active || !canvasRect) return;
      const x = ev.clientX - canvasRect.left;
      const y = ev.clientY - canvasRect.top;

      let hoverTargetId: string | null = null;
      const elAtPoint = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      if (active.targetKind === 'group') {
        const grpEl = elAtPoint?.closest<HTMLElement>('[data-gantt-group-id]');
        const candidateId = grpEl?.dataset.ganttGroupId;
        if (candidateId && candidateId !== active.sourceId) {
          hoverTargetId = candidateId;
        }
      } else if (active.targetKind === 'subtask') {
        const subEl = elAtPoint?.closest<HTMLElement>('[data-gantt-subtask-id]');
        const candidateId = subEl?.dataset.ganttSubtaskId;
        if (candidateId && candidateId !== active.sourceId) {
          hoverTargetId = candidateId;
        }
      } else {
        const barEl = elAtPoint?.closest<HTMLElement>('[data-gantt-task-id]');
        const candidateId = barEl?.dataset.ganttTaskId;
        if (candidateId && candidateId !== active.sourceId) {
          hoverTargetId = candidateId;
        }
      }

      setDepLink((prev) =>
        prev ? { ...prev, currentX: x, currentY: y, hoverTargetId } : null
      );
    };

    const onUp = (ev: PointerEvent) => {
      const current = depLinkRef.current;
      depLinkRef.current = null;
      setDepLink(null);
      if (!current) return;

      const elAtPoint = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      if (current.targetKind === 'group') {
        const grpEl = elAtPoint?.closest<HTMLElement>('[data-gantt-group-id]');
        const targetId = grpEl?.dataset.ganttGroupId;
        if (targetId && targetId !== current.sourceId && onAddGroupDependency) {
          if (current.sourceSide === 'finish') {
            onAddGroupDependency(current.sourceId, targetId);
          } else {
            onAddGroupDependency(targetId, current.sourceId);
          }
        }
      } else if (current.targetKind === 'subtask') {
        const subEl = elAtPoint?.closest<HTMLElement>('[data-gantt-subtask-id]');
        const targetId = subEl?.dataset.ganttSubtaskId;
        if (targetId && targetId !== current.sourceId && onAddSubtaskDependency) {
          if (current.sourceSide === 'finish') {
            onAddSubtaskDependency(current.sourceId, targetId);
          } else {
            onAddSubtaskDependency(targetId, current.sourceId);
          }
        }
      } else {
        const barEl = elAtPoint?.closest<HTMLElement>('[data-gantt-task-id]');
        const targetId = barEl?.dataset.ganttTaskId;
        if (targetId && targetId !== current.sourceId) {
          if (current.sourceSide === 'finish') {
            onAddDependency(current.sourceId, targetId);
          } else {
            onAddDependency(targetId, current.sourceId);
          }
        }
      }
    };

    const onCancel = () => {
      depLinkRef.current = null;
      setDepLink(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [isDepLinking, onAddDependency, onAddGroupDependency, onAddSubtaskDependency]);

  // Ghost drag (unscheduled task or subtask -> click or drag to schedule)
  useEffect(() => {
    if (!isGhostDraggingAny) return;
    const onMove = (ev: PointerEvent) => {
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect || !ghostDragRef.current) return;
      const x = ev.clientX - canvasRect.left;
      const dateStr = xToDateStr(
        x,
        timelineWindow.startDate,
        timelineWindow.totalDays,
        dayWidth,
        dir
      );
      setGhostDrag((prev) =>
        prev
          ? {
              ...prev,
              currentDate: dateStr,
              pointerClientX: ev.clientX,
              pointerClientY: ev.clientY,
            }
          : null
      );
    };

    const onUp = () => {
      const current = ghostDragRef.current;
      ghostDragRef.current = null;
      setGhostDrag(null);
      if (!current) return;
      const start =
        current.anchorDate <= current.currentDate
          ? current.anchorDate
          : current.currentDate;
      const due =
        current.anchorDate <= current.currentDate
          ? current.currentDate
          : current.anchorDate;
      if (current.targetKind === 'subtask' && current.subtaskId && onRescheduleSubtask) {
        onRescheduleSubtask(current.taskId, current.subtaskId, start, due);
      } else {
        onRescheduleTask(current.taskId, start, due);
      }
    };

    const onCancel = () => {
      ghostDragRef.current = null;
      setGhostDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [
    isGhostDraggingAny,
    timelineWindow.startDate,
    timelineWindow.totalDays,
    dayWidth,
    dir,
    onRescheduleTask,
    onRescheduleSubtask,
  ]);

  const scrollToBar = (rect: GanttBarRect) => {
    const el = scrollRef.current;
    if (!el) return;
    const targetLeft = rect.left + rect.width / 2 - el.clientWidth / 2;
    el.scrollTo({
      left: Math.max(0, Math.min(totalWidth - el.clientWidth, targetLeft)),
      behavior: 'smooth',
    });
  };

  const canZoomIn = config.zoomScale !== 'day';
  const canZoomOut = config.zoomScale !== 'quarter';
  const effectiveBodyHeight = Math.max(
    totalHeight,
    Math.max(120, scrollMetrics.viewportHeight - GANTT_ROW_HEIGHTS.HEADER)
  );

  // Physical side classes matching dir
  const startHandlePosClass = isLtr
    ? '-left-0.5 rounded-l-[5px]'
    : '-right-0.5 rounded-r-[5px]';
  const dueHandlePosClass = isLtr
    ? '-right-0.5 rounded-r-[5px]'
    : '-left-0.5 rounded-l-[5px]';

  const startDotPosClass = isLtr ? '-left-[14px]' : '-right-[14px]';
  const finishDotPosClass = isLtr ? '-right-[14px]' : '-left-[14px]';

  const taskFillAnchorClass = isLtr ? 'left-0 rounded-l-[4px]' : 'right-0 rounded-r-[4px]';
  const rollupFillAnchorClass = isLtr ? 'left-0 rounded-l-[3px]' : 'right-0 rounded-r-[3px]';

  const externalLabelStyle = (rect: GanttBarRect): React.CSSProperties =>
    isLtr
      ? { left: Math.max(rect.width, 14) + 6 }
      : { right: Math.max(rect.width, 14) + 6 };

  return (
    <div className="relative flex-1 min-w-0 min-h-0 h-full overflow-hidden bg-[var(--cu-bg-app)]">
      {/* Main Scroll Viewport: always dir="ltr" with explicit width & dir-aware math coordinates */}
      <div
        ref={scrollRef}
        dir="ltr"
        onScroll={handleContainerScroll}
        onPointerDownCapture={handlePanPointerDownCapture}
        onMouseDown={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        className={`w-full h-full overflow-auto touch-pan-x touch-pan-y relative select-none ${
          isPanning ? 'cursor-grabbing' : isSpacePressed ? 'cursor-grab' : ''
        }`}
      >
        <div
          style={{
            width: totalWidth,
            minHeight: effectiveBodyHeight + GANTT_ROW_HEIGHTS.HEADER,
          }}
          className="relative"
        >
          {/* Sticky 2-Tier Time Header (56px total = 26px + 30px) */}
          <div
            style={{ width: totalWidth, height: GANTT_ROW_HEIGHTS.HEADER }}
            className="sticky top-0 z-30 bg-[var(--cu-gantt-header-bg)] border-b border-[var(--cu-border)]"
          >
            {/* Top Tier (26px) */}
            <div className="relative h-[26px] border-b border-[var(--cu-gantt-grid-line)]">
              {topTier.map((cell) => (
                <div
                  key={cell.key}
                  style={{ left: cell.left, width: cell.width }}
                  className="absolute top-0 bottom-0 border-r border-[var(--cu-gantt-grid-line)] flex items-center justify-center px-1 overflow-hidden"
                >
                  <span
                    dir="rtl"
                    className="text-[10.5px] font-extrabold text-[var(--cu-text-secondary)] truncate"
                  >
                    {cell.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Bottom Tier (30px) */}
            <div className="relative h-[30px]">
              {bottomTier.map((cell) => (
                <div
                  key={cell.key}
                  style={{ left: cell.left, width: cell.width }}
                  className={`absolute top-0 bottom-0 border-r border-[var(--cu-gantt-grid-line)] flex items-center justify-center px-0.5 overflow-hidden ${
                    cell.isWeekend && config.toggles.showWeekends
                      ? 'bg-[var(--cu-gantt-weekend-bg)]'
                      : ''
                  }`}
                >
                  <span
                    dir="rtl"
                    className={`text-[10px] font-bold truncate tabular-nums ${
                      cell.isToday
                        ? 'px-1.5 py-0.5 rounded-full bg-[var(--cu-gantt-today-red)] text-white text-on-accent font-extrabold'
                        : cell.isWeekend && config.toggles.showWeekends
                        ? 'text-[var(--cu-text-muted)]'
                        : 'text-[var(--cu-text-secondary)]'
                    }`}
                  >
                    {cell.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Timeline Canvas */}
          <div
            ref={canvasRef}
            style={{ width: totalWidth, height: effectiveBodyHeight }}
            className="relative overflow-hidden"
          >
            {/* Background Columns: grid lines + striped weekends */}
            <div className="absolute inset-0 pointer-events-none">
              {columns.map((col) => {
                const showGridLine =
                  config.zoomScale === 'day' ||
                  config.zoomScale === 'week' ||
                  col.dayOfWeek === config.weekStartsOn;
                const isStripe = col.isWeekend && config.toggles.showWeekends;
                if (!showGridLine && !isStripe) return null;
                return (
                  <div
                    key={col.dateStr}
                    style={{
                      left: col.left,
                      width: col.width,
                      backgroundImage: isStripe
                        ? 'repeating-linear-gradient(-45deg, var(--cu-gantt-weekend-stripe), var(--cu-gantt-weekend-stripe) 3px, var(--cu-gantt-weekend-bg) 3px, var(--cu-gantt-weekend-bg) 7px)'
                        : undefined,
                    }}
                    className={`absolute top-0 bottom-0 ${
                      showGridLine ? 'border-r border-[var(--cu-gantt-grid-line)]' : ''
                    }`}
                  />
                );
              })}
            </div>

            {/* Today vertical line */}
            {config.toggles.showTodayLine && todayX !== null && (
              <div
                style={{ left: todayX }}
                className="absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-[var(--cu-gantt-today-red)] z-[15] pointer-events-none"
              >
                <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--cu-gantt-today-red)] shadow-sm" />
              </div>
            )}

            {/* Rows */}
            {rows.map((row) => {
              if (row.kind === 'group') {
                const groupEntry = groupRects.get(row.group.key);
                const rollupRect =
                  config.toggles.showRollupBars && row.rollup && groupEntry
                    ? groupEntry.rect
                    : null;
                const isGroupLinkTarget =
                  depLink?.targetKind === 'group' &&
                  depLink.hoverTargetId === row.group.key;
                const baselineItem =
                  isPortfolio && activeBaseline
                    ? activeBaseline.items[row.group.key]
                    : undefined;
                const baselineRect =
                  baselineItem && rollupRect
                    ? barRectForDates(
                        baselineItem.startDate,
                        baselineItem.dueDate,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        0,
                        row.height,
                        dir,
                        5
                      )
                    : null;
                const baselineDelta =
                  baselineItem && row.rollup
                    ? computeBaselineDeltaDays(
                        row.rollup.dueDate,
                        baselineItem.dueDate
                      )
                    : 0;

                return (
                  <div
                    key={row.rowId}
                    style={{ top: row.top, height: row.height }}
                    className="absolute inset-x-0 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-surface)]/30"
                  >
                    {/* Baseline strip under portfolio plan rollup bar */}
                    {baselineRect && baselineItem && rollupRect && (
                      <div
                        style={{
                          left: baselineRect.left,
                          width: Math.max(baselineRect.width, 8),
                          top: (row.height + 16) / 2 + 2,
                          height: 5,
                          backgroundColor:
                            baselineDelta > 0
                              ? 'var(--cu-gantt-baseline-late)'
                              : baselineDelta < 0
                              ? 'var(--cu-gantt-baseline-early)'
                              : 'var(--cu-gantt-baseline-bg)',
                        }}
                        onMouseEnter={(e) =>
                          setHoveredBaseline({
                            title: row.group.label,
                            baselineName: activeBaseline?.name || 'الأساس',
                            startDate: baselineItem.startDate,
                            dueDate: baselineItem.dueDate,
                            deltaDays: baselineDelta,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseMove={(e) =>
                          setHoveredBaseline((prev) =>
                            prev ? { ...prev, x: e.clientX, y: e.clientY } : null
                          )
                        }
                        onMouseLeave={() => setHoveredBaseline(null)}
                        className="absolute rounded-[2px] z-[11] pointer-events-auto cursor-default"
                      />
                    )}

                    {rollupRect && row.rollup && (
                      <div
                        data-gantt-group-id={row.group.key}
                        style={{
                          left: rollupRect.left,
                          width: Math.max(rollupRect.width, 12),
                          top: (row.height - 16) / 2,
                          height: 16,
                          boxShadow: isGroupLinkTarget
                            ? '0 0 0 2px var(--cu-gantt-dep-hover)'
                            : undefined,
                        }}
                        onMouseEnter={(e) =>
                          setHoveredRollup({
                            rowId: row.rowId,
                            label: row.group.label,
                            startDate: row.rollup!.startDate,
                            dueDate: row.rollup!.dueDate,
                            progressPct: row.rollup!.progressPct,
                            completedCount: row.rollup!.completedCount,
                            totalCount: row.rollup!.totalCount,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseMove={(e) =>
                          setHoveredRollup((prev) =>
                            prev ? { ...prev, x: e.clientX, y: e.clientY } : null
                          )
                        }
                        onMouseLeave={() => setHoveredRollup(null)}
                        className="group/bar absolute rounded-[4px] border border-[var(--cu-gantt-rollup-border)] bg-[var(--cu-gantt-rollup-bg)] z-[16] cursor-default"
                      >
                        {/* Progress Fill anchored to timeline start edge */}
                        <div
                          style={{ width: `${row.rollup.progressPct}%` }}
                          className={`absolute top-0 bottom-0 bg-[var(--cu-gantt-rollup-fill)] transition-[width] duration-300 ${rollupFillAnchorClass}`}
                        />
                        {/* Crisp end brackets */}
                        <span className="absolute -bottom-[5px] left-0 w-[3px] h-[6px] bg-[var(--cu-gantt-rollup-border)] rounded-b-[1px]" />
                        <span className="absolute -bottom-[5px] right-0 w-[3px] h-[6px] bg-[var(--cu-gantt-rollup-border)] rounded-b-[1px]" />

                        {/* Portfolio Plan Dependency Connector Dots */}
                        {isPortfolio && !readOnly && onAddGroupDependency && (
                          <>
                            <button
                              type="button"
                              aria-label="ربط خطة لاحقة"
                              data-gantt-export-ignore="true"
                              onPointerDown={(e) => {
                                if (e.pointerType === 'touch') return;
                                e.stopPropagation();
                                const canvasRect =
                                  canvasRef.current?.getBoundingClientRect();
                                if (!canvasRect) return;
                                setDepLink({
                                  targetKind: 'group',
                                  sourceId: row.group.key,
                                  sourceSide: 'finish',
                                  startX: rollupRect.finishX,
                                  startY: rollupRect.centerY,
                                  currentX: e.clientX - canvasRect.left,
                                  currentY: e.clientY - canvasRect.top,
                                  hoverTargetId: null,
                                });
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className={`w-3 h-3 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute ${finishDotPosClass} top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]`}
                            />
                            <button
                              type="button"
                              aria-label="ربط خطة سابقة"
                              data-gantt-export-ignore="true"
                              onPointerDown={(e) => {
                                if (e.pointerType === 'touch') return;
                                e.stopPropagation();
                                const canvasRect =
                                  canvasRef.current?.getBoundingClientRect();
                                if (!canvasRect) return;
                                setDepLink({
                                  targetKind: 'group',
                                  sourceId: row.group.key,
                                  sourceSide: 'start',
                                  startX: rollupRect.startX,
                                  startY: rollupRect.centerY,
                                  currentX: e.clientX - canvasRect.left,
                                  currentY: e.clientY - canvasRect.top,
                                  hoverTargetId: null,
                                });
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className={`w-3 h-3 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute ${startDotPosClass} top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]`}
                            />
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              if (row.kind === 'task') {
                const entry = taskRects.get(row.task.id);
                const isCritical =
                  config.toggles.showCriticalPath && criticalTaskIds.has(row.task.id);
                const isLinkTarget =
                  depLink?.targetKind === 'task' &&
                  depLink.hoverTargetId === row.task.id;
                const barColor = getBarColor(row.task, row.groupColor, config.colorBy);
                const subs = row.task.subtasks ?? [];
                const doneSubs = subs.filter((s) => s.isCompleted).length;
                const progressPct =
                  subs.length > 0 ? Math.round((doneSubs / subs.length) * 100) : 0;
                const isDraggingThis =
                  barDrag?.targetKind === 'task' && barDrag.taskId === row.task.id;
                const isResizingThis =
                  isDraggingThis &&
                  (barDrag.mode === 'resize-start' || barDrag.mode === 'resize-due');
                const isShortBar = entry ? entry.rect.width < 76 : false;

                // Slack extension calculation
                const slackDays =
                  config.toggles.showSlackTime && slackDaysByTaskId
                    ? slackDaysByTaskId.get(row.task.id) ?? 0
                    : 0;
                const slackWidth = slackDays * dayWidth;
                const slackLeft = entry
                  ? isLtr
                    ? entry.rect.right
                    : entry.rect.left - slackWidth
                  : 0;

                // Baseline comparison calculation
                const baselineItem =
                  activeBaseline ? activeBaseline.items[row.task.id] : undefined;
                const baselineRect =
                  baselineItem && entry
                    ? barRectForDates(
                        baselineItem.startDate,
                        baselineItem.dueDate,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        0,
                        row.height,
                        dir,
                        5
                      )
                    : null;
                const baselineDelta =
                  baselineItem && row.dueDate
                    ? computeBaselineDeltaDays(
                        isDraggingThis ? barDrag.previewDueDate : row.dueDate,
                        baselineItem.dueDate
                      )
                    : 0;

                // Ghost preview for unscheduled row
                const ghostKey = `task:${row.task.id}`;
                const isGhostDragging =
                  ghostDrag?.targetKind === 'task' && ghostDrag.taskId === row.task.id;
                const ghostRect = isGhostDragging
                  ? barRectForDates(
                      ghostDrag.anchorDate <= ghostDrag.currentDate
                        ? ghostDrag.anchorDate
                        : ghostDrag.currentDate,
                      ghostDrag.anchorDate <= ghostDrag.currentDate
                        ? ghostDrag.currentDate
                        : ghostDrag.anchorDate,
                      timelineWindow.startDate,
                      timelineWindow.totalDays,
                      dayWidth,
                      0,
                      row.height,
                      dir,
                      24
                    )
                  : ghostHover?.key === ghostKey
                  ? barRectForDates(
                      ghostHover.dateStr,
                      ghostHover.dateStr,
                      timelineWindow.startDate,
                      timelineWindow.totalDays,
                      dayWidth,
                      0,
                      row.height,
                      dir,
                      24
                    )
                  : null;

                return (
                  <div
                    key={row.rowId}
                    style={{ top: row.top, height: row.height }}
                    onMouseMove={(e) => {
                      if (readOnly || row.isScheduled || ghostDrag) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = e.clientX - rect.left;
                      const dateStr = xToDateStr(
                        x,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        dir
                      );
                      setGhostHover({ key: ghostKey, dateStr });
                    }}
                    onMouseLeave={() => {
                      if (ghostHover?.key === ghostKey) setGhostHover(null);
                    }}
                    onPointerDown={(e) => {
                      if (
                        readOnly ||
                        row.isScheduled ||
                        e.button !== 0 ||
                        e.pointerType === 'touch'
                      ) {
                        return;
                      }
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = e.clientX - rect.left;
                      const dateStr = xToDateStr(
                        x,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        dir
                      );
                      setGhostDrag({
                        targetKind: 'task',
                        taskId: row.task.id,
                        anchorDate: dateStr,
                        currentDate: dateStr,
                        pointerClientX: e.clientX,
                        pointerClientY: e.clientY,
                      });
                      setGhostHover(null);
                    }}
                    className={`absolute inset-x-0 border-b border-[var(--cu-gantt-row-line)] ${
                      !readOnly && !row.isScheduled ? 'cursor-crosshair' : ''
                    }`}
                  >
                    {/* Unscheduled ghost pill */}
                    {!row.isScheduled && ghostRect && (
                      <div
                        style={{
                          left: ghostRect.left,
                          width: Math.max(ghostRect.width, 28),
                          top: (row.height - taskBarH) / 2,
                          height: taskBarH,
                        }}
                        className="absolute rounded-[5px] border border-dashed border-[var(--cu-gantt-ghost-border)] bg-[var(--cu-gantt-ghost-bg)] pointer-events-none z-[14] flex items-center"
                      >
                        <div
                          dir="rtl"
                          className="flex items-center gap-1.5 px-2 whitespace-nowrap text-[10px] font-bold text-[var(--cu-accent)]"
                        >
                          <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)] shrink-0" />
                          <span>
                            {isGhostDragging
                              ? `${ghostDrag.anchorDate <= ghostDrag.currentDate ? ghostDrag.anchorDate : ghostDrag.currentDate} → ${ghostDrag.anchorDate <= ghostDrag.currentDate ? ghostDrag.currentDate : ghostDrag.anchorDate}`
                              : 'اضغط أو اسحب لجدولة المهمة'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Slack Time Hatched Extension */}
                    {entry && slackDays > 0 && (
                      <div
                        style={{
                          left: slackLeft,
                          width: slackWidth,
                          top: (row.height - 20) / 2,
                          height: 20,
                          backgroundColor: 'var(--cu-gantt-slack-bg)',
                          borderColor: 'var(--cu-gantt-slack-border)',
                          backgroundImage:
                            'repeating-linear-gradient(-45deg, transparent, transparent 4px, var(--cu-gantt-slack-border) 4px, var(--cu-gantt-slack-border) 5px)',
                        }}
                        title={`وقت سماح: ${slackDays} يوم`}
                        className={`absolute z-[13] border border-dashed pointer-events-auto cursor-default ${
                          isLtr ? 'rounded-r-[4px] border-l-0' : 'rounded-l-[4px] border-r-0'
                        }`}
                      />
                    )}

                    {/* Baseline Comparison Strip */}
                    {baselineRect && baselineItem && entry && (
                      <div
                        style={{
                          left: baselineRect.left,
                          width: Math.max(baselineRect.width, 8),
                          top: (row.height + taskBarH) / 2 + 2,
                          height: 5,
                          backgroundColor:
                            baselineDelta > 0
                              ? 'var(--cu-gantt-baseline-late)'
                              : baselineDelta < 0
                              ? 'var(--cu-gantt-baseline-early)'
                              : 'var(--cu-gantt-baseline-bg)',
                        }}
                        onMouseEnter={(e) =>
                          setHoveredBaseline({
                            title: row.task.title,
                            baselineName: activeBaseline?.name || 'الأساس',
                            startDate: baselineItem.startDate,
                            dueDate: baselineItem.dueDate,
                            deltaDays: baselineDelta,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseMove={(e) =>
                          setHoveredBaseline((prev) =>
                            prev ? { ...prev, x: e.clientX, y: e.clientY } : null
                          )
                        }
                        onMouseLeave={() => setHoveredBaseline(null)}
                        className="absolute rounded-[2px] z-[14] pointer-events-auto cursor-default"
                      />
                    )}

                    {/* Scheduled Task Bar */}
                    {entry && (
                      <div
                        data-gantt-task-id={row.task.id}
                        style={{
                          left: entry.rect.left,
                          width: Math.max(entry.rect.width, 14),
                          top: (row.height - taskBarH) / 2,
                          height: taskBarH,
                          backgroundColor: barColor,
                          boxShadow: isCritical
                            ? '0 0 0 2px var(--cu-gantt-critical), 0 0 10px var(--cu-gantt-critical-soft)'
                            : isLinkTarget
                            ? '0 0 0 2px var(--cu-gantt-dep-hover)'
                            : undefined,
                        }}
                        onContextMenu={(e) => {
                          e.stopPropagation();
                          onTaskContextMenu(e, row.task);
                        }}
                        onPointerDown={(e) => {
                          if (e.button !== 0 || readOnly || e.pointerType === 'touch') return;
                          e.stopPropagation();
                          barDragMovedRef.current = false;
                          setBarDrag({
                            targetKind: 'task',
                            taskId: row.task.id,
                            mode: 'move',
                            originClientX: e.clientX,
                            origStartDate: row.startDate!,
                            origDueDate: row.dueDate!,
                            previewStartDate: row.startDate!,
                            previewDueDate: row.dueDate!,
                            pointerClientX: e.clientX,
                            pointerClientY: e.clientY,
                          });
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (barDragMovedRef.current) {
                            barDragMovedRef.current = false;
                            return;
                          }
                          onOpenTask(row.task);
                        }}
                        className={`group/bar absolute rounded-[5px] z-[20] flex items-center text-white text-on-accent transition-shadow ${
                          isDraggingThis
                            ? 'opacity-92 ring-2 ring-white/80 cursor-grabbing z-[28]'
                            : readOnly
                            ? 'cursor-pointer'
                            : 'cursor-grab hover:brightness-105'
                        }`}
                      >
                        {/* Internal Subtask Progress Fill */}
                        {config.toggles.showProgressOnBars && subs.length > 0 && (
                          <div
                            style={{ width: `${progressPct}%` }}
                            className={`absolute top-0 bottom-0 bg-black/18 pointer-events-none transition-[width] duration-300 ${taskFillAnchorClass}`}
                          />
                        )}

                        {/* Bar label inside bar (when wide enough) */}
                        {!isShortBar && (
                          <div
                            dir="rtl"
                            className="relative z-[1] w-full px-3 flex items-center justify-between gap-1.5 overflow-hidden pointer-events-none"
                          >
                            <span className="text-[10.5px] font-extrabold truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                              {row.task.title}
                            </span>
                            {subs.length > 0 && entry.rect.width >= 96 && (
                              <span className="text-[9px] font-mono font-bold px-1 rounded bg-black/25 shrink-0">
                                {doneSubs}/{subs.length}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Short-bar external label */}
                        {isShortBar && (
                          <span
                            dir="rtl"
                            style={externalLabelStyle(entry.rect)}
                            title={row.task.title}
                            className="absolute top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-[var(--cu-text-primary)] max-w-[180px] sm:max-w-[220px] truncate pointer-events-none"
                          >
                            {row.task.title}
                          </span>
                        )}

                        {/* Start Edge ClickUp Vertical Resize Handle */}
                        {!readOnly && (
                          <div
                            onPointerDown={(e) => {
                              if (e.pointerType === 'touch') return;
                              e.stopPropagation();
                              barDragMovedRef.current = true;
                              setBarDrag({
                                targetKind: 'task',
                                taskId: row.task.id,
                                mode: 'resize-start',
                                originClientX: e.clientX,
                                origStartDate: row.startDate!,
                                origDueDate: row.dueDate!,
                                previewStartDate: row.startDate!,
                                previewDueDate: row.dueDate!,
                                pointerClientX: e.clientX,
                                pointerClientY: e.clientY,
                              });
                            }}
                            title="تعديل تاريخ البدء"
                            className={`absolute top-0 bottom-0 w-3 cursor-ew-resize z-[22] flex items-center justify-center ${startHandlePosClass}`}
                          >
                            <span
                              className={`w-[3px] h-[14px] rounded-full bg-white/95 shadow-[0_0_2px_rgba(0,0,0,0.45)] transition-opacity ${
                                isResizingThis && barDrag.mode === 'resize-start'
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/bar:opacity-100'
                              }`}
                            />
                          </div>
                        )}

                        {/* Due Edge ClickUp Vertical Resize Handle */}
                        {!readOnly && (
                          <div
                            onPointerDown={(e) => {
                              if (e.pointerType === 'touch') return;
                              e.stopPropagation();
                              barDragMovedRef.current = true;
                              setBarDrag({
                                targetKind: 'task',
                                taskId: row.task.id,
                                mode: 'resize-due',
                                originClientX: e.clientX,
                                origStartDate: row.startDate!,
                                origDueDate: row.dueDate!,
                                previewStartDate: row.startDate!,
                                previewDueDate: row.dueDate!,
                                pointerClientX: e.clientX,
                                pointerClientY: e.clientY,
                              });
                            }}
                            title="تعديل تاريخ الاستحقاق"
                            className={`absolute top-0 bottom-0 w-3 cursor-ew-resize z-[22] flex items-center justify-center ${dueHandlePosClass}`}
                          >
                            <span
                              className={`w-[3px] h-[14px] rounded-full bg-white/95 shadow-[0_0_2px_rgba(0,0,0,0.45)] transition-opacity ${
                                isResizingThis && barDrag.mode === 'resize-due'
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/bar:opacity-100'
                              }`}
                            />
                          </div>
                        )}

                        {/* Dependency Connector Dot: Finish edge */}
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="ربط مهمة لاحقة"
                            data-gantt-export-ignore="true"
                            onPointerDown={(e) => {
                              if (e.pointerType === 'touch') return;
                              e.stopPropagation();
                              const canvasRect =
                                canvasRef.current?.getBoundingClientRect();
                              if (!canvasRect) return;
                              setDepLink({
                                targetKind: 'task',
                                sourceId: row.task.id,
                                sourceSide: 'finish',
                                startX: entry.rect.finishX,
                                startY: entry.rect.centerY,
                                currentX: e.clientX - canvasRect.left,
                                currentY: e.clientY - canvasRect.top,
                                hoverTargetId: null,
                              });
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className={`w-3 h-3 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute ${finishDotPosClass} top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]`}
                          />
                        )}

                        {/* Dependency Connector Dot: Start edge */}
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="ربط مهمة سابقة"
                            data-gantt-export-ignore="true"
                            onPointerDown={(e) => {
                              if (e.pointerType === 'touch') return;
                              e.stopPropagation();
                              const canvasRect =
                                canvasRef.current?.getBoundingClientRect();
                              if (!canvasRect) return;
                              setDepLink({
                                targetKind: 'task',
                                sourceId: row.task.id,
                                sourceSide: 'start',
                                startX: entry.rect.startX,
                                startY: entry.rect.centerY,
                                currentX: e.clientX - canvasRect.left,
                                currentY: e.clientY - canvasRect.top,
                                hoverTargetId: null,
                              });
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className={`w-3 h-3 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute ${startDotPosClass} top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]`}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              if (row.kind === 'subtask') {
                const subKey = `sub:${row.parentTaskId}:${row.subtask.id}`;
                const isDraggingSub =
                  barDrag?.targetKind === 'subtask' &&
                  barDrag.taskId === row.parentTaskId &&
                  barDrag.subtaskId === row.subtask.id;
                const isResizingSub =
                  isDraggingSub &&
                  (barDrag.mode === 'resize-start' || barDrag.mode === 'resize-due');
                const subRectEntry = subtaskRects.get(row.subtask.id);
                const subRect = subRectEntry
                  ? {
                      ...subRectEntry.rect,
                      top: (row.height - subtaskBarH) / 2,
                    }
                  : null;
                const isSubLinkTarget =
                  depLink?.targetKind === 'subtask' &&
                  depLink.hoverTargetId === row.subtask.id;
                const isShortSub = subRect ? subRect.width < 76 : false;

                const isSubGhostDragging =
                  ghostDrag?.targetKind === 'subtask' &&
                  ghostDrag.taskId === row.parentTaskId &&
                  ghostDrag.subtaskId === row.subtask.id;
                const subGhostRect = isSubGhostDragging
                  ? barRectForDates(
                      ghostDrag.anchorDate <= ghostDrag.currentDate
                        ? ghostDrag.anchorDate
                        : ghostDrag.currentDate,
                      ghostDrag.anchorDate <= ghostDrag.currentDate
                        ? ghostDrag.currentDate
                        : ghostDrag.anchorDate,
                      timelineWindow.startDate,
                      timelineWindow.totalDays,
                      dayWidth,
                      0,
                      row.height,
                      dir,
                      20
                    )
                  : ghostHover?.key === subKey
                  ? barRectForDates(
                      ghostHover.dateStr,
                      ghostHover.dateStr,
                      timelineWindow.startDate,
                      timelineWindow.totalDays,
                      dayWidth,
                      0,
                      row.height,
                      dir,
                      20
                    )
                  : null;

                return (
                  <div
                    key={row.rowId}
                    style={{ top: row.top, height: row.height }}
                    onMouseMove={(e) => {
                      if (readOnly || !onRescheduleSubtask || row.isScheduled || ghostDrag) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = e.clientX - rect.left;
                      const dateStr = xToDateStr(
                        x,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        dir
                      );
                      setGhostHover({ key: subKey, dateStr });
                    }}
                    onMouseLeave={() => {
                      if (ghostHover?.key === subKey) setGhostHover(null);
                    }}
                    onPointerDown={(e) => {
                      if (
                        readOnly ||
                        !onRescheduleSubtask ||
                        row.isScheduled ||
                        e.button !== 0 ||
                        e.pointerType === 'touch'
                      ) {
                        return;
                      }
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = e.clientX - rect.left;
                      const dateStr = xToDateStr(
                        x,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        dir
                      );
                      setGhostDrag({
                        targetKind: 'subtask',
                        taskId: row.parentTaskId,
                        subtaskId: row.subtask.id,
                        anchorDate: dateStr,
                        currentDate: dateStr,
                        pointerClientX: e.clientX,
                        pointerClientY: e.clientY,
                      });
                      setGhostHover(null);
                    }}
                    className={`absolute inset-x-0 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-surface)]/25 ${
                      !readOnly && !row.isScheduled ? 'cursor-crosshair' : ''
                    }`}
                  >
                    {/* Unscheduled subtask ghost pill */}
                    {!row.isScheduled && subGhostRect && (
                      <div
                        style={{
                          left: subGhostRect.left,
                          width: Math.max(subGhostRect.width, 26),
                          top: (row.height - subtaskBarH) / 2,
                          height: subtaskBarH,
                        }}
                        className="absolute rounded-[4px] border border-dashed border-[var(--cu-gantt-ghost-border)] bg-[var(--cu-gantt-ghost-bg)] pointer-events-none z-[14] flex items-center"
                      >
                        <div
                          dir="rtl"
                          className="flex items-center gap-1.5 px-2 whitespace-nowrap text-[9.5px] font-bold text-[var(--cu-accent)]"
                        >
                          <span className="w-2 h-2 rounded-full border-2 border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)] shrink-0" />
                          <span>
                            {isSubGhostDragging
                              ? `${ghostDrag.anchorDate <= ghostDrag.currentDate ? ghostDrag.anchorDate : ghostDrag.currentDate} → ${ghostDrag.anchorDate <= ghostDrag.currentDate ? ghostDrag.currentDate : ghostDrag.anchorDate}`
                              : 'اضغط أو اسحب لجدولة المهمة الفرعية'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Scheduled interactive subtask bar */}
                    {subRect && subRectEntry && (
                      <div
                        data-gantt-subtask-id={row.subtask.id}
                        style={{
                          left: subRect.left,
                          width: Math.max(subRect.width, 14),
                          top: (row.height - subtaskBarH) / 2,
                          height: subtaskBarH,
                          backgroundColor: row.parentBarColor,
                          opacity: row.subtask.isCompleted ? 0.58 : 0.84,
                          boxShadow: isSubLinkTarget
                            ? '0 0 0 2px var(--cu-gantt-dep-hover)'
                            : undefined,
                        }}
                        onPointerDown={(e) => {
                          if (
                            e.button !== 0 ||
                            readOnly ||
                            !onRescheduleSubtask ||
                            e.pointerType === 'touch'
                          ) {
                            return;
                          }
                          e.stopPropagation();
                          barDragMovedRef.current = false;
                          setBarDrag({
                            targetKind: 'subtask',
                            taskId: row.parentTaskId,
                            subtaskId: row.subtask.id,
                            mode: 'move',
                            originClientX: e.clientX,
                            origStartDate: row.startDate!,
                            origDueDate: row.dueDate!,
                            previewStartDate: row.startDate!,
                            previewDueDate: row.dueDate!,
                            pointerClientX: e.clientX,
                            pointerClientY: e.clientY,
                          });
                        }}
                        className={`group/bar absolute rounded-[4px] border border-white/30 z-[19] flex items-center text-white text-on-accent transition-shadow ${
                          isDraggingSub
                            ? 'ring-2 ring-white/80 cursor-grabbing z-[28] !opacity-95'
                            : readOnly
                            ? 'cursor-default'
                            : 'cursor-grab hover:brightness-105'
                        }`}
                      >
                        {!isShortSub && (
                          <span
                            dir="rtl"
                            className={`w-full px-3 text-[9.5px] font-bold truncate pointer-events-none ${
                              row.subtask.isCompleted ? 'line-through' : ''
                            }`}
                          >
                            {row.subtask.title}
                          </span>
                        )}
                        {isShortSub && (
                          <span
                            dir="rtl"
                            style={externalLabelStyle(subRect)}
                            title={row.subtask.title}
                            className={`absolute top-1/2 -translate-y-1/2 text-[9.5px] font-bold text-[var(--cu-text-secondary)] max-w-[160px] sm:max-w-[200px] truncate pointer-events-none ${
                              row.subtask.isCompleted ? 'line-through' : ''
                            }`}
                          >
                            {row.subtask.title}
                          </span>
                        )}

                        {!readOnly && onRescheduleSubtask && (
                          <>
                            <div
                              onPointerDown={(e) => {
                                if (e.pointerType === 'touch') return;
                                e.stopPropagation();
                                barDragMovedRef.current = true;
                                setBarDrag({
                                  targetKind: 'subtask',
                                  taskId: row.parentTaskId,
                                  subtaskId: row.subtask.id,
                                  mode: 'resize-start',
                                  originClientX: e.clientX,
                                  origStartDate: row.startDate!,
                                  origDueDate: row.dueDate!,
                                  previewStartDate: row.startDate!,
                                  previewDueDate: row.dueDate!,
                                  pointerClientX: e.clientX,
                                  pointerClientY: e.clientY,
                                });
                              }}
                              title="تعديل تاريخ البدء"
                              className={`absolute top-0 bottom-0 w-3 cursor-ew-resize z-[22] flex items-center justify-center ${startHandlePosClass}`}
                            >
                              <span
                                className={`w-[3px] h-[12px] rounded-full bg-white/95 shadow-[0_0_2px_rgba(0,0,0,0.45)] transition-opacity ${
                                  isResizingSub && barDrag.mode === 'resize-start'
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover/bar:opacity-100'
                                }`}
                              />
                            </div>
                            <div
                              onPointerDown={(e) => {
                                if (e.pointerType === 'touch') return;
                                e.stopPropagation();
                                barDragMovedRef.current = true;
                                setBarDrag({
                                  targetKind: 'subtask',
                                  taskId: row.parentTaskId,
                                  subtaskId: row.subtask.id,
                                  mode: 'resize-due',
                                  originClientX: e.clientX,
                                  origStartDate: row.startDate!,
                                  origDueDate: row.dueDate!,
                                  previewStartDate: row.startDate!,
                                  previewDueDate: row.dueDate!,
                                  pointerClientX: e.clientX,
                                  pointerClientY: e.clientY,
                                });
                              }}
                              title="تعديل تاريخ الاستحقاق"
                              className={`absolute top-0 bottom-0 w-3 cursor-ew-resize z-[22] flex items-center justify-center ${dueHandlePosClass}`}
                            >
                              <span
                                className={`w-[3px] h-[12px] rounded-full bg-white/95 shadow-[0_0_2px_rgba(0,0,0,0.45)] transition-opacity ${
                                  isResizingSub && barDrag.mode === 'resize-due'
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover/bar:opacity-100'
                                }`}
                              />
                            </div>
                          </>
                        )}

                        {/* Subtask Dependency Connector Dots */}
                        {!readOnly && onAddSubtaskDependency && subRectEntry && (
                          <>
                            <button
                              type="button"
                              aria-label="ربط مهمة فرعية لاحقة"
                              data-gantt-export-ignore="true"
                              onPointerDown={(e) => {
                                if (e.pointerType === 'touch') return;
                                e.stopPropagation();
                                const canvasRect =
                                  canvasRef.current?.getBoundingClientRect();
                                if (!canvasRect) return;
                                setDepLink({
                                  targetKind: 'subtask',
                                  sourceId: row.subtask.id,
                                  sourceSide: 'finish',
                                  startX: subRectEntry.rect.finishX,
                                  startY: subRectEntry.rect.centerY,
                                  currentX: e.clientX - canvasRect.left,
                                  currentY: e.clientY - canvasRect.top,
                                  hoverTargetId: null,
                                });
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className={`w-2.5 h-2.5 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute ${finishDotPosClass} top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]`}
                            />
                            <button
                              type="button"
                              aria-label="ربط مهمة فرعية سابقة"
                              data-gantt-export-ignore="true"
                              onPointerDown={(e) => {
                                if (e.pointerType === 'touch') return;
                                e.stopPropagation();
                                const canvasRect =
                                  canvasRef.current?.getBoundingClientRect();
                                if (!canvasRect) return;
                                setDepLink({
                                  targetKind: 'subtask',
                                  sourceId: row.subtask.id,
                                  sourceSide: 'start',
                                  startX: subRectEntry.rect.startX,
                                  startY: subRectEntry.rect.centerY,
                                  currentX: e.clientX - canvasRect.left,
                                  currentY: e.clientY - canvasRect.top,
                                  hoverTargetId: null,
                                });
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className={`w-2.5 h-2.5 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute ${startDotPosClass} top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]`}
                            />
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              // inline-add horizontal grid line
              return (
                <div
                  key={row.rowId}
                  style={{ top: row.top, height: row.height }}
                  className="absolute inset-x-0 border-b border-[var(--cu-gantt-row-line)]"
                />
              );
            })}

            {/* Pure SVG Dependency Arrows Layer */}
            {config.toggles.showDependencies && (
              <svg
                width={totalWidth}
                height={effectiveBodyHeight}
                className="absolute inset-0 z-[18] pointer-events-none overflow-visible"
              >
                {/* Task/Milestone dependency arrows */}
                {dependencyEdges.map((edge) => {
                  const pred = taskRects.get(edge.predecessorId);
                  const succ = taskRects.get(edge.successorId);
                  if (!pred || !succ) return null;
                  const routed = routeOrthogonalDependencyPath(
                    pred.rect,
                    succ.rect,
                    dir,
                    6
                  );
                  const isHovered = hoveredEdgeKey === edge.key;
                  const isCrit = config.toggles.showCriticalPath && edge.isCritical;
                  const strokeColor = isHovered
                    ? 'var(--cu-gantt-dep-hover)'
                    : isCrit
                    ? 'var(--cu-gantt-dep-critical)'
                    : 'var(--cu-gantt-dep-stroke)';

                  return (
                    <g key={edge.key}>
                      <path
                        d={routed.pathD}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isHovered ? 2.5 : isCrit ? 2.2 : 1.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      <polygon points={routed.arrowPoints} fill={strokeColor} />
                      <path
                        d={routed.pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        className="pointer-events-auto cursor-pointer"
                        onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                        onMouseLeave={() => setHoveredEdgeKey(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdge({
                            edgeKind: 'task',
                            edge,
                            predTitle:
                              taskTitleMap.get(edge.predecessorId) ||
                              (isPortfolio ? 'محطة' : 'مهمة'),
                            succTitle:
                              taskTitleMap.get(edge.successorId) ||
                              (isPortfolio ? 'محطة' : 'مهمة'),
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                      />
                    </g>
                  );
                })}

                {/* Subtask Dependency Arrows */}
                {subtaskDependencyEdges.map((edge) => {
                  const pred = subtaskRects.get(edge.predecessorId);
                  const succ = subtaskRects.get(edge.successorId);
                  if (!pred || !succ) return null;
                  const routed = routeOrthogonalDependencyPath(
                    pred.rect,
                    succ.rect,
                    dir,
                    6
                  );
                  const isHovered = hoveredEdgeKey === edge.key;
                  const strokeColor = isHovered
                    ? 'var(--cu-gantt-dep-hover)'
                    : 'var(--cu-gantt-dep-stroke)';

                  return (
                    <g key={`sub-edge-${edge.key}`}>
                      <path
                        d={routed.pathD}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isHovered ? 2.2 : 1.3}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      <polygon points={routed.arrowPoints} fill={strokeColor} />
                      <path
                        d={routed.pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        className="pointer-events-auto cursor-pointer"
                        onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                        onMouseLeave={() => setHoveredEdgeKey(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdge({
                            edgeKind: 'subtask',
                            edge,
                            predTitle:
                              subtaskTitleMap.get(edge.predecessorId) || 'مهمة فرعية',
                            succTitle:
                              subtaskTitleMap.get(edge.successorId) || 'مهمة فرعية',
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                      />
                    </g>
                  );
                })}

                {/* Portfolio Plan-to-Plan Group Dependency Arrows */}
                {isPortfolio &&
                  groupDependencyEdges.map((edge) => {
                    const pred = groupRects.get(edge.predecessorId);
                    const succ = groupRects.get(edge.successorId);
                    if (!pred || !succ) return null;
                    const routed = routeOrthogonalDependencyPath(
                      pred.rect,
                      succ.rect,
                      dir,
                      6
                    );
                    const isHovered = hoveredEdgeKey === edge.key;
                    const strokeColor = isHovered
                      ? 'var(--cu-gantt-dep-hover)'
                      : 'var(--cu-gantt-rollup-border)';

                    return (
                      <g key={edge.key}>
                        <path
                          d={routed.pathD}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isHovered ? 2.5 : 1.8}
                          strokeDasharray="4 3"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                        <polygon points={routed.arrowPoints} fill={strokeColor} />
                        <path
                          d={routed.pathD}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={12}
                          className="pointer-events-auto cursor-pointer"
                          onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                          onMouseLeave={() => setHoveredEdgeKey(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEdge({
                              edgeKind: 'group',
                              edge,
                              predTitle: groupTitleMap.get(edge.predecessorId) || 'خطة',
                              succTitle: groupTitleMap.get(edge.successorId) || 'خطة',
                              x: e.clientX,
                              y: e.clientY,
                            });
                          }}
                        />
                      </g>
                    );
                  })}

                {/* Live dashed SVG arrow while connecting */}
                {depLink && (
                  <line
                    x1={depLink.startX}
                    y1={depLink.startY}
                    x2={depLink.currentX}
                    y2={depLink.currentY}
                    stroke="var(--cu-gantt-dep-hover)"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                  />
                )}
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Off-Screen Jump Arrows (anchored outside horizontal scroll) */}
      <div
        data-gantt-export-ignore="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[26] overflow-hidden"
        style={{ top: GANTT_ROW_HEIGHTS.HEADER }}
      >
        {rows.map((row) => {
          if (row.kind !== 'task' || !row.isScheduled) return null;
          const entry = taskRects.get(row.task.id);
          if (!entry) return null;
          const side = getOffscreenIndicator(
            entry.rect.left,
            entry.rect.right,
            scrollMetrics.scrollLeft,
            scrollMetrics.viewportWidth,
            dir
          );
          if (!side) return null;
          const top = row.top - scrollMetrics.scrollTop + (row.height - 22) / 2;
          if (top < -24 || top > 1200) return null;

          // LTR: earlier = physical LEFT (ChevronLeft), later = physical RIGHT (ChevronRight)
          // RTL: earlier = physical RIGHT (ChevronRight), later = physical LEFT (ChevronLeft)
          const isPhysicalRight = isLtr ? side === 'later' : side === 'earlier';
          return (
            <button
              key={`jump-${row.task.id}`}
              type="button"
              onClick={() => scrollToBar(entry.rect)}
              title={side === 'earlier' ? 'الانتقال إلى بداية المهمة' : 'الانتقال إلى المهمة'}
              style={{
                top,
                [isPhysicalRight ? 'right' : 'left']: 6,
              }}
              className="pointer-events-auto absolute h-[22px] px-1.5 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)]/95 hover:border-[var(--cu-accent)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] shadow-sm flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              {isPhysicalRight ? (
                <ChevronRight className="w-3 h-3" />
              ) : (
                <ChevronLeft className="w-3 h-3" />
              )}
              <span className="max-w-[72px] text-[9.5px] font-bold truncate hidden sm:inline">
                {row.task.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Floating Zoom Pill */}
      <div
        dir="rtl"
        data-gantt-export-ignore="true"
        title="Space+سحب | زر البكرة+سحب | Shift+عجلة | Ctrl+عجلة | T اليوم | F ملاءمة"
        className="absolute bottom-2 end-2 sm:bottom-3 sm:end-auto sm:left-3 z-[32] flex items-center gap-0.5 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-sm shadow-[var(--cu-shadow-popover)] p-0.5 sm:p-1"
      >
        <button
          type="button"
          disabled={!canZoomIn}
          onClick={() => onChangeZoom(stepZoomScale(config.zoomScale, 1))}
          title="تكبير"
          className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>
        <span className="px-1.5 sm:px-2 text-[10px] sm:text-[10.5px] font-extrabold text-[var(--cu-text-primary)]">
          {ZOOM_BADGE_LABELS[config.zoomScale]}
        </span>
        <button
          type="button"
          disabled={!canZoomOut}
          onClick={() => onChangeZoom(stepZoomScale(config.zoomScale, -1))}
          title="تصغير"
          className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>
        <span className="w-px h-3.5 sm:h-4 bg-[var(--cu-border)] mx-0.5" />
        <button
          type="button"
          onClick={onAutoFit}
          title="ملاءمة تلقائية"
          className="h-6 px-1.5 sm:h-7 sm:px-2 rounded-full flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          <span className="hidden sm:inline">ملاءمة تلقائية</span>
        </button>
      </div>

      {/* Live Drag Tooltip */}
      {barDrag && (
        <div
          dir="ltr"
          style={{
            left: Math.min(barDrag.pointerClientX + 12, window.innerWidth - 190),
            top: Math.max(8, barDrag.pointerClientY - 38),
          }}
          className="fixed z-[270] pointer-events-none px-2.5 py-1 rounded-lg bg-[var(--cu-bg-elevated)] border border-[var(--cu-border-strong)] shadow-lg text-[10.5px] font-mono font-extrabold text-[var(--cu-text-primary)]"
        >
          {isLtr
            ? `${barDrag.previewStartDate} → ${barDrag.previewDueDate}`
            : `${barDrag.previewDueDate} ← ${barDrag.previewStartDate}`}
        </div>
      )}

      {/* Rollup Hover Tooltip */}
      {hoveredRollup && (
        <div
          dir="rtl"
          style={{
            left: Math.min(hoveredRollup.x + 12, window.innerWidth - 240),
            top: Math.max(8, hoveredRollup.y - 68),
          }}
          className="fixed z-[270] pointer-events-none rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg px-3 py-2 font-['Tajawal'] space-y-0.5"
        >
          <div className="text-[11px] font-extrabold text-[var(--cu-text-primary)]">
            {hoveredRollup.label} - {formatRollupPct(hoveredRollup.progressPct)}
          </div>
          <div dir="ltr" className="text-[10px] font-mono text-[var(--cu-text-muted)] text-right">
            {isLtr
              ? `${hoveredRollup.startDate} → ${hoveredRollup.dueDate}`
              : `${hoveredRollup.dueDate} ← ${hoveredRollup.startDate}`}
          </div>
          <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
            المكتمل: {hoveredRollup.completedCount}/{hoveredRollup.totalCount}
          </div>
        </div>
      )}

      {/* Baseline Strip Hover Tooltip */}
      {hoveredBaseline && activeBaseline && (
        <div
          dir="rtl"
          style={{
            left: Math.max(8, Math.min(hoveredBaseline.x + 12, window.innerWidth - 250)),
            top:
              hoveredBaseline.y > 116
                ? hoveredBaseline.y - 104
                : Math.min(window.innerHeight - 110, hoveredBaseline.y + 14),
          }}
          className="fixed z-[265] pointer-events-none rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg px-3 py-2 font-['Tajawal'] space-y-1 max-w-[240px]"
        >
          <div className="text-[10px] font-bold text-[var(--cu-text-muted)] truncate">
            {hoveredBaseline.baselineName}
          </div>
          <div className="text-[11px] font-extrabold text-[var(--cu-text-primary)] truncate">
            {hoveredBaseline.title}
          </div>
          <div
            dir="ltr"
            className="text-[10px] font-mono text-[var(--cu-text-secondary)] text-right"
          >
            {hoveredBaseline.startDate} → {hoveredBaseline.dueDate}
          </div>
          <div>
            {hoveredBaseline.deltaDays > 0 ? (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-extrabold">
                تأخر +{hoveredBaseline.deltaDays}{' '}
                {hoveredBaseline.deltaDays === 1 ? 'يوم' : 'أيام'}
              </span>
            ) : hoveredBaseline.deltaDays < 0 ? (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
                مبكر {Math.abs(hoveredBaseline.deltaDays)}{' '}
                {Math.abs(hoveredBaseline.deltaDays) === 1 ? 'يوم' : 'أيام'}
              </span>
            ) : (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-muted)] text-[10px] font-bold">
                في الموعد
              </span>
            )}
          </div>
        </div>
      )}

      {/* Selected Dependency Edge Floating Popover */}
      <AnimatePresence>
        {selectedEdge && (
          <motion.div
            dir="rtl"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            style={{
              left: Math.max(8, Math.min(selectedEdge.x - 110, window.innerWidth - 236)),
              top: Math.max(8, Math.min(selectedEdge.y + 8, window.innerHeight - 130)),
            }}
            className="fixed z-[265] w-[228px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-3 font-['Tajawal'] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold">
                {selectedEdge.edgeKind === 'group'
                  ? 'اعتمادية خطة ← خطة'
                  : selectedEdge.edgeKind === 'subtask'
                  ? 'اعتمادية مهمة فرعية'
                  : 'اعتمادية إنهاء ← بدء'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedEdge(null)}
                className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="text-[10.5px] text-[var(--cu-text-secondary)] space-y-1">
              <div className="truncate">
                <span className="text-[var(--cu-text-muted)]">من: </span>
                <span className="font-bold text-[var(--cu-text-primary)]">
                  {selectedEdge.predTitle}
                </span>
              </div>
              <div className="truncate">
                <span className="text-[var(--cu-text-muted)]">إلى: </span>
                <span className="font-bold text-[var(--cu-text-primary)]">
                  {selectedEdge.succTitle}
                </span>
              </div>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  if (selectedEdge.edgeKind === 'group') {
                    onRemoveGroupDependency?.(
                      selectedEdge.edge.predecessorId,
                      selectedEdge.edge.successorId
                    );
                  } else if (selectedEdge.edgeKind === 'subtask') {
                    onRemoveSubtaskDependency?.(
                      selectedEdge.edge.predecessorId,
                      selectedEdge.edge.successorId
                    );
                  } else {
                    onRemoveDependency(
                      selectedEdge.edge.predecessorId,
                      selectedEdge.edge.successorId
                    );
                  }
                  setSelectedEdge(null);
                }}
                className="w-full h-7 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-rose-500 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>حذف الاعتمادية</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
