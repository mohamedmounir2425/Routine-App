import React, { useEffect, useMemo, useRef } from 'react';
import {
  CalendarPlus,
  Clock,
  Flag,
  Palmtree,
  Pause,
  Play,
  Plus,
  Repeat,
  Users,
  Wrench,
} from 'lucide-react';
import {
  expandRecurringTasksForRange,
  formatTimeMinutes,
  getMonthGridWeeks,
  getTaskDateRange,
  isTaskAllDay,
  parseLocalDateStr,
} from '../../shared/calendar/calendarMath';
import type { CalendarViewConfig } from '../../shared/calendar/calendarTypes';
import type { LifeTask } from '../../types/tasks';
import {
  AR_MONTHS,
  AR_WEEKDAYS_SHORT,
  CAL_PRIORITY_MAP,
  SPACE_META,
  formatFocusTimer,
  getTaskAccentColor,
  isHomeMaintenanceTask,
  isHomeRoutineTask,
  normalizeCalStatus,
} from './calendarAdapter';

const AR_WEEKDAYS_SINGLE: Record<number, string> = {
  0: 'ح',
  1: 'ن',
  2: 'ث',
  3: 'ر',
  4: 'خ',
  5: 'ج',
  6: 'س',
};

function getTaskTimeLabel(
  task: LifeTask,
  timeFormat: CalendarViewConfig['timeFormat']
): string {
  if (isTaskAllDay(task)) return 'طوال اليوم';
  if (task.startAt) {
    const start = new Date(task.startAt);
    if (Number.isFinite(start.getTime())) {
      const startMin = start.getHours() * 60 + start.getMinutes();
      if (task.endAt) {
        const end = new Date(task.endAt);
        if (Number.isFinite(end.getTime()) && end.getTime() > start.getTime()) {
          const endMin = end.getHours() * 60 + end.getMinutes();
          return `${formatTimeMinutes(startMin, timeFormat)} – ${formatTimeMinutes(endMin, timeFormat)}`;
        }
      }
      return formatTimeMinutes(startMin, timeFormat);
    }
  }
  if (task.scheduledTime) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(task.scheduledTime.trim());
    if (match) {
      const startMin = Number(match[1]) * 60 + Number(match[2]);
      const dur =
        task.estimatedMinutes && task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;
      return `${formatTimeMinutes(startMin, timeFormat)} – ${formatTimeMinutes(
        Math.min(1439, startMin + dur),
        timeFormat
      )}`;
    }
  }
  return 'طوال اليوم';
}

function getTaskSortMinutes(task: LifeTask): number {
  if (isTaskAllDay(task)) return -1;
  if (task.startAt) {
    const start = new Date(task.startAt);
    if (Number.isFinite(start.getTime())) {
      return start.getHours() * 60 + start.getMinutes();
    }
  }
  if (task.scheduledTime) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(task.scheduledTime.trim());
    if (match) return Number(match[1]) * 60 + Number(match[2]);
  }
  return 0;
}

interface CalendarMobileMonthViewProps {
  anchorDateStr: string;
  selectedDateStr: string;
  todayStr: string;
  tasks: LifeTask[];
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  readOnly?: boolean;
  sharedBadgeByTaskId?: Map<string, string>;
  focusedTaskId?: string | null;
  elapsedSeconds?: number;
  onSelectDate: (dateStr: string, navigateMonth?: boolean) => void;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onQuickCreateForDate: (dateStr: string) => void;
  onToggleFocus?: (task: LifeTask) => void;
}

export const CalendarMobileMonthView: React.FC<CalendarMobileMonthViewProps> = ({
  anchorDateStr,
  selectedDateStr,
  todayStr,
  tasks,
  config,
  mode,
  readOnly = false,
  sharedBadgeByTaskId,
  focusedTaskId = null,
  elapsedSeconds = 0,
  onSelectDate,
  onOpenTask,
  onTaskContextMenu,
  onQuickCreateForDate,
  onToggleFocus,
}) => {
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  const weekdayOrder = useMemo(
    () =>
      config.weekStartsOn === 0
        ? [0, 1, 2, 3, 4, 5, 6]
        : [6, 0, 1, 2, 3, 4, 5],
    [config.weekStartsOn]
  );

  // Mobile month view always displays a crisp 7-column grid
  const weeks = useMemo(
    () =>
      getMonthGridWeeks(
        anchorDateStr,
        config.weekStartsOn,
        true,
        config.weekendDays,
        todayStr
      ),
    [anchorDateStr, config.weekStartsOn, config.weekendDays, todayStr]
  );

  const visibleDates = useMemo(
    () => weeks.flatMap((w) => w.days.map((d) => d.dateStr)),
    [weeks]
  );

  const expandedTasks = useMemo(
    () =>
      expandRecurringTasksForRange(
        tasks,
        visibleDates,
        todayStr,
        config.weekendDays,
        'month'
      ),
    [tasks, visibleDates, todayStr, config.weekendDays]
  );

  // Map dateStr -> tasks intersecting that date
  const tasksByDate = useMemo(() => {
    const map = new Map<string, LifeTask[]>();
    if (visibleDates.length === 0) return map;
    const rangeStart = visibleDates[0];
    const rangeEnd = visibleDates[visibleDates.length - 1];

    for (const task of expandedTasks) {
      const range = getTaskDateRange(task);
      if (!range) continue;
      if (range.endDate < rangeStart || range.startDate > rangeEnd) continue;

      const s = range.startDate < rangeStart ? rangeStart : range.startDate;
      const e = range.endDate > rangeEnd ? rangeEnd : range.endDate;
      for (const d of visibleDates) {
        if (d >= s && d <= e) {
          const list = map.get(d);
          if (list) list.push(task);
          else map.set(d, [task]);
        }
      }
    }

    // Sort each day: all-day first, then timed chronologically
    for (const [, list] of map.entries()) {
      list.sort((a, b) => {
        const aDone = normalizeCalStatus(a) === 'DONE' ? 1 : 0;
        const bDone = normalizeCalStatus(b) === 'DONE' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        const aMin = getTaskSortMinutes(a);
        const bMin = getTaskSortMinutes(b);
        if (aMin !== bMin) return aMin - bMin;
        return a.title.localeCompare(b.title);
      });
    }
    return map;
  }, [expandedTasks, visibleDates]);

  const restDaySet = useMemo(() => new Set(config.restDays ?? []), [config.restDays]);
  const selectedTasks = tasksByDate.get(selectedDateStr) ?? [];
  const selectedDateObj = parseLocalDateStr(selectedDateStr);
  const selectedDateTitle = `${AR_WEEKDAYS_SHORT[selectedDateObj.getDay()]}، ${selectedDateObj.getDate()} ${AR_MONTHS[selectedDateObj.getMonth()]}`;
  const isSelectedToday = selectedDateStr === todayStr;
  const isSelectedRest = restDaySet.has(selectedDateStr);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--cu-bg-app)]">
      {/* TOP HALF: Compact 7-Column Month Grid */}
      <div className="shrink-0 bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] px-2 pt-1.5 pb-2">
        {/* Weekday Headers */}
        <div className="grid grid-cols-7 mb-1">
          {weekdayOrder.map((dow) => (
            <div
              key={dow}
              className={`h-6 flex items-center justify-center text-[11px] font-bold ${
                config.weekendDays.includes(dow)
                  ? 'text-[var(--cu-text-muted)]'
                  : 'text-[var(--cu-text-secondary)]'
              }`}
            >
              {AR_WEEKDAYS_SINGLE[dow]}
            </div>
          ))}
        </div>

        {/* Weeks */}
        <div className="space-y-0.5">
          {weeks.map((week) => (
            <div key={week.weekKey} className="grid grid-cols-7">
              {week.days.map((day) => {
                const dayTasks = tasksByDate.get(day.dateStr) ?? [];
                const isSelected = day.dateStr === selectedDateStr;
                const isRest = restDaySet.has(day.dateStr);
                const dots = dayTasks
                  .slice(0, 3)
                  .map((t) => getTaskAccentColor(t, config.colorBy));

                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    onClick={() => onSelectDate(day.dateStr, !day.isCurrentMonth)}
                    className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all select-none ${
                      isSelected
                        ? 'ring-1 ring-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/50'
                        : isRest
                        ? 'bg-emerald-500/8'
                        : 'hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs tabular-nums transition-colors ${
                        day.isToday
                          ? 'bg-[var(--cu-accent)] text-[var(--space-primary-fg,#ffffff)] font-extrabold shadow-xs'
                          : isSelected
                          ? 'text-[var(--cu-accent)] font-extrabold'
                          : day.isCurrentMonth
                          ? 'text-[var(--cu-text-primary)] font-bold'
                          : 'text-[var(--cu-text-muted)]/60 font-medium'
                      }`}
                    >
                      {day.dayOfMonth}
                    </span>

                    {/* Up to 3 crisp colored dots */}
                    <div className="h-[6px] flex items-center justify-center gap-[3px]">
                      {dots.map((color, idx) => (
                        <span
                          key={idx}
                          className="size-[5px] rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Selected Day Header */}
      <div className="shrink-0 px-3 py-2 bg-[var(--cu-bg-surface)]/80 border-b border-[var(--cu-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
            {isSelectedToday ? `اليوم · ${selectedDateTitle}` : selectedDateTitle}
          </h3>
          {isSelectedRest && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0">
              <Palmtree className="w-2.5 h-2.5" />
              راحة
            </span>
          )}
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-[var(--cu-bg-column)] border border-[var(--cu-border)] text-[10px] font-mono font-bold text-[var(--cu-text-secondary)] flex items-center justify-center shrink-0">
            {selectedTasks.length}
          </span>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={() => onQuickCreateForDate(selectedDateStr)}
            aria-label="إضافة مهمة لهذا اليوم"
            className="h-7 px-2.5 rounded-lg bg-[var(--cu-accent-soft)] hover:bg-[var(--cu-accent)]/20 text-[var(--cu-accent)] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>إضافة</span>
          </button>
        )}
      </div>

      {/* BOTTOM HALF: Scrollable Selected-Day Task Cards */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-2">
        {selectedTasks.length === 0 ? (
          <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] flex items-center justify-center text-[var(--cu-text-muted)]">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-[var(--cu-text-secondary)]">
              لا توجد مهام في هذا اليوم
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onQuickCreateForDate(selectedDateStr)}
                className="h-8 px-3.5 rounded-xl bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>إضافة مهمة</span>
              </button>
            )}
          </div>
        ) : (
          selectedTasks.map((task) => {
            const accent = getTaskAccentColor(task, config.colorBy);
            const isDone = normalizeCalStatus(task) === 'DONE';
            const isFocused = focusedTaskId === task.id;
            const spaceMeta = SPACE_META[task.spaceId];
            const priorityMeta = CAL_PRIORITY_MAP[task.priority];
            const isMaint = task.spaceId === 'home' && isHomeMaintenanceTask(task);
            const isRoutine = isHomeRoutineTask(task);
            const timeLabel = getTaskTimeLabel(task, config.timeFormat);
            const sharedBadge = sharedBadgeByTaskId?.get(task.id);
            const isTaskReadOnly = readOnly || Boolean(sharedBadge);

            return (
              <div
                key={`${task.id}_${selectedDateStr}`}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (longPressTriggeredRef.current) {
                    longPressTriggeredRef.current = false;
                    return;
                  }
                  onOpenTask(task);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenTask(task);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isTaskReadOnly) onTaskContextMenu(task, e.clientX, e.clientY);
                }}
                onTouchStart={(e) => {
                  if (isTaskReadOnly) return;
                  const touch = e.touches[0];
                  if (!touch) return;
                  longPressTriggeredRef.current = false;
                  clearLongPress();
                  const x = touch.clientX;
                  const y = touch.clientY;
                  longPressTimerRef.current = window.setTimeout(() => {
                    longPressTriggeredRef.current = true;
                    onTaskContextMenu(task, x, y);
                  }, 450);
                }}
                onTouchMove={clearLongPress}
                onTouchEnd={clearLongPress}
                onTouchCancel={clearLongPress}
                style={{
                  borderColor: `color-mix(in srgb, ${accent} 32%, var(--cu-border))`,
                  borderInlineStartColor: accent,
                  backgroundColor: `color-mix(in srgb, ${accent} 14%, var(--cu-bg-surface))`,
                }}
                className="w-full rounded-xl border border-s-[4px] px-3 py-2.5 flex items-start justify-between gap-2.5 cursor-pointer active:scale-[0.99] transition-transform select-none text-start"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div
                    className={`text-[13px] font-bold text-[var(--cu-text-primary)] leading-snug break-words ${
                      isDone ? 'line-through opacity-65' : ''
                    }`}
                  >
                    {task.title}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--cu-text-secondary)]">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Clock className="w-3 h-3 shrink-0" style={{ color: accent }} />
                      <span>{timeLabel}</span>
                    </span>

                    {(mode === 'global' || config.visibleFields.spaceBadge) && spaceMeta && (
                      <span
                        className="px-1.5 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1"
                        style={{ backgroundColor: spaceMeta.softBg, color: spaceMeta.color }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: spaceMeta.color }}
                        />
                        {spaceMeta.labelAr}
                      </span>
                    )}

                    {config.visibleFields.priority && priorityMeta && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold"
                        style={{ color: priorityMeta.color }}
                      >
                        <Flag className="w-3 h-3" />
                      </span>
                    )}

                    {isMaint && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold inline-flex items-center gap-0.5">
                        <Wrench className="w-2.5 h-2.5" />
                        صيانة
                      </span>
                    )}

                    {isRoutine && (
                      <span className="px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-300 text-[10px] font-bold inline-flex items-center gap-0.5">
                        <Repeat className="w-2.5 h-2.5" />
                        روتين
                      </span>
                    )}

                    {sharedBadge && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-0.5">
                        <Users className="w-2.5 h-2.5" />
                        {sharedBadge}
                      </span>
                    )}
                  </div>
                </div>

                {!isTaskReadOnly && onToggleFocus && (task.calendarItemType === 'focus_time' || isFocused) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFocus(task);
                    }}
                    title={isFocused ? 'إيقاف جلسة التركيز' : 'بدء جلسة التركيز'}
                    className={`h-7 px-2 rounded-lg flex items-center gap-1 text-[10px] font-mono font-extrabold shrink-0 cursor-pointer transition-colors ${
                      isFocused
                        ? 'bg-emerald-500 text-white'
                        : 'bg-sky-500/18 text-sky-500 hover:bg-sky-500 hover:text-white'
                    }`}
                  >
                    {isFocused ? (
                      <>
                        <Pause className="w-3 h-3" />
                        <span>{formatFocusTimer(elapsedSeconds)}</span>
                      </>
                    ) : (
                      <Play className="w-3 h-3 fill-current" />
                    )}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
