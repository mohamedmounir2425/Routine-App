import type { LifeTask } from '../../types/tasks';
import {
  addDaysStr,
  diffDaysStr,
  parseLocalDateStr,
} from '../calendar/calendarMath';
import type {
  GanttAutoReschedulePatch,
  GanttBarRect,
  GanttDayColumn,
  GanttDirection,
  GanttGroupBy,
  GanttHeaderCell,
  GanttOffscreenSide,
  GanttRollupBar,
  GanttRoutedPath,
  GanttTimelineWindow,
  GanttViewConfig,
  GanttWeekStart,
  GanttZoomScale,
} from './ganttTypes';

export const GANTT_ZOOM_ORDER: readonly GanttZoomScale[] = [
  'quarter',
  'month',
  'week',
  'day',
];

export const GANTT_ZOOM_SPECS: Record<
  GanttZoomScale,
  { dayWidth: number; minDays: number; padBefore: number; padAfter: number }
> = {
  day: { dayWidth: 44, minDays: 60, padBefore: 14, padAfter: 30 },
  week: { dayWidth: 28, minDays: 90, padBefore: 21, padAfter: 45 },
  month: { dayWidth: 12, minDays: 210, padBefore: 45, padAfter: 90 },
  quarter: { dayWidth: 5, minDays: 390, padBefore: 60, padAfter: 180 },
};

export const AR_GANTT_MONTHS: readonly string[] = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

// Indexed by JS Date.getDay(): 0 = Sunday .. 6 = Saturday
export const AR_GANTT_WEEKDAYS_SHORT: readonly string[] = [
  'ح',
  'ن',
  'ث',
  'ر',
  'خ',
  'ج',
  'س',
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateStr(value: string | null | undefined): value is string {
  return typeof value === 'string' && ISO_DATE_RE.test(value);
}

export function createDefaultGanttViewConfig(
  scopeKey: string,
  defaultGroupBy: GanttGroupBy = 'project'
): GanttViewConfig {
  return {
    id: `gantt_cfg_${scopeKey}`,
    scopeKey,
    zoomScale: 'week',
    groupBy: defaultGroupBy,
    sortBy: 'manual',
    sortDir: 'asc',
    colorBy: 'status',
    sidebarWidth: 320,
    sidebarCollapsed: false,
    weekStartsOn: 6,
    weekendDays: [5, 6],
    visibleColumns: {
      dueDate: true,
      status: false,
      priority: false,
      duration: false,
      assignee: false,
    },
    toggles: {
      showCriticalPath: false,
      showDependencies: true,
      showSubtasks: true,
      showClosed: true,
      showWeekends: true,
      showRollupBars: true,
      autoRescheduleDependents: false,
      showTodayLine: true,
      showSlackTime: false,
      showProgressOnBars: true,
    },
    filters: {
      priorities: [],
      statuses: [],
      assigneeMode: 'all',
      searchQuery: '',
    },
    timelineDirection: 'ltr',
    baselines: [],
    activeBaselineId: null,
    autosave: true,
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

export function areGanttConfigsEqual(
  a: GanttViewConfig,
  b: GanttViewConfig
): boolean {
  const { updatedAt: _aUpdated, ...restA } = a;
  const { updatedAt: _bUpdated, ...restB } = b;
  void _aUpdated;
  void _bUpdated;
  return canonicalSerialize(restA) === canonicalSerialize(restB);
}

export function stepZoomScale(
  current: GanttZoomScale,
  delta: -1 | 1
): GanttZoomScale {
  const idx = GANTT_ZOOM_ORDER.indexOf(current);
  const safeIdx = idx === -1 ? 2 : idx;
  const nextIdx = Math.max(0, Math.min(GANTT_ZOOM_ORDER.length - 1, safeIdx + delta));
  return GANTT_ZOOM_ORDER[nextIdx];
}

export function getTaskGanttDates(
  task: Pick<LifeTask, 'startDate' | 'dueDate'>
): { startDate: string | null; dueDate: string | null; isScheduled: boolean } {
  const hasStart = isValidDateStr(task.startDate);
  const hasDue = isValidDateStr(task.dueDate);

  if (hasStart && hasDue) {
    const s = task.startDate!;
    const d = task.dueDate!;
    return s <= d
      ? { startDate: s, dueDate: d, isScheduled: true }
      : { startDate: d, dueDate: s, isScheduled: true };
  }
  if (hasStart) {
    return { startDate: task.startDate!, dueDate: task.startDate!, isScheduled: true };
  }
  if (hasDue) {
    return { startDate: task.dueDate!, dueDate: task.dueDate!, isScheduled: true };
  }
  return { startDate: null, dueDate: null, isScheduled: false };
}

export function computeTimelineWindow(
  tasks: LifeTask[],
  todayStr: string,
  zoomScale: GanttZoomScale,
  extraDates?: string[]
): GanttTimelineWindow {
  const spec = GANTT_ZOOM_SPECS[zoomScale];
  let minDate = todayStr;
  let maxDate = todayStr;

  const include = (candidate?: string | null) => {
    if (!isValidDateStr(candidate)) return;
    if (candidate < minDate) minDate = candidate;
    if (candidate > maxDate) maxDate = candidate;
  };

  for (const task of tasks) {
    const dates = getTaskGanttDates(task);
    include(dates.startDate);
    include(dates.dueDate);
  }
  if (extraDates) {
    for (const d of extraDates) include(d);
  }

  let startDate = addDaysStr(minDate, -spec.padBefore);
  let endDate = addDaysStr(maxDate, spec.padAfter);
  let totalDays = diffDaysStr(startDate, endDate) + 1;

  if (totalDays < spec.minDays) {
    const shortfall = spec.minDays - totalDays;
    const padStart = Math.floor(shortfall / 2);
    const padEnd = shortfall - padStart;
    startDate = addDaysStr(startDate, -padStart);
    endDate = addDaysStr(endDate, padEnd);
    totalDays = diffDaysStr(startDate, endDate) + 1;
  }

  return { startDate, endDate, totalDays };
}

export function computeAutoFit(
  tasks: LifeTask[],
  viewportWidth: number,
  todayStr: string,
  extraDates?: string[]
): { zoomScale: GanttZoomScale; focusDate: string } {
  let minDate: string | null = null;
  let maxDate: string | null = null;

  const include = (candidate?: string | null) => {
    if (!isValidDateStr(candidate)) return;
    if (minDate === null || candidate < minDate) minDate = candidate;
    if (maxDate === null || candidate > maxDate) maxDate = candidate;
  };

  for (const task of tasks) {
    const dates = getTaskGanttDates(task);
    include(dates.startDate);
    include(dates.dueDate);
  }
  if (extraDates) {
    for (const d of extraDates) include(d);
  }

  if (minDate === null || maxDate === null) {
    return { zoomScale: 'week', focusDate: todayStr };
  }

  const spanDays = Math.max(1, diffDaysStr(minDate, maxDate) + 1);
  const focusDate = addDaysStr(minDate, Math.floor((spanDays - 1) / 2));
  const targetWidth = Math.max(0, viewportWidth) * 0.85;

  // Check from tightest ('day') to widest ('quarter').
  for (let i = GANTT_ZOOM_ORDER.length - 1; i >= 0; i -= 1) {
    const scale = GANTT_ZOOM_ORDER[i];
    if (spanDays * GANTT_ZOOM_SPECS[scale].dayWidth <= targetWidth) {
      return { zoomScale: scale, focusDate };
    }
  }

  return { zoomScale: 'quarter', focusDate };
}

export function dateToColumnX(
  dateStr: string,
  windowStart: string,
  totalDays: number,
  dayWidth: number,
  direction: GanttDirection = 'rtl'
): number {
  const idx = diffDaysStr(windowStart, dateStr);
  if (direction === 'rtl') {
    const totalWidth = totalDays * dayWidth;
    return totalWidth - (idx + 1) * dayWidth;
  }
  return idx * dayWidth;
}

export function barRectForDates(
  startDate: string,
  dueDate: string,
  windowStart: string,
  totalDays: number,
  dayWidth: number,
  rowTop: number,
  rowHeight: number,
  direction: GanttDirection = 'rtl',
  barHeight?: number
): GanttBarRect {
  const safeStart = startDate <= dueDate ? startDate : dueDate;
  const safeEnd = startDate <= dueDate ? dueDate : startDate;
  const startIdx = diffDaysStr(windowStart, safeStart);
  const endIdx = Math.max(startIdx, diffDaysStr(windowStart, safeEnd));
  const totalWidth = totalDays * dayWidth;
  const width = (endIdx - startIdx + 1) * dayWidth;

  let left: number;
  let right: number;
  let startX: number;
  let finishX: number;

  if (direction === 'rtl') {
    right = totalWidth - startIdx * dayWidth;
    left = totalWidth - (endIdx + 1) * dayWidth;
    startX = right;
    finishX = left;
  } else {
    left = startIdx * dayWidth;
    right = (endIdx + 1) * dayWidth;
    startX = left;
    finishX = right;
  }

  const resolvedBarHeight = barHeight ?? Math.max(18, rowHeight - 14);
  const top = rowTop + Math.round((rowHeight - resolvedBarHeight) / 2);
  const centerY = top + resolvedBarHeight / 2;

  return {
    left,
    right,
    width,
    top,
    height: resolvedBarHeight,
    centerY,
    startX,
    finishX,
  };
}

export function xToDateStr(
  x: number,
  windowStart: string,
  totalDays: number,
  dayWidth: number,
  direction: GanttDirection = 'rtl'
): string {
  const safeTotal = Math.max(1, totalDays);
  const totalWidth = safeTotal * dayWidth;
  const rawIdx =
    direction === 'rtl'
      ? Math.floor((totalWidth - x) / dayWidth)
      : Math.floor(x / dayWidth);
  const clampedIdx = Math.max(0, Math.min(safeTotal - 1, rawIdx));
  return addDaysStr(windowStart, clampedIdx);
}

export function deltaPxToDays(
  deltaPx: number,
  dayWidth: number,
  direction: GanttDirection = 'rtl'
): number {
  const raw = direction === 'rtl' ? Math.round(-deltaPx / dayWidth) : Math.round(deltaPx / dayWidth);
  return raw === 0 ? 0 : raw;
}

export function computeRollupBar(
  tasks: LifeTask[],
  fallbackStart?: string,
  fallbackEnd?: string,
  progressPctOverride?: number
): GanttRollupBar | null {
  let minStart: string | null = null;
  let maxDue: string | null = null;
  let completedCount = 0;

  const extend = (dateStr?: string | null) => {
    if (!isValidDateStr(dateStr)) return;
    if (minStart === null || dateStr < minStart) minStart = dateStr;
    if (maxDue === null || dateStr > maxDue) maxDue = dateStr;
  };

  for (const task of tasks) {
    if (task.status === 'DONE' || task.isCompleted === true) {
      completedCount += 1;
    }
    const dates = getTaskGanttDates(task);
    extend(dates.startDate);
    extend(dates.dueDate);
    if (task.subtasks && task.subtasks.length > 0) {
      for (const sub of task.subtasks) {
        const subDates = getTaskGanttDates(sub);
        if (subDates.isScheduled) {
          extend(subDates.startDate);
          extend(subDates.dueDate);
        }
      }
    }
  }

  extend(fallbackStart);
  extend(fallbackEnd);

  if (minStart === null || maxDue === null) {
    return null;
  }

  const totalCount = tasks.length;
  const progressPct =
    typeof progressPctOverride === 'number' && Number.isFinite(progressPctOverride)
      ? Math.max(0, Math.min(100, Number(progressPctOverride.toFixed(2))))
      : totalCount > 0
      ? Number(((completedCount / totalCount) * 100).toFixed(2))
      : 0;

  return {
    startDate: minStart,
    dueDate: maxDue,
    totalCount,
    completedCount,
    progressPct,
  };
}

export function formatRollupPct(pct: number): string {
  if (!Number.isFinite(pct)) return '0%';
  const clamped = Math.max(0, Math.min(100, pct));
  const formatted = clamped.toFixed(2).replace(/\.?0+$/, '');
  return `${formatted}%`;
}

export function computeBaselineDeltaDays(
  currentDueDate: string,
  baselineDueDate: string
): number {
  const diff = diffDaysStr(baselineDueDate, currentDueDate);
  return diff === 0 ? 0 : diff;
}

function groupHeaderCells(
  columns: GanttDayColumn[],
  keyAndLabel: (col: GanttDayColumn) => { key: string; label: string }
): GanttHeaderCell[] {
  const cells: GanttHeaderCell[] = [];
  let currentKey = '';
  let currentLabel = '';
  let minLeft = 0;
  let maxRight = 0;
  let firstDate = '';
  let hasToday = false;

  const flush = () => {
    if (!currentKey) return;
    cells.push({
      key: currentKey,
      label: currentLabel,
      left: minLeft,
      width: maxRight - minLeft,
      dateStr: firstDate,
      isToday: hasToday || undefined,
    });
  };

  for (const col of columns) {
    const info = keyAndLabel(col);
    const colRight = col.left + col.width;
    if (info.key !== currentKey) {
      flush();
      currentKey = info.key;
      currentLabel = info.label;
      minLeft = col.left;
      maxRight = colRight;
      firstDate = col.dateStr;
      hasToday = col.isToday;
    } else {
      if (col.left < minLeft) minLeft = col.left;
      if (colRight > maxRight) maxRight = colRight;
      if (col.isToday) hasToday = true;
    }
  }
  flush();

  return cells;
}

export function buildHeaderTiers(
  windowStart: string,
  totalDays: number,
  zoomScale: GanttZoomScale,
  dayWidth: number,
  weekStartsOn: GanttWeekStart,
  weekendDays: number[],
  todayStr: string,
  direction: GanttDirection = 'rtl'
): {
  topTier: GanttHeaderCell[];
  bottomTier: GanttHeaderCell[];
  columns: GanttDayColumn[];
} {
  const columns: GanttDayColumn[] = [];
  const parsedDates: Date[] = [];

  for (let i = 0; i < totalDays; i += 1) {
    const dateStr = addDaysStr(windowStart, i);
    const date = parseLocalDateStr(dateStr);
    const dayOfWeek = date.getDay();
    parsedDates.push(date);
    columns.push({
      index: i,
      dateStr,
      dayOfWeek,
      left: dateToColumnX(dateStr, windowStart, totalDays, dayWidth, direction),
      width: dayWidth,
      isToday: dateStr === todayStr,
      isWeekend: weekendDays.includes(dayOfWeek),
    });
  }

  let topTier: GanttHeaderCell[];
  let bottomTier: GanttHeaderCell[];

  if (zoomScale === 'day') {
    topTier = groupHeaderCells(columns, (col) => {
      const d = parsedDates[col.index];
      const y = d.getFullYear();
      const m = d.getMonth();
      return { key: `${y}-${m + 1}`, label: `${AR_GANTT_MONTHS[m]} ${y}` };
    });
    bottomTier = columns.map((col) => {
      const d = parsedDates[col.index];
      return {
        key: col.dateStr,
        label: `${AR_GANTT_WEEKDAYS_SHORT[col.dayOfWeek]} ${d.getDate()}`,
        left: col.left,
        width: col.width,
        isToday: col.isToday,
        isWeekend: col.isWeekend,
        dateStr: col.dateStr,
      };
    });
  } else if (zoomScale === 'week') {
    topTier = groupHeaderCells(columns, (col) => {
      const d = parsedDates[col.index];
      const y = d.getFullYear();
      const m = d.getMonth();
      return { key: `${y}-${m + 1}`, label: `${AR_GANTT_MONTHS[m]} ${y}` };
    });
    if (dayWidth >= 20) {
      bottomTier = columns.map((col) => {
        const d = parsedDates[col.index];
        return {
          key: col.dateStr,
          label: String(d.getDate()),
          left: col.left,
          width: col.width,
          isToday: col.isToday,
          isWeekend: col.isWeekend,
          dateStr: col.dateStr,
        };
      });
    } else {
      bottomTier = groupHeaderCells(columns, (col) => {
        const offset = (col.dayOfWeek - weekStartsOn + 7) % 7;
        const wkStartStr = addDaysStr(col.dateStr, -offset);
        const wkDate = parseLocalDateStr(wkStartStr);
        return {
          key: `wk-${wkStartStr}`,
          label: `${wkDate.getDate()} ${AR_GANTT_MONTHS[wkDate.getMonth()]}`,
        };
      });
    }
  } else if (zoomScale === 'month') {
    topTier = groupHeaderCells(columns, (col) => {
      const y = parsedDates[col.index].getFullYear();
      return { key: String(y), label: String(y) };
    });
    bottomTier = groupHeaderCells(columns, (col) => {
      const d = parsedDates[col.index];
      const y = d.getFullYear();
      const m = d.getMonth();
      return { key: `${y}-${m + 1}`, label: AR_GANTT_MONTHS[m] };
    });
  } else {
    topTier = groupHeaderCells(columns, (col) => {
      const y = parsedDates[col.index].getFullYear();
      return { key: String(y), label: String(y) };
    });
    bottomTier = groupHeaderCells(columns, (col) => {
      const d = parsedDates[col.index];
      const y = d.getFullYear();
      const q = Math.floor(d.getMonth() / 3) + 1;
      return { key: `${y}-Q${q}`, label: `الربع ${q}` };
    });
  }

  return { topTier, bottomTier, columns };
}

/**
 * Checks whether adding dependency `successorId depends on predecessorId`
 * (edge `predecessorId -> successorId`) would introduce a cycle.
 */
export function wouldCreateCycle(
  tasks: Array<{ id: string; dependsOnTaskIds?: string[] }>,
  predecessorId: string,
  successorId: string
): boolean {
  if (!predecessorId || !successorId) return false;
  if (predecessorId === successorId) return true;

  const depsOf = new Map<string, string[]>();
  for (const task of tasks) {
    if (task.dependsOnTaskIds && task.dependsOnTaskIds.length > 0) {
      depsOf.set(task.id, task.dependsOnTaskIds);
    }
  }

  // Walk backwards from predecessorId through its dependsOnTaskIds.
  // If we can reach successorId, adding successorId -> predecessorId closes a loop.
  const visited = new Set<string>();
  const stack: string[] = [predecessorId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const preds = depsOf.get(current);
    if (!preds) continue;
    for (const pred of preds) {
      if (pred === successorId) return true;
      if (!visited.has(pred)) stack.push(pred);
    }
  }

  return false;
}

export function computeCriticalPath(tasks: LifeTask[]): {
  criticalTaskIds: Set<string>;
  criticalEdgeKeys: Set<string>;
  slackDaysByTaskId: Map<string, number>;
} {
  const criticalTaskIds = new Set<string>();
  const criticalEdgeKeys = new Set<string>();
  const slackDaysByTaskId = new Map<string, number>();

  const taskById = new Map<string, LifeTask>();
  const datesById = new Map<string, { startDate: string; dueDate: string }>();
  let minStartDate: string | null = null;

  for (const task of tasks) {
    const dates = getTaskGanttDates(task);
    if (!dates.isScheduled || !dates.startDate || !dates.dueDate) continue;
    taskById.set(task.id, task);
    datesById.set(task.id, { startDate: dates.startDate, dueDate: dates.dueDate });
    if (minStartDate === null || dates.startDate < minStartDate) {
      minStartDate = dates.startDate;
    }
  }

  if (taskById.size === 0 || minStartDate === null) {
    return { criticalTaskIds, criticalEdgeKeys, slackDaysByTaskId };
  }

  const actualStart = new Map<string, number>();
  const actualEnd = new Map<string, number>();
  const spanOffset = new Map<string, number>();
  let projectEndDay = 0;

  for (const [id, dates] of datesById) {
    const s = diffDaysStr(minStartDate, dates.startDate);
    const e = diffDaysStr(minStartDate, dates.dueDate);
    actualStart.set(id, s);
    actualEnd.set(id, e);
    spanOffset.set(id, Math.max(0, e - s));
    if (e > projectEndDay) projectEndDay = e;
  }

  // Build an acyclic DAG safely (skipping any cycle-causing edges in legacy data).
  const predsById = new Map<string, string[]>();
  const succsById = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const seenEdge = new Set<string>();

  for (const id of taskById.keys()) {
    predsById.set(id, []);
    succsById.set(id, []);
    inDegree.set(id, 0);
  }

  const canReach = (fromId: string, targetId: string): boolean => {
    const visited = new Set<string>();
    const stack = [fromId];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (curr === targetId) return true;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const next of succsById.get(curr) ?? []) {
        if (!visited.has(next)) stack.push(next);
      }
    }
    return false;
  };

  for (const [succId, task] of taskById) {
    const rawDeps = task.dependsOnTaskIds ?? [];
    for (const predId of rawDeps) {
      if (!taskById.has(predId) || predId === succId) continue;
      const edgeKey = `${predId}->${succId}`;
      if (seenEdge.has(edgeKey)) continue;
      // If succId already reaches predId, adding predId -> succId would form a cycle.
      if (canReach(succId, predId)) continue;
      seenEdge.add(edgeKey);
      predsById.get(succId)!.push(predId);
      succsById.get(predId)!.push(succId);
      inDegree.set(succId, (inDegree.get(succId) ?? 0) + 1);
    }
  }

  // Kahn's topological sort
  const queue: string[] = [];
  for (const [id, deg] of inDegree) {
    if (deg === 0) queue.push(id);
  }

  const topo: string[] = [];
  while (queue.length > 0) {
    const u = queue.shift()!;
    topo.push(u);
    for (const v of succsById.get(u) ?? []) {
      const nextDeg = (inDegree.get(v) ?? 0) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    }
  }

  // Backward pass: calendar-anchored LF / LS
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();

  for (let i = topo.length - 1; i >= 0; i -= 1) {
    const u = topo[i];
    const succs = succsById.get(u) ?? [];
    const latestFinish =
      succs.length === 0
        ? projectEndDay
        : Math.min(...succs.map((v) => ls.get(v) ?? projectEndDay)) - 1;
    const latestStart = latestFinish - (spanOffset.get(u) ?? 0);
    lf.set(u, latestFinish);
    ls.set(u, latestStart);

    const slack = Math.max(0, latestFinish - (actualEnd.get(u) ?? 0));
    slackDaysByTaskId.set(u, slack);
    if (slack === 0) {
      criticalTaskIds.add(u);
    }
  }

  // Critical edges: both endpoints critical and u ends at or after v's latestStart - 1
  for (const u of topo) {
    if (!criticalTaskIds.has(u)) continue;
    const uEnd = actualEnd.get(u) ?? 0;
    for (const v of succsById.get(u) ?? []) {
      if (criticalTaskIds.has(v) && uEnd >= (ls.get(v) ?? Infinity) - 1) {
        criticalEdgeKeys.add(`${u}->${v}`);
      }
    }
  }

  return { criticalTaskIds, criticalEdgeKeys, slackDaysByTaskId };
}

export function computeAutoReschedulePatches(
  tasks: LifeTask[],
  movedTaskId: string,
  newStartDate: string,
  newDueDate: string
): GanttAutoReschedulePatch[] {
  const safeMovedStart = newStartDate <= newDueDate ? newStartDate : newDueDate;
  const safeMovedDue = newStartDate <= newDueDate ? newDueDate : newStartDate;

  const originals = new Map<string, { startDate: string; dueDate: string }>();
  const effective = new Map<string, { startDate: string; dueDate: string }>();
  const dependents = new Map<string, string[]>();

  for (const task of tasks) {
    const dates = getTaskGanttDates(task);
    if (dates.isScheduled && dates.startDate && dates.dueDate) {
      originals.set(task.id, { startDate: dates.startDate, dueDate: dates.dueDate });
      effective.set(task.id, { startDate: dates.startDate, dueDate: dates.dueDate });
    }
    for (const predId of task.dependsOnTaskIds ?? []) {
      if (predId === task.id) continue;
      let list = dependents.get(predId);
      if (!list) {
        list = [];
        dependents.set(predId, list);
      }
      if (!list.includes(task.id)) list.push(task.id);
    }
  }

  effective.set(movedTaskId, { startDate: safeMovedStart, dueDate: safeMovedDue });

  const patches = new Map<string, GanttAutoReschedulePatch>();
  const queue: string[] = [movedTaskId];
  const maxSteps = Math.max(100, tasks.length * tasks.length + 1);
  let steps = 0;

  while (queue.length > 0 && steps < maxSteps) {
    steps += 1;
    const predId = queue.shift()!;
    const predDates = effective.get(predId);
    if (!predDates) continue;

    const succIds = dependents.get(predId);
    if (!succIds) continue;

    for (const succId of succIds) {
      if (succId === movedTaskId) continue;
      const succDates = effective.get(succId);
      const origDates = originals.get(succId);
      if (!succDates || !origDates) continue;

      if (succDates.startDate <= predDates.dueDate) {
        const duration = Math.max(0, diffDaysStr(succDates.startDate, succDates.dueDate));
        const nextStart = addDaysStr(predDates.dueDate, 1);
        const nextDue = addDaysStr(nextStart, duration);
        effective.set(succId, { startDate: nextStart, dueDate: nextDue });
        patches.set(succId, {
          taskId: succId,
          startDate: nextStart,
          dueDate: nextDue,
          previousStartDate: origDates.startDate,
          previousDueDate: origDates.dueDate,
        });
        queue.push(succId);
      }
    }
  }

  return [...patches.values()];
}

interface Point2D {
  x: number;
  y: number;
}

function buildRoundedOrthogonalPath(points: Point2D[], radius: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const segments: string[] = [`M ${points[0].x} ${points[0].y}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 0.1 || len1 === 0 || len2 === 0) {
      segments.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;
    segments.push(`L ${p1x} ${p1y} Q ${curr.x} ${curr.y} ${p2x} ${p2y}`);
  }

  const last = points[points.length - 1];
  segments.push(`L ${last.x} ${last.y}`);
  return segments.join(' ');
}

export function routeOrthogonalDependencyPath(
  predRect: GanttBarRect,
  succRect: GanttBarRect,
  direction: GanttDirection = 'rtl',
  radius: number = 6
): GanttRoutedPath {
  const start: Point2D = { x: predRect.finishX, y: predRect.centerY };
  const end: Point2D = { x: succRect.startX, y: succRect.centerY };
  const gap = 12;
  const outDir = direction === 'rtl' ? -1 : 1;

  const isForward =
    direction === 'rtl'
      ? succRect.startX <= predRect.finishX - gap * 2
      : succRect.startX >= predRect.finishX + gap * 2;

  let points: Point2D[];
  let midPoint: Point2D;

  if (isForward) {
    const midX = (start.x + end.x) / 2;
    points = [
      start,
      { x: midX, y: start.y },
      { x: midX, y: end.y },
      end,
    ];
    midPoint = { x: midX, y: (start.y + end.y) / 2 };
  } else {
    const exitX = start.x + outDir * gap;
    const enterX = end.x - outDir * gap;
    let midY: number;
    if (Math.abs(end.y - start.y) < 1) {
      midY = Math.min(predRect.top, succRect.top) - 10;
    } else if (end.y > start.y) {
      midY = (predRect.top + predRect.height + succRect.top) / 2;
    } else {
      midY = (succRect.top + succRect.height + predRect.top) / 2;
    }
    points = [
      start,
      { x: exitX, y: start.y },
      { x: exitX, y: midY },
      { x: enterX, y: midY },
      { x: enterX, y: end.y },
      end,
    ];
    midPoint = { x: (exitX + enterX) / 2, y: midY };
  }

  const arrowSize = 5;
  const arrowHalfHeight = 4;
  // In RTL the line approaches succRect.startX from the right (end.x + arrowSize), pointing left.
  // In LTR the line approaches succRect.startX from the left (end.x - arrowSize), pointing right.
  const baseX = direction === 'rtl' ? end.x + arrowSize : end.x - arrowSize;
  const arrowPoints = `${end.x},${end.y} ${baseX},${end.y - arrowHalfHeight} ${baseX},${end.y + arrowHalfHeight}`;

  return {
    pathD: buildRoundedOrthogonalPath(points, radius),
    arrowPoints,
    midPoint,
  };
}

export function getOffscreenIndicator(
  barLeft: number,
  barRight: number,
  scrollLeft: number,
  viewportWidth: number,
  direction: GanttDirection = 'rtl'
): GanttOffscreenSide {
  if (direction === 'rtl') {
    if (barLeft > scrollLeft + viewportWidth) return 'earlier';
    if (barRight < scrollLeft) return 'later';
    return null;
  }
  if (barRight < scrollLeft) return 'earlier';
  if (barLeft > scrollLeft + viewportWidth) return 'later';
  return null;
}

export function formatSmartDueDateAr(
  dateStr: string | null | undefined,
  todayStr: string
): { label: string; isOverdue: boolean; isToday: boolean } {
  if (!isValidDateStr(dateStr)) {
    return { label: '', isOverdue: false, isToday: false };
  }

  const diff = diffDaysStr(todayStr, dateStr);
  if (diff === 0) {
    return { label: 'اليوم', isOverdue: false, isToday: true };
  }
  if (diff === 1) {
    return { label: 'غداً', isOverdue: false, isToday: false };
  }
  if (diff === -1) {
    return { label: 'أمس', isOverdue: true, isToday: false };
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const [todayY] = todayStr.split('-').map(Number);
  const monthName = AR_GANTT_MONTHS[(m || 1) - 1] ?? '';
  const label = y === todayY ? `${d} ${monthName}` : `${d} ${monthName} ${y}`;

  return {
    label,
    isOverdue: diff < 0,
    isToday: false,
  };
}

export interface GanttDatePreset {
  key: string;
  label: string;
  dateStr: string;
  shortDateAr: string;
}

function formatShortDateAr(dateStr: string): string {
  const dt = parseLocalDateStr(dateStr);
  return `${dt.getDate()} ${AR_GANTT_MONTHS[dt.getMonth()]}`;
}

export function computeDateRangePresets(
  todayStr: string,
  weekStartsOn: GanttWeekStart = 6
): GanttDatePreset[] {
  const dow = parseLocalDateStr(todayStr).getDay();
  const endDay = (weekStartsOn + 6) % 7;
  const daysUntilEnd = (endDay - dow + 7) % 7;
  const thisWeekEnd = addDaysStr(todayStr, daysUntilEnd);
  const nextWeekStart = addDaysStr(thisWeekEnd, 1);
  const nextWeekEnd = addDaysStr(nextWeekStart, 6);

  const items: Array<{ key: string; label: string; dateStr: string }> = [
    { key: 'today', label: 'اليوم', dateStr: todayStr },
    { key: 'tomorrow', label: 'غداً', dateStr: addDaysStr(todayStr, 1) },
    { key: 'this_week_end', label: 'نهاية هذا الأسبوع', dateStr: thisWeekEnd },
    { key: 'next_week', label: 'الأسبوع القادم', dateStr: nextWeekStart },
    { key: 'next_week_end', label: 'نهاية الأسبوع القادم', dateStr: nextWeekEnd },
    { key: 'two_weeks', label: 'بعد أسبوعين', dateStr: addDaysStr(todayStr, 14) },
    { key: 'four_weeks', label: 'بعد 4 أسابيع', dateStr: addDaysStr(todayStr, 28) },
  ];

  return items.map((item) => ({
    ...item,
    shortDateAr: formatShortDateAr(item.dateStr),
  }));
}
