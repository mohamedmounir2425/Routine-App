import type {
  DayPlan,
  LifeProject,
  LifeTask,
  TaskPriority,
  Workstream,
} from '../../../types';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { calculateAvailableWorkMinutes } from '../time/workdayTimeEngine';
import {
  buildProjectMap,
  buildWorkstreamMap,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
} from './workWorkspaceEngine';

export interface WorkDailyPlanItem {
  refKey: string;
  task: LifeTask;
  position: number;
  isEssential: boolean;
  addedAt: string;
  workstream?: Workstream;
  project?: LifeProject;
  isDone: boolean;
}

export interface WorkDailyPlanSnapshot {
  todayStr: string;
  activeItems: WorkDailyPlanItem[];
  completedItems: WorkDailyPlanItem[];
  plannedTaskIds: Set<string>;
  totalCount: number;
  activeCount: number;
  completedCount: number;
  activeEstimatedMinutes: number;
  totalEstimatedMinutes: number;
  totalTrackedMinutes: number;
  rolloverTasks: WorkDailyPlanItem[];
  previousPlanDate?: string;
  dueTodayOrOverdueTasks: WorkDailyPlanItem[];
}

export interface WorkdayCapacityResult {
  availableMinutes: number;
  endTime: string;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function isEligibleWorkTask(task: LifeTask): boolean {
  return (
    task.spaceId === 'work' &&
    !task.isArchived &&
    task.calendarItemType !== 'event' &&
    task.calendarItemType !== 'reminder'
  );
}

function safeEstimatedMinutes(task: LifeTask): number {
  return typeof task.estimatedMinutes === 'number' && Number.isFinite(task.estimatedMinutes) && task.estimatedMinutes > 0
    ? Math.round(task.estimatedMinutes)
    : 0;
}

function toDailyPlanItem(
  task: LifeTask,
  meta: { refKey: string; position: number; isEssential: boolean; addedAt: string },
  projectMap: Map<string, LifeProject>,
  workstreamMap: Map<string, Workstream>
): WorkDailyPlanItem {
  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
  const wsId = resolveTaskWorkstreamId(task, projectMap);
  const workstream = wsId ? workstreamMap.get(wsId) : undefined;
  const isDone = normalizeTaskStatus(task) === 'DONE';
  return {
    refKey: meta.refKey,
    task,
    position: meta.position,
    isEssential: meta.isEssential,
    addedAt: meta.addedAt,
    workstream,
    project,
    isDone,
  };
}

export function buildDailyPlanSnapshot(params: {
  todayStr: string;
  todayPlan?: DayPlan;
  previousPlan?: DayPlan;
  tasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  dismissedRolloverIds?: Set<string>;
}): WorkDailyPlanSnapshot {
  const {
    todayStr,
    todayPlan,
    previousPlan,
    tasks,
    projects,
    workstreams,
    dismissedRolloverIds,
  } = params;

  const projectMap = buildProjectMap(projects);
  const workstreamMap = buildWorkstreamMap(workstreams);

  const eligibleTasks: LifeTask[] = [];
  const eligibleById = new Map<string, LifeTask>();
  for (const task of tasks) {
    if (!isEligibleWorkTask(task)) continue;
    eligibleTasks.push(task);
    eligibleById.set(task.id, task);
  }

  // 1. Today's planned work items (preserving DayPlan manual position order)
  const rawSelected = [...(todayPlan?.selectedItems ?? [])].sort(
    (a, b) => (Number.isFinite(a.position) ? a.position : 0) - (Number.isFinite(b.position) ? b.position : 0)
  );
  const activeItems: WorkDailyPlanItem[] = [];
  const completedItems: WorkDailyPlanItem[] = [];
  const plannedTaskIds = new Set<string>();
  let activeEstimatedMinutes = 0;
  let totalEstimatedMinutes = 0;
  let totalTrackedMinutes = 0;

  for (const entry of rawSelected) {
    if (entry.sourceType !== 'task' && entry.sourceType !== 'routine_occurrence') continue;
    const task = eligibleById.get(entry.taskId);
    if (!task || plannedTaskIds.has(task.id)) continue;

    plannedTaskIds.add(task.id);
    const item = toDailyPlanItem(
      task,
      {
        refKey: entry.refKey,
        position: entry.position,
        isEssential: Boolean(entry.isEssential),
        addedAt: entry.addedAt,
      },
      projectMap,
      workstreamMap
    );

    const est = safeEstimatedMinutes(task);
    const tracked = getTaskTrackedMinutes(task);
    totalEstimatedMinutes += est;
    totalTrackedMinutes += tracked;

    if (item.isDone) {
      completedItems.push(item);
    } else {
      activeEstimatedMinutes += est;
      activeItems.push(item);
    }
  }

  // 2. Rollover unfinished work tasks from the most recent previous DayPlan
  const rolloverTasks: WorkDailyPlanItem[] = [];
  const rolloverIds = new Set<string>();
  const rawPrevSelected = [...(previousPlan?.selectedItems ?? [])].sort(
    (a, b) => (Number.isFinite(a.position) ? a.position : 0) - (Number.isFinite(b.position) ? b.position : 0)
  );

  for (const entry of rawPrevSelected) {
    if (entry.sourceType !== 'task' && entry.sourceType !== 'routine_occurrence') continue;
    const task = eligibleById.get(entry.taskId);
    if (!task) continue;
    if (plannedTaskIds.has(task.id) || rolloverIds.has(task.id)) continue;
    if (dismissedRolloverIds?.has(task.id)) continue;
    if (normalizeTaskStatus(task) === 'DONE') continue;

    rolloverIds.add(task.id);
    rolloverTasks.push(
      toDailyPlanItem(
        task,
        {
          refKey: entry.refKey,
          position: entry.position,
          isEssential: Boolean(entry.isEssential),
          addedAt: entry.addedAt,
        },
        projectMap,
        workstreamMap
      )
    );
  }

  // 3. Due today or overdue work tasks not already planned or in rollover
  const dueCandidates: LifeTask[] = [];
  for (const task of eligibleTasks) {
    if (plannedTaskIds.has(task.id) || rolloverIds.has(task.id)) continue;
    if (normalizeTaskStatus(task) === 'DONE') continue;
    if (!task.dueDate || task.dueDate > todayStr) continue;
    dueCandidates.push(task);
  }

  dueCandidates.sort((a, b) => {
    const aOverdue = Boolean(a.dueDate && a.dueDate < todayStr);
    const bOverdue = Boolean(b.dueDate && b.dueDate < todayStr);
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    const dueCmp = (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
    if (dueCmp !== 0) return dueCmp;
    const priCmp = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
    if (priCmp !== 0) return priCmp;
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
  });

  const dueTodayOrOverdueTasks: WorkDailyPlanItem[] = dueCandidates.map((task, idx) =>
    toDailyPlanItem(
      task,
      {
        refKey: `task:${task.id}`,
        position: idx,
        isEssential: false,
        addedAt: task.createdAt,
      },
      projectMap,
      workstreamMap
    )
  );

  return {
    todayStr,
    activeItems,
    completedItems,
    plannedTaskIds,
    totalCount: activeItems.length + completedItems.length,
    activeCount: activeItems.length,
    completedCount: completedItems.length,
    activeEstimatedMinutes,
    totalEstimatedMinutes,
    totalTrackedMinutes,
    rolloverTasks,
    previousPlanDate: rolloverTasks.length > 0 ? previousPlan?.date : undefined,
    dueTodayOrOverdueTasks,
  };
}

export function computeWorkdayCapacityMinutes(rhythmOptions?: {
  workStart?: string;
  workEnd?: string;
}): WorkdayCapacityResult {
  const workStart = rhythmOptions?.workStart || '09:00';
  const workEnd = rhythmOptions?.workEnd || '17:00';
  const isValidEnd = /^([01]\d|2[0-3]):[0-5]\d$/.test(workEnd);
  const result = calculateAvailableWorkMinutes({ workStart, workEnd });
  if (result.availableProductiveMinutes <= 0 || !isValidEnd) {
    return { availableMinutes: 360, endTime: '17:00' };
  }
  return {
    availableMinutes: Math.min(1440, result.availableProductiveMinutes),
    endTime: workEnd,
  };
}

export function formatCompactDuration(minutes: number, dir: 'ltr' | 'rtl'): string {
  const rounded = Math.round(minutes);
  if (!Number.isFinite(rounded) || rounded <= 0) return '';
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (dir === 'rtl') {
    if (h > 0 && m > 0) return `${h}س ${m}د`;
    if (h > 0) return `${h}س`;
    return `${m}د`;
  }
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}
