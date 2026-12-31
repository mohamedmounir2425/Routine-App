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
  type WorkScope,
} from './workWorkspaceEngine';

export interface WorkDailySharedBundleInput {
  grantId: string;
  ownerId: string;
  ownerName: string;
  permission: 'view' | 'edit';
  workstreams: Workstream[];
  projects: LifeProject[];
  tasks: LifeTask[];
}

export interface WorkDailyPlanSharedMeta {
  grantId: string;
  ownerId: string;
  ownerName: string;
  permission: 'view' | 'edit';
  readOnly: boolean;
  originScope: WorkScope;
}

export interface WorkDailyPlanItem {
  refKey: string;
  task: LifeTask;
  position: number;
  isEssential: boolean;
  addedAt: string;
  workstream?: Workstream;
  project?: LifeProject;
  isDone: boolean;
  sharedMeta?: WorkDailyPlanSharedMeta;
}

export type WorkDailyContextFilter = 'all' | 'work' | 'personal';

export interface WorkDailyPlanSnapshot {
  todayStr: string;
  activeItems: WorkDailyPlanItem[];
  waitingItems: WorkDailyPlanItem[];
  completedItems: WorkDailyPlanItem[];
  plannedTaskIds: Set<string>;
  totalCount: number;
  activeCount: number;
  waitingCount: number;
  completedCount: number;
  essentialCount: number;
  activeEstimatedMinutes: number;
  totalEstimatedMinutes: number;
  totalTrackedMinutes: number;
  rolloverTasks: WorkDailyPlanItem[];
  previousPlanDate?: string;
  dueTodayOrOverdueTasks: WorkDailyPlanItem[];
}

export function classifyDailyItemContext(
  item: WorkDailyPlanItem,
  sharedSpaceContextMap?: Record<string, 'work' | 'personal'>
): 'work' | 'personal' {
  if (item.sharedMeta) {
    return sharedSpaceContextMap?.[item.sharedMeta.grantId] === 'personal'
      ? 'personal'
      : 'work';
  }
  return item.workstream?.engagementType === 'personal' ? 'personal' : 'work';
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

function isEligibleTaskForDaily(task: LifeTask, requireWorkSpaceId: boolean): boolean {
  return (
    (!requireWorkSpaceId || task.spaceId === 'work') &&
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

function buildSharedOriginScope(
  bundle: WorkDailySharedBundleInput,
  task: LifeTask,
  resolvedWsId?: string
): WorkScope {
  if (task.projectId) {
    return {
      type: 'shared_project',
      grantId: bundle.grantId,
      ownerId: bundle.ownerId,
      projectId: task.projectId,
    };
  }
  if (resolvedWsId) {
    return {
      type: 'shared_workstream',
      grantId: bundle.grantId,
      ownerId: bundle.ownerId,
      workstreamId: resolvedWsId,
    };
  }
  return {
    type: 'shared_workspace',
    grantId: bundle.grantId,
    ownerId: bundle.ownerId,
  };
}

function toDailyPlanItem(
  task: LifeTask,
  meta: { refKey: string; position: number; isEssential: boolean; addedAt: string },
  projectMap: Map<string, LifeProject>,
  workstreamMap: Map<string, Workstream>,
  sharedBundle?: WorkDailySharedBundleInput
): WorkDailyPlanItem {
  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
  const wsId = resolveTaskWorkstreamId(task, projectMap);
  const workstream = wsId ? workstreamMap.get(wsId) : undefined;
  const isDone = normalizeTaskStatus(task) === 'DONE';
  const sharedMeta: WorkDailyPlanSharedMeta | undefined = sharedBundle
    ? {
        grantId: sharedBundle.grantId,
        ownerId: sharedBundle.ownerId,
        ownerName: sharedBundle.ownerName,
        permission: sharedBundle.permission,
        readOnly: sharedBundle.permission !== 'edit',
        originScope: buildSharedOriginScope(sharedBundle, task, wsId),
      }
    : undefined;

  return {
    refKey: meta.refKey,
    task,
    position: meta.position,
    isEssential: meta.isEssential,
    addedAt: meta.addedAt,
    workstream,
    project,
    isDone,
    ...(sharedMeta ? { sharedMeta } : {}),
  };
}

interface ResolvedTaskSource {
  task: LifeTask;
  projectMap: Map<string, LifeProject>;
  workstreamMap: Map<string, Workstream>;
  sharedBundle?: WorkDailySharedBundleInput;
}

export function buildDailyPlanSnapshot(params: {
  todayStr: string;
  todayPlan?: DayPlan;
  previousPlan?: DayPlan;
  tasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  sharedBundles?: WorkDailySharedBundleInput[];
  dismissedRolloverIds?: Set<string>;
}): WorkDailyPlanSnapshot {
  const {
    todayStr,
    todayPlan,
    previousPlan,
    tasks,
    projects,
    workstreams,
    sharedBundles = [],
    dismissedRolloverIds,
  } = params;

  const projectMap = buildProjectMap(projects);
  const workstreamMap = buildWorkstreamMap(workstreams);

  const eligibleTasks: LifeTask[] = [];
  const eligibleById = new Map<string, ResolvedTaskSource>();
  for (const task of tasks) {
    if (!isEligibleTaskForDaily(task, true)) continue;
    eligibleTasks.push(task);
    eligibleById.set(task.id, { task, projectMap, workstreamMap });
  }

  // Index eligible tasks from shared bundles (owned local tasks always win on ID collision)
  const sharedById = new Map<string, ResolvedTaskSource>();
  for (const bundle of sharedBundles) {
    const bundleProjectMap = buildProjectMap(bundle.projects);
    const bundleWorkstreamMap = buildWorkstreamMap(bundle.workstreams);
    for (const task of bundle.tasks) {
      if (!isEligibleTaskForDaily(task, false)) continue;
      if (eligibleById.has(task.id) || sharedById.has(task.id)) continue;
      sharedById.set(task.id, {
        task,
        projectMap: bundleProjectMap,
        workstreamMap: bundleWorkstreamMap,
        sharedBundle: bundle,
      });
    }
  }

  const resolveById = (taskId: string): ResolvedTaskSource | undefined =>
    eligibleById.get(taskId) ?? sharedById.get(taskId);

  const essentialSet = new Set(todayPlan?.essentialTaskIds ?? []);

  // 1. Today's planned work & shared items (preserving DayPlan manual position order)
  const rawSelected = [...(todayPlan?.selectedItems ?? [])].sort(
    (a, b) => (Number.isFinite(a.position) ? a.position : 0) - (Number.isFinite(b.position) ? b.position : 0)
  );
  const activeItems: WorkDailyPlanItem[] = [];
  const waitingItems: WorkDailyPlanItem[] = [];
  const completedItems: WorkDailyPlanItem[] = [];
  const plannedTaskIds = new Set<string>();
  let activeEstimatedMinutes = 0;
  let totalEstimatedMinutes = 0;
  let totalTrackedMinutes = 0;
  let essentialCount = 0;

  for (const entry of rawSelected) {
    if (entry.sourceType !== 'task' && entry.sourceType !== 'routine_occurrence') continue;
    const resolved = resolveById(entry.taskId);
    if (!resolved || plannedTaskIds.has(resolved.task.id)) continue;

    const isEssential = Boolean(entry.isEssential) || essentialSet.has(resolved.task.id);
    plannedTaskIds.add(resolved.task.id);
    const item = toDailyPlanItem(
      resolved.task,
      {
        refKey: entry.refKey,
        position: entry.position,
        isEssential,
        addedAt: entry.addedAt,
      },
      resolved.projectMap,
      resolved.workstreamMap,
      resolved.sharedBundle
    );

    const status = normalizeTaskStatus(resolved.task);
    const est = safeEstimatedMinutes(resolved.task);
    const tracked = getTaskTrackedMinutes(resolved.task);
    totalEstimatedMinutes += est;
    totalTrackedMinutes += tracked;

    if (item.isDone) {
      completedItems.push(item);
    } else if (status === 'WAITING') {
      waitingItems.push(item);
    } else {
      if (isEssential) essentialCount += 1;
      activeEstimatedMinutes += est;
      activeItems.push(item);
    }
  }

  // 2. Rollover unfinished work & shared tasks from the most recent previous DayPlan
  const rolloverTasks: WorkDailyPlanItem[] = [];
  const rolloverIds = new Set<string>();
  const rawPrevSelected = [...(previousPlan?.selectedItems ?? [])].sort(
    (a, b) => (Number.isFinite(a.position) ? a.position : 0) - (Number.isFinite(b.position) ? b.position : 0)
  );

  for (const entry of rawPrevSelected) {
    if (entry.sourceType !== 'task' && entry.sourceType !== 'routine_occurrence') continue;
    const resolved = resolveById(entry.taskId);
    if (!resolved) continue;
    if (plannedTaskIds.has(resolved.task.id) || rolloverIds.has(resolved.task.id)) continue;
    if (dismissedRolloverIds?.has(resolved.task.id)) continue;
    if (normalizeTaskStatus(resolved.task) === 'DONE') continue;

    rolloverIds.add(resolved.task.id);
    rolloverTasks.push(
      toDailyPlanItem(
        resolved.task,
        {
          refKey: entry.refKey,
          position: entry.position,
          isEssential: Boolean(entry.isEssential),
          addedAt: entry.addedAt,
        },
        resolved.projectMap,
        resolved.workstreamMap,
        resolved.sharedBundle
      )
    );
  }

  // 3. Due today or overdue OWNED work tasks not already planned or in rollover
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
    waitingItems,
    completedItems,
    plannedTaskIds,
    totalCount: activeItems.length + waitingItems.length + completedItems.length,
    activeCount: activeItems.length,
    waitingCount: waitingItems.length,
    completedCount: completedItems.length,
    essentialCount,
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

export function computeSlotPreservingTaskOrder(
  allTaskIds: string[],
  visibleSubsetIds: string[],
  activeId: string,
  overId: string
): string[] | null {
  if (!activeId || !overId || activeId === overId) return null;
  const oldIndex = visibleSubsetIds.indexOf(activeId);
  const newIndex = visibleSubsetIds.indexOf(overId);
  if (oldIndex < 0 || newIndex < 0) return null;

  const reorderedSubset = [...visibleSubsetIds];
  const [moved] = reorderedSubset.splice(oldIndex, 1);
  reorderedSubset.splice(newIndex, 0, moved);

  const subsetSet = new Set(visibleSubsetIds);
  const result = [...allTaskIds];
  let subsetCursor = 0;
  for (let i = 0; i < result.length; i += 1) {
    if (subsetSet.has(result[i])) {
      if (subsetCursor < reorderedSubset.length) {
        result[i] = reorderedSubset[subsetCursor];
        subsetCursor += 1;
      }
    }
  }
  return result;
}
