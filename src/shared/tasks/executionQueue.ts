import type { LifeTask, TaskPriority, TaskStatus } from '../../types/tasks';
import { computeCriticalPath } from '../gantt/ganttMath';

export type ExecutionBucket = 'ready' | 'up_next' | 'blocked';

export interface ExecutionBlocker {
  id: string;
  title: string;
  status: TaskStatus;
  isInProgress: boolean;
}

export interface ExecutionQueueItem {
  task: LifeTask;
  bucket: ExecutionBucket;
  blockers: ExecutionBlocker[];
  missingBlockerIds: string[];
  unblocksCount: number;
  isCritical: boolean;
  isInProgress: boolean;
  hasCycle: boolean;
  projectId?: string;
}

export interface ExecutionQueueResult {
  ready: ExecutionQueueItem[];
  upNext: ExecutionQueueItem[];
  blocked: ExecutionQueueItem[];
  allActiveCount: number;
  hasAnyDependencies: boolean;
  dependencyLinkedCount: number;
}

export interface ExecutionQueueOptions {
  includeRecurring?: boolean;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function priorityRank(priority: TaskPriority): number {
  return PRIORITY_RANK[priority] ?? 2;
}

function compareDueDate(a?: string, b?: string): number {
  const aHas = Boolean(a);
  const bHas = Boolean(b);
  if (aHas && bHas) return a!.localeCompare(b!);
  if (aHas) return -1;
  if (bHas) return 1;
  return 0;
}

function compareBoardOrder(a?: number, b?: number): number {
  const aVal = typeof a === 'number' && Number.isFinite(a) ? a : Number.POSITIVE_INFINITY;
  const bVal = typeof b === 'number' && Number.isFinite(b) ? b : Number.POSITIVE_INFINITY;
  if (aVal === bVal) return 0;
  return aVal - bVal;
}

function compareCreatedAt(a: string, b: string): number {
  return (a ?? '').localeCompare(b ?? '');
}

function uniqueStrings(values?: string[]): string[] {
  if (!values || values.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function isTaskDone(task: Pick<LifeTask, 'isCompleted' | 'status'>): boolean {
  return Boolean(task.isCompleted || task.status === 'DONE');
}

export function isTaskActiveForQueue(
  task: LifeTask,
  options?: ExecutionQueueOptions
): boolean {
  const includeRecurring = options?.includeRecurring !== false;
  return (
    !task.isArchived &&
    task.calendarItemType !== 'event' &&
    task.calendarItemType !== 'reminder' &&
    (includeRecurring || !task.isRecurring) &&
    !isTaskDone(task)
  );
}

/**
 * 3-color DFS cycle detection over edges `task.id -> depId` within the provided task ID set.
 * Marks every node that belongs to a cycle (self-loop, 2-node, or multi-node cycle).
 * Nodes that merely depend on a cycle are NOT added to the returned set; they naturally
 * remain in the `blocked` bucket because their cycle blocker is neither `ready` nor `IN_PROGRESS`.
 */
export function detectCycleTaskIds(
  tasks: Array<{ id: string; dependsOnTaskIds?: string[] }>
): Set<string> {
  const depsById = new Map<string, string[]>();
  for (const task of tasks) {
    depsById.set(task.id, uniqueStrings(task.dependsOnTaskIds));
  }

  // 0 = unvisited, 1 = visiting, 2 = visited
  const color = new Map<string, 0 | 1 | 2>();
  const cycleIds = new Set<string>();
  const stack: string[] = [];
  const stackIndex = new Map<string, number>();

  const dfs = (nodeId: string): void => {
    color.set(nodeId, 1);
    stackIndex.set(nodeId, stack.length);
    stack.push(nodeId);

    const deps = depsById.get(nodeId) ?? [];
    for (const depId of deps) {
      if (!depsById.has(depId)) continue;
      if (depId === nodeId) {
        cycleIds.add(nodeId);
        continue;
      }
      const depColor = color.get(depId) ?? 0;
      if (depColor === 1) {
        const startIdx = stackIndex.get(depId);
        if (startIdx !== undefined) {
          for (let i = startIdx; i < stack.length; i += 1) {
            cycleIds.add(stack[i]);
          }
        }
      } else if (depColor === 0) {
        dfs(depId);
      }
    }

    stack.pop();
    stackIndex.delete(nodeId);
    color.set(nodeId, 2);
  };

  for (const id of depsById.keys()) {
    if ((color.get(id) ?? 0) === 0) {
      dfs(id);
    }
  }

  return cycleIds;
}

function compareReady(a: ExecutionQueueItem, b: ExecutionQueueItem): number {
  return (
    Number(b.isInProgress) - Number(a.isInProgress) ||
    Number(b.isCritical) - Number(a.isCritical) ||
    priorityRank(a.task.priority) - priorityRank(b.task.priority) ||
    compareDueDate(a.task.dueDate, b.task.dueDate) ||
    b.unblocksCount - a.unblocksCount ||
    compareBoardOrder(a.task.boardOrder, b.task.boardOrder) ||
    compareCreatedAt(a.task.createdAt, b.task.createdAt)
  );
}

function compareUpNext(a: ExecutionQueueItem, b: ExecutionQueueItem): number {
  const aBlockerInProgress = Number(Boolean(a.blockers[0]?.isInProgress));
  const bBlockerInProgress = Number(Boolean(b.blockers[0]?.isInProgress));
  return (
    bBlockerInProgress - aBlockerInProgress ||
    Number(b.isCritical) - Number(a.isCritical) ||
    priorityRank(a.task.priority) - priorityRank(b.task.priority) ||
    compareDueDate(a.task.dueDate, b.task.dueDate) ||
    b.unblocksCount - a.unblocksCount ||
    compareCreatedAt(a.task.createdAt, b.task.createdAt)
  );
}

function compareBlocked(a: ExecutionQueueItem, b: ExecutionQueueItem): number {
  return (
    Number(a.hasCycle) - Number(b.hasCycle) ||
    a.blockers.length - b.blockers.length ||
    Number(b.isCritical) - Number(a.isCritical) ||
    priorityRank(a.task.priority) - priorityRank(b.task.priority) ||
    compareDueDate(a.task.dueDate, b.task.dueDate) ||
    compareCreatedAt(a.task.createdAt, b.task.createdAt)
  );
}

export function computeExecutionQueue(
  tasks: LifeTask[],
  options?: ExecutionQueueOptions
): ExecutionQueueResult {
  // Include completed/archived items so we can distinguish DONE predecessors from deleted IDs.
  const allById = new Map<string, LifeTask>();
  for (const task of tasks) {
    allById.set(task.id, task);
  }

  const activeTasks = tasks.filter((task) => isTaskActiveForQueue(task, options));
  const activeById = new Map<string, LifeTask>();
  for (const task of activeTasks) {
    activeById.set(task.id, task);
  }

  const { criticalTaskIds } = computeCriticalPath(activeTasks);
  const cycleTaskIds = detectCycleTaskIds(activeTasks);

  const unblocksCountById = new Map<string, number>();
  for (const task of activeTasks) {
    const depIds = uniqueStrings(task.dependsOnTaskIds);
    for (const depId of depIds) {
      if (depId === task.id) continue;
      if (activeById.has(depId)) {
        unblocksCountById.set(depId, (unblocksCountById.get(depId) ?? 0) + 1);
      }
    }
  }

  interface DraftItem {
    task: LifeTask;
    blockers: ExecutionBlocker[];
    missingBlockerIds: string[];
    unblocksCount: number;
    isCritical: boolean;
    isInProgress: boolean;
    hasCycle: boolean;
    hasExistingDep: boolean;
  }

  const drafts: DraftItem[] = [];
  const readyIds = new Set<string>();
  let hasAnyDependencies = false;
  let dependencyLinkedCount = 0;

  for (const task of activeTasks) {
    const depIds = uniqueStrings(task.dependsOnTaskIds);
    const blockers: ExecutionBlocker[] = [];
    const missingBlockerIds: string[] = [];
    let hasSelfLoop = false;
    let hasExistingDep = false;

    for (const depId of depIds) {
      if (!allById.has(depId)) {
        missingBlockerIds.push(depId);
        continue;
      }
      hasExistingDep = true;
      if (depId === task.id) {
        hasSelfLoop = true;
        continue;
      }
      const pred = allById.get(depId)!;
      if (!isTaskDone(pred)) {
        blockers.push({
          id: pred.id,
          title: pred.title,
          status: pred.status ?? 'TODO',
          isInProgress: pred.status === 'IN_PROGRESS',
        });
      }
    }

    const unblocksCount = unblocksCountById.get(task.id) ?? 0;
    const isLinked = hasExistingDep || unblocksCount > 0;
    if (isLinked) {
      hasAnyDependencies = true;
      dependencyLinkedCount += 1;
    }

    const hasCycle = cycleTaskIds.has(task.id) || hasSelfLoop;
    if (!hasCycle && blockers.length === 0) {
      readyIds.add(task.id);
    }

    drafts.push({
      task,
      blockers,
      missingBlockerIds,
      unblocksCount,
      isCritical: criticalTaskIds.has(task.id),
      isInProgress: task.status === 'IN_PROGRESS',
      hasCycle,
      hasExistingDep,
    });
  }

  const ready: ExecutionQueueItem[] = [];
  const upNext: ExecutionQueueItem[] = [];
  const blocked: ExecutionQueueItem[] = [];

  for (const draft of drafts) {
    let bucket: ExecutionBucket;
    if (draft.hasCycle) {
      bucket = 'blocked';
    } else if (draft.blockers.length === 0) {
      bucket = 'ready';
    } else if (
      draft.blockers.length === 1 &&
      (draft.blockers[0].isInProgress || readyIds.has(draft.blockers[0].id))
    ) {
      bucket = 'up_next';
    } else {
      bucket = 'blocked';
    }

    const item: ExecutionQueueItem = {
      task: draft.task,
      bucket,
      blockers: draft.blockers,
      missingBlockerIds: draft.missingBlockerIds,
      unblocksCount: draft.unblocksCount,
      isCritical: draft.isCritical,
      isInProgress: draft.isInProgress,
      hasCycle: draft.hasCycle,
      ...(draft.task.projectId ? { projectId: draft.task.projectId } : {}),
    };

    if (bucket === 'ready') {
      ready.push(item);
    } else if (bucket === 'up_next') {
      upNext.push(item);
    } else {
      blocked.push(item);
    }
  }

  ready.sort(compareReady);
  upNext.sort(compareUpNext);
  blocked.sort(compareBlocked);

  return {
    ready,
    upNext,
    blocked,
    allActiveCount: activeTasks.length,
    hasAnyDependencies,
    dependencyLinkedCount,
  };
}

export function countNewlyUnlockedAfterCompleting(
  tasks: LifeTask[],
  completedTaskId: string,
  options?: ExecutionQueueOptions
): number {
  const before = computeExecutionQueue(tasks, options);
  const beforeReadyIds = new Set(before.ready.map((item) => item.task.id));
  const simulated = tasks.map((task) =>
    task.id === completedTaskId
      ? { ...task, isCompleted: true, status: 'DONE' as const }
      : task
  );
  const after = computeExecutionQueue(simulated, options);
  let newlyUnlocked = 0;
  for (const item of after.ready) {
    if (!beforeReadyIds.has(item.task.id)) {
      newlyUnlocked += 1;
    }
  }
  return newlyUnlocked;
}
