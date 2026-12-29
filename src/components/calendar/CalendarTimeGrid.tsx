import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { ChevronDown, ChevronUp, Flag, Palmtree, Pause, Play, Repeat, Users, Wrench } from 'lucide-react';
import {
  buildWeekSpanLanes,
  expandRecurringTasksForRange,
  formatTimeMinutes,
  getLocalGmtLabel,
  getRangeDates,
  isTaskAllDay,
  layoutTimedEventsForDay,
  parseLocalDateStr,
  resizeTimedTaskEnd,
} from '../../shared/calendar/calendarMath';
import type {
  CalendarSpanSegment,
  CalendarViewConfig,
  TimedEventLayout,
} from '../../shared/calendar/calendarTypes';
import type { LifeTask } from '../../types/tasks';
import {
  AR_WEEKDAYS_SHORT,
  CAL_PRIORITY_MAP,
  SPACE_META,
  formatFocusTimer,
  getTaskAccentColor,
  isHomeMaintenanceTask,
  isHomeRoutineTask,
  normalizeCalStatus,
} from './calendarAdapter';
import {
  computePrayerMarkersForDate,
  getMilestonesForDate,
  getWorkoutsForDate,
  type CalendarContextData,
} from './calendarContextLayers';

const HOUR_HEIGHT = 52;
const TOTAL_GRID_HEIGHT = HOUR_HEIGHT * 24;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function snap15(minutes: number): number {
  return Math.max(0, Math.min(1440, Math.round(minutes / 15) * 15));
}

function formatHourGutter(hour: number, fmt: CalendarViewConfig['timeFormat']): string {
  if (hour === 0) return fmt === '24h' ? '00:00' : '12 AM';
  if (fmt === '24h') return `${String(hour).padStart(2, '0')}:00`;
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${period}`;
}

interface AllDayBarProps {
  segment: CalendarSpanSegment;
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  readOnly?: boolean;
  sharedBadgeLabel?: string;
  isFocused: boolean;
  elapsedSeconds: number;
  onToggleFocus?: (task: LifeTask) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
}

const AllDayBar = memo<AllDayBarProps>(
  ({
    segment,
    config,
    mode,
    readOnly = false,
    sharedBadgeLabel,
    isFocused,
    elapsedSeconds,
    onToggleFocus,
    onOpenTask,
    onTaskContextMenu,
  }) => {
    const { task, startCol, spanCols, continuesBefore, continuesAfter, isPast } = segment;
    const isTaskReadOnly = readOnly || Boolean(sharedBadgeLabel);
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
      id: `task:${task.id}:${segment.startDate}`,
      data: { kind: 'task', task },
      disabled: isTaskReadOnly,
    });

    const accent = getTaskAccentColor(task, config.colorBy);
    const isMultiDay = spanCols > 1 || continuesBefore || continuesAfter;
    const isDone = normalizeCalStatus(task) === 'DONE';
    const isHomeMaint = task.spaceId === 'home' && isHomeMaintenanceTask(task);
    const isRoutine = isHomeRoutineTask(task);
    const spaceMeta = SPACE_META[task.spaceId];
    const bgMix = isMultiDay
      ? `color-mix(in srgb, ${accent} 22%, var(--cu-bg-surface))`
      : `color-mix(in srgb, ${accent} 16%, var(--cu-bg-surface))`;
    const bgHoverMix = isMultiDay
      ? `color-mix(in srgb, ${accent} 38%, var(--cu-bg-surface))`
      : `color-mix(in srgb, ${accent} 32%, var(--cu-bg-surface))`;
    const borderMix = isMultiDay
      ? `color-mix(in srgb, ${accent} 54%, transparent)`
      : `color-mix(in srgb, ${accent} 38%, transparent)`;
    const borderHoverMix = `color-mix(in srgb, ${accent} 82%, transparent)`;

    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        style={
          {
            gridColumn: `${startCol + 1} / span ${spanCols}`,
            '--bar-bg': bgMix,
            '--bar-bg-hover': bgHoverMix,
            '--bar-border': borderMix,
            '--bar-border-hover': borderHoverMix,
            borderInlineStartColor: continuesBefore ? borderMix : accent,
          } as React.CSSProperties
        }
        onClick={(e) => {
          e.stopPropagation();
          onOpenTask(task);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isTaskReadOnly) onTaskContextMenu(task, e.clientX, e.clientY);
        }}
        className={`pointer-events-auto min-w-0 px-2 py-0.5 border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer select-none [background-color:var(--bar-bg)] hover:[background-color:var(--bar-bg-hover)] [border-color:var(--bar-border)] hover:[border-color:var(--bar-border-hover)] transition-[background-color,border-color,box-shadow] duration-150 hover:shadow-sm ${
          continuesBefore ? 'rounded-s-none border-s-0' : 'rounded-s border-s-[3.5px]'
        } ${continuesAfter ? 'rounded-e-none border-e-0' : 'rounded-e'} ${
          isPast ? 'opacity-60' : ''
        } ${isDragging ? 'opacity-30' : ''}`}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{
            backgroundColor:
              (mode === 'global' || config.visibleFields.spaceBadge) && spaceMeta
                ? spaceMeta.color
                : accent,
          }}
        />
        <span className={`truncate flex-1 ${isDone ? 'line-through opacity-75' : ''}`}>
          {task.title}
        </span>
        {isHomeMaint && (
          <span className="px-1 rounded bg-amber-500/18 text-amber-600 dark:text-amber-300 text-[8.5px] font-bold inline-flex items-center gap-0.5 shrink-0">
            <Wrench className="w-2.5 h-2.5" />
            صيانة
          </span>
        )}
        {isRoutine && (
          <span className="px-1 rounded bg-violet-500/18 text-violet-600 dark:text-violet-300 text-[8.5px] font-bold inline-flex items-center gap-0.5 shrink-0">
            <Repeat className="w-2.5 h-2.5" />
            روتين
          </span>
        )}
        {sharedBadgeLabel && (
          <span className="px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[8.5px] font-bold inline-flex items-center gap-0.5 shrink-0">
            <Users className="w-2.5 h-2.5" />
            {sharedBadgeLabel}
          </span>
        )}
        {!isTaskReadOnly && onToggleFocus && (task.calendarItemType === 'focus_time' || isFocused) && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFocus(task);
            }}
            className={`h-4 px-1 rounded flex items-center gap-0.5 text-[9px] font-mono font-extrabold shrink-0 cursor-pointer ${
              isFocused
                ? 'bg-emerald-500 text-white'
                : 'bg-sky-500/20 text-sky-500 hover:bg-sky-500 hover:text-white'
            }`}
          >
            {isFocused ? (
              <>
                <Pause className="w-2.5 h-2.5" />
                <span>{formatFocusTimer(elapsedSeconds)}</span>
              </>
            ) : (
              <Play className="w-2.5 h-2.5 fill-current" />
            )}
          </button>
        )}
      </div>
    );
  }
);
AllDayBar.displayName = 'AllDayBar';

interface DroppableHourSlotProps {
  dateStr: string;
  hour: number;
  isWeekend: boolean;
}

const DroppableHourSlot = memo<DroppableHourSlotProps>(({ dateStr, hour, isWeekend }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${dateStr}:${hour}`,
    data: { kind: 'slot', dateStr, hour },
  });

  return (
    <div
      ref={setNodeRef}
      data-cal-slot="true"
      style={{
        height: HOUR_HEIGHT,
        borderTopColor: 'var(--cu-cal-grid-line)',
        ...(isOver
          ? { backgroundColor: 'var(--cu-cal-drop-bg)' }
          : isWeekend
          ? {
              backgroundColor: 'var(--cu-cal-weekend-bg)',
              backgroundImage:
                'repeating-linear-gradient(-45deg, transparent, transparent 5px, var(--cu-cal-weekend-stripe) 5px, var(--cu-cal-weekend-stripe) 10px)',
            }
          : {}),
      }}
      className={`relative border-t transition-colors ${
        isOver ? 'ring-2 ring-inset ring-[var(--cu-cal-drop-border)] z-10' : ''
      }`}
    >
      {/* Dashed half-hour divider */}
      <div
        className="absolute inset-x-0 top-1/2 border-t border-dashed pointer-events-none"
        style={{ borderTopColor: 'var(--cu-cal-grid-line-half)' }}
      />
      {isOver && (
        <span className="pointer-events-none absolute top-1 start-1.5 px-1.5 py-0.5 rounded-full bg-[var(--cu-accent)] text-white text-on-accent text-[9px] font-extrabold font-mono shadow-sm">
          {String(hour).padStart(2, '0')}:00
        </span>
      )}
    </div>
  );
});
DroppableHourSlot.displayName = 'DroppableHourSlot';

interface TimedEventCardProps {
  layout: TimedEventLayout;
  dayStr: string;
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  readOnly?: boolean;
  sharedBadgeLabel?: string;
  isResizing: boolean;
  isFocused: boolean;
  elapsedSeconds: number;
  previewEndMinutes?: number;
  onToggleFocus?: (task: LifeTask) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onStartResize: (
    task: LifeTask,
    startMinutes: number,
    initialEndMinutes: number,
    startClientY: number
  ) => void;
}

const TimedEventCard = memo<TimedEventCardProps>(
  ({
    layout,
    dayStr,
    config,
    mode,
    readOnly = false,
    sharedBadgeLabel,
    isResizing,
    isFocused,
    elapsedSeconds,
    previewEndMinutes,
    onToggleFocus,
    onOpenTask,
    onTaskContextMenu,
    onStartResize,
  }) => {
    const { task, startMinutes, colIndex, totalCols, isPast } = layout;
    const isTaskReadOnly = readOnly || Boolean(sharedBadgeLabel);
    const endMinutes = previewEndMinutes ?? layout.endMinutes;
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
      id: `timed:${task.id}:${dayStr}`,
      data: { kind: 'task', task },
      disabled: isResizing || isTaskReadOnly,
    });

    const accent = getTaskAccentColor(task, config.colorBy);
    const bgMix = `color-mix(in srgb, ${accent} 20%, var(--cu-bg-surface))`;
    const bgHoverMix = `color-mix(in srgb, ${accent} 36%, var(--cu-bg-surface))`;
    const borderMix = `color-mix(in srgb, ${accent} 48%, transparent)`;
    const borderHoverMix = `color-mix(in srgb, ${accent} 80%, transparent)`;
    const isDone = normalizeCalStatus(task) === 'DONE';
    const isHomeMaint = task.spaceId === 'home' && isHomeMaintenanceTask(task);
    const isRoutine = isHomeRoutineTask(task);
    const spaceMeta = SPACE_META[task.spaceId];
    const priorityMeta = CAL_PRIORITY_MAP[task.priority];

    const topPx = (startMinutes / 60) * HOUR_HEIGHT;
    const heightPx = Math.max(20, ((endMinutes - startMinutes) / 60) * HOUR_HEIGHT);
    const widthPct = 100 / totalCols;
    const startPct = colIndex * widthPct;

    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        style={
          {
            top: topPx,
            height: heightPx,
            insetInlineStart: `calc(${startPct}% + 2px)`,
            width: `calc(${widthPct}% - 4px)`,
            '--bar-bg': bgMix,
            '--bar-bg-hover': bgHoverMix,
            '--bar-border': borderMix,
            '--bar-border-hover': borderHoverMix,
            borderInlineStartColor: accent,
          } as React.CSSProperties
        }
        onPointerDown={(e) => {
          // Stop time-slot drag selection when interacting with an existing card
          e.stopPropagation();
          listeners?.onPointerDown?.(e);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onOpenTask(task);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isTaskReadOnly) onTaskContextMenu(task, e.clientX, e.clientY);
        }}
        className={`group/event absolute rounded-md border border-s-[3px] px-1.5 py-1 overflow-hidden cursor-pointer select-none z-10 hover:z-20 [background-color:var(--bar-bg)] hover:[background-color:var(--bar-bg-hover)] [border-color:var(--bar-border)] hover:[border-color:var(--bar-border-hover)] transition-[background-color,border-color,box-shadow] duration-150 hover:shadow-md ${
          isPast ? 'opacity-60' : ''
        } ${isDragging ? 'opacity-30' : ''}`}
      >
        <div className="flex flex-col h-full min-w-0 text-start">
          <div className="flex items-start gap-1 min-w-0">
            {(mode === 'global' || config.visibleFields.spaceBadge) && spaceMeta && (
              <span
                className="w-1.5 h-1.5 rounded-full mt-1 shrink-0"
                style={{ backgroundColor: spaceMeta.color }}
              />
            )}
            <span
              className={`text-[11px] font-bold text-[var(--cu-text-primary)] leading-tight line-clamp-2 break-words flex-1 ${
                isDone ? 'line-through opacity-75' : ''
              }`}
            >
              {task.title}
            </span>
            {!isTaskReadOnly && onToggleFocus && (task.calendarItemType === 'focus_time' || isFocused) && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFocus(task);
                }}
                title={isFocused ? 'إيقاف جلسة التركيز' : 'تشغيل جلسة التركيز'}
                className={`h-4 px-1 rounded flex items-center gap-0.5 text-[9px] font-mono font-extrabold shrink-0 cursor-pointer transition-colors ${
                  isFocused
                    ? 'bg-emerald-500 text-white'
                    : 'bg-sky-500/20 text-sky-500 hover:bg-sky-500 hover:text-white'
                }`}
              >
                {isFocused ? (
                  <>
                    <Pause className="w-2.5 h-2.5" />
                    <span>{formatFocusTimer(elapsedSeconds)}</span>
                  </>
                ) : (
                  <Play className="w-2.5 h-2.5 fill-current" />
                )}
              </button>
            )}
            {isHomeMaint && (
              <Wrench className="w-2.5 h-2.5 mt-0.5 shrink-0 text-amber-500" aria-label="صيانة" />
            )}
            {isRoutine && (
              <Repeat className="w-2.5 h-2.5 mt-0.5 shrink-0 text-violet-500" aria-label="روتين" />
            )}
            {config.visibleFields.priority && (
              <Flag className="w-2.5 h-2.5 mt-0.5 shrink-0" style={{ color: priorityMeta.color }} />
            )}
          </div>

          {sharedBadgeLabel && (
            <span className="mt-0.5 inline-flex w-fit max-w-full items-center gap-0.5 rounded bg-emerald-500/15 px-1 text-[8.5px] font-bold text-emerald-700 dark:text-emerald-300 truncate">
              <Users className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{sharedBadgeLabel}</span>
            </span>
          )}

          {heightPx >= 36 && (
            <span className="text-[9px] font-mono text-[var(--cu-text-secondary)] mt-0.5 truncate">
              {formatTimeMinutes(startMinutes, config.timeFormat)} –{' '}
              {formatTimeMinutes(endMinutes, config.timeFormat)}
            </span>
          )}
        </div>

        {/* Bottom resize handle */}
        {!isTaskReadOnly && (
          <div
            onPointerDown={(e) => {
              if (e.pointerType === 'touch') return;
              e.stopPropagation();
              e.preventDefault();
              onStartResize(task, startMinutes, endMinutes, e.clientY);
            }}
            onClick={(e) => e.stopPropagation()}
            title="اسحب لتعديل وقت الانتهاء"
            className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover/event:opacity-100 hover:bg-[var(--cu-accent)]/40 transition-opacity touch-none"
          />
        )}
      </div>
    );
  }
);
TimedEventCard.displayName = 'TimedEventCard';

interface CalendarTimeGridProps {
  anchorDateStr: string;
  todayStr: string;
  tasks: LifeTask[];
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  viewMode: 'week' | '4days' | 'day';
  readOnly?: boolean;
  sharedBadgeByTaskId?: Map<string, string>;
  isOverlayOpen?: boolean;
  focusedTaskId?: string | null;
  elapsedSeconds?: number;
  contextData?: CalendarContextData | null;
  onToggleFocus?: (task: LifeTask) => void;
  onToggleRestDay?: (dateStr: string) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onSlotRangeSelect: (params: {
    dateStr: string;
    startMinutes: number;
    endMinutes: number;
    x: number;
    y: number;
  }) => void;
  onResizeTaskEnd: (taskId: string, patch: Partial<LifeTask>, commit: boolean) => void;
}

export const CalendarTimeGrid: React.FC<CalendarTimeGridProps> = ({
  anchorDateStr,
  todayStr,
  tasks,
  config,
  mode,
  viewMode,
  readOnly = false,
  sharedBadgeByTaskId,
  isOverlayOpen = false,
  focusedTaskId = null,
  elapsedSeconds = 0,
  contextData = null,
  onToggleFocus,
  onToggleRestDay,
  onOpenTask,
  onTaskContextMenu,
  onSlotRangeSelect,
  onResizeTaskEnd,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [allDayCollapsed, setAllDayCollapsed] = useState(false);

  // Live current-time indicator updated every 60s
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const update = () => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    };
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, []);

  // Auto-scroll to ~07:00 on mount / viewMode switch
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = Math.max(0, 7 * HOUR_HEIGHT - 16);
    }
  }, [viewMode]);

  const dates = useMemo(
    () =>
      getRangeDates(
        anchorDateStr,
        viewMode,
        config.weekStartsOn,
        config.showWeekends,
        config.weekendDays
      ),
    [anchorDateStr, viewMode, config.weekStartsOn, config.showWeekends, config.weekendDays]
  );

  const gmtLabel = useMemo(() => getLocalGmtLabel(), []);

  const displayTasks = useMemo(
    () =>
      expandRecurringTasksForRange(
        tasks,
        dates,
        todayStr,
        config.weekendDays,
        'timegrid'
      ),
    [tasks, dates, todayStr, config.weekendDays]
  );

  const allDayTasks = useMemo(() => displayTasks.filter((t) => isTaskAllDay(t)), [displayTasks]);
  const allDaySegments = useMemo(
    () => buildWeekSpanLanes(dates, allDayTasks, todayStr),
    [dates, allDayTasks, todayStr]
  );

  const allDayLanes = useMemo(() => {
    const count = allDaySegments.reduce((m, s) => Math.max(m, s.lane + 1), 0);
    const rows: CalendarSpanSegment[][] = Array.from({ length: count }, () => []);
    for (const seg of allDaySegments) rows[seg.lane].push(seg);
    return rows;
  }, [allDaySegments]);

  const timedByDay = useMemo(() => {
    const map = new Map<string, TimedEventLayout[]>();
    for (const d of dates) {
      map.set(d, layoutTimedEventsForDay(d, displayTasks, todayStr));
    }
    return map;
  }, [dates, displayTasks, todayStr]);

  // Time-slot drag selection state (ref mirrors state so window listeners bind only once per drag)
  const [slotDrag, setSlotDrag] = useState<{
    dateStr: string;
    anchorMinutes: number;
    currentMinutes: number;
  } | null>(null);
  const slotDragRef = useRef<{
    dateStr: string;
    anchorMinutes: number;
    currentMinutes: number;
  } | null>(null);
  const slotDragColRectRef = useRef<DOMRect | null>(null);
  const isSlotDragging = Boolean(slotDrag);

  const handleColPointerDown = (dateStr: string, e: React.PointerEvent<HTMLDivElement>) => {
    // Never initiate drag-to-create while read-only, overlay is open, or on touch scroll
    if (readOnly || isOverlayOpen || e.button !== 0 || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    slotDragColRectRef.current = rect;
    const relY = Math.max(0, Math.min(TOTAL_GRID_HEIGHT, e.clientY - rect.top));
    const startMin = snap15((relY / HOUR_HEIGHT) * 60);
    const next = {
      dateStr,
      anchorMinutes: startMin,
      currentMinutes: Math.min(1440, startMin + 30),
    };
    slotDragRef.current = next;
    setSlotDrag(next);
  };

  useEffect(() => {
    if (!isSlotDragging) return;

    const handleMove = (e: PointerEvent) => {
      const rect = slotDragColRectRef.current;
      const cur = slotDragRef.current;
      if (!rect || !cur) return;
      const relY = Math.max(0, Math.min(TOTAL_GRID_HEIGHT, e.clientY - rect.top));
      const curMin = snap15((relY / HOUR_HEIGHT) * 60);
      if (curMin === cur.currentMinutes) return;
      const next = { ...cur, currentMinutes: curMin };
      slotDragRef.current = next;
      setSlotDrag(next);
    };

    const handleUp = (e: PointerEvent) => {
      const prev = slotDragRef.current;
      slotDragRef.current = null;
      setSlotDrag(null);
      if (!prev) return;
      const rawStart = Math.min(prev.anchorMinutes, prev.currentMinutes);
      const rawEnd = Math.max(prev.anchorMinutes, prev.currentMinutes);
      const startMinutes = rawStart;
      const endMinutes = rawEnd - rawStart < 15 ? Math.min(1440, rawStart + 60) : rawEnd;
      onSlotRangeSelect({
        dateStr: prev.dateStr,
        startMinutes,
        endMinutes,
        x: e.clientX,
        y: e.clientY,
      });
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isSlotDragging, onSlotRangeSelect]);

  // Bottom resize state for timed events (ref mirrors state to avoid listener thrashing)
  const [resizeState, setResizeState] = useState<{
    task: LifeTask;
    startMinutes: number;
    startClientY: number;
    initialEndMinutes: number;
    currentEndMinutes: number;
  } | null>(null);
  const resizeRef = useRef<{
    task: LifeTask;
    startMinutes: number;
    startClientY: number;
    initialEndMinutes: number;
    currentEndMinutes: number;
    didMove: boolean;
  } | null>(null);
  const isResizing = Boolean(resizeState);

  const handleStartResize = useCallback(
    (task: LifeTask, startMinutes: number, initialEndMinutes: number, startClientY: number) => {
      const next = {
        task,
        startMinutes,
        startClientY,
        initialEndMinutes,
        currentEndMinutes: initialEndMinutes,
      };
      resizeRef.current = { ...next, didMove: false };
      setResizeState(next);
    },
    []
  );

  useEffect(() => {
    if (!isResizing) return;

    const handleMove = (e: PointerEvent) => {
      const cur = resizeRef.current;
      if (!cur) return;
      const deltaY = e.clientY - cur.startClientY;
      const deltaMin = (deltaY / HOUR_HEIGHT) * 60;
      const nextEnd = Math.max(
        cur.startMinutes + 15,
        Math.min(1440, snap15(cur.initialEndMinutes + deltaMin))
      );
      if (nextEnd === cur.currentEndMinutes) return;
      const updated = { ...cur, currentEndMinutes: nextEnd, didMove: true };
      resizeRef.current = updated;
      setResizeState({
        task: updated.task,
        startMinutes: updated.startMinutes,
        startClientY: updated.startClientY,
        initialEndMinutes: updated.initialEndMinutes,
        currentEndMinutes: updated.currentEndMinutes,
      });
    };

    const handleUp = () => {
      const cur = resizeRef.current;
      resizeRef.current = null;
      setResizeState(null);
      if (!cur || !cur.didMove) return;
      const patch = resizeTimedTaskEnd(cur.task, cur.currentEndMinutes);
      onResizeTaskEnd(cur.task.id, patch, true);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isResizing, onResizeTaskEnd]);

  const colMinWidth = viewMode === 'week' ? 74 : viewMode === '4days' ? 90 : 0;
  const colTemplate =
    colMinWidth > 0
      ? `repeat(${dates.length}, minmax(${colMinWidth}px, 1fr))`
      : `repeat(${dates.length}, minmax(0, 1fr))`;
  const gridMinWidthStyle =
    colMinWidth > 0 ? { minWidth: dates.length * colMinWidth + 64 } : undefined;
  const nowTopPx = (nowMinutes / 60) * HOUR_HEIGHT;
  const restDaySet = useMemo(() => new Set(config.restDays ?? []), [config.restDays]);
  const showPrayers = Boolean(config.contextLayers?.prayers && contextData);
  const showWorkouts = Boolean(config.contextLayers?.workouts && contextData);
  const showMilestones = Boolean(config.contextLayers?.milestones && contextData);

  const hasMilestonesInRange = useMemo(() => {
    if (!showMilestones || !contextData) return false;
    return dates.some((d) => getMilestonesForDate(d, contextData.milestones).length > 0);
  }, [showMilestones, contextData, dates]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--cu-bg-surface)] overflow-hidden">
      {/* Scrollable container holding sticky header + 24h grid */}
      <div ref={scrollRef} className="flex-1 overflow-auto min-h-0 touch-pan-x touch-pan-y">
        <div className="w-full" style={gridMinWidthStyle}>
          {/* Sticky Header: GMT + Day Columns + All-Day Row */}
          <div className="sticky top-0 z-30 bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] shadow-[0_1px_0_var(--cu-border)]">
            {/* Day headers */}
            <div className="flex border-b border-[var(--cu-border)]">
              <div className="w-12 sm:w-16 shrink-0 border-e border-[var(--cu-border)] flex items-end justify-center pb-1.5 text-[8.5px] sm:text-[9px] font-mono font-bold text-[var(--cu-text-muted)]">
                {gmtLabel}
              </div>
              <div className="flex-1 grid" style={{ gridTemplateColumns: colTemplate }}>
                {dates.map((dateStr) => {
                  const dt = parseLocalDateStr(dateStr);
                  const isToday = dateStr === todayStr;
                  const isWeekend = config.weekendDays.includes(dt.getDay());
                  const isRest = restDaySet.has(dateStr);
                  return (
                    <div
                      key={dateStr}
                      className={`group/dayhdr relative py-2 px-1 border-e border-[var(--cu-border)] last:border-e-0 flex flex-col items-center justify-center gap-0.5 ${
                        isRest
                          ? 'bg-emerald-500/10'
                          : isWeekend
                          ? 'bg-[var(--cu-cal-weekend-bg)]'
                          : ''
                      }`}
                    >
                      {!readOnly && onToggleRestDay && (
                        <button
                          type="button"
                          onClick={() => onToggleRestDay(dateStr)}
                          title={isRest ? 'إلغاء يوم الراحة' : 'تحديد كيوم راحة'}
                          className={`absolute top-1 end-1 w-5 h-5 rounded flex items-center justify-center cursor-pointer transition-opacity ${
                            isRest
                              ? 'text-emerald-500 bg-emerald-500/15 opacity-100'
                              : 'text-[var(--cu-text-muted)] hover:text-emerald-500 opacity-0 group-hover/dayhdr:opacity-100'
                          }`}
                        >
                          <Palmtree className="w-3 h-3" />
                        </button>
                      )}
                      <span
                        className={`text-[10px] font-bold flex items-center gap-1 ${
                          isToday ? 'text-[var(--cu-cal-today-red)]' : 'text-[var(--cu-text-muted)]'
                        }`}
                      >
                        {AR_WEEKDAYS_SHORT[dt.getDay()]}
                        {isRest && (
                          <span className="text-[8px] px-1 rounded bg-emerald-500/15 text-emerald-500">
                            راحة
                          </span>
                        )}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold tabular-nums ${
                          isToday ? 'text-white text-on-accent shadow-sm' : 'text-[var(--cu-text-primary)]'
                        }`}
                        style={isToday ? { backgroundColor: 'var(--cu-cal-today-red)' } : undefined}
                      >
                        {dt.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sticky All-Day Row */}
            <div className="flex bg-[var(--cu-bg-column)]/45">
              <button
                type="button"
                onClick={() => setAllDayCollapsed((v) => !v)}
                className="w-12 sm:w-16 shrink-0 border-e border-[var(--cu-border)] py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[8.5px] sm:text-[9px] font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                title={allDayCollapsed ? 'إظهار أحداث اليوم الكامل' : 'طي أحداث اليوم الكامل'}
              >
                <span className="flex items-center gap-0.5">
                  طوال اليوم
                  {allDaySegments.length > 0 &&
                    (allDayCollapsed ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronUp className="w-3 h-3" />
                    ))}
                </span>
                {allDaySegments.length > 0 && (
                  <span className="text-[9px] font-mono text-[var(--cu-accent)]">
                    {allDaySegments.length} أحداث
                  </span>
                )}
              </button>

              <div className="flex-1 min-w-0 py-1">
                {allDayCollapsed ? (
                  <div className="px-2 py-0.5 text-[10px] font-bold text-[var(--cu-text-muted)]">
                    {allDaySegments.length > 0
                      ? `${allDaySegments.length} أحداث طوال اليوم (مخفية)`
                      : 'لا توجد أحداث طوال اليوم'}
                  </div>
                ) : allDayLanes.length === 0 && !hasMilestonesInRange ? (
                  <div className="h-5" />
                ) : (
                  <div className="space-y-1">
                    {allDayLanes.map((rowSegs, laneIdx) => (
                      <div
                        key={laneIdx}
                        className="grid gap-x-1 px-0.5"
                        style={{ gridTemplateColumns: colTemplate }}
                      >
                        {rowSegs.map((seg) => (
                          <AllDayBar
                            key={`${seg.task.id}_${seg.startDate}_${seg.lane}`}
                            segment={seg}
                            config={config}
                            mode={mode}
                            readOnly={readOnly}
                            sharedBadgeLabel={sharedBadgeByTaskId?.get(seg.task.id)}
                            isFocused={focusedTaskId === seg.task.id}
                            elapsedSeconds={focusedTaskId === seg.task.id ? elapsedSeconds : 0}
                            onToggleFocus={onToggleFocus}
                            onOpenTask={onOpenTask}
                            onTaskContextMenu={onTaskContextMenu}
                          />
                        ))}
                      </div>
                    ))}

                    {/* Plan Milestones row inside sticky All-Day header */}
                    {hasMilestonesInRange && contextData && (
                      <div
                        className="grid gap-x-1 px-0.5"
                        style={{ gridTemplateColumns: colTemplate }}
                      >
                        {dates.map((dateStr) => {
                          const msList = getMilestonesForDate(dateStr, contextData.milestones);
                          if (msList.length === 0) return <div key={dateStr} />;
                          return (
                            <div key={dateStr} className="space-y-0.5 min-w-0">
                              {msList.map((ms) => (
                                <div
                                  key={ms.id}
                                  title={`${ms.planTitle}: ${ms.title}`}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold truncate border border-dashed ${
                                    ms.isCompleted ? 'opacity-55 line-through' : ''
                                  }`}
                                  style={{
                                    borderColor: ms.color,
                                    color: ms.color,
                                    backgroundColor: `color-mix(in srgb, ${ms.color} 12%, var(--cu-bg-surface))`,
                                  }}
                                >
                                  ◆ {ms.title}
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 24-Hour Grid Body */}
          <div className="relative flex" style={{ height: TOTAL_GRID_HEIGHT }}>
            {/* Time Gutter */}
            <div className="relative w-12 sm:w-16 shrink-0 border-e border-[var(--cu-border)] bg-[var(--cu-bg-surface)] select-none">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  style={{ height: HOUR_HEIGHT }}
                  className="relative pe-2 text-end"
                >
                  {hour > 0 && (
                    <span className="text-[9px] font-mono text-[var(--cu-text-muted)] -top-2 relative">
                      {formatHourGutter(hour, config.timeFormat)}
                    </span>
                  )}
                </div>
              ))}

              {/* Live Current Time Pill */}
              {dates.includes(todayStr) && (
                <div
                  style={{ top: nowTopPx }}
                  className="absolute inset-x-1 -translate-y-1/2 z-20 pointer-events-none flex justify-center"
                >
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-extrabold text-white text-on-accent shadow-sm leading-none"
                    style={{ backgroundColor: 'var(--cu-cal-now-line)' }}
                  >
                    {formatTimeMinutes(nowMinutes, config.timeFormat).replace(/\s*(AM|PM)$/, '')}
                  </span>
                </div>
              )}
            </div>

            {/* Day Columns */}
            <div
              className="relative flex-1 grid"
              style={{ gridTemplateColumns: colTemplate }}
            >
              {dates.map((dateStr) => {
                const dt = parseLocalDateStr(dateStr);
                const isToday = dateStr === todayStr;
                const isWeekend = config.weekendDays.includes(dt.getDay());
                const dayLayouts = timedByDay.get(dateStr) ?? [];
                const activeDrag = slotDrag?.dateStr === dateStr ? slotDrag : null;
                const dragStart = activeDrag
                  ? Math.min(activeDrag.anchorMinutes, activeDrag.currentMinutes)
                  : 0;
                const dragEnd = activeDrag
                  ? Math.max(activeDrag.anchorMinutes, activeDrag.currentMinutes)
                  : 0;

                return (
                  <div
                    key={dateStr}
                    onPointerDown={(e) => handleColPointerDown(dateStr, e)}
                    className={`relative border-e border-[var(--cu-border)] last:border-e-0 ${
                      readOnly ? 'cursor-default' : 'cursor-crosshair'
                    }`}
                  >
                    {/* Droppable Hour Slots */}
                    {HOURS.map((hour) => (
                      <DroppableHourSlot
                        key={hour}
                        dateStr={dateStr}
                        hour={hour}
                        isWeekend={isWeekend}
                      />
                    ))}

                    {/* Drag-to-Create Selection Preview */}
                    {activeDrag && (
                      <div
                        style={{
                          top: (dragStart / 60) * HOUR_HEIGHT,
                          height: Math.max(18, ((dragEnd - dragStart) / 60) * HOUR_HEIGHT),
                          backgroundColor: 'var(--cu-cal-slot-selection-bg)',
                          borderColor: 'var(--cu-cal-slot-selection-border)',
                        }}
                        className="absolute inset-x-1 rounded-md border-2 border-dashed px-2 py-0.5 pointer-events-none z-20"
                      >
                        <div className="text-[10px] font-extrabold text-[var(--cu-accent)] truncate">
                          مهمة جديدة (
                          {formatTimeMinutes(dragStart, config.timeFormat).replace(/\s*(AM|PM)$/, '')}
                          {' – '}
                          {formatTimeMinutes(
                            Math.max(dragStart + 15, dragEnd),
                            config.timeFormat
                          ).replace(/\s*(AM|PM)$/, '')}
                          )
                        </div>
                      </div>
                    )}

                    {/* Read-only Prayer Times Layer (adhan) */}
                    {showPrayers &&
                      contextData &&
                      computePrayerMarkersForDate(
                        dateStr,
                        contextData.prayerCoords,
                        config.timeFormat
                      ).map((pm) => (
                        <div
                          key={pm.id}
                          style={{ top: (pm.minutesFromMidnight / 60) * HOUR_HEIGHT }}
                          className="absolute inset-x-0 border-t border-dashed border-emerald-500/45 pointer-events-none z-[5]"
                        >
                          <span className="inline-flex items-center gap-1 px-1 py-0.2 rounded-b bg-emerald-500/12 text-emerald-500 text-[8.5px] font-bold leading-tight">
                            🕌 {pm.nameAr} {pm.timeLabel}
                          </span>
                        </div>
                      ))}

                    {/* Read-only Scheduled Workouts Layer */}
                    {showWorkouts &&
                      contextData &&
                      getWorkoutsForDate(
                        dateStr,
                        contextData.workouts,
                        contextData.routineNameMap
                      ).map((wo) => (
                        <div
                          key={wo.id}
                          style={{
                            top: (wo.startMinutes / 60) * HOUR_HEIGHT,
                            height: Math.max(22, (wo.durationMinutes / 60) * HOUR_HEIGHT),
                          }}
                          className="absolute inset-x-1 rounded-md border border-dashed border-teal-500/55 bg-teal-500/10 px-1.5 py-0.5 pointer-events-none z-[6] overflow-hidden"
                        >
                          <div className="text-[9.5px] font-bold text-teal-500 truncate">
                            🏋️ {wo.title}
                          </div>
                        </div>
                      ))}

                    {/* Timed Event Cards */}
                    {dayLayouts.map((layout) => (
                      <TimedEventCard
                        key={`${layout.task.id}_${dateStr}`}
                        layout={layout}
                        dayStr={dateStr}
                        config={config}
                        mode={mode}
                        readOnly={readOnly}
                        sharedBadgeLabel={sharedBadgeByTaskId?.get(layout.task.id)}
                        isResizing={resizeState?.task.id === layout.task.id}
                        isFocused={focusedTaskId === layout.task.id}
                        elapsedSeconds={focusedTaskId === layout.task.id ? elapsedSeconds : 0}
                        previewEndMinutes={
                          resizeState?.task.id === layout.task.id
                            ? resizeState.currentEndMinutes
                            : undefined
                        }
                        onToggleFocus={onToggleFocus}
                        onOpenTask={onOpenTask}
                        onTaskContextMenu={onTaskContextMenu}
                        onStartResize={handleStartResize}
                      />
                    ))}

                    {/* Live Current Time Line */}
                    {isToday && (
                      <div
                        style={{
                          top: nowTopPx,
                          backgroundColor: 'var(--cu-cal-now-line)',
                        }}
                        className="absolute inset-x-0 h-[2px] z-20 pointer-events-none"
                      >
                        <span
                          className="absolute -start-1.5 -top-[4px] w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: 'var(--cu-cal-now-line)' }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
