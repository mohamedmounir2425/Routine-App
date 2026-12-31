import type {
  LifeProject,
  LifeTask,
  TaskChecklist,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
  WorkCustomFieldDef,
  WorkFolder,
  Workstream,
} from '../../../types';
import { resolveTaskAssignees, taskMatchesAssigneeIds } from './workAssignees';
import { evaluateCustomFieldNumericValue } from './workCustomFields';
import { getLocalDateString } from '../../../utils/dateUtils';
import {
  CLICKUP_PRIORITIES,
  CLICKUP_STATUSES,
  computeBillableAmount,
  formatShortDueDate,
  getEffectiveHourlyRate,
} from '../design/clickupTokens';
import { deriveActualMinutesFromSessions, normalizeTaskStatus } from '../focus/focusEngine';
import {
  DEFAULT_WORKSPACE_STATUSES,
  resolveTaskStatusKey,
  statusColorToColumnTint,
  statusColorToSoftBg,
  type WorkCustomStatus,
  type WorkStatusCategory,
} from './workStatusConfig';

export type WorkScope =
  | { type: 'all' }
  | { type: 'daily_plan' }
  | { type: 'today' }
  | { type: 'overdue' }
  | { type: 'waiting' }
  | { type: 'favorites' }
  | { type: 'unassigned' }
  | { type: 'workstream'; workstreamId: string }
  | { type: 'folder'; folderId: string }
  | { type: 'project'; projectId: string }
  | { type: 'shared_workspace'; grantId: string; ownerId: string }
  | { type: 'shared_workstream'; grantId: string; ownerId: string; workstreamId: string }
  | { type: 'shared_folder'; grantId: string; ownerId: string; folderId: string }
  | { type: 'shared_project'; grantId: string; ownerId: string; projectId: string };

export interface SidebarCounts {
  totalActive: number;
  today: number;
  overdue: number;
  waiting: number;
  favorites: number;
  unassigned: number;
  byWorkstream: Map<string, number>;
  byFolder: Map<string, number>;
  byProject: Map<string, number>;
}

export type WorkViewMode = 'list' | 'board' | 'table' | 'calendar' | 'gantt' | 'dashboard';

export type WorkListGroupBy =
  | 'status'
  | 'assignee'
  | 'priority'
  | 'tags'
  | 'dueDate'
  | 'workstream'
  | 'project'
  | 'none'
  | `cf:${string}`;
export type WorkBoardGroupBy = 'status' | 'project' | 'priority' | 'workstream';

/**
 * Scope-aware Group by options:
 * - Single List (`project` / `shared_project`): hides `project` & `workstream`
 * - Space or Folder (`workstream` / `folder` / shared variants): hides `workstream`
 * - All Tasks / smart scopes: allows both
 */
export function getAllowedListGroupBy(scope: WorkScope): WorkListGroupBy[] {
  if (scope.type === 'project' || scope.type === 'shared_project') {
    return ['status', 'assignee', 'priority', 'tags', 'dueDate', 'none'];
  }
  if (
    scope.type === 'workstream' ||
    scope.type === 'shared_workstream' ||
    scope.type === 'folder' ||
    scope.type === 'shared_folder'
  ) {
    return ['status', 'assignee', 'priority', 'tags', 'dueDate', 'project', 'none'];
  }
  return ['status', 'assignee', 'priority', 'tags', 'dueDate', 'project', 'workstream', 'none'];
}

export function getAllowedBoardGroupBy(scope: WorkScope): WorkBoardGroupBy[] {
  if (scope.type === 'project' || scope.type === 'shared_project') {
    return ['status', 'priority'];
  }
  if (
    scope.type === 'workstream' ||
    scope.type === 'shared_workstream' ||
    scope.type === 'folder' ||
    scope.type === 'shared_folder'
  ) {
    return ['status', 'project', 'priority'];
  }
  return ['status', 'project', 'priority', 'workstream'];
}

export interface WorkBoardCardFields {
  showCover: boolean;
  showContext: boolean;
  showDates: boolean;
  showPriority: boolean;
  showTags: boolean;
  showSubtasks: boolean;
  showTime: boolean;
}

export const DEFAULT_BOARD_CARD_FIELDS: WorkBoardCardFields = {
  showCover: true,
  showContext: true,
  showDates: true,
  showPriority: true,
  showTags: true,
  showSubtasks: true,
  showTime: true,
};

export type WorkFilterRuleField =
  | 'status'
  | 'tags'
  | 'dueDate'
  | 'priority'
  | 'assignee'
  | 'archived'
  | `cf:${string}`;

export type WorkFilterOperator = 'is' | 'is_not' | 'is_set' | 'is_not_set' | 'gt' | 'lt';

export interface WorkFilterRule {
  id: string;
  field: WorkFilterRuleField;
  operator: WorkFilterOperator;
  values: string[];
}

export function isFilterRuleActive(rule: WorkFilterRule): boolean {
  return rule.operator === 'is_set' || rule.operator === 'is_not_set' || rule.values.length > 0;
}

export interface WorkFilterState {
  searchQuery: string;
  priority: TaskPriority | 'all';
  showCompleted: boolean;
  statuses?: TaskStatus[];
  priorities?: TaskPriority[];
  tags?: string[];
  dueFilter?: 'all' | 'overdue' | 'today' | 'upcoming' | 'no_date';
  assigneeIds?: string[];
  meMode?: boolean;
  showClosedSubtasks?: boolean;
  showArchived?: boolean;
  rules?: WorkFilterRule[];
  rulesMatch?: 'and' | 'or';
}

export function getActiveFilterCount(filters: WorkFilterState): number {
  let count = 0;
  if (filters.priority !== 'all') count += 1;
  if (filters.statuses && filters.statuses.length > 0) count += 1;
  if (filters.priorities && filters.priorities.length > 0) count += 1;
  if (filters.tags && filters.tags.length > 0) count += 1;
  if (filters.dueFilter && filters.dueFilter !== 'all') count += 1;
  if (filters.assigneeIds && filters.assigneeIds.length > 0) count += 1;
  if (filters.meMode) count += 1;
  if (filters.showArchived) count += 1;
  count += (filters.rules ?? []).filter(isFilterRuleActive).length;
  return count;
}

export function computeTaskAutoProgress(task: LifeTask): {
  completed: number;
  total: number;
  percent: number;
} {
  let total = 0;
  let completed = 0;
  for (const st of task.subtasks ?? []) {
    total += 1;
    if (st.isCompleted) completed += 1;
  }
  for (const cl of task.checklists ?? []) {
    for (const item of cl.items ?? []) {
      total += 1;
      if (item.isDone) completed += 1;
    }
  }
  const percent = total > 0 ? Math.round((completed / total) * 100) : normalizeTaskStatus(task) === 'DONE' ? 100 : 0;
  return { completed, total, percent };
}

export function formatRelativeDueDate(
  dueDate: string | undefined,
  dir: 'ltr' | 'rtl' = 'ltr',
  isDone = false,
  todayStr: string = getLocalDateString()
): { label: string; tone: 'overdue' | 'today' | 'upcoming' | 'none' } {
  if (!dueDate) return { label: '', tone: 'none' };
  const parts = dueDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return { label: dueDate, tone: !isDone && dueDate < todayStr ? 'overdue' : 'upcoming' };
  }
  const [y, m, d] = parts;
  const targetDate = new Date(y, m - 1, d);
  const tParts = todayStr.split('-').map(Number);
  const base = new Date(tParts[0], tParts[1] - 1, tParts[2]);
  const diffDays = Math.round((targetDate.getTime() - base.getTime()) / 86400000);
  const tone: 'overdue' | 'today' | 'upcoming' | 'none' = isDone
    ? 'none'
    : diffDays < 0
    ? 'overdue'
    : diffDays === 0
    ? 'today'
    : 'upcoming';

  if (diffDays === 0) return { label: dir === 'rtl' ? 'اليوم' : 'Today', tone };
  if (diffDays === -1) return { label: dir === 'rtl' ? 'أمس' : 'Yesterday', tone };
  if (diffDays === 1) return { label: dir === 'rtl' ? 'غداً' : 'Tomorrow', tone };
  try {
    const label = targetDate.toLocaleDateString(dir === 'rtl' ? 'ar-EG' : 'en-US', {
      month: 'numeric',
      day: 'numeric',
      year: '2-digit',
    });
    return { label, tone };
  } catch {
    return { label: dueDate, tone };
  }
}

export interface WorkTaskGroup {
  key: string;
  label: string;
  color: string;
  softBg: string;
  columnTint?: string;
  statusCategory?: WorkStatusCategory;
  tasks: LifeTask[];
  totalEstimatedMinutes: number;
  totalTrackedMinutes: number;
  totalBillableAmount: number;
  currency: string;
  isStatusBadge?: boolean;
}

const STATUS_COLUMN_TINT: Record<TaskStatus, string> = {
  TODO: 'var(--cu-col-todo-bg)',
  IN_PROGRESS: 'var(--cu-col-in-progress-bg)',
  WAITING: 'var(--cu-col-waiting-bg)',
  IN_REVIEW: 'var(--cu-col-in-review-bg)',
  DONE: 'var(--cu-col-done-bg)',
};

export function getBlockedByCount(task: LifeTask, taskMap: Map<string, LifeTask>): number {
  const deps = task.dependsOnTaskIds;
  if (!Array.isArray(deps) || deps.length === 0) return 0;
  let count = 0;
  for (const depId of deps) {
    const dep = taskMap.get(depId);
    if (dep && normalizeTaskStatus(dep) !== 'DONE') count += 1;
  }
  return count;
}

export function getBlockingTasks(task: LifeTask, allTasks: LifeTask[]): LifeTask[] {
  return allTasks.filter(
    (other) => other.id !== task.id && Array.isArray(other.dependsOnTaskIds) && other.dependsOnTaskIds.includes(task.id)
  );
}

export function isSharedScope(scope: WorkScope): boolean {
  return (
    scope.type === 'shared_workspace' ||
    scope.type === 'shared_workstream' ||
    scope.type === 'shared_folder' ||
    scope.type === 'shared_project'
  );
}

export function formatBoardDateRange(startDate?: string, dueDate?: string): string {
  if (!startDate && !dueDate) return '';
  if (startDate && dueDate && startDate !== dueDate) {
    return `${formatShortDueDate(startDate)} - ${formatShortDueDate(dueDate)}`;
  }
  return formatShortDueDate(dueDate || startDate);
}

export function buildProjectMap(projects: LifeProject[]): Map<string, LifeProject> {
  return new Map(projects.map((p) => [p.id, p]));
}

export function buildWorkstreamMap(workstreams: Workstream[]): Map<string, Workstream> {
  return new Map(workstreams.map((w) => [w.id, w]));
}

export function resolveTaskWorkstreamId(
  task: LifeTask,
  projectMap: Map<string, LifeProject>
): string | undefined {
  if (task.workstreamId) return task.workstreamId;
  if (task.projectId) return projectMap.get(task.projectId)?.workstreamId;
  return undefined;
}

export function getTaskTrackedMinutes(task: LifeTask): number {
  if (Array.isArray(task.focusSessions) && task.focusSessions.length > 0) {
    return deriveActualMinutesFromSessions(task.focusSessions);
  }
  return typeof task.actualMinutes === 'number' && Number.isFinite(task.actualMinutes)
    ? task.actualMinutes
    : 0;
}

export function computeSidebarCounts(
  tasks: LifeTask[],
  projects: LifeProject[],
  todayStr: string = getLocalDateString()
): SidebarCounts {
  const projectMap = buildProjectMap(projects);
  const byWorkstream = new Map<string, number>();
  const byFolder = new Map<string, number>();
  const byProject = new Map<string, number>();
  let totalActive = 0;
  let today = 0;
  let overdue = 0;
  let waiting = 0;
  let favorites = 0;
  let unassigned = 0;

  for (const t of tasks) {
    const status = normalizeTaskStatus(t);
    if (status === 'WAITING') {
      waiting += 1;
    }
    if (status === 'DONE') continue;

    totalActive += 1;
    if (t.dueDate === todayStr) today += 1;
    if (t.dueDate && t.dueDate < todayStr) overdue += 1;
    if (t.isFavorite) favorites += 1;

    if (t.projectId) {
      byProject.set(t.projectId, (byProject.get(t.projectId) ?? 0) + 1);
      const fldId = projectMap.get(t.projectId)?.folderId;
      if (fldId) {
        byFolder.set(fldId, (byFolder.get(fldId) ?? 0) + 1);
      }
    }
    const wsId = resolveTaskWorkstreamId(t, projectMap);
    if (wsId) {
      byWorkstream.set(wsId, (byWorkstream.get(wsId) ?? 0) + 1);
    } else if (!t.projectId) {
      unassigned += 1;
    }
  }

  return {
    totalActive,
    today,
    overdue,
    waiting,
    favorites,
    unassigned,
    byWorkstream,
    byFolder,
    byProject,
  };
}

export function serializeWorkScope(scope: WorkScope): string {
  if (isSharedScope(scope)) return JSON.stringify({ type: 'all' });
  return JSON.stringify(scope);
}

export function parseStoredWorkScope(raw: string | null): WorkScope {
  if (!raw) return { type: 'all' };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { type: 'all' };
    const candidate = parsed as Record<string, unknown>;
    switch (candidate.type) {
      case 'all':
      case 'daily_plan':
      case 'today':
      case 'overdue':
      case 'waiting':
      case 'favorites':
      case 'unassigned':
        return { type: candidate.type };
      case 'workstream':
        if (typeof candidate.workstreamId === 'string' && candidate.workstreamId.length > 0) {
          return { type: 'workstream', workstreamId: candidate.workstreamId };
        }
        return { type: 'all' };
      case 'folder':
        if (typeof candidate.folderId === 'string' && candidate.folderId.length > 0) {
          return { type: 'folder', folderId: candidate.folderId };
        }
        return { type: 'all' };
      case 'project':
        if (typeof candidate.projectId === 'string' && candidate.projectId.length > 0) {
          return { type: 'project', projectId: candidate.projectId };
        }
        return { type: 'all' };
      default:
        return { type: 'all' };
    }
  } catch {
    return { type: 'all' };
  }
}

export function resolveValidWorkScope(
  scope: WorkScope,
  workstreams: Workstream[],
  projects: LifeProject[],
  folders?: WorkFolder[]
): WorkScope {
  if (scope.type === 'workstream') {
    return workstreams.some((ws) => ws.id === scope.workstreamId) ? scope : { type: 'all' };
  }
  if (scope.type === 'folder') {
    if (!folders) return { type: 'all' };
    return folders.some((f) => f.id === scope.folderId) ? scope : { type: 'all' };
  }
  if (scope.type === 'project') {
    return projects.some((p) => p.id === scope.projectId) ? scope : { type: 'all' };
  }
  return scope;
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return baseIso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function matchesFilterRule(
  task: LifeTask,
  rule: WorkFilterRule,
  today: string,
  customStatuses?: WorkCustomStatus[],
  taskStatusOverrides?: Record<string, string>,
  customFields?: WorkCustomFieldDef[]
): boolean {
  const { field, operator, values } = rule;

  if (field.startsWith('cf:')) {
    const fieldId = field.slice(3);
    const cf = customFields?.find((f) => f.id === fieldId);
    if (!cf) return true;

    if (cf.type === 'money' || cf.type === 'number' || cf.type === 'formula') {
      const val = evaluateCustomFieldNumericValue(cf, task, customFields ?? []);
      if (operator === 'is_set') return val !== null;
      if (operator === 'is_not_set') return val === null;
      const rawTarget = (values[0] ?? '').replace(/,/g, '').trim();
      if (!rawTarget) return true;
      const target = Number(rawTarget);
      if (!Number.isFinite(target)) return true;
      if (operator === 'is') return val !== null && Math.abs(val - target) < 1e-6;
      if (operator === 'is_not') return val === null || Math.abs(val - target) >= 1e-6;
      if (operator === 'gt') return val !== null && val > target;
      if (operator === 'lt') return val !== null && val < target;
      return true;
    }

    if (cf.type === 'checkbox') {
      const checked = task.customFieldValues?.[cf.id] === true;
      if (operator === 'is_set') return checked;
      if (operator === 'is_not_set') return !checked;
      if (values.length === 0) return true;
      const hit = values.some((v) => (v === 'true' ? checked : !checked));
      return operator === 'is_not' ? !hit : hit;
    }

    if (cf.type === 'dropdown') {
      const sel = typeof task.customFieldValues?.[cf.id] === 'string' ? (task.customFieldValues[cf.id] as string) : '';
      if (operator === 'is_set') return Boolean(sel);
      if (operator === 'is_not_set') return !sel;
      if (values.length === 0) return true;
      const hit = values.includes(sel);
      return operator === 'is_not' ? !hit : hit;
    }

    const str =
      typeof task.customFieldValues?.[cf.id] === 'string'
        ? (task.customFieldValues[cf.id] as string).trim().toLowerCase()
        : '';
    if (operator === 'is_set') return str.length > 0;
    if (operator === 'is_not_set') return str.length === 0;
    const q = (values[0] ?? '').trim().toLowerCase();
    if (!q) return true;
    const hit = str.includes(q);
    return operator === 'is_not' ? !hit : hit;
  }

  if (field === 'status') {
    const taskStatusKey =
      customStatuses && customStatuses.length > 0
        ? resolveTaskStatusKey(task, customStatuses, taskStatusOverrides ?? {})
        : normalizeTaskStatus(task);
    const hit = values.includes(taskStatusKey);
    return operator === 'is_not' ? !hit : hit;
  }

  if (field === 'tags') {
    const taskTags = task.tags ?? [];
    if (operator === 'is_set') return taskTags.length > 0;
    if (operator === 'is_not_set') return taskTags.length === 0;
    const hit = values.some((v) => taskTags.includes(v));
    return operator === 'is_not' ? !hit : hit;
  }

  if (field === 'dueDate') {
    if (operator === 'is_set') return Boolean(task.dueDate);
    if (operator === 'is_not_set') return !task.dueDate;
    const tomorrow = shiftIsoDate(today, 1);
    const nextWeek = shiftIsoDate(today, 7);
    const status = normalizeTaskStatus(task);
    const due = task.dueDate;
    const hit = values.some((preset) => {
      if (!due) return false;
      if (preset === 'today') return due === today;
      if (preset === 'tomorrow') return due === tomorrow;
      if (preset === 'overdue') return status !== 'DONE' && due < today;
      if (preset === 'this_week') return due >= today && due <= nextWeek;
      if (preset === 'upcoming') return due > today;
      return false;
    });
    return operator === 'is_not' ? !hit : hit;
  }

  if (field === 'priority') {
    if (operator === 'is_set') return Boolean(task.priority);
    if (operator === 'is_not_set') return !task.priority;
    const p = task.priority || 'medium';
    const hit = values.includes(p);
    return operator === 'is_not' ? !hit : hit;
  }

  if (field === 'assignee') {
    const resolved = resolveTaskAssignees(task);
    if (operator === 'is_set') return resolved.length > 0;
    if (operator === 'is_not_set') return resolved.length === 0;
    const hit = taskMatchesAssigneeIds(task, values);
    return operator === 'is_not' ? !hit : hit;
  }

  // archived
  const isArch = Boolean(task.isArchived);
  const hit = values.some((v) => (v === 'true' ? isArch : !isArch));
  return operator === 'is_not' ? !hit : hit;
}

export function filterWorkTasks(
  tasks: LifeTask[],
  projects: LifeProject[],
  scope: WorkScope,
  filters: WorkFilterState,
  options?: {
    excludeCalendarOnlyTypes?: boolean;
    todayStr?: string;
    currentUserId?: string | null;
    customStatuses?: WorkCustomStatus[];
    taskStatusOverrides?: Record<string, string>;
    customFields?: WorkCustomFieldDef[];
  }
): LifeTask[] {
  const projectMap = buildProjectMap(projects);
  const query = filters.searchQuery.trim().toLowerCase();
  const today = options?.todayStr ?? getLocalDateString();
  const currentUserId = options?.currentUserId ?? null;
  const activeRules = (filters.rules ?? []).filter(isFilterRuleActive);
  const hasArchivedRule = activeRules.some((r) => r.field === 'archived');
  const matchMode = filters.rulesMatch === 'or' ? 'or' : 'and';

  return tasks.filter((task) => {
    if (
      options?.excludeCalendarOnlyTypes &&
      (task.calendarItemType === 'event' || task.calendarItemType === 'reminder')
    ) {
      return false;
    }

    if (!hasArchivedRule && !filters.showArchived && task.isArchived) return false;

    const status = normalizeTaskStatus(task);
    if (!filters.showCompleted && status === 'DONE') return false;

    if (activeRules.length > 0) {
      const ruleMatches =
        matchMode === 'or'
          ? activeRules.some((rule) =>
              matchesFilterRule(task, rule, today, options?.customStatuses, options?.taskStatusOverrides, options?.customFields)
            )
          : activeRules.every((rule) =>
              matchesFilterRule(task, rule, today, options?.customStatuses, options?.taskStatusOverrides, options?.customFields)
            );
      if (!ruleMatches) return false;
    }

    if (filters.statuses && filters.statuses.length > 0 && !filters.statuses.includes(status)) {
      return false;
    }

    if (filters.priorities && filters.priorities.length > 0) {
      if (!filters.priorities.includes(task.priority || 'medium')) return false;
    } else if (filters.priority !== 'all' && task.priority !== filters.priority) {
      return false;
    }

    if (filters.tags && filters.tags.length > 0) {
      const taskTags = task.tags ?? [];
      if (!filters.tags.some((tag) => taskTags.includes(tag))) return false;
    }

    if (filters.dueFilter && filters.dueFilter !== 'all') {
      if (filters.dueFilter === 'no_date' && task.dueDate) return false;
      if (filters.dueFilter === 'overdue' && (status === 'DONE' || !task.dueDate || task.dueDate >= today)) {
        return false;
      }
      if (filters.dueFilter === 'today' && task.dueDate !== today) return false;
      if (filters.dueFilter === 'upcoming' && (!task.dueDate || task.dueDate <= today)) return false;
    }

    if (filters.meMode && currentUserId) {
      if (!taskMatchesAssigneeIds(task, [currentUserId])) return false;
    }

    if (filters.assigneeIds && filters.assigneeIds.length > 0) {
      if (!taskMatchesAssigneeIds(task, filters.assigneeIds)) return false;
    }

    // Scope filtering
    if (scope.type === 'today') {
      if (task.dueDate !== today) return false;
    } else if (scope.type === 'overdue') {
      if (status === 'DONE' || !task.dueDate || task.dueDate >= today) return false;
    } else if (scope.type === 'waiting') {
      if (status !== 'WAITING') return false;
    } else if (scope.type === 'favorites') {
      if (!task.isFavorite) return false;
    } else if (scope.type === 'project') {
      if (task.projectId !== scope.projectId) return false;
    } else if (scope.type === 'folder') {
      const fldId = task.projectId ? projectMap.get(task.projectId)?.folderId : undefined;
      if (fldId !== scope.folderId) return false;
    } else if (scope.type === 'workstream') {
      const wsId = resolveTaskWorkstreamId(task, projectMap);
      if (wsId !== scope.workstreamId) return false;
    } else if (scope.type === 'unassigned') {
      const wsId = resolveTaskWorkstreamId(task, projectMap);
      if (task.projectId || wsId) return false;
    }

    // Search query across title, description, subtasks, tags
    if (query) {
      const inTitle = task.title.toLowerCase().includes(query);
      const inDesc = task.description?.toLowerCase().includes(query) ?? false;
      const inSubtasks = (task.subtasks ?? []).some((st) => st.title.toLowerCase().includes(query));
      const inTags = (task.tags ?? []).some((tag) => tag.toLowerCase().includes(query));
      if (!inTitle && !inDesc && !inSubtasks && !inTags) return false;
    }

    return true;
  });
}

export function sortTasksForColumn(tasks: LifeTask[]): LifeTask[] {
  return [...tasks].sort((a, b) => {
    const orderA = typeof a.boardOrder === 'number' ? a.boardOrder : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b.boardOrder === 'number' ? b.boardOrder : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function summarizeGroupTasks(
  tasks: LifeTask[],
  projectMap: Map<string, LifeProject>,
  workstreamMap: Map<string, Workstream>
): {
  totalEstimatedMinutes: number;
  totalTrackedMinutes: number;
  totalBillableAmount: number;
  currency: string;
} {
  let totalEstimatedMinutes = 0;
  let totalTrackedMinutes = 0;
  let totalBillableAmount = 0;
  let currency = 'EGP';

  for (const task of tasks) {
    totalEstimatedMinutes += task.estimatedMinutes ?? 0;
    const tracked = getTaskTrackedMinutes(task);
    totalTrackedMinutes += tracked;
    const rateInfo = getEffectiveHourlyRate(task, projectMap, workstreamMap);
    if (rateInfo && tracked > 0) {
      totalBillableAmount += computeBillableAmount(tracked, rateInfo.rate);
      currency = rateInfo.currency;
    }
  }

  return {
    totalEstimatedMinutes,
    totalTrackedMinutes,
    totalBillableAmount,
    currency,
  };
}

export function groupTasks(
  tasks: LifeTask[],
  projects: LifeProject[],
  workstreams: Workstream[],
  groupBy: WorkListGroupBy | WorkBoardGroupBy,
  options?: {
    includeEmptyGroups?: boolean;
    direction?: 'asc' | 'desc';
    participantNames?: Record<string, string>;
    currentUserId?: string | null;
    dir?: 'ltr' | 'rtl';
    todayStr?: string;
    customStatuses?: WorkCustomStatus[];
    taskStatusOverrides?: Record<string, string>;
    customFields?: WorkCustomFieldDef[];
  }
): WorkTaskGroup[] {
  const projectMap = buildProjectMap(projects);
  const workstreamMap = buildWorkstreamMap(workstreams);
  const includeEmpty = options?.includeEmptyGroups ?? true;
  const dir = options?.dir ?? 'rtl';
  const direction = options?.direction ?? 'asc';
  const todayStr = options?.todayStr ?? getLocalDateString();
  const finalize = (groups: WorkTaskGroup[]): WorkTaskGroup[] =>
    direction === 'desc' ? [...groups].reverse() : groups;

  if (typeof groupBy === 'string' && groupBy.startsWith('cf:')) {
    const fieldId = groupBy.slice(3);
    const cf = options?.customFields?.find((f) => f.id === fieldId);
    if (cf) {
      if (cf.type === 'dropdown') {
        const opts = cf.options ?? [];
        const buckets = new Map<string, LifeTask[]>();
        for (const opt of opts) buckets.set(opt.id, []);
        buckets.set('__unset__', []);
        for (const task of tasks) {
          const val = task.customFieldValues?.[cf.id];
          const key = typeof val === 'string' && buckets.has(val) ? val : '__unset__';
          buckets.get(key)?.push(task);
        }
        const groups: WorkTaskGroup[] = opts.map((opt) => {
          const sorted = sortTasksForColumn(buckets.get(opt.id) ?? []);
          return {
            key: opt.id,
            label: opt.label,
            color: opt.color,
            softBg: statusColorToSoftBg(opt.color),
            tasks: sorted,
            ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
          };
        });
        const unsetTasks = sortTasksForColumn(buckets.get('__unset__') ?? []);
        if (includeEmpty || unsetTasks.length > 0) {
          groups.push({
            key: '__unset__',
            label: dir === 'rtl' ? 'غير محدد' : 'Unset',
            color: '#87909e',
            softBg: 'var(--cu-status-todo-soft)',
            tasks: unsetTasks,
            ...summarizeGroupTasks(unsetTasks, projectMap, workstreamMap),
          });
        }
        return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
      }

      if (cf.type === 'checkbox') {
        const yesTasks = sortTasksForColumn(
          tasks.filter((t) => t.customFieldValues?.[cf.id] === true)
        );
        const noTasks = sortTasksForColumn(
          tasks.filter((t) => t.customFieldValues?.[cf.id] !== true)
        );
        const groups: WorkTaskGroup[] = [
          {
            key: 'true',
            label: dir === 'rtl' ? `${cf.name}: نعم` : `${cf.name}: Checked`,
            color: '#10b981',
            softBg: statusColorToSoftBg('#10b981'),
            tasks: yesTasks,
            ...summarizeGroupTasks(yesTasks, projectMap, workstreamMap),
          },
          {
            key: 'false',
            label: dir === 'rtl' ? `${cf.name}: لا` : `${cf.name}: Unchecked`,
            color: '#87909e',
            softBg: 'var(--cu-status-todo-soft)',
            tasks: noTasks,
            ...summarizeGroupTasks(noTasks, projectMap, workstreamMap),
          },
        ];
        return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
      }

      // text / phone_url / money / number / formula
      const buckets = new Map<string, LifeTask[]>();
      for (const task of tasks) {
        const raw = task.customFieldValues?.[cf.id];
        const key =
          typeof raw === 'string' && raw.trim()
            ? raw.trim()
            : typeof raw === 'number' && Number.isFinite(raw)
            ? String(raw)
            : '__unset__';
        const arr = buckets.get(key) ?? [];
        arr.push(task);
        buckets.set(key, arr);
      }
      const keys = [...buckets.keys()].sort((a, b) => {
        if (a === '__unset__') return 1;
        if (b === '__unset__') return -1;
        return a.localeCompare(b, undefined, { numeric: true });
      });
      const groups: WorkTaskGroup[] = keys.map((key) => {
        const sorted = sortTasksForColumn(buckets.get(key) ?? []);
        return {
          key,
          label: key === '__unset__' ? (dir === 'rtl' ? 'غير محدد' : 'Unset') : key,
          color: key === '__unset__' ? '#87909e' : '#6366f1',
          softBg:
            key === '__unset__'
              ? 'var(--cu-status-todo-soft)'
              : statusColorToSoftBg('#6366f1'),
          tasks: sorted,
          ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
        };
      });
      return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
    }
  }

  if (groupBy === 'none') {
    const sorted = sortTasksForColumn(tasks);
    if (!includeEmpty && sorted.length === 0) return [];
    return [
      {
        key: '__all__',
        label: dir === 'rtl' ? 'كل المهام' : 'All Tasks',
        color: 'var(--cu-accent)',
        softBg: 'var(--cu-accent-soft)',
        tasks: sorted,
        ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
      },
    ];
  }

  if (groupBy === 'status') {
    const customList = options?.customStatuses;
    const overrideMap = options?.taskStatusOverrides ?? {};
    if (customList && customList.length > 0) {
      const buckets = new Map<string, LifeTask[]>();
      for (const s of customList) buckets.set(s.id, []);
      for (const task of tasks) {
        const key = resolveTaskStatusKey(task, customList, overrideMap);
        buckets.get(key)?.push(task);
      }
      return finalize(
        customList
          .map((meta) => {
            const sorted = sortTasksForColumn(buckets.get(meta.id) ?? []);
            const defaultMatch = DEFAULT_WORKSPACE_STATUSES.find((d) => d.id === meta.id);
            const usesCustomColor = !defaultMatch || defaultMatch.color.toLowerCase() !== meta.color.toLowerCase();
            const tint =
              !usesCustomColor && meta.id in STATUS_COLUMN_TINT
                ? STATUS_COLUMN_TINT[meta.id as TaskStatus]
                : statusColorToColumnTint(meta.color);
            return {
              key: meta.id,
              label: meta.label,
              color: meta.color,
              softBg: statusColorToSoftBg(meta.color),
              columnTint: tint,
              statusCategory: meta.category,
              tasks: sorted,
              isStatusBadge: true,
              ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
            };
          })
          .filter((g) => includeEmpty || g.tasks.length > 0)
      );
    }

    const buckets = new Map<TaskStatus, LifeTask[]>();
    for (const s of CLICKUP_STATUSES) buckets.set(s.key, []);
    for (const task of tasks) {
      const status = normalizeTaskStatus(task);
      buckets.get(status)?.push(task);
    }
    return finalize(
      CLICKUP_STATUSES.map((meta) => {
        const sorted = sortTasksForColumn(buckets.get(meta.key) ?? []);
        return {
          key: meta.key,
          label: dir === 'rtl' ? meta.labelAr : meta.labelEn,
          color: meta.color,
          softBg: meta.softBg,
          columnTint: STATUS_COLUMN_TINT[meta.key],
          statusCategory: (meta.key === 'TODO' ? 'not_started' : meta.key === 'DONE' ? 'closed' : 'active') as WorkStatusCategory,
          tasks: sorted,
          isStatusBadge: true,
          ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
        };
      }).filter((g) => includeEmpty || g.tasks.length > 0)
    );
  }

  if (groupBy === 'priority') {
    const buckets = new Map<TaskPriority, LifeTask[]>();
    for (const p of CLICKUP_PRIORITIES) buckets.set(p.key, []);
    for (const task of tasks) {
      const p: TaskPriority = task.priority || 'medium';
      buckets.get(p)?.push(task);
    }
    return finalize(
      CLICKUP_PRIORITIES.map((meta) => {
        const sorted = sortTasksForColumn(buckets.get(meta.key) ?? []);
        return {
          key: meta.key,
          label: dir === 'rtl' ? meta.labelAr : meta.labelEn,
          color: meta.color,
          softBg: meta.softBg,
          tasks: sorted,
          isStatusBadge: false,
          ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
        };
      }).filter((g) => includeEmpty || g.tasks.length > 0)
    );
  }

  if (groupBy === 'assignee') {
    const buckets = new Map<string, LifeTask[]>();
    const externalNames: Record<string, string> = {};
    for (const task of tasks) {
      const resolved = resolveTaskAssignees(task);
      const first = resolved[0];
      const key = first?.id || '__unassigned__';
      if (first?.name) externalNames[first.id] = first.name;
      const arr = buckets.get(key) ?? [];
      arr.push(task);
      buckets.set(key, arr);
    }
    const participantNames = options?.participantNames ?? {};
    const currentUserId = options?.currentUserId ?? null;
    const keys = [...buckets.keys()].sort((a, b) => {
      if (a === '__unassigned__') return 1;
      if (b === '__unassigned__') return -1;
      if (a === currentUserId) return -1;
      if (b === currentUserId) return 1;
      return (participantNames[a] ?? externalNames[a] ?? a).localeCompare(
        participantNames[b] ?? externalNames[b] ?? b
      );
    });
    const groups: WorkTaskGroup[] = keys.map((key) => {
      const sorted = sortTasksForColumn(buckets.get(key) ?? []);
      const label =
        key === '__unassigned__'
          ? dir === 'rtl'
            ? 'غير معيّن'
            : 'Unassigned'
          : key === currentUserId
          ? participantNames[key] || (dir === 'rtl' ? 'أنا' : 'Me')
          : participantNames[key] || externalNames[key] || (dir === 'rtl' ? 'عضو' : 'Member');
      return {
        key,
        label,
        color: key === '__unassigned__' ? '#87909e' : 'var(--cu-accent)',
        softBg: key === '__unassigned__' ? 'var(--cu-status-todo-soft)' : 'var(--cu-accent-soft)',
        tasks: sorted,
        ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
      };
    });
    return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
  }

  if (groupBy === 'tags') {
    const buckets = new Map<string, LifeTask[]>();
    for (const task of tasks) {
      const firstTag = (task.tags ?? []).find((t) => t.trim().length > 0)?.trim();
      const key = firstTag || '__untagged__';
      const arr = buckets.get(key) ?? [];
      arr.push(task);
      buckets.set(key, arr);
    }
    const keys = [...buckets.keys()].sort((a, b) => {
      if (a === '__untagged__') return 1;
      if (b === '__untagged__') return -1;
      return a.localeCompare(b);
    });
    const groups: WorkTaskGroup[] = keys.map((key) => {
      const sorted = sortTasksForColumn(buckets.get(key) ?? []);
      return {
        key,
        label: key === '__untagged__' ? (dir === 'rtl' ? 'بدون وسم' : 'No tag') : `#${key}`,
        color: key === '__untagged__' ? '#87909e' : '#3b82f6',
        softBg: key === '__untagged__' ? 'var(--cu-status-todo-soft)' : 'rgba(59, 130, 246, 0.12)',
        tasks: sorted,
        ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
      };
    });
    return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
  }

  if (groupBy === 'dueDate') {
    const order: Array<{ key: string; labelEn: string; labelAr: string; color: string; softBg: string }> = [
      { key: 'overdue', labelEn: 'Overdue', labelAr: 'متأخرة', color: '#e53935', softBg: 'rgba(229, 57, 53, 0.12)' },
      { key: 'today', labelEn: 'Today', labelAr: 'اليوم', color: '#f59e0b', softBg: 'rgba(245, 158, 11, 0.12)' },
      { key: 'upcoming', labelEn: 'Upcoming', labelAr: 'قادمة', color: '#3b82f6', softBg: 'rgba(59, 130, 246, 0.12)' },
      { key: 'no_date', labelEn: 'No date', labelAr: 'بدون تاريخ', color: '#87909e', softBg: 'var(--cu-status-todo-soft)' },
    ];
    const buckets = new Map<string, LifeTask[]>();
    for (const o of order) buckets.set(o.key, []);
    for (const task of tasks) {
      const isDone = normalizeTaskStatus(task) === 'DONE';
      if (!task.dueDate) buckets.get('no_date')?.push(task);
      else if (!isDone && task.dueDate < todayStr) buckets.get('overdue')?.push(task);
      else if (task.dueDate === todayStr) buckets.get('today')?.push(task);
      else buckets.get('upcoming')?.push(task);
    }
    return finalize(
      order
        .map((meta) => {
          const sorted = sortTasksForColumn(buckets.get(meta.key) ?? []);
          return {
            key: meta.key,
            label: dir === 'rtl' ? meta.labelAr : meta.labelEn,
            color: meta.color,
            softBg: meta.softBg,
            tasks: sorted,
            ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
          };
        })
        .filter((g) => includeEmpty || g.tasks.length > 0)
    );
  }

  if (groupBy === 'workstream') {
    const buckets = new Map<string, LifeTask[]>();
    for (const ws of workstreams) buckets.set(ws.id, []);
    buckets.set('__none__', []);

    for (const task of tasks) {
      const wsId = resolveTaskWorkstreamId(task, projectMap);
      const key = wsId && workstreamMap.has(wsId) ? wsId : '__none__';
      const arr = buckets.get(key) ?? [];
      arr.push(task);
      buckets.set(key, arr);
    }

    const groups: WorkTaskGroup[] = workstreams.map((ws) => {
      const sorted = sortTasksForColumn(buckets.get(ws.id) ?? []);
      return {
        key: ws.id,
        label: ws.icon ? `${ws.icon} ${ws.name}` : ws.name,
        color: ws.color,
        softBg: 'rgba(123, 104, 238, 0.12)',
        tasks: sorted,
        ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
      };
    });

    const unassigned = sortTasksForColumn(buckets.get('__none__') ?? []);
    if (includeEmpty || unassigned.length > 0) {
      groups.push({
        key: '__none__',
        label: dir === 'rtl' ? 'بدون جهة عمل' : 'No Space',
        color: '#87909e',
        softBg: 'var(--cu-status-todo-soft)',
        tasks: unassigned,
        ...summarizeGroupTasks(unassigned, projectMap, workstreamMap),
      });
    }

    return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
  }

  // groupBy === 'project'
  const buckets = new Map<string, LifeTask[]>();
  for (const p of projects) buckets.set(p.id, []);
  buckets.set('__none__', []);

  for (const task of tasks) {
    const key = task.projectId && projectMap.has(task.projectId) ? task.projectId : '__none__';
    const arr = buckets.get(key) ?? [];
    arr.push(task);
    buckets.set(key, arr);
  }

  const groups: WorkTaskGroup[] = projects.map((project) => {
    const ws = project.workstreamId ? workstreamMap.get(project.workstreamId) : undefined;
    const sorted = sortTasksForColumn(buckets.get(project.id) ?? []);
    return {
      key: project.id,
      label: project.title,
      color: project.color || ws?.color || '#3b82f6',
      softBg: 'rgba(59, 130, 246, 0.12)',
      tasks: sorted,
      ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
    };
  });

  const unassigned = sortTasksForColumn(buckets.get('__none__') ?? []);
  if (includeEmpty || unassigned.length > 0) {
    groups.push({
      key: '__none__',
      label: dir === 'rtl' ? 'مهام عامة بدون مشروع' : 'No List',
      color: '#87909e',
      softBg: 'var(--cu-status-todo-soft)',
      tasks: unassigned,
      ...summarizeGroupTasks(unassigned, projectMap, workstreamMap),
    });
  }

  return finalize(groups.filter((g) => includeEmpty || g.tasks.length > 0));
}

const PRIORITY_SORT_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function sortTasksByColumn(
  tasks: LifeTask[],
  sortBy: string | null | undefined,
  sortDirection: 'asc' | 'desc' = 'asc',
  customFields: WorkCustomFieldDef[] = [],
  options?: {
    statusList?: WorkCustomStatus[];
    taskStatusOverrides?: Record<string, string>;
    projectMap?: Map<string, LifeProject>;
    participantNames?: Record<string, string>;
  }
): LifeTask[] {
  if (!sortBy) return tasks;
  const dirMul = sortDirection === 'desc' ? -1 : 1;

  const getSortValue = (task: LifeTask): string | number | null => {
    if (sortBy.startsWith('cf:')) {
      const cf = customFields.find((f) => f.id === sortBy.slice(3));
      if (!cf) return null;
      if (cf.type === 'money' || cf.type === 'number' || cf.type === 'formula') {
        return evaluateCustomFieldNumericValue(cf, task, customFields);
      }
      if (cf.type === 'checkbox') {
        return task.customFieldValues?.[cf.id] === true ? 1 : 0;
      }
      if (cf.type === 'dropdown') {
        const val = task.customFieldValues?.[cf.id];
        if (typeof val !== 'string' || !val) return null;
        return cf.options?.find((o) => o.id === val)?.label ?? val;
      }
      const str = task.customFieldValues?.[cf.id];
      return typeof str === 'string' && str.trim() ? str.trim().toLowerCase() : null;
    }

    switch (sortBy) {
      case 'name':
        return task.title.toLowerCase();
      case 'status': {
        if (options?.statusList && options.statusList.length > 0) {
          const key = resolveTaskStatusKey(
            task,
            options.statusList,
            options.taskStatusOverrides ?? {}
          );
          const idx = options.statusList.findIndex((s) => s.id === key);
          return idx >= 0 ? idx : options.statusList.length;
        }
        return CLICKUP_STATUSES.findIndex((s) => s.key === normalizeTaskStatus(task));
      }
      case 'priority':
        return PRIORITY_SORT_RANK[task.priority || 'medium'] ?? 2;
      case 'dueDate':
        return task.dueDate || null;
      case 'startDate':
        return task.startDate || null;
      case 'deadline':
        return task.deadlineAt || null;
      case 'assignee': {
        const first = resolveTaskAssignees(task)[0];
        if (!first) return null;
        return (options?.participantNames?.[first.id] || first.name || first.id).toLowerCase();
      }
      case 'estimate':
        return typeof task.estimatedMinutes === 'number' && Number.isFinite(task.estimatedMinutes)
          ? task.estimatedMinutes
          : null;
      case 'tracked':
        return typeof task.actualMinutes === 'number' && Number.isFinite(task.actualMinutes)
          ? task.actualMinutes
          : null;
      case 'progress':
        return computeTaskAutoProgress(task).percent;
      case 'subtasksCount':
        return (task.subtasks ?? []).length;
      case 'attachmentsCount':
        return (task.attachments ?? []).length;
      case 'dependencies':
        return (task.dependsOnTaskIds ?? []).length;
      case 'tags': {
        const firstTag = (task.tags ?? []).find((t) => t.trim().length > 0);
        return firstTag ? firstTag.toLowerCase() : null;
      }
      case 'recurring':
        return task.isRecurring ? task.recurrenceRule || 'recurring' : null;
      case 'project':
        return task.projectId
          ? options?.projectMap?.get(task.projectId)?.title?.toLowerCase() || null
          : null;
      default:
        return null;
    }
  };

  return [...tasks].sort((a, b) => {
    const va = getSortValue(a);
    const vb = getSortValue(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1; // Always push empty/null values last
    if (vb === null) return -1;
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * dirMul;
    }
    return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dirMul;
  });
}

export interface KanbanDropResult {
  patch: Partial<LifeTask>;
  shouldPromptWaiting: boolean;
  reorderedSiblings: Array<{ id: string; boardOrder: number }>;
}

/**
 * Computes deterministic boardOrder values (multiples of 1000) and field updates
 * when dragging a task inside or across Kanban columns.
 */
export function computeKanbanDropPatch(
  task: LifeTask,
  targetColumnKey: string,
  targetIndex: number,
  targetColumnTasks: LifeTask[],
  groupBy: WorkBoardGroupBy,
  now: Date = new Date(),
  projectMap?: Map<string, LifeProject>,
  customStatuses?: WorkCustomStatus[]
): KanbanDropResult {
  const withoutMoved = targetColumnTasks.filter((t) => t.id !== task.id);
  const clampedIndex = Math.max(0, Math.min(targetIndex, withoutMoved.length));
  const nextOrderList = [...withoutMoved];
  nextOrderList.splice(clampedIndex, 0, task);

  const reorderedSiblings = nextOrderList.map((item, idx) => ({
    id: item.id,
    boardOrder: (idx + 1) * 1000,
  }));

  const movedOrder = (clampedIndex + 1) * 1000;
  const isoNow = now.toISOString();
  const patch: Partial<LifeTask> = {
    boardOrder: movedOrder,
    updatedAt: isoNow,
  };
  let shouldPromptWaiting = false;

  if (groupBy === 'status') {
    const matchedCustom = customStatuses?.find((s) => s.id === targetColumnKey);
    const targetStatus: TaskStatus = matchedCustom ? matchedCustom.coreStatus : (targetColumnKey as TaskStatus);
    const prevStatus = normalizeTaskStatus(task);
    patch.status = targetStatus;
    if (targetStatus === 'DONE') {
      patch.isCompleted = true;
      patch.completedAt = task.completedAt || isoNow;
    } else {
      patch.isCompleted = false;
      patch.completedAt = undefined;
    }
    if (targetStatus === 'WAITING' && prevStatus !== 'WAITING') {
      shouldPromptWaiting = true;
    }
  } else if (groupBy === 'priority') {
    patch.priority = targetColumnKey as TaskPriority;
  } else if (groupBy === 'workstream') {
    patch.workstreamId = targetColumnKey === '__none__' ? undefined : targetColumnKey;
  } else if (groupBy === 'project') {
    const nextProjectId = targetColumnKey === '__none__' ? undefined : targetColumnKey;
    patch.projectId = nextProjectId;
    patch.sourceType = nextProjectId ? 'project' : 'manual';
    if (nextProjectId) {
      const targetWs = projectMap?.get(nextProjectId)?.workstreamId;
      if (targetWs) patch.workstreamId = targetWs;
    }
  }

  return {
    patch,
    shouldPromptWaiting,
    reorderedSiblings,
  };
}

// ============================================================================
// SUBTASK PURE HELPERS
// ============================================================================

export function getSubtaskStats(task: LifeTask): { completed: number; total: number; percent: number } {
  const list = task.subtasks ?? [];
  const total = list.length;
  const completed = list.filter((s) => s.isCompleted).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percent };
}

export function addSubtask(
  task: LifeTask,
  title: string,
  now: Date = new Date(),
  meta?: { priority?: TaskPriority; dueDate?: string }
): LifeTask {
  const trimmed = title.trim();
  if (!trimmed) return task;
  const current = task.subtasks ?? [];
  const nextOrder = current.reduce((max, st) => Math.max(max, st.order ?? 0), 0) + 1;
  const newSubtask: TaskSubtask = {
    id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: trimmed,
    isCompleted: false,
    order: nextOrder,
    priority: meta?.priority,
    dueDate: meta?.dueDate,
  };
  return {
    ...task,
    subtasks: [...current, newSubtask],
    updatedAt: now.toISOString(),
  };
}

export function updateSubtask(
  task: LifeTask,
  subtaskId: string,
  patch: Partial<TaskSubtask>,
  now: Date = new Date()
): LifeTask {
  const updated = (task.subtasks ?? []).map((st) =>
    st.id === subtaskId ? { ...st, ...patch, id: st.id } : st
  );
  return {
    ...task,
    subtasks: updated,
    updatedAt: now.toISOString(),
  };
}

export function toggleSubtask(task: LifeTask, subtaskId: string, now: Date = new Date()): LifeTask {
  const isoNow = now.toISOString();
  const updated = (task.subtasks ?? []).map((st) => {
    if (st.id !== subtaskId) return st;
    const isCompleted = !st.isCompleted;
    return {
      ...st,
      isCompleted,
      completedAt: isCompleted ? isoNow : undefined,
    };
  });
  return {
    ...task,
    subtasks: updated,
    updatedAt: isoNow,
  };
}

export function updateSubtaskTitle(
  task: LifeTask,
  subtaskId: string,
  title: string,
  now: Date = new Date()
): LifeTask {
  const trimmed = title.trim();
  if (!trimmed) return task;
  const updated = (task.subtasks ?? []).map((st) => (st.id === subtaskId ? { ...st, title: trimmed } : st));
  return {
    ...task,
    subtasks: updated,
    updatedAt: now.toISOString(),
  };
}

export function deleteSubtask(task: LifeTask, subtaskId: string, now: Date = new Date()): LifeTask {
  const updated = (task.subtasks ?? []).filter((st) => st.id !== subtaskId);
  return {
    ...task,
    subtasks: updated.length > 0 ? updated : undefined,
    updatedAt: now.toISOString(),
  };
}

// ============================================================================
// CHECKLIST PURE HELPERS
// ============================================================================

export function getChecklistStats(task: LifeTask): {
  completed: number;
  total: number;
  open: number;
  percent: number;
} {
  const lists = task.checklists ?? [];
  let total = 0;
  let completed = 0;
  for (const cl of lists) {
    for (const item of cl.items ?? []) {
      total += 1;
      if (item.isDone) completed += 1;
    }
  }
  const open = total - completed;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, open, percent };
}

export function addChecklist(
  task: LifeTask,
  title = 'Checklist',
  now: Date = new Date()
): LifeTask {
  const existing = task.checklists ?? [];
  const next: TaskChecklist = {
    id: `cl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: title.trim() || 'Checklist',
    items: [],
  };
  return {
    ...task,
    checklists: [...existing, next],
    updatedAt: now.toISOString(),
  };
}

export function renameChecklist(
  task: LifeTask,
  checklistId: string,
  title: string,
  now: Date = new Date()
): LifeTask {
  const trimmed = title.trim();
  if (!trimmed) return task;
  const updated = (task.checklists ?? []).map((cl) =>
    cl.id === checklistId ? { ...cl, title: trimmed } : cl
  );
  return { ...task, checklists: updated, updatedAt: now.toISOString() };
}

export function deleteChecklist(
  task: LifeTask,
  checklistId: string,
  now: Date = new Date()
): LifeTask {
  const updated = (task.checklists ?? []).filter((cl) => cl.id !== checklistId);
  return {
    ...task,
    checklists: updated.length > 0 ? updated : undefined,
    updatedAt: now.toISOString(),
  };
}

export function addChecklistItem(
  task: LifeTask,
  checklistId: string,
  title: string,
  now: Date = new Date()
): LifeTask {
  const trimmed = title.trim();
  if (!trimmed) return task;
  const updated = (task.checklists ?? []).map((cl) => {
    if (cl.id !== checklistId) return cl;
    return {
      ...cl,
      items: [
        ...(cl.items ?? []),
        {
          id: `ci_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          title: trimmed,
          isDone: false,
        },
      ],
    };
  });
  return { ...task, checklists: updated, updatedAt: now.toISOString() };
}

export function toggleChecklistItem(
  task: LifeTask,
  checklistId: string,
  itemId: string,
  now: Date = new Date()
): LifeTask {
  const updated = (task.checklists ?? []).map((cl) => {
    if (cl.id !== checklistId) return cl;
    return {
      ...cl,
      items: (cl.items ?? []).map((item) =>
        item.id === itemId ? { ...item, isDone: !item.isDone } : item
      ),
    };
  });
  return { ...task, checklists: updated, updatedAt: now.toISOString() };
}

export function deleteChecklistItem(
  task: LifeTask,
  checklistId: string,
  itemId: string,
  now: Date = new Date()
): LifeTask {
  const updated = (task.checklists ?? []).map((cl) => {
    if (cl.id !== checklistId) return cl;
    return {
      ...cl,
      items: (cl.items ?? []).filter((item) => item.id !== itemId),
    };
  });
  return { ...task, checklists: updated, updatedAt: now.toISOString() };
}
