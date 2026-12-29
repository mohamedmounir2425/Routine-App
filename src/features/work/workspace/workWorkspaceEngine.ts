import type {
  LifeProject,
  LifeTask,
  TaskChecklist,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
  WorkFolder,
  Workstream,
} from '../../../types';
import { getLocalDateString } from '../../../utils/dateUtils';
import {
  CLICKUP_PRIORITIES,
  CLICKUP_STATUSES,
  computeBillableAmount,
  formatShortDueDate,
  getEffectiveHourlyRate,
} from '../design/clickupTokens';
import { deriveActualMinutesFromSessions, normalizeTaskStatus } from '../focus/focusEngine';

export type WorkScope =
  | { type: 'all' }
  | { type: 'today' }
  | { type: 'overdue' }
  | { type: 'waiting' }
  | { type: 'favorites' }
  | { type: 'unassigned' }
  | { type: 'workstream'; workstreamId: string }
  | { type: 'folder'; folderId: string }
  | { type: 'project'; projectId: string }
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

export type WorkViewMode = 'list' | 'board' | 'calendar' | 'gantt' | 'dashboard';

export type WorkListGroupBy = 'status' | 'priority' | 'workstream' | 'project';
export type WorkBoardGroupBy = 'status' | 'project' | 'priority' | 'workstream';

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

export interface WorkFilterState {
  searchQuery: string;
  priority: TaskPriority | 'all';
  showCompleted: boolean;
}

export interface WorkTaskGroup {
  key: string;
  label: string;
  color: string;
  softBg: string;
  columnTint?: string;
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

export function filterWorkTasks(
  tasks: LifeTask[],
  projects: LifeProject[],
  scope: WorkScope,
  filters: WorkFilterState,
  options?: { excludeCalendarOnlyTypes?: boolean; todayStr?: string }
): LifeTask[] {
  const projectMap = buildProjectMap(projects);
  const query = filters.searchQuery.trim().toLowerCase();
  const today = options?.todayStr ?? getLocalDateString();

  return tasks.filter((task) => {
    if (
      options?.excludeCalendarOnlyTypes &&
      (task.calendarItemType === 'event' || task.calendarItemType === 'reminder')
    ) {
      return false;
    }

    const status = normalizeTaskStatus(task);
    if (!filters.showCompleted && status === 'DONE') return false;

    if (filters.priority !== 'all' && task.priority !== filters.priority) return false;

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
  options?: { includeEmptyGroups?: boolean }
): WorkTaskGroup[] {
  const projectMap = buildProjectMap(projects);
  const workstreamMap = buildWorkstreamMap(workstreams);
  const includeEmpty = options?.includeEmptyGroups ?? true;

  if (groupBy === 'status') {
    const buckets = new Map<TaskStatus, LifeTask[]>();
    for (const s of CLICKUP_STATUSES) buckets.set(s.key, []);
    for (const task of tasks) {
      const status = normalizeTaskStatus(task);
      buckets.get(status)?.push(task);
    }
    return CLICKUP_STATUSES.map((meta) => {
      const sorted = sortTasksForColumn(buckets.get(meta.key) ?? []);
      return {
        key: meta.key,
        label: meta.labelAr,
        color: meta.color,
        softBg: meta.softBg,
        columnTint: STATUS_COLUMN_TINT[meta.key],
        tasks: sorted,
        isStatusBadge: true,
        ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
      };
    }).filter((g) => includeEmpty || g.tasks.length > 0);
  }

  if (groupBy === 'priority') {
    const buckets = new Map<TaskPriority, LifeTask[]>();
    for (const p of CLICKUP_PRIORITIES) buckets.set(p.key, []);
    for (const task of tasks) {
      const p: TaskPriority = task.priority || 'medium';
      buckets.get(p)?.push(task);
    }
    return CLICKUP_PRIORITIES.map((meta) => {
      const sorted = sortTasksForColumn(buckets.get(meta.key) ?? []);
      return {
        key: meta.key,
        label: meta.labelAr,
        color: meta.color,
        softBg: meta.softBg,
        tasks: sorted,
        isStatusBadge: false,
        ...summarizeGroupTasks(sorted, projectMap, workstreamMap),
      };
    }).filter((g) => includeEmpty || g.tasks.length > 0);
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
        label: 'بدون جهة عمل',
        color: '#87909e',
        softBg: 'var(--cu-status-todo-soft)',
        tasks: unassigned,
        ...summarizeGroupTasks(unassigned, projectMap, workstreamMap),
      });
    }

    return groups.filter((g) => includeEmpty || g.tasks.length > 0);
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
      label: 'مهام عامة بدون مشروع',
      color: '#87909e',
      softBg: 'var(--cu-status-todo-soft)',
      tasks: unassigned,
      ...summarizeGroupTasks(unassigned, projectMap, workstreamMap),
    });
  }

  return groups.filter((g) => includeEmpty || g.tasks.length > 0);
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
  projectMap?: Map<string, LifeProject>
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
    const targetStatus = targetColumnKey as TaskStatus;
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
