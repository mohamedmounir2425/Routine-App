import React, { useEffect, useMemo, useRef } from 'react';
import {
  CalendarClock,
  ChevronLeft,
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
  addDaysStr,
  expandRecurringTasksForRange,
  formatTimeMinutes,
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

const SCHEDULE_WINDOW_DAYS = 30;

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

interface CalendarScheduleViewProps {
  anchorDateStr: string;
  todayStr: string;
  tasks: LifeTask[];
  config: CalendarViewConfig;
  mode: 'space' | 'global';
  readOnly?: boolean;
  sharedBadgeByTaskId?: Map<string, string>;
  focusedTaskId?: string | null;
  elapsedSeconds?: number;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
  onQuickCreateForDate: (dateStr: string) => void;
  onAdvanceWindow: (nextAnchorDateStr: string) => void;
  onToggleFocus?: (task: LifeTask) => void;
}

export const CalendarScheduleView: React.FC<CalendarScheduleViewProps> = ({
  anchorDateStr,
  todayStr,
  tasks,
  config,
  mode,
  readOnly = false,
  sharedBadgeByTaskId,
  focusedTaskId = null,
  elapsedSeconds = 0,
  onOpenTask,
  onTaskContextMenu,
  onQuickCreateForDate,
  onAdvanceWindow,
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

  const windowDates = useMemo(
    () => Array.from({ length: SCHEDULE_WINDOW_DAYS }, (_, i) => addDaysStr(anchorDateStr, i)),
    [anchorDateStr]
  );

  const tomorrowStr = useMemo(() => addDaysStr(todayStr, 1), [todayStr]);
  const restDaySet = useMemo(() => new Set(config.restDays ?? []), [config.restDays]);

  const expandedTasks = useMemo(
    () =>
      expandRecurringTasksForRange(
        tasks,
        windowDates,
        todayStr,
        config.weekendDays,
        'month'
      ),
    [tasks, windowDates, todayStr, config.weekendDays]
  );

  const daySections = useMemo(() => {
    const start = windowDates[0];
    const end = windowDates[windowDates.length - 1];
    const grouped = new Map<string, LifeTask[]>();

    for (const task of expandedTasks) {
      const range = getTaskDateRange(task);
      if (!range) continue;
      if (range.endDate < start || range.startDate > end) continue;
      const s = range.startDate < start ? start : range.startDate;
      const e = range.endDate > end ? end : range.endDate;
      for (const d of windowDates) {
        if (d >= s && d <= e) {
          const list = grouped.get(d);
          if (list) list.push(task);
          else grouped.set(d, [task]);
        }
      }
    }

    const sections: Array<{ dateStr: string; tasks: LifeTask[] }> = [];
    for (const d of windowDates) {
      const dayTasks = grouped.get(d);
      if (dayTasks && dayTasks.length > 0) {
        dayTasks.sort((a, b) => {
          const aDone = normalizeCalStatus(a) === 'DONE' ? 1 : 0;
          const bDone = normalizeCalStatus(b) === 'DONE' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          const aMin = getTaskSortMinutes(a);
          const bMin = getTaskSortMinutes(b);
          if (aMin !== bMin) return aMin - bMin;
          return a.title.localeCompare(b.title);
        });
        sections.push({ dateStr: d, tasks: dayTasks });
      } else if (d === todayStr) {
        // Always keep Today visible as an anchor section even when empty
        sections.push({ dateStr: d, tasks: [] });
      }
    }
    return sections;
  }, [windowDates, expandedTasks, todayStr]);

  const totalTasksInWindow = useMemo(
    () => daySections.reduce((sum, s) => sum + s.tasks.length, 0),
    [daySections]
  );

  const formatSectionHeading = (dateStr: string) => {
    const dt = parseLocalDateStr(dateStr);
    const full = `${AR_WEEKDAYS_SHORT[dt.getDay()]}، ${dt.getDate()} ${AR_MONTHS[dt.getMonth()]}`;
    if (dateStr === todayStr) return { primary: 'اليوم', secondary: full };
    if (dateStr === tomorrowStr) return { primary: 'غداً', secondary: full };
    return { primary: full, secondary: String(dt.getFullYear()) };
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-[var(--cu-bg-app)]">
      {daySections.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] flex items-center justify-center text-[var(--cu-text-muted)]">
            <CalendarClock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-[var(--cu-text-primary)]">
              لا توجد مهام مجدولة في الـ 30 يوماً القادمة
            </h3>
            <p className="text-xs text-[var(--cu-text-muted)]">
              أضف مهمة جديدة أو انتقل لاستعراض الـ 30 يوماً التالية.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {!readOnly && (
              <button
                type="button"
                onClick={() => onQuickCreateForDate(anchorDateStr)}
                className="h-9 px-4 rounded-xl bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>إضافة مهمة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onAdvanceWindow(addDaysStr(anchorDateStr, SCHEDULE_WINDOW_DAYS))}
              className="h-9 px-3.5 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold text-[var(--cu-text-primary)] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>عرض 30 يوم تالية</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="pb-6">
          {daySections.map((section) => {
            const heading = formatSectionHeading(section.dateStr);
            const isToday = section.dateStr === todayStr;
            const isRest = restDaySet.has(section.dateStr);

            return (
              <section key={section.dateStr} className="relative">
                {/* Sticky Date Section Header */}
                <div
                  className={`sticky top-0 z-10 px-3 sm:px-4 py-2 border-b border-[var(--cu-border)] backdrop-blur-sm flex items-center justify-between gap-2 ${
                    isToday
                      ? 'bg-[var(--cu-accent-soft)]/85'
                      : 'bg-[var(--cu-bg-surface)]/95'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-xs sm:text-[13px] font-extrabold truncate ${
                        isToday
                          ? 'text-[var(--cu-accent)]'
                          : 'text-[var(--cu-text-primary)]'
                      }`}
                    >
                      {heading.primary}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] truncate">
                      {heading.secondary}
                    </span>
                    {isRest && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0">
                        <Palmtree className="w-2.5 h-2.5" />
                        راحة
                      </span>
                    )}
                    {section.tasks.length > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[var(--cu-bg-column)] border border-[var(--cu-border)] text-[10px] font-mono font-bold text-[var(--cu-text-secondary)] flex items-center justify-center shrink-0">
                        {section.tasks.length}
                      </span>
                    )}
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => onQuickCreateForDate(section.dateStr)}
                      aria-label={`إضافة مهمة في ${heading.primary}`}
                      className="h-6 w-6 rounded-lg hover:bg-[var(--cu-accent-soft)] text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                  )}
                </div>

                {/* Day Tasks */}
                <div className="px-3 sm:px-4 py-2 space-y-2">
                  {section.tasks.length === 0 ? (
                    readOnly ? (
                      <div className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/50 text-[11px] font-bold text-[var(--cu-text-muted)] flex items-center justify-center">
                        لا توجد مهام اليوم
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onQuickCreateForDate(section.dateStr)}
                        className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/50 hover:border-[var(--cu-accent-border)] text-[11px] font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>لا توجد مهام اليوم — اضغط لإضافة مهمة</span>
                      </button>
                    )
                  ) : (
                    section.tasks.map((task) => {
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
                          key={`${task.id}_${section.dateStr}`}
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
                          className="w-full rounded-xl border border-s-[4px] px-3 py-2.5 flex items-start justify-between gap-2.5 cursor-pointer hover:shadow-xs active:scale-[0.99] transition-all select-none text-start"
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
                                  style={{
                                    backgroundColor: spaceMeta.softBg,
                                    color: spaceMeta.color,
                                  }}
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
                                  <span className="hidden sm:inline">{priorityMeta.labelAr}</span>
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

                          {!isTaskReadOnly &&
                            onToggleFocus &&
                            (task.calendarItemType === 'focus_time' || isFocused) && (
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
              </section>
            );
          })}

          {/* Empty overall window prompt (when only Today placeholder showed) */}
          {totalTasksInWindow === 0 && (
            <div className="px-4 py-6 text-center space-y-2">
              <p className="text-xs font-bold text-[var(--cu-text-muted)]">
                لا توجد مهام أخرى في الـ 30 يوماً القادمة.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onQuickCreateForDate(anchorDateStr)}
                  className="h-8 px-3.5 rounded-xl bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>إضافة مهمة</span>
                </button>
              )}
            </div>
          )}

          {/* Footer button to load next 30 days */}
          <div className="px-3 sm:px-4 pt-3 flex justify-center">
            <button
              type="button"
              onClick={() => onAdvanceWindow(addDaysStr(anchorDateStr, SCHEDULE_WINDOW_DAYS))}
              className="h-8 px-4 rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>عرض 30 يوم تالية</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
