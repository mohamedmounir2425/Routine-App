import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import * as Popover from '@radix-ui/react-popover';
import { CheckSquare, Flag, Palmtree, Pause, Play, Plus, Repeat, Users, Wrench } from 'lucide-react';
import {
  addDaysStr,
  buildWeekSpanLanes,
  expandRecurringTasksForRange,
  getContinuousMonthWeeks,
  getTaskDateRange,
  getWeekStartDateStr,
  resizeAllDayTaskEnd,
} from '../../shared/calendar/calendarMath';
import type {
  CalendarDayCell,
  CalendarGridWeek,
  CalendarSpanSegment,
  CalendarViewConfig,
} from '../../shared/calendar/calendarTypes';
import type { LifeProject, Workstream } from '../../types/lifeOs';
import type { LifeTask } from '../../types/tasks';
import {
  AR_MONTHS,
  AR_WEEKDAYS_SHORT,
  CAL_PRIORITY_MAP,
  SPACE_META,
  formatFocusTimer,
  getSubtaskProgress,
  getTaskAccentColor,
  isHomeMaintenanceTask,
  isHomeRoutineTask,
  normalizeCalStatus,
} from './calendarAdapter';
import {
  getMilestonesForDate,
  getWorkoutsForDate,
  type CalendarContextData,
} from './calendarContextLayers';
import { formatSmartEstimateDisplay } from '../../shared/calendar/smartEstimate';

interface MonthDayCellProps {
  day: CalendarDayCell;
  isOverlayOpen: boolean;
  isResizing: boolean;
  isRestDay: boolean;
  readOnly?: boolean;
  onQuickCreateAt: (dateStr: string, x: number, y: number) => void;
  onToggleRestDay?: (dateStr: string) => void;
}

const MonthDayCell = memo<MonthDayCellProps>(
  ({ day, isOverlayOpen, isResizing, isRestDay, readOnly = false, onQuickCreateAt, onToggleRestDay }) => {
    const { setNodeRef, isOver } = useDroppable({
      id: `day:${day.dateStr}`,
      data: { kind: 'day', dateStr: day.dateStr },
    });

    const isFirstOfMonth = day.dayOfMonth === 1;
    const monthNum = Number(day.dateStr.split('-')[1] || 1);
    const monthIdx = monthNum - 1;
    const isAltMonth = monthNum % 2 === 0;

    const cellStyle: React.CSSProperties | undefined = isOver
      ? { backgroundColor: 'var(--cu-cal-drop-bg)' }
      : isRestDay
      ? {
          backgroundColor: 'color-mix(in srgb, #10b981 9%, var(--cu-bg-surface))',
        }
      : day.isWeekend
      ? {
          backgroundColor: isAltMonth ? 'var(--cu-cal-alt-month-bg)' : 'var(--cu-cal-weekend-bg)',
          backgroundImage:
            'repeating-linear-gradient(-45deg, transparent, transparent 5px, var(--cu-cal-weekend-stripe) 5px, var(--cu-cal-weekend-stripe) 10px)',
        }
      : isAltMonth
      ? { backgroundColor: 'var(--cu-cal-alt-month-bg)' }
      : undefined;

    return (
      <div
        ref={setNodeRef}
        data-cal-date={day.dateStr}
        style={cellStyle}
        onClick={(e) => {
          if (readOnly || isOverlayOpen || isResizing) return;
          onQuickCreateAt(day.dateStr, e.clientX, e.clientY);
        }}
        className={`group/cell relative min-w-0 border-e border-[var(--cu-border)] last:border-e-0 p-1.5 flex flex-col justify-between ${
          readOnly ? 'cursor-default' : 'cursor-pointer'
        } transition-colors ${
          isOver ? 'ring-2 ring-inset ring-[var(--cu-cal-drop-border)] z-[2]' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-1 h-6 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            {day.isToday ? (
              <span
                className="w-6 h-6 rounded-full text-white text-on-accent text-[11px] font-extrabold flex items-center justify-center shadow-sm shrink-0"
                style={{ backgroundColor: 'var(--cu-cal-today-red)' }}
              >
                {day.dayOfMonth}
              </span>
            ) : isFirstOfMonth ? (
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold text-[var(--cu-accent)] border border-[var(--cu-accent-border)] truncate"
                style={{ backgroundColor: 'var(--cu-cal-first-day-bg)' }}
              >
                1 {AR_MONTHS[monthIdx]}
              </span>
            ) : (
              <span className="px-1 text-[11px] font-bold tabular-nums text-[var(--cu-text-primary)]">
                {day.dayOfMonth}
              </span>
            )}
            {isRestDay && (
              <span className="px-1 py-0.2 rounded text-[9px] font-extrabold bg-emerald-500/15 text-emerald-500 shrink-0">
                راحة
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {!readOnly && onToggleRestDay && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleRestDay(day.dateStr);
                }}
                title={isRestDay ? 'إلغاء يوم الراحة' : 'تحديد كيوم راحة / إجازة'}
                className={`w-5 h-5 rounded flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                  isRestDay
                    ? 'text-emerald-500 bg-emerald-500/15 opacity-100'
                    : 'text-[var(--cu-text-muted)] hover:text-emerald-500 hover:bg-emerald-500/15 opacity-0 group-hover/cell:opacity-100 focus:opacity-100'
                }`}
              >
                <Palmtree className="w-3 h-3" />
              </button>
            )}
            {!readOnly && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isOverlayOpen || isResizing) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  onQuickCreateAt(day.dateStr, rect.left, rect.bottom + 4);
                }}
                title="إضافة مهمة في هذا اليوم"
                className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-white hover:bg-[var(--cu-accent)] opacity-0 group-hover/cell:opacity-100 focus:opacity-100 transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Strong active drop cue */}
        {isOver && (
          <div className="pointer-events-none flex justify-center pb-0.5">
            <span className="px-2 py-0.5 rounded-full bg-[var(--cu-accent)] text-white text-on-accent text-[9px] font-extrabold shadow-sm">
              أفلت هنا
            </span>
          </div>
        )}
      </div>
    );
  }
);
MonthDayCell.displayName = 'MonthDayCell';

interface SpanBarProps {
  segment: CalendarSpanSegment;
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  projectMap?: Map<string, LifeProject>;
  workstreamMap?: Map<string, Workstream>;
  readOnly?: boolean;
  sharedBadgeLabel?: string;
  isResizing: boolean;
  isFocused: boolean;
  elapsedSeconds: number;
  onToggleFocus?: (task: LifeTask) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onStartResize: (task: LifeTask) => void;
}

const MonthSpanBar = memo<SpanBarProps>(
  ({
    segment,
    config,
    mode,
    projectMap,
    workstreamMap,
    readOnly = false,
    sharedBadgeLabel,
    isResizing,
    isFocused,
    elapsedSeconds,
    onToggleFocus,
    onOpenTask,
    onTaskContextMenu,
    onStartResize,
  }) => {
    const { task, startCol, spanCols, continuesBefore, continuesAfter, isPast } = segment;
    const isTaskReadOnly = readOnly || Boolean(sharedBadgeLabel);
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
      id: `task:${task.id}:${segment.startDate}`,
      data: { kind: 'task', task },
      disabled: isResizing || isTaskReadOnly,
    });

    const accent = getTaskAccentColor(task, config.colorBy);
    const isMultiDay = spanCols > 1 || continuesBefore || continuesAfter;
    const isDone = normalizeCalStatus(task) === 'DONE';
    const spaceMeta = SPACE_META[task.spaceId];
    const priorityMeta = CAL_PRIORITY_MAP[task.priority];
    const durationLabel = config.visibleFields.timeEstimate
      ? formatSmartEstimateDisplay(task.estimatedMinutes) || null
      : null;
    const showSpaceBadge = mode === 'global' || config.visibleFields.spaceBadge;
    const isHomeMaint = task.spaceId === 'home' && isHomeMaintenanceTask(task);
    const isRoutine = isHomeRoutineTask(task);
    const linkedProject = task.projectId ? projectMap?.get(task.projectId) : undefined;
    const resolvedWsId = task.workstreamId ?? linkedProject?.workstreamId;
    const linkedWs = resolvedWsId ? workstreamMap?.get(resolvedWsId) : undefined;
    const subtaskProg =
      config.visibleFields.subtasks || config.showSubtasks ? getSubtaskProgress(task) : null;
    const tags = config.visibleFields.tags ? (task.tags ?? []).slice(0, 2) : [];

    const showFocusBtn = Boolean(
      !isTaskReadOnly && onToggleFocus && (task.calendarItemType === 'focus_time' || isFocused)
    );
    const hasMeta =
      showFocusBtn ||
      Boolean(sharedBadgeLabel) ||
      isHomeMaint ||
      isRoutine ||
      (task.spaceId === 'work' && config.stackFields && Boolean(linkedWs || linkedProject)) ||
      (showSpaceBadge && mode === 'global' && config.stackFields) ||
      config.visibleFields.priority ||
      Boolean(durationLabel) ||
      Boolean(subtaskProg) ||
      tags.length > 0;

    // Opaque color-mix so diagonal weekend stripes NEVER wash out multi-day bars!
    const bgMix = isMultiDay
      ? `color-mix(in srgb, ${accent} 24%, var(--cu-bg-surface))`
      : `color-mix(in srgb, ${accent} 17%, var(--cu-bg-surface))`;
    const borderMix = isMultiDay
      ? `color-mix(in srgb, ${accent} 58%, transparent)`
      : `color-mix(in srgb, ${accent} 42%, transparent)`;

    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        style={{
          gridColumn: `${startCol + 1} / span ${spanCols}`,
          backgroundColor: bgMix,
          borderColor: borderMix,
          borderInlineStartColor: continuesBefore ? borderMix : accent,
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
        className={`group/bar relative pointer-events-auto min-w-0 px-2 py-1 border text-[11px] cursor-pointer select-none transition-shadow hover:shadow-md hover:z-10 ${
          isMultiDay ? 'shadow-[0_1px_2px_rgba(0,0,0,0.08)]' : ''
        } ${
          continuesBefore
            ? 'rounded-s-none border-s-0'
            : isMultiDay
            ? 'rounded-s-md border-s-[3.5px]'
            : 'rounded-s-md border-s-[3px]'
        } ${continuesAfter ? 'rounded-e-none border-e-0' : 'rounded-e-md'} ${
          isPast ? 'opacity-60' : ''
        } ${isDragging ? 'opacity-30' : ''}`}
      >
        <div
          className={`flex ${
            config.stackFields ? 'flex-col items-start gap-0.5' : 'items-center justify-between gap-1.5'
          } min-w-0`}
        >
          {/* Title with solid accent dot */}
          <div
            className="flex items-center gap-1.5 min-w-0 flex-1"
            title={
              linkedWs || linkedProject
                ? `${task.title}${linkedWs ? ` • ${linkedWs.name}` : ''}${linkedProject ? ` / ${linkedProject.title}` : ''}`
                : task.title
            }
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor:
                  linkedWs && task.spaceId === 'work' && !showSpaceBadge
                    ? linkedWs.color
                    : showSpaceBadge && spaceMeta
                    ? spaceMeta.color
                    : accent,
              }}
              title={
                linkedWs && task.spaceId === 'work'
                  ? linkedWs.name
                  : showSpaceBadge && spaceMeta
                  ? spaceMeta.labelAr
                  : undefined
              }
            />
            <span
              className={`font-bold text-[var(--cu-text-primary)] leading-tight line-clamp-2 break-words text-start ${
                isDone ? 'line-through opacity-75' : ''
              }`}
            >
              {task.title}
            </span>
          </div>

          {/* Optional Meta Badges */}
          {hasMeta && (
            <div className="flex items-center flex-wrap gap-1 shrink-0 max-w-full">
              {isHomeMaint && (
                <span className="px-1 rounded bg-amber-500/18 text-amber-600 dark:text-amber-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                  <Wrench className="w-2.5 h-2.5" />
                  صيانة
                </span>
              )}
              {isRoutine && (
                <span className="px-1 rounded bg-violet-500/18 text-violet-600 dark:text-violet-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                  <Repeat className="w-2.5 h-2.5" />
                  روتين
                </span>
              )}
              {sharedBadgeLabel && (
                <span className="px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                  <Users className="w-2.5 h-2.5" />
                  {sharedBadgeLabel}
                </span>
              )}
              {task.spaceId === 'work' && config.stackFields && (linkedWs || linkedProject) && (
                <span className="px-1 rounded bg-[var(--cu-bg-surface)]/85 text-[9px] font-bold text-[var(--cu-text-secondary)] border border-[var(--cu-border)] truncate max-w-[110px]">
                  {linkedProject?.title || linkedWs?.name}
                </span>
              )}
              {showFocusBtn && onToggleFocus && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFocus(task);
                  }}
                  title={isFocused ? 'إيقاف جلسة التركيز' : 'تشغيل جلسة التركيز'}
                  className={`h-4 px-1 rounded flex items-center gap-0.5 text-[9px] font-mono font-extrabold cursor-pointer transition-colors ${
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
              {showSpaceBadge && mode === 'global' && spaceMeta && config.stackFields && (
                <span
                  className="px-1 rounded text-[9px] font-bold"
                  style={{ backgroundColor: spaceMeta.softBg, color: spaceMeta.color }}
                >
                  {spaceMeta.labelAr}
                </span>
              )}
              {config.visibleFields.priority && (
                <Flag
                  className="w-2.5 h-2.5 shrink-0"
                  style={{ color: priorityMeta.color, fill: priorityMeta.color }}
                />
              )}
              {durationLabel && (
                <span className="text-[9px] font-mono font-bold text-[var(--cu-text-secondary)]">
                  {durationLabel}
                </span>
              )}
              {subtaskProg && (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-[var(--cu-text-secondary)]">
                  <CheckSquare className="w-2.5 h-2.5" />
                  {subtaskProg.done}/{subtaskProg.total}
                </span>
              )}
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="px-1 rounded bg-[var(--cu-bg-surface)]/85 text-[9px] text-[var(--cu-text-secondary)] border border-[var(--cu-border)] truncate max-w-[68px]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* End-edge Resize Handle */}
        {!continuesAfter && !isTaskReadOnly && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onStartResize(task);
            }}
            onClick={(e) => e.stopPropagation()}
            title="اسحب لتعديل تاريخ الانتهاء"
            className="absolute inset-y-0 end-0 w-2 cursor-ew-resize opacity-0 group-hover/bar:opacity-100 hover:bg-[var(--cu-accent)]/40 rounded-e transition-opacity touch-none"
          />
        )}
      </div>
    );
  }
);
MonthSpanBar.displayName = 'MonthSpanBar';

interface OverflowDayButtonProps {
  dateStr: string;
  count: number;
  dayTasks: LifeTask[];
  colorBy: CalendarViewConfig['colorBy'];
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
}

const OverflowDayButton = memo<OverflowDayButtonProps>(
  ({ dateStr, count, dayTasks, colorBy, onOpenTask, onTaskContextMenu }) => {
    const [open, setOpen] = useState(false);

    return (
      <Popover.Root modal={false} open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto w-full h-5 px-1.5 rounded text-[10px] font-bold text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] text-start cursor-pointer transition-colors"
          >
            +{count} أكثر
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            dir="rtl"
            align="start"
            sideOffset={4}
            collisionPadding={12}
            className="z-[185] w-64 max-h-72 overflow-y-auto rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-2 font-['Tajawal']"
          >
            <div className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] pb-1.5 mb-1.5 border-b border-[var(--cu-border)]">
              مهام {dateStr} ({dayTasks.length})
            </div>
            <div className="space-y-1">
              {dayTasks.map((t) => {
                const color = getTaskAccentColor(t, colorBy);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onOpenTask(t);
                      setOpen(false);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onTaskContextMenu(t, e.clientX, e.clientY);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-2 text-start cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="text-[11px] font-bold line-clamp-2 flex-1">
                      {t.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    );
  }
);
OverflowDayButton.displayName = 'OverflowDayButton';

interface MonthWeekRowProps {
  week: CalendarGridWeek;
  tasks: LifeTask[];
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  projectMap?: Map<string, LifeProject>;
  workstreamMap?: Map<string, Workstream>;
  readOnly?: boolean;
  sharedBadgeByTaskId?: Map<string, string>;
  todayStr: string;
  resizingTaskId: string | null;
  isOverlayOpen: boolean;
  focusedTaskId: string | null;
  elapsedSeconds: number;
  contextData: CalendarContextData | null;
  onToggleFocus?: (task: LifeTask) => void;
  onToggleRestDay?: (dateStr: string) => void;
  onQuickCreateAt: (dateStr: string, x: number, y: number) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onStartResize: (task: LifeTask) => void;
}

const MonthWeekRow = memo<MonthWeekRowProps>(
  ({
    week,
    tasks,
    config,
    mode,
    projectMap,
    workstreamMap,
    readOnly = false,
    sharedBadgeByTaskId,
    todayStr,
    resizingTaskId,
    isOverlayOpen,
    focusedTaskId,
    elapsedSeconds,
    contextData,
    onToggleFocus,
    onToggleRestDay,
    onQuickCreateAt,
    onOpenTask,
    onTaskContextMenu,
    onStartResize,
  }) => {
    const dayDateList = useMemo(() => week.days.map((d) => d.dateStr), [week.days]);
    const segments = useMemo(
      () => buildWeekSpanLanes(dayDateList, tasks, todayStr),
      [dayDateList, tasks, todayStr]
    );

    const maxVisibleLanes = config.monthRowHeight === 'compact' ? 3 : Infinity;
    const laneCount = useMemo(
      () => segments.reduce((m, s) => Math.max(m, s.lane + 1), 0),
      [segments]
    );

    const laneRows = useMemo(() => {
      const cap = Math.min(laneCount, maxVisibleLanes);
      const rows: CalendarSpanSegment[][] = Array.from({ length: cap }, () => []);
      for (const seg of segments) {
        if (seg.lane < cap) rows[seg.lane].push(seg);
      }
      return rows;
    }, [segments, laneCount, maxVisibleLanes]);

    // Overflow counts per column in compact mode
    const overflowByCol = useMemo(() => {
      if (config.monthRowHeight !== 'compact') return null;
      const counts = dayDateList.map(() => 0);
      for (const seg of segments) {
        if (seg.lane >= maxVisibleLanes) {
          for (let c = seg.startCol; c < seg.startCol + seg.spanCols; c += 1) {
            counts[c] = (counts[c] ?? 0) + 1;
          }
        }
      }
      return counts.some((c) => c > 0) ? counts : null;
    }, [config.monthRowHeight, dayDateList, segments, maxVisibleLanes]);

    const getDayTasks = useCallback(
      (dateStr: string) =>
        tasks.filter((t) => {
          const r = getTaskDateRange(t);
          return r && r.startDate <= dateStr && r.endDate >= dateStr;
        }),
      [tasks]
    );

    const colCount = week.days.length;
    const gridTemplateCols = `repeat(${colCount}, minmax(0, 1fr))`;
    const refMonthKey = (week.days[3] ?? week.days[0])?.dateStr.slice(0, 7) ?? '';
    const restDaySet = useMemo(() => new Set(config.restDays ?? []), [config.restDays]);

    const showMilestones = Boolean(config.contextLayers?.milestones && contextData);
    const showWorkouts = Boolean(config.contextLayers?.workouts && contextData);

    const hasContextRow = useMemo(() => {
      if (!contextData || (!showMilestones && !showWorkouts)) return false;
      return week.days.some((d) => {
        if (showMilestones && getMilestonesForDate(d.dateStr, contextData.milestones).length > 0) {
          return true;
        }
        if (
          showWorkouts &&
          getWorkoutsForDate(d.dateStr, contextData.workouts, contextData.routineNameMap).length > 0
        ) {
          return true;
        }
        return false;
      });
    }, [contextData, showMilestones, showWorkouts, week.days]);

    return (
      <div
        data-week-start={week.weekKey}
        data-month-key={refMonthKey}
        className="relative flex shrink-0 border-b border-[var(--cu-border)] min-h-[124px]"
      >
        {config.showWeekNumbers && (
          <div className="w-8 shrink-0 border-e border-[var(--cu-border)] bg-[var(--cu-bg-column)]/60 flex items-start justify-center pt-2 text-[10px] font-mono font-bold text-[var(--cu-text-muted)]">
            {week.isoWeekNumber}
          </div>
        )}

        <div className="relative flex-1 min-w-0">
          {/* Background Droppable Day Cells */}
          <div
            className="absolute inset-0 grid"
            style={{ gridTemplateColumns: gridTemplateCols }}
          >
            {week.days.map((day) => (
              <MonthDayCell
                key={day.dateStr}
                day={day}
                isOverlayOpen={isOverlayOpen}
                isResizing={Boolean(resizingTaskId)}
                isRestDay={restDaySet.has(day.dateStr)}
                readOnly={readOnly}
                onQuickCreateAt={onQuickCreateAt}
                onToggleRestDay={onToggleRestDay}
              />
            ))}
          </div>

          {/* Foreground Spanning Task Lanes — normal flow so row expands cleanly (Auto height) */}
          <div className="relative z-[1] pointer-events-none pt-8 pb-2 flex flex-col gap-1">
            {laneRows.map((rowSegments, laneIdx) => (
              <div
                key={laneIdx}
                className="grid gap-x-1 px-0.5 items-stretch"
                style={{ gridTemplateColumns: gridTemplateCols }}
              >
                {rowSegments.map((seg) => (
                  <MonthSpanBar
                    key={`${seg.task.id}_${seg.startDate}_${seg.lane}`}
                    segment={seg}
                    config={config}
                    mode={mode}
                    projectMap={projectMap}
                    workstreamMap={workstreamMap}
                    readOnly={readOnly}
                    sharedBadgeLabel={sharedBadgeByTaskId?.get(seg.task.id)}
                    isResizing={resizingTaskId === seg.task.id}
                    isFocused={focusedTaskId === seg.task.id}
                    elapsedSeconds={focusedTaskId === seg.task.id ? elapsedSeconds : 0}
                    onToggleFocus={onToggleFocus}
                    onOpenTask={onOpenTask}
                    onTaskContextMenu={onTaskContextMenu}
                    onStartResize={onStartResize}
                  />
                ))}
              </div>
            ))}

            {/* Read-only Context Layers row (Milestones + Scheduled Workouts) */}
            {hasContextRow && contextData && (
              <div
                className="grid gap-x-1 px-0.5 items-start"
                style={{ gridTemplateColumns: gridTemplateCols }}
              >
                {week.days.map((day) => {
                  const dayMilestones = showMilestones
                    ? getMilestonesForDate(day.dateStr, contextData.milestones)
                    : [];
                  const dayWorkouts = showWorkouts
                    ? getWorkoutsForDate(
                        day.dateStr,
                        contextData.workouts,
                        contextData.routineNameMap
                      )
                    : [];
                  if (dayMilestones.length === 0 && dayWorkouts.length === 0) {
                    return <div key={day.dateStr} />;
                  }
                  return (
                    <div key={day.dateStr} className="space-y-0.5 min-w-0">
                      {dayMilestones.map((ms) => (
                        <div
                          key={ms.id}
                          title={`${ms.planTitle}: ${ms.title}`}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold truncate border border-dashed ${
                            ms.isCompleted ? 'opacity-55 line-through' : ''
                          }`}
                          style={{
                            borderColor: ms.color,
                            color: ms.color,
                            backgroundColor: `color-mix(in srgb, ${ms.color} 10%, var(--cu-bg-surface))`,
                          }}
                        >
                          ◆ {ms.title}
                        </div>
                      ))}
                      {dayWorkouts.slice(0, 2).map((wo) => (
                        <div
                          key={wo.id}
                          title={`تمرين مجدول: ${wo.title}`}
                          className="px-1.5 py-0.5 rounded text-[9px] font-bold truncate border border-dashed border-teal-500/50 text-teal-500 bg-teal-500/10"
                        >
                          🏋️ {wo.title}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Overflow "+N أكثر" row for compact mode */}
            {overflowByCol && (
              <div
                className="grid gap-x-1 px-1"
                style={{ gridTemplateColumns: gridTemplateCols }}
              >
                {week.days.map((day, colIdx) =>
                  overflowByCol[colIdx] > 0 ? (
                    <OverflowDayButton
                      key={day.dateStr}
                      dateStr={day.dateStr}
                      count={overflowByCol[colIdx]}
                      dayTasks={getDayTasks(day.dateStr)}
                      colorBy={config.colorBy}
                      onOpenTask={onOpenTask}
                      onTaskContextMenu={onTaskContextMenu}
                    />
                  ) : (
                    <div key={day.dateStr} />
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
);
MonthWeekRow.displayName = 'MonthWeekRow';

interface CalendarMonthGridProps {
  anchorDateStr: string;
  navigationNonce: number;
  todayStr: string;
  tasks: LifeTask[];
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  projectMap?: Map<string, LifeProject>;
  workstreamMap?: Map<string, Workstream>;
  readOnly?: boolean;
  sharedBadgeByTaskId?: Map<string, string>;
  isOverlayOpen?: boolean;
  focusedTaskId?: string | null;
  elapsedSeconds?: number;
  contextData?: CalendarContextData | null;
  onToggleFocus?: (task: LifeTask) => void;
  onToggleRestDay?: (dateStr: string) => void;
  onVisibleMonthChange?: (monthAnchorDateStr: string) => void;
  onQuickCreateAt: (dateStr: string, x: number, y: number) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onResizeTaskEnd: (taskId: string, patch: Partial<LifeTask>, commit: boolean) => void;
}

const INITIAL_WEEK_COUNT = 18;
const EXPAND_WEEKS = 6;
const MAX_WEEKS = 72;

export const CalendarMonthGrid: React.FC<CalendarMonthGridProps> = ({
  anchorDateStr,
  navigationNonce,
  todayStr,
  tasks,
  config,
  mode,
  projectMap,
  workstreamMap,
  readOnly = false,
  sharedBadgeByTaskId,
  isOverlayOpen = false,
  focusedTaskId = null,
  elapsedSeconds = 0,
  contextData = null,
  onToggleFocus,
  onToggleRestDay,
  onVisibleMonthChange,
  onQuickCreateAt,
  onOpenTask,
  onTaskContextMenu,
  onResizeTaskEnd,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prependAdjustRef = useRef<number | null>(null);
  const scrollTargetWeekRef = useRef<string | null>(
    getWeekStartDateStr(anchorDateStr, config.weekStartsOn)
  );
  const lastReportedMonthRef = useRef<string>(anchorDateStr.slice(0, 7));

  const [windowState, setWindowState] = useState<{ startWeek: string; count: number }>(() => {
    const anchorWeek = getWeekStartDateStr(anchorDateStr, config.weekStartsOn);
    return {
      startWeek: addDaysStr(anchorWeek, -4 * 7),
      count: INITIAL_WEEK_COUNT,
    };
  });

  // Recenter or scroll smoothly when explicit Toolbar nav (<, >, Today) is triggered
  useEffect(() => {
    const targetWeek = getWeekStartDateStr(anchorDateStr, config.weekStartsOn);
    const windowEnd = addDaysStr(windowState.startWeek, windowState.count * 7);
    const bufferStart = addDaysStr(windowState.startWeek, 14);
    const bufferEnd = addDaysStr(windowEnd, -21);

    scrollTargetWeekRef.current = targetWeek;
    lastReportedMonthRef.current = anchorDateStr.slice(0, 7);

    if (targetWeek < bufferStart || targetWeek > bufferEnd) {
      setWindowState({
        startWeek: addDaysStr(targetWeek, -4 * 7),
        count: INITIAL_WEEK_COUNT,
      });
    } else if (scrollRef.current) {
      const el = scrollRef.current.querySelector<HTMLElement>(
        `[data-week-start="${targetWeek}"]`
      );
      if (el) {
        el.scrollIntoView({ block: 'start', behavior: navigationNonce > 0 ? 'smooth' : 'auto' });
        scrollTargetWeekRef.current = null;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigationNonce, config.weekStartsOn]);

  // Adjust scrollTop immediately after prepending weeks at the top (zero jump!)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (prependAdjustRef.current !== null) {
      const prevHeight = prependAdjustRef.current;
      prependAdjustRef.current = null;
      const delta = el.scrollHeight - prevHeight;
      if (delta > 0) el.scrollTop += delta;
    }

    if (scrollTargetWeekRef.current) {
      const target = el.querySelector<HTMLElement>(
        `[data-week-start="${scrollTargetWeekRef.current}"]`
      );
      if (target) {
        el.scrollTop = Math.max(0, target.offsetTop - 32);
        scrollTargetWeekRef.current = null;
      }
    }
  }, [windowState.startWeek, windowState.count]);

  const weeks = useMemo(
    () =>
      getContinuousMonthWeeks(
        windowState.startWeek,
        windowState.count,
        config.weekStartsOn,
        config.showWeekends,
        config.weekendDays,
        todayStr
      ),
    [
      windowState.startWeek,
      windowState.count,
      config.weekStartsOn,
      config.showWeekends,
      config.weekendDays,
      todayStr,
    ]
  );

  const allVisibleDates = useMemo(
    () => weeks.flatMap((w) => w.days.map((d) => d.dateStr)),
    [weeks]
  );

  const displayTasks = useMemo(
    () =>
      expandRecurringTasksForRange(
        tasks,
        allVisibleDates,
        todayStr,
        config.weekendDays,
        'month'
      ),
    [tasks, allVisibleDates, todayStr, config.weekendDays]
  );

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    // 1. Expand bottom lazily
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distFromBottom < 260 && windowState.count < MAX_WEEKS) {
      setWindowState((prev) =>
        prev.count < MAX_WEEKS ? { ...prev, count: prev.count + EXPAND_WEEKS } : prev
      );
    }

    // 2. Expand top lazily with scrollTop preservation
    if (el.scrollTop < 200 && prependAdjustRef.current === null && windowState.count < MAX_WEEKS) {
      prependAdjustRef.current = el.scrollHeight;
      setWindowState((prev) =>
        prev.count < MAX_WEEKS
          ? {
              startWeek: addDaysStr(prev.startWeek, -EXPAND_WEEKS * 7),
              count: prev.count + EXPAND_WEEKS,
            }
          : prev
      );
    }

    // 3. Report live visible month back to Toolbar header
    if (onVisibleMonthChange) {
      const rows = el.querySelectorAll<HTMLElement>('[data-month-key]');
      const probeY = el.scrollTop + Math.min(120, el.clientHeight * 0.25);
      for (const row of rows) {
        if (row.offsetTop + row.offsetHeight >= probeY) {
          const monthKey = row.getAttribute('data-month-key');
          if (monthKey && monthKey !== lastReportedMonthRef.current) {
            lastReportedMonthRef.current = monthKey;
            onVisibleMonthChange(`${monthKey}-01`);
          }
          break;
        }
      }
    }
  }, [windowState.count, onVisibleMonthChange]);

  const headerDays = weeks[0]?.days ?? [];
  const resizeRef = useRef<{ task: LifeTask; lastDate: string | null; didMove: boolean } | null>(
    null
  );
  const [resizingTaskId, setResizingTaskId] = useState<string | null>(null);

  const handleStartResize = useCallback((task: LifeTask) => {
    const range = getTaskDateRange(task);
    resizeRef.current = { task, lastDate: range?.endDate ?? null, didMove: false };
    setResizingTaskId(task.id);
  }, []);

  useEffect(() => {
    if (!resizingTaskId) return;

    const findDateAtPoint = (x: number, y: number): string | null => {
      const els = document.elementsFromPoint(x, y);
      for (const el of els) {
        const attr = (el as HTMLElement).getAttribute?.('data-cal-date');
        if (attr) return attr;
      }
      return null;
    };

    const onMove = (e: PointerEvent) => {
      const ctx = resizeRef.current;
      if (!ctx) return;
      const dateStr = findDateAtPoint(e.clientX, e.clientY);
      if (dateStr && dateStr !== ctx.lastDate) {
        ctx.lastDate = dateStr;
        ctx.didMove = true;
        const patch = resizeAllDayTaskEnd(ctx.task, dateStr);
        onResizeTaskEnd(ctx.task.id, patch, false);
      }
    };

    const onUp = () => {
      const ctx = resizeRef.current;
      if (ctx && ctx.lastDate && ctx.didMove) {
        const patch = resizeAllDayTaskEnd(ctx.task, ctx.lastDate);
        onResizeTaskEnd(ctx.task.id, patch, true);
      }
      resizeRef.current = null;
      setResizingTaskId(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizingTaskId, onResizeTaskEnd]);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="flex-1 min-h-0 overflow-auto bg-[var(--cu-bg-surface)]"
    >
      {/* ONE shared min-w-[640px] container so Weekday Header & Day Columns ALWAYS align on mobile! */}
      <div className="min-w-[640px] flex flex-col">
        {/* Sticky Weekday Header */}
        <div className="sticky top-0 z-20 flex bg-[var(--cu-bg-column)] border-b border-[var(--cu-border)] shrink-0 shadow-[0_1px_0_var(--cu-border)]">
          {config.showWeekNumbers && (
            <div className="w-8 shrink-0 border-e border-[var(--cu-border)] flex items-center justify-center text-[10px] font-bold text-[var(--cu-text-muted)]">
              أسبوع
            </div>
          )}
          <div
            className="flex-1 grid"
            style={{ gridTemplateColumns: `repeat(${headerDays.length || 7}, minmax(0, 1fr))` }}
          >
            {headerDays.map((day) => (
              <div
                key={day.dateStr}
                className={`h-8 px-2 border-e border-[var(--cu-border)] last:border-e-0 flex items-center justify-center text-[11px] font-extrabold ${
                  day.isWeekend
                    ? 'text-[var(--cu-text-muted)]'
                    : 'text-[var(--cu-text-secondary)]'
                }`}
              >
                {AR_WEEKDAYS_SHORT[day.dayOfWeek]}
              </div>
            ))}
          </div>
        </div>

        {/* Continuous Weeks */}
        <div className="flex flex-col">
          {weeks.map((week) => (
            <MonthWeekRow
              key={week.weekKey}
              week={week}
              tasks={displayTasks}
              config={config}
              mode={mode}
              projectMap={projectMap}
              workstreamMap={workstreamMap}
              readOnly={readOnly}
              sharedBadgeByTaskId={sharedBadgeByTaskId}
              todayStr={todayStr}
              resizingTaskId={resizingTaskId}
              isOverlayOpen={isOverlayOpen}
              focusedTaskId={focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              contextData={contextData}
              onToggleFocus={onToggleFocus}
              onToggleRestDay={onToggleRestDay}
              onQuickCreateAt={onQuickCreateAt}
              onOpenTask={onOpenTask}
              onTaskContextMenu={onTaskContextMenu}
              onStartResize={handleStartResize}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
