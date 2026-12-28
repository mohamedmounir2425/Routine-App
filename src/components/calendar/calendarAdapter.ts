import {
  Anchor,
  Bell,
  Briefcase,
  CalendarClock,
  CheckSquare,
  HeartPulse,
  Home,
  MoonStar,
  Palmtree,
  PlaneTakeoff,
  Target,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../../db/database';
import { getAllTasks, getTasksBySpace } from '../../db/taskQueries';
import { getProjects } from '../../db/projectQueries';
import { getWorkstreams } from '../../db/workstreamQueries';
import { isMaintenanceTask, isShoppingTask } from '../../features/home/public';
import { getTaskDateRange, isTaskAllDay, toLocalDateStr } from '../../shared/calendar/calendarMath';
import type {
  CalendarColorBy,
  CalendarFilterState,
  CalendarViewMode,
} from '../../shared/calendar/calendarTypes';
import type { GoalPlan, LifeProject, PlanMilestone, Workstream } from '../../types/lifeOs';
import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  LifeTask,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';

export interface CalSpaceMeta {
  id: LifeSpaceId;
  color: string;
  softBg: string;
  labelAr: string;
  labelEn: string;
  icon: LucideIcon;
  emoji: string;
}

export const SPACE_ORDER: LifeSpaceId[] = ['worship', 'health', 'work', 'home', 'plans'];

export const SPACE_META: Record<LifeSpaceId, CalSpaceMeta> = {
  worship: {
    id: 'worship',
    color: '#10b981',
    softBg: 'rgba(16, 185, 129, 0.14)',
    labelAr: 'العبادات',
    labelEn: 'Worship',
    icon: MoonStar,
    emoji: '🕌',
  },
  health: {
    id: 'health',
    color: '#14b8a6',
    softBg: 'rgba(20, 184, 166, 0.14)',
    labelAr: 'الصحة',
    labelEn: 'Health',
    icon: HeartPulse,
    emoji: '🩺',
  },
  work: {
    id: 'work',
    color: '#3b82f6',
    softBg: 'rgba(59, 130, 246, 0.14)',
    labelAr: 'العمل',
    labelEn: 'Work',
    icon: Briefcase,
    emoji: '💼',
  },
  home: {
    id: 'home',
    color: '#f59e0b',
    softBg: 'rgba(245, 158, 11, 0.14)',
    labelAr: 'المنزل',
    labelEn: 'Home',
    icon: Home,
    emoji: '🏠',
  },
  plans: {
    id: 'plans',
    color: '#6366f1',
    softBg: 'rgba(99, 102, 241, 0.14)',
    labelAr: 'الخطط',
    labelEn: 'Plans',
    icon: Target,
    emoji: '🎯',
  },
  finance: {
    id: 'finance',
    color: '#10b981',
    softBg: 'rgba(16, 185, 129, 0.14)',
    labelAr: 'الماليات',
    labelEn: 'Finance',
    icon: Wallet,
    emoji: '💰',
  },
  marsa: {
    id: 'marsa',
    color: '#67a9cf',
    softBg: 'rgba(103, 169, 207, 0.16)',
    labelAr: 'مِرسى',
    labelEn: 'Marsa',
    icon: Anchor,
    emoji: '⚓',
  },
};

export interface CalStatusMeta {
  key: TaskStatus;
  labelAr: string;
  labelEn: string;
  color: string;
  softBg: string;
}

export const CAL_STATUS_LIST: CalStatusMeta[] = [
  { key: 'TODO', labelAr: 'للتنفيذ', labelEn: 'To Do', color: '#87909e', softBg: 'rgba(135, 144, 158, 0.14)' },
  { key: 'IN_PROGRESS', labelAr: 'قيد التنفيذ', labelEn: 'In Progress', color: '#3b82f6', softBg: 'rgba(59, 130, 246, 0.14)' },
  { key: 'WAITING', labelAr: 'بانتظار', labelEn: 'Waiting', color: '#f59e0b', softBg: 'rgba(245, 158, 11, 0.16)' },
  { key: 'IN_REVIEW', labelAr: 'مراجعة', labelEn: 'In Review', color: '#a855f7', softBg: 'rgba(168, 85, 247, 0.14)' },
  { key: 'DONE', labelAr: 'مكتمل', labelEn: 'Done', color: '#10b981', softBg: 'rgba(16, 185, 129, 0.14)' },
];

export const CAL_STATUS_MAP: Record<TaskStatus, CalStatusMeta> = CAL_STATUS_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<TaskStatus, CalStatusMeta>
);

export interface CalPriorityMeta {
  key: TaskPriority;
  labelAr: string;
  labelEn: string;
  color: string;
  softBg: string;
}

export const CAL_PRIORITY_LIST: CalPriorityMeta[] = [
  { key: 'high', labelAr: 'عالية', labelEn: 'High', color: '#e53935', softBg: 'rgba(229, 57, 53, 0.14)' },
  { key: 'medium', labelAr: 'متوسطة', labelEn: 'Medium', color: '#f59e0b', softBg: 'rgba(245, 158, 11, 0.15)' },
  { key: 'low', labelAr: 'منخفضة', labelEn: 'Low', color: '#38bdf8', softBg: 'rgba(56, 189, 248, 0.15)' },
];

export const CAL_PRIORITY_MAP: Record<TaskPriority, CalPriorityMeta> = CAL_PRIORITY_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<TaskPriority, CalPriorityMeta>
);

export interface CalItemTypeMeta {
  key: CalendarItemType;
  labelAr: string;
  labelEn: string;
  icon: LucideIcon;
  defaultColor: string;
}

export const CAL_ITEM_TYPE_LIST: CalItemTypeMeta[] = [
  { key: 'task', labelAr: 'مهمة', labelEn: 'Task', icon: CheckSquare, defaultColor: '#7b68ee' },
  { key: 'focus_time', labelAr: 'بلوك تركيز', labelEn: 'Focus Block', icon: Zap, defaultColor: '#0ea5e9' },
  { key: 'event', labelAr: 'موعد / حدث', labelEn: 'Event', icon: CalendarClock, defaultColor: '#f59e0b' },
  { key: 'reminder', labelAr: 'تذكير', labelEn: 'Reminder', icon: Bell, defaultColor: '#10b981' },
];

const LEGACY_ITEM_TYPE_FALLBACKS: Record<'ooo' | 'time_off', CalItemTypeMeta> = {
  ooo: { key: 'ooo', labelAr: 'خارج المكتب', labelEn: 'OOO', icon: PlaneTakeoff, defaultColor: '#f59e0b' },
  time_off: { key: 'time_off', labelAr: 'إجازة', labelEn: 'Time Off', icon: Palmtree, defaultColor: '#ec4899' },
};

export const CAL_ITEM_TYPE_MAP: Record<CalendarItemType, CalItemTypeMeta> = {
  ...CAL_ITEM_TYPE_LIST.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<CalendarItemType, CalItemTypeMeta>
  ),
  ...LEGACY_ITEM_TYPE_FALLBACKS,
};

export function normalizeCalStatus(task: LifeTask): TaskStatus {
  if (task.status && CAL_STATUS_MAP[task.status]) return task.status;
  return task.isCompleted ? 'DONE' : 'TODO';
}

export function normalizeCalItemType(task: LifeTask): CalendarItemType {
  if (task.calendarItemType && CAL_ITEM_TYPE_MAP[task.calendarItemType]) {
    return task.calendarItemType;
  }
  return 'task';
}

export function getTaskAccentColor(task: LifeTask, colorBy: CalendarColorBy): string {
  if (colorBy === 'space') {
    return SPACE_META[task.spaceId]?.color ?? '#7b68ee';
  }
  if (colorBy === 'priority') {
    return CAL_PRIORITY_MAP[task.priority]?.color ?? '#f59e0b';
  }
  const status = normalizeCalStatus(task);
  return CAL_STATUS_MAP[status]?.color ?? '#87909e';
}

export function getTaskSoftTint(hex: string, alpha = 0.14): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return `rgba(123, 104, 238, ${alpha})`;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return `rgba(123, 104, 238, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function formatEstimateCompact(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${Math.round(minutes)}د`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}س ${m}د` : `${h}س`;
}

export function formatFocusTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function getTaskDurationLabel(task: LifeTask): string | null {
  if (!isTaskAllDay(task) && task.startAt && task.endAt) {
    const start = new Date(task.startAt).getTime();
    const end = new Date(task.endAt).getTime();
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      return formatEstimateCompact((end - start) / 60_000);
    }
  }
  return formatEstimateCompact(task.estimatedMinutes);
}

export function getSubtaskProgress(task: LifeTask): { done: number; total: number } | null {
  const list = task.subtasks;
  if (!list || list.length === 0) return null;
  return {
    done: list.filter((s) => s.isCompleted).length,
    total: list.length,
  };
}

export function extractAllTags(tasks: LifeTask[]): string[] {
  const set = new Set<string>();
  for (const task of tasks) {
    for (const tag of task.tags ?? []) {
      const trimmed = tag.trim();
      if (trimmed) set.add(trimmed);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export interface CalendarLoadedData {
  tasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  plans: GoalPlan[];
  milestones: PlanMilestone[];
}

export async function loadCalendarData(opts: {
  mode: 'space' | 'global';
  spaceId?: LifeSpaceId;
}): Promise<CalendarLoadedData> {
  const [tasks, projects, workstreams, plans, milestones] = await Promise.all([
    opts.mode === 'global' || !opts.spaceId
      ? getAllTasks()
      : getTasksBySpace(opts.spaceId),
    getProjects(),
    getWorkstreams(),
    db.plans.toArray().catch(() => [] as GoalPlan[]),
    db.planMilestones.toArray().catch(() => [] as PlanMilestone[]),
  ]);
  return { tasks, projects, workstreams, plans, milestones };
}

export type HomeCalendarCategoryFilter = 'all' | 'general' | 'maintenance' | 'routine';

export const isHomeMaintenanceTask = isMaintenanceTask;

export function isHomeRoutineTask(task: LifeTask): boolean {
  return Boolean(task.isRecurring) && !(task.spaceId === 'home' && isMaintenanceTask(task));
}

function matchesHomeCategoryFilter(
  task: LifeTask,
  filter?: HomeCalendarCategoryFilter
): boolean {
  if (!filter || filter === 'all') return true;
  const isMaint = task.spaceId === 'home' && isMaintenanceTask(task);
  const isRoutine = isHomeRoutineTask(task);
  if (filter === 'maintenance') return isMaint;
  if (filter === 'routine') return isRoutine;
  return !isMaint && !isRoutine;
}

export function applyCalendarFilters(
  tasks: LifeTask[],
  filters: CalendarFilterState,
  showClosed: boolean,
  opts?: {
    projectId?: string;
    workstreamId?: string;
    unassignedOnly?: boolean;
    homeCategoryFilter?: HomeCalendarCategoryFilter;
    projectMap?: Map<string, LifeProject>;
    excludeRecurring?: boolean;
    excludeLegacyShopping?: boolean;
  }
): LifeTask[] {
  const query = filters.searchQuery.trim().toLowerCase();
  const projectMap = opts?.projectMap;

  return tasks.filter((task) => {
    if (opts?.excludeRecurring && isHomeRoutineTask(task)) return false;
    if (opts?.excludeLegacyShopping && task.spaceId === 'home' && isShoppingTask(task)) {
      return false;
    }
    if (!matchesHomeCategoryFilter(task, opts?.homeCategoryFilter)) return false;

    if (opts?.unassignedOnly) {
      const wsId =
        task.workstreamId ??
        (task.projectId && projectMap ? projectMap.get(task.projectId)?.workstreamId : undefined);
      if (task.projectId || wsId) return false;
    }

    if (opts?.projectId && task.projectId !== opts.projectId) return false;

    if (opts?.workstreamId) {
      const wsId =
        task.workstreamId ??
        (task.projectId && projectMap ? projectMap.get(task.projectId)?.workstreamId : undefined);
      if (wsId !== opts.workstreamId) return false;
    }

    if (!filters.showArchived && task.isArchived) return false;

    const status = normalizeCalStatus(task);
    if (!showClosed && status === 'DONE') return false;

    if (filters.spaces.length > 0 && !filters.spaces.includes(task.spaceId)) {
      return false;
    }

    if (filters.statuses.length > 0 && !filters.statuses.includes(status)) {
      return false;
    }

    if (filters.priorities.length > 0 && !filters.priorities.includes(task.priority)) {
      return false;
    }

    if (filters.itemTypes.length > 0) {
      const itemType = normalizeCalItemType(task);
      if (!filters.itemTypes.includes(itemType)) return false;
    }

    if (filters.tags.length > 0) {
      const taskTags = task.tags ?? [];
      if (!filters.tags.some((t) => taskTags.includes(t))) return false;
    }

    if (filters.assigneeMode === 'me') {
      if (!task.assignedUserId && task.visibility === 'household') return false;
    } else if (filters.assigneeMode === 'unassigned') {
      if (task.assignedUserId) return false;
    }

    if (query) {
      const inTitle = task.title.toLowerCase().includes(query);
      const inDesc = (task.description ?? '').toLowerCase().includes(query);
      const inTags = (task.tags ?? []).some((t) => t.toLowerCase().includes(query));
      const inSubs = (task.subtasks ?? []).some((s) => s.title.toLowerCase().includes(query));
      if (!inTitle && !inDesc && !inTags && !inSubs) return false;
    }

    return true;
  });
}

export type BacklogFilterMode = 'unscheduled' | 'overdue' | 'all_active';

export function getBacklogTasks(
  tasks: LifeTask[],
  filter: BacklogFilterMode,
  todayStr: string,
  searchQuery: string,
  opts?: {
    excludeRecurring?: boolean;
    excludeLegacyShopping?: boolean;
    homeCategoryFilter?: HomeCalendarCategoryFilter;
  }
): LifeTask[] {
  const q = searchQuery.trim().toLowerCase();

  return tasks
    .filter((task) => {
      if (opts?.excludeRecurring && isHomeRoutineTask(task)) return false;
      if (opts?.excludeLegacyShopping && task.spaceId === 'home' && isShoppingTask(task)) {
        return false;
      }
      if (!matchesHomeCategoryFilter(task, opts?.homeCategoryFilter)) return false;
      if (task.isArchived) return false;
      const status = normalizeCalStatus(task);
      if (status === 'DONE') return false;

      const range = getTaskDateRange(task);

      if (filter === 'unscheduled') {
        if (range) return false;
      } else if (filter === 'overdue') {
        if (!range || range.endDate >= todayStr) return false;
      }

      if (q) {
        const matchTitle = task.title.toLowerCase().includes(q);
        const matchTags = (task.tags ?? []).some((t) => t.toLowerCase().includes(q));
        if (!matchTitle && !matchTags) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const pOrder: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
      const pCmp = (pOrder[a.priority] ?? 1) - (pOrder[b.priority] ?? 1);
      if (pCmp !== 0) return pCmp;
      return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
    });
}

export interface CreateCalendarTaskInput {
  title: string;
  spaceId: LifeSpaceId;
  itemType?: CalendarItemType;
  status?: TaskStatus;
  priority?: TaskPriority;
  description?: string;
  startDate?: string;
  dueDate?: string;
  isAllDay?: boolean;
  startAt?: string;
  endAt?: string;
  scheduledTime?: string;
  estimatedMinutes?: number;
  projectId?: string;
  workstreamId?: string;
  taskCategory?: 'general' | 'maintenance';
  isRecurring?: boolean;
  recurrenceRule?: 'daily' | 'weekdays' | 'weekly';
  planId?: string;
  milestoneId?: string;
  tags?: string[];
  subtasks?: Array<{ title: string }>;
}

export function createCalendarTask(input: CreateCalendarTaskInput): LifeTask {
  const now = new Date().toISOString();
  const status: TaskStatus = input.status ?? 'TODO';
  const startDate = input.startDate ?? input.dueDate ?? toLocalDateStr(new Date());
  const dueDate =
    input.dueDate && input.dueDate >= startDate ? input.dueDate : startDate;
  const isRecurring = Boolean(input.isRecurring);
  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const subtasks = (input.subtasks ?? [])
    .map((s) => s.title.trim())
    .filter(Boolean)
    .map((title, idx) => ({
      id: `sub_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      title,
      isCompleted: false,
      order: idx + 1,
    }));

  const sourceType: LifeTask['sourceType'] = isRecurring
    ? 'routine'
    : input.planId
    ? 'plan'
    : input.projectId
    ? 'project'
    : 'manual';

  return {
    id: `task_${input.spaceId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    spaceId: input.spaceId,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    status,
    isCompleted: status === 'DONE',
    completedAt: status === 'DONE' ? now : undefined,
    priority: input.priority ?? 'medium',
    calendarItemType: input.itemType ?? 'task',
    startDate,
    dueDate,
    isAllDay: input.isAllDay ?? true,
    startAt: input.isAllDay === false ? input.startAt : undefined,
    endAt: input.isAllDay === false ? input.endAt : undefined,
    scheduledTime: input.isAllDay === false ? input.scheduledTime : undefined,
    estimatedMinutes:
      typeof input.estimatedMinutes === 'number' && input.estimatedMinutes > 0
        ? Math.round(input.estimatedMinutes)
        : undefined,
    projectId: input.projectId || undefined,
    workstreamId: input.workstreamId || undefined,
    planId: input.planId || undefined,
    milestoneId: input.planId && input.milestoneId ? input.milestoneId : undefined,
    taskCategory:
      input.spaceId === 'home' && !isRecurring
        ? input.taskCategory ?? 'general'
        : undefined,
    isRecurring: isRecurring || undefined,
    recurrenceRule: isRecurring ? input.recurrenceRule ?? 'daily' : undefined,
    recurringCompletionDates: isRecurring ? [] : undefined,
    sourceType,
    tags: tags.length > 0 ? tags : undefined,
    subtasks: subtasks.length > 0 ? subtasks : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateCalendarTask(source: LifeTask): LifeTask {
  const now = new Date().toISOString();
  const subtasks = (source.subtasks ?? []).map((s, idx) => ({
    ...s,
    id: `sub_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    isCompleted: false,
    completedAt: undefined,
  }));

  return {
    ...source,
    id: `task_${source.spaceId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `${source.title} (نسخة)`,
    status: 'TODO',
    isCompleted: false,
    completedAt: undefined,
    focusSessions: undefined,
    actualMinutes: undefined,
    subtasks: subtasks.length > 0 ? subtasks : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function countActiveCalendarFilters(filters: CalendarFilterState): number {
  let count = 0;
  count += filters.spaces.length;
  count += filters.statuses.length;
  count += filters.priorities.length;
  count += filters.itemTypes.length;
  count += filters.tags.length;
  if (filters.assigneeMode !== 'all') count += 1;
  if (filters.showArchived) count += 1;
  return count;
}

export const AR_WEEKDAYS_SHORT = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const AR_MONTHS = [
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

export function formatPeriodTitle(
  anchorDateStr: string,
  viewMode: CalendarViewMode,
  rangeDates: string[]
): string {
  const [y, m, d] = anchorDateStr.split('-').map(Number);
  if (viewMode === 'month' || viewMode === 'schedule') {
    return `${AR_MONTHS[(m || 1) - 1]} ${y}`;
  }
  if (viewMode === 'day') {
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return `${AR_WEEKDAYS_SHORT[dt.getDay()]} ${d} ${AR_MONTHS[(m || 1) - 1]} ${y}`;
  }
  if (rangeDates.length > 0) {
    const first = rangeDates[0].split('-').map(Number);
    const last = rangeDates[rangeDates.length - 1].split('-').map(Number);
    if (first[1] === last[1] && first[0] === last[0]) {
      return `${first[2]} – ${last[2]} ${AR_MONTHS[(first[1] || 1) - 1]} ${first[0]}`;
    }
    if (first[0] === last[0]) {
      return `${first[2]} ${AR_MONTHS[(first[1] || 1) - 1]} – ${last[2]} ${AR_MONTHS[(last[1] || 1) - 1]} ${first[0]}`;
    }
    return `${first[2]} ${AR_MONTHS[(first[1] || 1) - 1]} ${first[0]} – ${last[2]} ${AR_MONTHS[(last[1] || 1) - 1]} ${last[0]}`;
  }
  return `${AR_MONTHS[(m || 1) - 1]} ${y}`;
}
