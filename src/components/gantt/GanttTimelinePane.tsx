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
import {
  GANTT_ZOOM_SPECS,
  barRectForDates,
  buildHeaderTiers,
  dateToColumnX,
  deltaPxToDays,
  getOffscreenIndicator,
  routeOrthogonalDependencyPath,
  stepZoomScale,
  xToDateStr,
} from '../../shared/gantt/ganttMath';
import {
  GANTT_ROW_HEIGHTS,
  type GanttBarRect,
  type GanttDependencyEdge,
  type GanttRow,
  type GanttTimelineWindow,
  type GanttViewConfig,
  type GanttZoomScale,
} from '../../shared/gantt/ganttTypes';
import type { LifeTask } from '../../types/tasks';
import { getBarColor } from './ganttAdapter';

const ZOOM_BADGE_LABELS: Record<GanttZoomScale, string> = {
  day: 'يوم',
  week: 'أسبوع',
  month: 'شهر',
  quarter: 'ربع',
};

type BarDragMode = 'move' | 'resize-start' | 'resize-due';

interface ActiveBarDrag {
  taskId: string;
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
  sourceTaskId: string;
  sourceSide: 'finish' | 'start';
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  hoverTargetId: string | null;
}

interface ActiveGhostDrag {
  taskId: string;
  anchorDate: string;
  currentDate: string;
  pointerClientX: number;
  pointerClientY: number;
}

interface SelectedEdgePopover {
  edge: GanttDependencyEdge;
  predTitle: string;
  succTitle: string;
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
  dependencyEdges: GanttDependencyEdge[];
  criticalTaskIds: Set<string>;
  scrollRef: React.RefObject<HTMLDivElement>;
  onScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  onHorizontalScrollChange?: (scrollLeft: number, viewportWidth: number) => void;
  onOpenTask: (task: LifeTask) => void;
  onRescheduleTask: (taskId: string, startDate: string, dueDate: string) => void;
  onAddDependency: (predecessorId: string, successorId: string) => void;
  onRemoveDependency: (predecessorId: string, successorId: string) => void;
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
  dependencyEdges,
  criticalTaskIds,
  scrollRef,
  onScroll,
  onHorizontalScrollChange,
  onOpenTask,
  onRescheduleTask,
  onAddDependency,
  onRemoveDependency,
  onChangeZoom,
  onAutoFit,
  onTaskContextMenu,
}) => {
  const dayWidth = GANTT_ZOOM_SPECS[config.zoomScale].dayWidth;
  const totalWidth = timelineWindow.totalDays * dayWidth;
  const canvasRef = useRef<HTMLDivElement>(null);

  const [scrollMetrics, setScrollMetrics] = useState({
    scrollLeft: 0,
    scrollTop: 0,
    viewportWidth: 800,
  });
  const [barDrag, setBarDrag] = useState<ActiveBarDrag | null>(null);
  const [depLink, setDepLink] = useState<ActiveDepLink | null>(null);
  const [ghostHover, setGhostHover] = useState<{ taskId: string; dateStr: string } | null>(null);
  const [ghostDrag, setGhostDrag] = useState<ActiveGhostDrag | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<SelectedEdgePopover | null>(null);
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
        'rtl'
      ),
    [
      timelineWindow.startDate,
      timelineWindow.totalDays,
      config.zoomScale,
      dayWidth,
      config.weekStartsOn,
      config.weekendDays,
      todayStr,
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
    });
    onHorizontalScrollChange?.(el.scrollLeft, el.clientWidth || 800);
    if (selectedEdge) setSelectedEdge(null);
  };

  // Today line x coordinate
  const todayX = useMemo(() => {
    const idx = diffDaysStr(timelineWindow.startDate, todayStr);
    if (idx < 0 || idx >= timelineWindow.totalDays) return null;
    return dateToColumnX(todayStr, timelineWindow.startDate, timelineWindow.totalDays, dayWidth, 'rtl') + dayWidth / 2;
  }, [timelineWindow, todayStr, dayWidth]);

  // Compute task bar rects (including live drag preview)
  const taskRects = useMemo(() => {
    const map = new Map<string, { rect: GanttBarRect; row: Extract<GanttRow, { kind: 'task' }> }>();
    for (const row of rows) {
      if (row.kind !== 'task' || !row.isScheduled || !row.startDate || !row.dueDate) continue;
      const isDragging = barDrag?.taskId === row.task.id;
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
        'rtl',
        24
      );
      map.set(row.task.id, { rect, row });
    }
    return map;
  }, [rows, barDrag, timelineWindow, dayWidth]);

  // Task title lookup for edge popover
  const taskTitleMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const row of rows) {
      if (row.kind === 'task') m.set(row.task.id, row.task.title);
    }
    return m;
  }, [rows]);

  // Bar drag / resize listeners
  useEffect(() => {
    if (!isBarDragging) return;
    const onMove = (ev: PointerEvent) => {
      const active = barDragRef.current;
      if (!active) return;
      const dx = ev.clientX - active.originClientX;
      if (Math.abs(dx) > 3) barDragMovedRef.current = true;
      const dayDelta = deltaPxToDays(dx, dayWidth, 'rtl');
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
      if (
        current &&
        (current.previewStartDate !== current.origStartDate ||
          current.previewDueDate !== current.origDueDate)
      ) {
        onRescheduleTask(
          current.taskId,
          current.previewStartDate,
          current.previewDueDate
        );
      }
    };

    const onCancel = () => {
      barDragRef.current = null;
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
  }, [isBarDragging, dayWidth, onRescheduleTask]);

  // Dependency drag-to-connect listeners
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
      const barEl = elAtPoint?.closest<HTMLElement>('[data-gantt-task-id]');
      const candidateId = barEl?.dataset.ganttTaskId;
      if (candidateId && candidateId !== active.sourceTaskId) {
        hoverTargetId = candidateId;
      }

      setDepLink((prev) =>
        prev ? { ...prev, currentX: x, currentY: y, hoverTargetId } : null
      );
    };

    const onUp = (ev: PointerEvent) => {
      const elAtPoint = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const barEl = elAtPoint?.closest<HTMLElement>('[data-gantt-task-id]');
      const targetId = barEl?.dataset.ganttTaskId;
      const current = depLinkRef.current;
      depLinkRef.current = null;
      setDepLink(null);

      if (current && targetId && targetId !== current.sourceTaskId) {
        if (current.sourceSide === 'finish') {
          onAddDependency(current.sourceTaskId, targetId);
        } else {
          onAddDependency(targetId, current.sourceTaskId);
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
  }, [isDepLinking, onAddDependency]);

  // Ghost drag (unscheduled task -> click or drag to schedule)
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
        'rtl'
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
      onRescheduleTask(current.taskId, start, due);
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
  }, [isGhostDraggingAny, timelineWindow.startDate, timelineWindow.totalDays, dayWidth, onRescheduleTask]);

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
  const effectiveBodyHeight = Math.max(totalHeight, 120);

  return (
    <div className="relative flex-1 min-w-0 min-h-0 h-full overflow-hidden bg-[var(--cu-bg-app)]">
      {/* Main Scroll Viewport: dir="ltr" with RTL coordinates so scrollLeft is 100% consistent across browsers */}
      <div
        ref={scrollRef}
        dir="ltr"
        onScroll={handleContainerScroll}
        className="w-full h-full overflow-auto relative select-none"
      >
        <div
          style={{ width: totalWidth, minHeight: effectiveBodyHeight + GANTT_ROW_HEIGHTS.HEADER }}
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
                        ? 'px-1.5 py-0.5 rounded-full bg-[var(--cu-gantt-today-red)] text-white font-extrabold'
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
            className="relative"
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

            {/* Rows: Group Rollups, Tasks, Ghost Scheduling, Subtask & Inline-add lines */}
            {rows.map((row) => {
              if (row.kind === 'group') {
                const rollupRect =
                  config.toggles.showRollupBars && row.rollup
                    ? barRectForDates(
                        row.rollup.startDate,
                        row.rollup.dueDate,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        row.top,
                        row.height,
                        'rtl',
                        14
                      )
                    : null;

                return (
                  <div
                    key={row.rowId}
                    style={{ top: row.top, height: row.height }}
                    className="absolute inset-x-0 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-surface)]/30"
                  >
                    {rollupRect && row.rollup && (
                      <div
                        style={{
                          left: rollupRect.left,
                          width: Math.max(rollupRect.width, 10),
                          top: (row.height - 14) / 2,
                          height: 14,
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
                        className="absolute rounded-[3px] border border-[var(--cu-gantt-rollup-border)] bg-[var(--cu-gantt-rollup-bg)] z-[12] cursor-default"
                      >
                        {/* Progress Fill from RTL start (right) */}
                        <div
                          style={{ width: `${row.rollup.progressPct}%` }}
                          className="absolute top-0 bottom-0 right-0 bg-[var(--cu-gantt-rollup-fill)] rounded-r-[2px] transition-[width] duration-300"
                        />
                        {/* End brackets */}
                        <span className="absolute -bottom-[4px] left-0 w-[3px] h-[5px] bg-[var(--cu-gantt-rollup-border)] rounded-b-[1px]" />
                        <span className="absolute -bottom-[4px] right-0 w-[3px] h-[5px] bg-[var(--cu-gantt-rollup-border)] rounded-b-[1px]" />
                      </div>
                    )}
                  </div>
                );
              }

              if (row.kind === 'task') {
                const entry = taskRects.get(row.task.id);
                const isCritical =
                  config.toggles.showCriticalPath && criticalTaskIds.has(row.task.id);
                const isLinkTarget = depLink?.hoverTargetId === row.task.id;
                const barColor = getBarColor(row.task, row.groupColor, config.colorBy);
                const subs = row.task.subtasks ?? [];
                const doneSubs = subs.filter((s) => s.isCompleted).length;
                const isDraggingThis = barDrag?.taskId === row.task.id;

                // Ghost preview for unscheduled row
                const isGhostDragging = ghostDrag?.taskId === row.task.id;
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
                      'rtl',
                      24
                    )
                  : ghostHover?.taskId === row.task.id
                  ? barRectForDates(
                      ghostHover.dateStr,
                      ghostHover.dateStr,
                      timelineWindow.startDate,
                      timelineWindow.totalDays,
                      dayWidth,
                      0,
                      row.height,
                      'rtl',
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
                        'rtl'
                      );
                      setGhostHover({ taskId: row.task.id, dateStr });
                    }}
                    onMouseLeave={() => {
                      if (ghostHover?.taskId === row.task.id) setGhostHover(null);
                    }}
                    onPointerDown={(e) => {
                      if (readOnly || row.isScheduled || e.button !== 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = e.clientX - rect.left;
                      const dateStr = xToDateStr(
                        x,
                        timelineWindow.startDate,
                        timelineWindow.totalDays,
                        dayWidth,
                        'rtl'
                      );
                      setGhostDrag({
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
                          top: (row.height - 24) / 2,
                          height: 24,
                        }}
                        className="absolute rounded-md border border-dashed border-[var(--cu-gantt-ghost-border)] bg-[var(--cu-gantt-ghost-bg)] pointer-events-none z-[14] flex items-center"
                      >
                        <div
                          dir="rtl"
                          className="flex items-center gap-1.5 px-2 whitespace-nowrap text-[10px] font-bold text-[var(--cu-accent)]"
                        >
                          <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--cu-accent)] bg-white dark:bg-zinc-900 shrink-0" />
                          <span>
                            {isGhostDragging
                              ? `${ghostDrag.anchorDate <= ghostDrag.currentDate ? ghostDrag.anchorDate : ghostDrag.currentDate} → ${ghostDrag.anchorDate <= ghostDrag.currentDate ? ghostDrag.currentDate : ghostDrag.anchorDate}`
                              : 'اضغط أو اسحب لجدولة المهمة'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Scheduled Task Bar */}
                    {entry && (
                      <div
                        data-gantt-task-id={row.task.id}
                        style={{
                          left: entry.rect.left,
                          width: Math.max(entry.rect.width, 14),
                          top: (row.height - 24) / 2,
                          height: 24,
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
                          if (e.button !== 0 || readOnly) return;
                          e.stopPropagation();
                          barDragMovedRef.current = false;
                          setBarDrag({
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
                          if (barDragMovedRef.current) return;
                          onOpenTask(row.task);
                        }}
                        className={`group/bar absolute rounded-md z-[20] flex items-center text-white transition-shadow ${
                          isDraggingThis
                            ? 'opacity-90 ring-2 ring-white/70 cursor-grabbing z-[28]'
                            : readOnly
                            ? 'cursor-pointer'
                            : 'cursor-grab hover:brightness-105'
                        }`}
                      >
                        {/* Bar label inside/beside bar */}
                        <div
                          dir="rtl"
                          className="w-full px-2 flex items-center justify-between gap-1.5 overflow-hidden pointer-events-none"
                        >
                          <span className="text-[10.5px] font-extrabold truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                            {row.task.title}
                          </span>
                          {subs.length > 0 && entry.rect.width >= 88 && (
                            <span className="text-[9px] font-mono font-bold px-1 rounded bg-black/25 shrink-0">
                              {doneSubs}/{subs.length}
                            </span>
                          )}
                        </div>

                        {/* RTL Start Edge Resize Handle (physical RIGHT edge) */}
                        {!readOnly && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              barDragMovedRef.current = true;
                              setBarDrag({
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
                            className="absolute top-0 bottom-0 -right-0.5 w-2.5 cursor-ew-resize z-[22] rounded-r-md hover:bg-white/30"
                          />
                        )}

                        {/* RTL Due Edge Resize Handle (physical LEFT edge) */}
                        {!readOnly && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              barDragMovedRef.current = true;
                              setBarDrag({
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
                            className="absolute top-0 bottom-0 -left-0.5 w-2.5 cursor-ew-resize z-[22] rounded-l-md hover:bg-white/30"
                          />
                        )}

                        {/* Dependency Connector Dot: Finish edge (RTL = left side) */}
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="ربط مهمة لاحقة"
                            data-gantt-export-ignore="true"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const canvasRect = canvasRef.current?.getBoundingClientRect();
                              if (!canvasRect) return;
                              setDepLink({
                                sourceTaskId: row.task.id,
                                sourceSide: 'finish',
                                startX: entry.rect.finishX,
                                startY: entry.rect.centerY,
                                currentX: e.clientX - canvasRect.left,
                                currentY: e.clientY - canvasRect.top,
                                hoverTargetId: null,
                              });
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-3 h-3 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute -left-[10px] top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]"
                          />
                        )}

                        {/* Dependency Connector Dot: Start edge (RTL = right side) */}
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="ربط مهمة سابقة"
                            data-gantt-export-ignore="true"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const canvasRect = canvasRef.current?.getBoundingClientRect();
                              if (!canvasRect) return;
                              setDepLink({
                                sourceTaskId: row.task.id,
                                sourceSide: 'start',
                                startX: entry.rect.startX,
                                startY: entry.rect.centerY,
                                currentX: e.clientX - canvasRect.left,
                                currentY: e.clientY - canvasRect.top,
                                hoverTargetId: null,
                              });
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-3 h-3 rounded-full bg-[var(--cu-bg-elevated)] border-2 border-[var(--cu-accent)] absolute -right-[10px] top-1/2 -translate-y-1/2 opacity-0 group-hover/bar:opacity-100 hover:scale-125 transition-all cursor-crosshair z-[25]"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              // subtask / inline-add horizontal grid line
              return (
                <div
                  key={row.rowId}
                  style={{ top: row.top, height: row.height }}
                  className={`absolute inset-x-0 border-b border-[var(--cu-gantt-row-line)] ${
                    row.kind === 'subtask' ? 'bg-[var(--cu-bg-surface)]/25' : ''
                  }`}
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
                {dependencyEdges.map((edge) => {
                  const pred = taskRects.get(edge.predecessorId);
                  const succ = taskRects.get(edge.successorId);
                  if (!pred || !succ) return null;
                  const routed = routeOrthogonalDependencyPath(
                    pred.rect,
                    succ.rect,
                    'rtl',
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
                      {/* Wider transparent hit-stroke for easy click/hover */}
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
                            edge,
                            predTitle: taskTitleMap.get(edge.predecessorId) || 'مهمة',
                            succTitle: taskTitleMap.get(edge.successorId) || 'مهمة',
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
            'rtl'
          );
          if (!side) return null;
          const top = row.top - scrollMetrics.scrollTop + (row.height - 22) / 2;
          if (top < -24 || top > 1200) return null;

          // In RTL: 'earlier' is to the RIGHT, 'later' is to the LEFT.
          const isRightSide = side === 'earlier';
          return (
            <button
              key={`jump-${row.task.id}`}
              type="button"
              onClick={() => scrollToBar(entry.rect)}
              title={isRightSide ? 'الانتقال إلى بداية المهمة' : 'الانتقال إلى المهمة'}
              style={{
                top,
                [isRightSide ? 'right' : 'left']: 6,
              }}
              className="pointer-events-auto absolute h-[22px] px-1.5 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)]/95 hover:border-[var(--cu-accent)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] shadow-sm flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              {isRightSide ? (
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
        className="absolute bottom-3 left-3 z-[32] flex items-center gap-0.5 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-sm shadow-[var(--cu-shadow-popover)] p-1"
      >
        <button
          type="button"
          disabled={!canZoomIn}
          onClick={() => onChangeZoom(stepZoomScale(config.zoomScale, 1))}
          title="تكبير"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="px-2 text-[10.5px] font-extrabold text-[var(--cu-text-primary)]">
          {ZOOM_BADGE_LABELS[config.zoomScale]}
        </span>
        <button
          type="button"
          disabled={!canZoomOut}
          onClick={() => onChangeZoom(stepZoomScale(config.zoomScale, -1))}
          title="تصغير"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-[var(--cu-border)] mx-0.5" />
        <button
          type="button"
          onClick={onAutoFit}
          title="ملاءمة تلقائية"
          className="h-7 px-2 rounded-full flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          <span className="hidden sm:inline">ملاءمة تلقائية</span>
        </button>
      </div>

      {/* Live Drag Tooltip */}
      {barDrag && (
        <div
          dir="rtl"
          style={{
            left: Math.min(barDrag.pointerClientX + 12, window.innerWidth - 190),
            top: Math.max(8, barDrag.pointerClientY - 38),
          }}
          className="fixed z-[270] pointer-events-none px-2.5 py-1 rounded-lg bg-[var(--cu-bg-elevated)] border border-[var(--cu-border-strong)] shadow-lg text-[10.5px] font-mono font-extrabold text-[var(--cu-text-primary)]"
        >
          {barDrag.previewStartDate} ← {barDrag.previewDueDate}
        </div>
      )}

      {/* Rollup Hover Tooltip */}
      {hoveredRollup && (
        <div
          dir="rtl"
          style={{
            left: Math.min(hoveredRollup.x + 12, window.innerWidth - 220),
            top: Math.max(8, hoveredRollup.y - 62),
          }}
          className="fixed z-[270] pointer-events-none rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg px-3 py-2 font-['Tajawal'] space-y-0.5"
        >
          <div className="text-[11px] font-extrabold text-[var(--cu-text-primary)]">
            {hoveredRollup.label}
          </div>
          <div className="text-[10px] font-mono text-[var(--cu-text-muted)]">
            {hoveredRollup.startDate} ← {hoveredRollup.dueDate}
          </div>
          <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
            الإنجاز: {hoveredRollup.progressPct}% ({hoveredRollup.completedCount}/
            {hoveredRollup.totalCount})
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
              <span className="text-[11px] font-extrabold">اعتمادية إنهاء ← بدء</span>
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
                  onRemoveDependency(
                    selectedEdge.edge.predecessorId,
                    selectedEdge.edge.successorId
                  );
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
