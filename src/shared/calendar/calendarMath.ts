import type { LifeTask } from '../../types/tasks';
import type {
  CalendarDayCell,
  CalendarGridWeek,
  CalendarSpanSegment,
  CalendarTimeFormat,
  CalendarViewConfig,
  CalendarViewMode,
  CalendarWeekStart,
  TimedEventLayout,
} from './calendarTypes';

const MINUTES_PER_DAY = 1440;
const MIN_TIMED_BLOCK_MINUTES = 20;
const MIN_TIMED_RESIZE_MINUTES = 15;
const MS_PER_DAY = 86_400_000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toLocalDateStr(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseLocalDateStr(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0);
}

export function addDaysStr(dateStr: string, deltaDays: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const shifted = new Date(year, (month || 1) - 1, (day || 1) + deltaDays, 0, 0, 0, 0);
  return toLocalDateStr(shifted);
}

/**
 * Signed whole-day difference: endDateStr - startDateStr.
 * Uses UTC midnight so DST transitions cannot produce fractional day errors.
 */
export function diffDaysStr(startDateStr: string, endDateStr: string): number {
  const [y1, m1, d1] = startDateStr.split('-').map(Number);
  const [y2, m2, d2] = endDateStr.split('-').map(Number);
  return Math.round(
    (Date.UTC(y2, (m2 || 1) - 1, d2 || 1) - Date.UTC(y1, (m1 || 1) - 1, d1 || 1)) / MS_PER_DAY
  );
}

export function getDayOfWeek(dateStr: string): number {
  return parseLocalDateStr(dateStr).getDay();
}

export function getIsoWeekNumber(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  const isoDay = utc.getUTCDay() || 7; // Monday = 1 .. Sunday = 7
  utc.setUTCDate(utc.getUTCDate() + 4 - isoDay);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
}

export function isWeekendDate(dateStr: string, weekendDays: number[]): boolean {
  return weekendDays.includes(getDayOfWeek(dateStr));
}

/**
 * Returns false ONLY when task.isAllDay === false AND (task.startAt or task.scheduledTime) is present.
 * Date-only tasks always default to all-day so they never shift across timezones.
 */
export function isTaskAllDay(task: LifeTask): boolean {
  if (task.isAllDay === false && Boolean(task.startAt || task.scheduledTime)) {
    return false;
  }
  return true;
}

function parseValidDate(iso?: string): Date | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function getTaskDateRange(
  task: LifeTask
): { startDate: string; endDate: string } | null {
  if (!isTaskAllDay(task) && task.startAt) {
    const start = parseValidDate(task.startAt);
    if (start) {
      const startDate = toLocalDateStr(start);
      const end = parseValidDate(task.endAt);
      if (end && end.getTime() > start.getTime()) {
        // An event ending exactly at 00:00:00 local midnight belongs to the preceding day.
        const adjustedEnd =
          end.getHours() === 0 &&
          end.getMinutes() === 0 &&
          end.getSeconds() === 0 &&
          end.getMilliseconds() === 0
            ? new Date(end.getTime() - 1)
            : end;
        const endDate = toLocalDateStr(adjustedEnd);
        return { startDate, endDate: endDate < startDate ? startDate : endDate };
      }
      return { startDate, endDate: startDate };
    }
  }

  const rawStart = task.startDate || task.dueDate;
  const rawEnd = task.dueDate || task.startDate;
  if (!rawStart || !rawEnd) return null;
  return rawStart <= rawEnd
    ? { startDate: rawStart, endDate: rawEnd }
    : { startDate: rawEnd, endDate: rawStart };
}

export function isTaskInPast(task: LifeTask, todayStr?: string): boolean {
  const today = todayStr ?? toLocalDateStr(new Date());
  const range = getTaskDateRange(task);
  if (!range) return false;
  return range.endDate < today;
}

export function getWeekStartDateStr(
  dateStr: string,
  weekStartsOn: CalendarWeekStart
): string {
  const offset = (getDayOfWeek(dateStr) - weekStartsOn + 7) % 7;
  return addDaysStr(dateStr, -offset);
}

/**
 * Generates `weekCount` consecutive non-overlapping weeks for continuous/infinite month scrolling.
 */
export function getContinuousMonthWeeks(
  startWeekDateStr: string,
  weekCount: number,
  weekStartsOn: CalendarWeekStart,
  showWeekends: boolean,
  weekendDays: number[],
  todayStr?: string
): CalendarGridWeek[] {
  const today = todayStr ?? toLocalDateStr(new Date());
  const alignedStart = getWeekStartDateStr(startWeekDateStr, weekStartsOn);
  const safeCount = Math.max(1, Math.round(weekCount));
  const weeks: CalendarGridWeek[] = [];

  for (let w = 0; w < safeCount; w += 1) {
    const weekStart = addDaysStr(alignedStart, w * 7);
    const fullWeek: CalendarDayCell[] = [];
    for (let i = 0; i < 7; i += 1) {
      const dateStr = addDaysStr(weekStart, i);
      const cellDate = parseLocalDateStr(dateStr);
      fullWeek.push({
        dateStr,
        dayOfMonth: cellDate.getDate(),
        dayOfWeek: cellDate.getDay(),
        isCurrentMonth: true,
        isToday: dateStr === today,
        isWeekend: weekendDays.includes(cellDate.getDay()),
      });
    }

    const visibleDays = showWeekends
      ? fullWeek
      : fullWeek.filter((day) => !day.isWeekend);

    if (visibleDays.length === 0) continue;

    const isoRefDay = fullWeek[3] ?? fullWeek[0];
    weeks.push({
      weekKey: visibleDays[0].dateStr,
      isoWeekNumber: getIsoWeekNumber(isoRefDay.dateStr),
      days: visibleDays,
    });
  }

  return weeks;
}

export function getMonthGridWeeks(
  anchorDateStr: string,
  weekStartsOn: CalendarWeekStart,
  showWeekends: boolean,
  weekendDays: number[],
  todayStr?: string
): CalendarGridWeek[] {
  const today = todayStr ?? toLocalDateStr(new Date());
  const anchor = parseLocalDateStr(anchorDateStr);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();

  const firstOfMonth = toLocalDateStr(new Date(year, month, 1));
  const lastOfMonth = toLocalDateStr(new Date(year, month + 1, 0));

  const startOffset = (getDayOfWeek(firstOfMonth) - weekStartsOn + 7) % 7;
  const gridStart = addDaysStr(firstOfMonth, -startOffset);

  const endOffset = (weekStartsOn + 6 - getDayOfWeek(lastOfMonth) + 7) % 7;
  const gridEnd = addDaysStr(lastOfMonth, endOffset);

  const totalDays = diffDaysStr(gridStart, gridEnd) + 1;
  const weeks: CalendarGridWeek[] = [];

  for (let offset = 0; offset < totalDays; offset += 7) {
    const fullWeek: CalendarDayCell[] = [];
    for (let i = 0; i < 7; i += 1) {
      const dateStr = addDaysStr(gridStart, offset + i);
      const cellDate = parseLocalDateStr(dateStr);
      fullWeek.push({
        dateStr,
        dayOfMonth: cellDate.getDate(),
        dayOfWeek: cellDate.getDay(),
        isCurrentMonth: cellDate.getMonth() === month && cellDate.getFullYear() === year,
        isToday: dateStr === today,
        isWeekend: weekendDays.includes(cellDate.getDay()),
      });
    }

    const visibleDays = showWeekends
      ? fullWeek
      : fullWeek.filter((day) => !day.isWeekend);

    if (visibleDays.length === 0) continue;

    // Use the middle day of the full 7-day week for ISO week labeling so Sat/Sun-start rows reflect the majority of their days.
    const isoRefDay = fullWeek[3] ?? fullWeek[0];
    weeks.push({
      weekKey: visibleDays[0].dateStr,
      isoWeekNumber: getIsoWeekNumber(isoRefDay.dateStr),
      days: visibleDays,
    });
  }

  return weeks;
}

export function getRangeDates(
  anchorDateStr: string,
  mode: 'week' | '4days' | 'day',
  weekStartsOn: CalendarWeekStart,
  showWeekends: boolean,
  weekendDays: number[]
): string[] {
  if (mode === 'day') {
    return [anchorDateStr];
  }

  if (mode === 'week') {
    const offset = (getDayOfWeek(anchorDateStr) - weekStartsOn + 7) % 7;
    const weekStart = addDaysStr(anchorDateStr, -offset);
    const fullWeek = Array.from({ length: 7 }, (_, i) => addDaysStr(weekStart, i));
    if (showWeekends) return fullWeek;
    const filtered = fullWeek.filter((d) => !isWeekendDate(d, weekendDays));
    return filtered.length > 0 ? filtered : fullWeek;
  }

  // '4days'
  if (showWeekends) {
    return Array.from({ length: 4 }, (_, i) => addDaysStr(anchorDateStr, i));
  }
  const result: string[] = [];
  let cursor = anchorDateStr;
  for (let i = 0; i < 14 && result.length < 4; i += 1) {
    if (!isWeekendDate(cursor, weekendDays)) {
      result.push(cursor);
    }
    cursor = addDaysStr(cursor, 1);
  }
  return result.length > 0
    ? result
    : Array.from({ length: 4 }, (_, i) => addDaysStr(anchorDateStr, i));
}

export function navigateAnchorDate(
  anchorDateStr: string,
  mode: CalendarViewMode,
  direction: -1 | 1
): string {
  if (mode === 'month') {
    const [year, month, day] = anchorDateStr.split('-').map(Number);
    const targetMonthIndex = (month || 1) - 1 + direction;
    const targetFirst = new Date(year, targetMonthIndex, 1);
    const daysInTargetMonth = new Date(
      targetFirst.getFullYear(),
      targetFirst.getMonth() + 1,
      0
    ).getDate();
    const clampedDay = Math.min(day || 1, daysInTargetMonth);
    return toLocalDateStr(
      new Date(targetFirst.getFullYear(), targetFirst.getMonth(), clampedDay)
    );
  }
  if (mode === 'week') return addDaysStr(anchorDateStr, direction * 7);
  if (mode === '4days') return addDaysStr(anchorDateStr, direction * 4);
  if (mode === 'schedule') return addDaysStr(anchorDateStr, direction * 14);
  return addDaysStr(anchorDateStr, direction);
}

export function buildWeekSpanLanes(
  weekDays: string[],
  tasks: LifeTask[],
  todayStr?: string
): CalendarSpanSegment[] {
  if (weekDays.length === 0 || tasks.length === 0) return [];

  const today = todayStr ?? toLocalDateStr(new Date());
  const weekStart = weekDays[0];
  const weekEnd = weekDays[weekDays.length - 1];

  interface Candidate {
    task: LifeTask;
    fullStart: string;
    fullEnd: string;
    fullSpanDays: number;
    startCol: number;
    endCol: number;
    spanCols: number;
    clippedStartDate: string;
    clippedEndDate: string;
    continuesBefore: boolean;
    continuesAfter: boolean;
  }

  const candidates: Candidate[] = [];

  for (const task of tasks) {
    const range = getTaskDateRange(task);
    if (!range) continue;
    if (range.endDate < weekStart || range.startDate > weekEnd) continue;

    let startCol = -1;
    let endCol = -1;
    for (let i = 0; i < weekDays.length; i += 1) {
      const day = weekDays[i];
      if (day >= range.startDate && day <= range.endDate) {
        if (startCol === -1) startCol = i;
        endCol = i;
      }
    }

    if (startCol === -1 || endCol === -1) continue;

    const clippedStartDate = weekDays[startCol];
    const clippedEndDate = weekDays[endCol];

    candidates.push({
      task,
      fullStart: range.startDate,
      fullEnd: range.endDate,
      fullSpanDays: diffDaysStr(range.startDate, range.endDate) + 1,
      startCol,
      endCol,
      spanCols: endCol - startCol + 1,
      clippedStartDate,
      clippedEndDate,
      continuesBefore: range.startDate < clippedStartDate,
      continuesAfter: range.endDate > clippedEndDate,
    });
  }

  candidates.sort((a, b) => {
    if (b.fullSpanDays !== a.fullSpanDays) return b.fullSpanDays - a.fullSpanDays;
    if (b.spanCols !== a.spanCols) return b.spanCols - a.spanCols;
    if (a.fullStart !== b.fullStart) return a.fullStart.localeCompare(b.fullStart);
    const createdCmp = (a.task.createdAt || '').localeCompare(b.task.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return a.task.id.localeCompare(b.task.id);
  });

  const laneEndCols: number[] = [];
  const segments: CalendarSpanSegment[] = [];

  for (const item of candidates) {
    let lane = laneEndCols.findIndex((lastCol) => lastCol < item.startCol);
    if (lane === -1) {
      lane = laneEndCols.length;
      laneEndCols.push(item.endCol);
    } else {
      laneEndCols[lane] = item.endCol;
    }

    segments.push({
      task: item.task,
      startDate: item.clippedStartDate,
      endDate: item.clippedEndDate,
      startCol: item.startCol,
      spanCols: item.spanCols,
      lane,
      continuesBefore: item.continuesBefore,
      continuesAfter: item.continuesAfter,
      isPast: item.fullEnd < today,
    });
  }

  return segments;
}

function parseScheduledTimeMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatHHmm(minutes: number): string {
  const clamped = Math.max(0, Math.min(MINUTES_PER_DAY - 1, Math.round(minutes)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function layoutTimedEventsForDay(
  dayStr: string,
  tasks: LifeTask[],
  todayStr?: string
): TimedEventLayout[] {
  const today = todayStr ?? toLocalDateStr(new Date());
  const dayStartMs = parseLocalDateStr(dayStr).getTime();
  const nextDayStartMs = parseLocalDateStr(addDaysStr(dayStr, 1)).getTime();

  interface TimedCandidate {
    task: LifeTask;
    startMinutes: number;
    endMinutes: number;
    isPast: boolean;
  }

  const candidates: TimedCandidate[] = [];

  for (const task of tasks) {
    if (isTaskAllDay(task)) continue;

    let rawStart: number | null = null;
    let rawEnd: number | null = null;
    let eventEndDate = dayStr;

    if (task.startAt) {
      const startDateObj = parseValidDate(task.startAt);
      if (startDateObj) {
        const startMs = startDateObj.getTime();
        const fallbackDurationMs =
          (task.estimatedMinutes && task.estimatedMinutes > 0 ? task.estimatedMinutes : 30) *
          60_000;
        const parsedEnd = parseValidDate(task.endAt);
        const endMs =
          parsedEnd && parsedEnd.getTime() > startMs
            ? parsedEnd.getTime()
            : startMs + fallbackDurationMs;

        if (startMs >= nextDayStartMs || endMs <= dayStartMs) continue;

        rawStart =
          startMs <= dayStartMs
            ? 0
            : startDateObj.getHours() * 60 + startDateObj.getMinutes();

        if (endMs >= nextDayStartMs) {
          rawEnd = MINUTES_PER_DAY;
        } else {
          const endDateObj = new Date(endMs);
          rawEnd = endDateObj.getHours() * 60 + endDateObj.getMinutes();
        }

        const range = getTaskDateRange(task);
        if (range) eventEndDate = range.endDate;
      }
    } else {
      const range = getTaskDateRange(task);
      const scheduled = parseScheduledTimeMinutes(task.scheduledTime);
      if (range && scheduled !== null && range.startDate <= dayStr && range.endDate >= dayStr) {
        rawStart = scheduled;
        const duration =
          task.estimatedMinutes && task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;
        rawEnd = scheduled + duration;
        eventEndDate = range.endDate;
      }
    }

    if (rawStart === null || rawEnd === null) continue;

    const startMinutes = Math.max(
      0,
      Math.min(MINUTES_PER_DAY - MIN_TIMED_BLOCK_MINUTES, Math.round(rawStart))
    );
    const endMinutes = Math.max(
      startMinutes + MIN_TIMED_BLOCK_MINUTES,
      Math.min(MINUTES_PER_DAY, Math.round(rawEnd))
    );

    candidates.push({
      task,
      startMinutes,
      endMinutes,
      isPast: eventEndDate < today,
    });
  }

  candidates.sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
    const durA = a.endMinutes - a.startMinutes;
    const durB = b.endMinutes - b.startMinutes;
    if (durB !== durA) return durB - durA;
    const createdCmp = (a.task.createdAt || '').localeCompare(b.task.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return a.task.id.localeCompare(b.task.id);
  });

  // Partition into connected overlap clusters.
  const clusters: TimedCandidate[][] = [];
  let currentCluster: TimedCandidate[] = [];
  let clusterMaxEnd = -1;

  for (const item of candidates) {
    if (currentCluster.length === 0 || item.startMinutes < clusterMaxEnd) {
      currentCluster.push(item);
      if (item.endMinutes > clusterMaxEnd) clusterMaxEnd = item.endMinutes;
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.endMinutes;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const layouts: TimedEventLayout[] = [];

  for (const cluster of clusters) {
    const colEndTimes: number[] = [];
    const assigned: Array<{ item: TimedCandidate; colIndex: number }> = [];

    for (const item of cluster) {
      let colIndex = colEndTimes.findIndex((colEnd) => colEnd <= item.startMinutes);
      if (colIndex === -1) {
        colIndex = colEndTimes.length;
        colEndTimes.push(item.endMinutes);
      } else {
        colEndTimes[colIndex] = item.endMinutes;
      }
      assigned.push({ item, colIndex });
    }

    const totalCols = Math.max(1, colEndTimes.length);
    for (const { item, colIndex } of assigned) {
      layouts.push({
        task: item.task,
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes,
        colIndex,
        totalCols,
        topPct: (item.startMinutes / MINUTES_PER_DAY) * 100,
        heightPct: ((item.endMinutes - item.startMinutes) / MINUTES_PER_DAY) * 100,
        isPast: item.isPast,
      });
    }
  }

  return layouts;
}

export function buildAllDayDatePatch(
  startDate: string,
  endDate?: string
): Partial<LifeTask> {
  const safeEnd = endDate && endDate >= startDate ? endDate : startDate;
  return {
    isAllDay: true,
    startDate,
    dueDate: safeEnd,
    startAt: undefined,
    endAt: undefined,
    scheduledTime: undefined,
  };
}

export function buildTimedSlotPatch(
  dateStr: string,
  startMinutes: number,
  endMinutes: number
): Partial<LifeTask> {
  const clampedStart = Math.max(
    0,
    Math.min(MINUTES_PER_DAY - MIN_TIMED_RESIZE_MINUTES, Math.round(startMinutes))
  );
  const clampedEnd = Math.max(
    clampedStart + MIN_TIMED_RESIZE_MINUTES,
    Math.min(MINUTES_PER_DAY, Math.round(endMinutes))
  );

  const [year, month, day] = dateStr.split('-').map(Number);
  const startLocal = new Date(
    year,
    (month || 1) - 1,
    day || 1,
    Math.floor(clampedStart / 60),
    clampedStart % 60,
    0,
    0
  );
  const endLocal =
    clampedEnd >= MINUTES_PER_DAY
      ? new Date(year, (month || 1) - 1, (day || 1) + 1, 0, 0, 0, 0)
      : new Date(
          year,
          (month || 1) - 1,
          day || 1,
          Math.floor(clampedEnd / 60),
          clampedEnd % 60,
          0,
          0
        );

  return {
    isAllDay: false,
    startAt: startLocal.toISOString(),
    endAt: endLocal.toISOString(),
    startDate: dateStr,
    dueDate: dateStr,
    scheduledTime: formatHHmm(clampedStart),
    estimatedMinutes: clampedEnd - clampedStart,
  };
}

function shiftIsoByLocalDays(iso: string, deltaDays: number): string {
  const date = new Date(iso);
  const shifted = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + deltaDays,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  );
  return shifted.toISOString();
}

export function shiftTaskByDays(
  task: LifeTask,
  deltaDays: number
): Partial<LifeTask> {
  if (!isTaskAllDay(task) && task.startAt) {
    const parsedStart = parseValidDate(task.startAt);
    if (parsedStart) {
      const nextStartAt = shiftIsoByLocalDays(task.startAt, deltaDays);
      const nextStartDateObj = new Date(nextStartAt);
      const nextStartDate = toLocalDateStr(nextStartDateObj);
      const patch: Partial<LifeTask> = {
        isAllDay: false,
        startAt: nextStartAt,
        startDate: nextStartDate,
        scheduledTime: formatHHmm(
          nextStartDateObj.getHours() * 60 + nextStartDateObj.getMinutes()
        ),
      };

      if (task.endAt && parseValidDate(task.endAt)) {
        const nextEndAt = shiftIsoByLocalDays(task.endAt, deltaDays);
        const endDateObj = new Date(nextEndAt);
        const adjustedEnd =
          endDateObj.getHours() === 0 &&
          endDateObj.getMinutes() === 0 &&
          endDateObj.getSeconds() === 0 &&
          endDateObj.getMilliseconds() === 0 &&
          endDateObj.getTime() > nextStartDateObj.getTime()
            ? new Date(endDateObj.getTime() - 1)
            : endDateObj;
        patch.endAt = nextEndAt;
        const endDateStr = toLocalDateStr(adjustedEnd);
        patch.dueDate = endDateStr < nextStartDate ? nextStartDate : endDateStr;
      } else {
        patch.dueDate = task.dueDate
          ? addDaysStr(task.dueDate, deltaDays)
          : nextStartDate;
      }

      return patch;
    }
  }

  const range = getTaskDateRange(task);
  if (!range) return {};

  const nextStart = addDaysStr(range.startDate, deltaDays);
  const nextEnd = addDaysStr(range.endDate, deltaDays);

  if (!isTaskAllDay(task)) {
    return {
      isAllDay: false,
      startDate: nextStart,
      dueDate: nextEnd,
      scheduledTime: task.scheduledTime,
    };
  }

  return {
    isAllDay: task.isAllDay ?? true,
    startDate: nextStart,
    dueDate: nextEnd,
  };
}

export function resizeAllDayTaskEnd(
  task: LifeTask,
  newEndDate: string
): Partial<LifeTask> {
  const startDate = task.startDate ?? task.dueDate ?? newEndDate;
  const safeEnd = newEndDate < startDate ? startDate : newEndDate;
  return {
    startDate,
    dueDate: safeEnd,
  };
}

export function resizeTimedTaskEnd(
  task: LifeTask,
  endMinutes: number
): Partial<LifeTask> {
  let dateStr = task.startDate ?? task.dueDate ?? toLocalDateStr(new Date());
  let startMinutes = parseScheduledTimeMinutes(task.scheduledTime) ?? 9 * 60;

  if (task.startAt) {
    const parsedStart = parseValidDate(task.startAt);
    if (parsedStart) {
      dateStr = toLocalDateStr(parsedStart);
      startMinutes = parsedStart.getHours() * 60 + parsedStart.getMinutes();
    }
  }

  const clampedEnd = Math.max(
    startMinutes + MIN_TIMED_RESIZE_MINUTES,
    Math.min(MINUTES_PER_DAY, Math.round(endMinutes))
  );
  return buildTimedSlotPatch(dateStr, startMinutes, clampedEnd);
}

export function formatTimeMinutes(
  minutes: number,
  format: CalendarTimeFormat
): string {
  const normalized = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;

  if (format === '24h') {
    return `${pad2(hours)}:${pad2(mins)}`;
  }

  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${pad2(mins)} ${period}`;
}

export function getLocalGmtLabel(date: Date = new Date()): string {
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return 'GMT+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `GMT${sign}${hours}` : `GMT${sign}${hours}:${pad2(mins)}`;
}

export function createDefaultCalendarViewConfig(
  scopeKey: string,
  mode: 'space' | 'global'
): CalendarViewConfig {
  return {
    id: `cal_cfg_${scopeKey}`,
    scopeKey,
    viewMode: 'month',
    weekStartsOn: 6,
    weekendDays: [5, 6],
    showWeekends: true,
    timeFormat: '12h',
    colorBy: mode === 'global' ? 'space' : 'status',
    monthRowHeight: 'compact',
    showWeekNumbers: false,
    stackFields: false,
    showSubtasks: false,
    showClosed: true,
    visibleFields: {
      priority: true,
      timeEstimate: true,
      tags: true,
      spaceBadge: mode === 'global',
      subtasks: false,
    },
    filters: {
      spaces: [],
      statuses: [],
      priorities: [],
      itemTypes: [],
      tags: [],
      assigneeMode: 'all',
      showArchived: false,
      searchQuery: '',
    },
    savedFilters: [],
    autosave: true,
    isPinned: false,
    isDefault: false,
    openTasksIn: 'drawer',
    contextLayers:
      mode === 'global'
        ? { prayers: true, workouts: true, milestones: true }
        : { prayers: false, workouts: false, milestones: false },
    restDays: [],
    updatedAt: new Date().toISOString(),
  };
}

function canonicalSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalSerialize).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalSerialize(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function areCalendarConfigsEqual(
  a: CalendarViewConfig,
  b: CalendarViewConfig
): boolean {
  const { updatedAt: _aUpdated, ...restA } = a;
  const { updatedAt: _bUpdated, ...restB } = b;
  void _aUpdated;
  void _bUpdated;
  return canonicalSerialize(restA) === canonicalSerialize(restB);
}

/**
 * Projects recurring tasks (e.g., Home routines or periodic maintenance) into visible
 * calendar dates without mutating the source task records or cluttering Month view.
 */
export function expandRecurringTasksForRange(
  tasks: LifeTask[],
  visibleDates: string[],
  todayStr: string,
  weekendDays: number[],
  viewKind: 'month' | 'timegrid'
): LifeTask[] {
  if (visibleDates.length === 0 || tasks.length === 0) return tasks;

  const visibleSet = new Set(visibleDates);
  const result: LifeTask[] = [];

  for (const task of tasks) {
    if (!task.isRecurring) {
      result.push(task);
      continue;
    }

    const baseRange = getTaskDateRange(task);

    if (viewKind === 'month') {
      if (baseRange) {
        result.push(task);
      } else if (visibleSet.has(todayStr)) {
        result.push({
          ...task,
          startDate: todayStr,
          dueDate: todayStr,
          isAllDay: true,
        });
      }
      continue;
    }

    // timegrid mode (1..7 days)
    const rule = task.recurrenceRule ?? 'daily';
    const createdDateCandidate =
      typeof task.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(task.createdAt)
        ? task.createdAt.slice(0, 10)
        : undefined;
    const weeklyAnchor = baseRange?.startDate ?? createdDateCandidate ?? todayStr;
    const weeklyDow = getDayOfWeek(weeklyAnchor);
    const parsedTime = parseScheduledTimeMinutes(task.scheduledTime);

    const matchedDays = visibleDates.filter((dayStr) => {
      if (baseRange && dayStr < baseRange.startDate) return false;
      if (rule === 'weekdays') return !weekendDays.includes(getDayOfWeek(dayStr));
      if (rule === 'weekly') return getDayOfWeek(dayStr) === weeklyDow;
      return true;
    });

    if (matchedDays.length === 0) {
      continue;
    }

    for (const dayStr of matchedDays) {
      if (parsedTime !== null && task.isAllDay !== true) {
        const dur =
          task.estimatedMinutes && task.estimatedMinutes > 0
            ? task.estimatedMinutes
            : 30;
        const patch = buildTimedSlotPatch(
          dayStr,
          parsedTime,
          Math.min(MINUTES_PER_DAY, parsedTime + dur)
        );
        result.push({ ...task, ...patch });
      } else if (task.isAllDay === false && task.startAt && task.endAt) {
        const delta = diffDaysStr(baseRange?.startDate ?? todayStr, dayStr);
        result.push({ ...task, ...shiftTaskByDays(task, delta) });
      } else {
        result.push({
          ...task,
          startDate: dayStr,
          dueDate: dayStr,
          isAllDay: true,
        });
      }
    }
  }

  return result;
}
