import { db } from '../../db/database';
import { calculatePlanProgress } from '../../db/goalPlanQueries';
import { getProjects } from '../../db/projectQueries';
import { getTasksBySpace } from '../../db/taskQueries';
import { getWorkstreams } from '../../db/workstreamQueries';
import { isShoppingTask } from '../../features/home/public';
import {
  computeRollupBar,
  getTaskGanttDates,
} from '../../shared/gantt/ganttMath';
import {
  GANTT_ROW_HEIGHTS,
  type GanttColorBy,
  type GanttDependencyEdge,
  type GanttGroupMeta,
  type GanttRow,
  type GanttViewConfig,
} from '../../shared/gantt/ganttTypes';
import type {
  GoalPlan,
  LifeProject,
  PlanCategory,
  PlanMilestone,
  Workstream,
} from '../../types/lifeOs';
import type { LifeTask, TaskPriority, TaskStatus } from '../../types/tasks';
import {
  CAL_PRIORITY_LIST,
  CAL_PRIORITY_MAP,
  CAL_STATUS_LIST,
  CAL_STATUS_MAP,
  SPACE_META,
  formatEstimateCompact,
  normalizeCalStatus,
} from '../calendar/calendarAdapter';

export {
  CAL_PRIORITY_LIST,
  CAL_PRIORITY_MAP,
  CAL_STATUS_LIST,
  CAL_STATUS_MAP,
  SPACE_META,
  formatEstimateCompact,
  normalizeCalStatus,
};

export type GanttSpaceId = 'work' | 'plans' | 'home';
export type GanttDataSource = 'tasks' | 'plans-portfolio';

export const PLAN_CATEGORY_HEX: Record<PlanCategory, string> = {
  faith: '#10b981',
  career: '#3b82f6',
  finance: '#f59e0b',
  health: '#06b6d4',
  personal: '#8b5cf6',
};

export interface GanttLoadedData {
  tasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  milestones: PlanMilestone[];
  plans: GoalPlan[];
  planProgressMap: Record<string, number>;
}

export interface LoadGanttDataParams {
  spaceId: GanttSpaceId;
  dataSource?: GanttDataSource;
  planCategoryFilter?: 'all' | PlanCategory;
  projectId?: string;
  workstreamId?: string;
  planId?: string;
  unassignedOnly?: boolean;
}

export async function loadGanttData(
  params: LoadGanttDataParams
): Promise<GanttLoadedData> {
  if (params.dataSource === 'plans-portfolio') {
    const [allPlans, allMilestones] = await Promise.all([
      db.plans.toArray().catch(() => [] as GoalPlan[]),
      db.planMilestones.toArray().catch(() => [] as PlanMilestone[]),
    ]);

    const filteredPlans = allPlans
      .filter(
        (p) =>
          !params.planCategoryFilter ||
          params.planCategoryFilter === 'all' ||
          p.category === params.planCategoryFilter
      )
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

    const planMap = new Map(filteredPlans.map((p) => [p.id, p]));
    const planProgressMap: Record<string, number> = {};
    await Promise.all(
      filteredPlans.map(async (p) => {
        planProgressMap[p.id] = await calculatePlanProgress(p.id);
      })
    );

    const milestones = allMilestones
      .filter((m) => planMap.has(m.planId))
      .sort((a, b) => a.order - b.order);

    const tasks: LifeTask[] = milestones.map((ms) => {
      const plan = planMap.get(ms.planId);
      return {
        id: ms.id,
        spaceId: 'plans',
        title: ms.title,
        priority: 'medium',
        status: ms.isCompleted ? 'DONE' : 'TODO',
        isCompleted: ms.isCompleted,
        completedAt: ms.completedAt,
        startDate: ms.startDate,
        dueDate: ms.targetDate,
        planId: ms.planId,
        milestoneId: ms.id,
        dependsOnTaskIds: ms.dependsOnMilestoneIds,
        boardOrder: ms.order * 1000,
        createdAt: plan?.createdAt ?? '',
      };
    });

    return {
      tasks,
      projects: [],
      workstreams: [],
      milestones,
      plans: filteredPlans,
      planProgressMap,
    };
  }

  const [rawTasks, allProjects, allWorkstreams, allMilestones] = await Promise.all([
    getTasksBySpace(params.spaceId),
    getProjects(),
    getWorkstreams(),
    db.planMilestones.toArray().catch(() => [] as PlanMilestone[]),
  ]);

  const projects =
    params.spaceId === 'work'
      ? allProjects.filter(
          (p) =>
            p.spaceId === 'work' &&
            (!params.projectId || p.id === params.projectId) &&
            (!params.workstreamId || p.workstreamId === params.workstreamId) &&
            !params.unassignedOnly
        )
      : params.spaceId === 'home'
      ? allProjects.filter(
          (p) =>
            (!p.spaceId || p.spaceId === 'home') &&
            (!params.projectId || p.id === params.projectId)
        )
      : [];

  const projectMap = new Map(allProjects.map((p) => [p.id, p]));

  const workstreams =
    params.spaceId === 'work' && !params.unassignedOnly
      ? allWorkstreams.filter(
          (w) => !params.workstreamId || w.id === params.workstreamId
        )
      : [];
  const milestones =
    params.spaceId === 'plans'
      ? allMilestones
          .filter((m) => !params.planId || m.planId === params.planId)
          .sort((a, b) => a.order - b.order)
      : [];

  const tasks = rawTasks.filter((task) => {
    if (task.isArchived) return false;
    if (task.spaceId === 'home' && isShoppingTask(task)) return false;
    if (task.calendarItemType === 'event' || task.calendarItemType === 'reminder') {
      return false;
    }

    if (params.planId && task.planId !== params.planId) return false;
    if (params.projectId && task.projectId !== params.projectId) return false;

    if (params.unassignedOnly) {
      const wsId =
        task.workstreamId ??
        (task.projectId ? projectMap.get(task.projectId)?.workstreamId : undefined);
      if (task.projectId || wsId) return false;
    }

    if (params.workstreamId) {
      const wsId =
        task.workstreamId ??
        (task.projectId ? projectMap.get(task.projectId)?.workstreamId : undefined);
      if (wsId !== params.workstreamId) return false;
    }

    return true;
  });

  return {
    tasks,
    projects,
    workstreams,
    milestones,
    plans: [],
    planProgressMap: {},
  };
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function filterAndSortGanttTasks(
  tasks: LifeTask[],
  config: GanttViewConfig
): LifeTask[] {
  const query = config.filters.searchQuery.trim().toLowerCase();
  const dir = config.sortDir === 'desc' ? -1 : 1;

  const filtered = tasks.filter((task) => {
    const status = normalizeCalStatus(task);
    if (!config.toggles.showClosed && status === 'DONE') return false;

    if (
      config.filters.priorities.length > 0 &&
      !config.filters.priorities.includes(task.priority)
    ) {
      return false;
    }

    if (
      config.filters.statuses.length > 0 &&
      !config.filters.statuses.includes(status)
    ) {
      return false;
    }

    if (config.filters.assigneeMode === 'me') {
      if (!task.assignedUserId && task.visibility === 'household') return false;
    } else if (config.filters.assigneeMode === 'unassigned') {
      if (task.assignedUserId) return false;
    }

    if (query) {
      const inTitle = task.title.toLowerCase().includes(query);
      const inDesc = (task.description ?? '').toLowerCase().includes(query);
      const inSubs = (task.subtasks ?? []).some((s) =>
        s.title.toLowerCase().includes(query)
      );
      if (!inTitle && !inDesc && !inSubs) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    const aDates = getTaskGanttDates(a);
    const bDates = getTaskGanttDates(b);

    let cmp = 0;
    switch (config.sortBy) {
      case 'startDate': {
        if (!aDates.startDate && !bDates.startDate) cmp = 0;
        else if (!aDates.startDate) return 1;
        else if (!bDates.startDate) return -1;
        else cmp = aDates.startDate.localeCompare(bDates.startDate);
        break;
      }
      case 'dueDate': {
        if (!aDates.dueDate && !bDates.dueDate) cmp = 0;
        else if (!aDates.dueDate) return 1;
        else if (!bDates.dueDate) return -1;
        else cmp = aDates.dueDate.localeCompare(bDates.dueDate);
        break;
      }
      case 'priority': {
        cmp = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
        break;
      }
      case 'title': {
        cmp = a.title.localeCompare(b.title, 'ar');
        break;
      }
      case 'manual':
      default: {
        const aOrder = typeof a.boardOrder === 'number' ? a.boardOrder : Number.MAX_SAFE_INTEGER;
        const bOrder = typeof b.boardOrder === 'number' ? b.boardOrder : Number.MAX_SAFE_INTEGER;
        if (aOrder !== bOrder) cmp = aOrder - bOrder;
        else cmp = (a.createdAt || '').localeCompare(b.createdAt || '');
        break;
      }
    }

    if (cmp !== 0) return cmp * dir;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export interface BuildGanttRowsParams {
  tasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  milestones: PlanMilestone[];
  plans?: GoalPlan[];
  planProgressMap?: Record<string, number>;
  dataSource?: GanttDataSource;
  planCategoryFilter?: 'all' | PlanCategory;
  config: GanttViewConfig;
  collapsedGroupKeys: Set<string>;
  expandedTaskIds: Set<string>;
  spaceId: GanttSpaceId;
  planId?: string;
}

export interface BuiltGanttGroupBucket {
  group: GanttGroupMeta;
  tasks: LifeTask[];
}

export function buildGanttRowsAndGroups(params: BuildGanttRowsParams): {
  rows: GanttRow[];
  groups: BuiltGanttGroupBucket[];
  totalHeight: number;
  taskRowMap: Map<string, Extract<GanttRow, { kind: 'task' }>>;
  groupExtraDates: string[];
} {
  const {
    tasks,
    projects,
    workstreams,
    milestones,
    plans = [],
    planProgressMap = {},
    dataSource = 'tasks',
    planCategoryFilter = 'all',
    config,
    collapsedGroupKeys,
    expandedTaskIds,
    spaceId,
    planId,
  } = params;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const workstreamMap = new Map(workstreams.map((w) => [w.id, w]));
  const spaceColor = SPACE_META[spaceId]?.color ?? '#7b68ee';
  const groupBuckets = new Map<string, BuiltGanttGroupBucket>();
  const orderedKeys: string[] = [];

  const ensureBucket = (group: GanttGroupMeta): BuiltGanttGroupBucket => {
    let bucket = groupBuckets.get(group.key);
    if (!bucket) {
      bucket = { group, tasks: [] };
      groupBuckets.set(group.key, bucket);
      orderedKeys.push(group.key);
    }
    return bucket;
  };

  if (dataSource === 'plans-portfolio') {
    const query = config.filters.searchQuery.trim().toLowerCase();
    const visiblePlans = plans.filter((plan) => {
      if (planCategoryFilter !== 'all' && plan.category !== planCategoryFilter) {
        return false;
      }
      if (!config.toggles.showClosed && plan.status === 'completed') {
        return false;
      }
      if (query) {
        const matchPlan = plan.title.toLowerCase().includes(query);
        const matchMs = tasks.some(
          (t) => t.planId === plan.id && t.title.toLowerCase().includes(query)
        );
        if (!matchPlan && !matchMs) return false;
      }
      return true;
    });

    for (const plan of visiblePlans) {
      ensureBucket({
        key: plan.id,
        planId: plan.id,
        label: plan.title,
        color: plan.color || PLAN_CATEGORY_HEX[plan.category] || spaceColor,
        icon: plan.icon,
        startDate: plan.startDate,
        dueDate: plan.targetDate,
        dependsOnGroupIds: plan.dependsOnPlanIds,
        progressPctOverride: planProgressMap[plan.id] ?? 0,
        isCompleted: plan.status === 'completed',
      });
    }

    for (const task of tasks) {
      if (task.planId && groupBuckets.has(task.planId)) {
        groupBuckets.get(task.planId)!.tasks.push(task);
      }
    }
  } else if (config.groupBy === 'project') {
    for (const proj of projects) {
      const wsColor = proj.workstreamId
        ? workstreamMap.get(proj.workstreamId)?.color
        : undefined;
      ensureBucket({
        key: proj.id,
        label: proj.title,
        color: proj.color || wsColor || spaceColor,
        startDate: proj.startDate,
        dueDate: proj.targetDate,
        projectId: proj.id,
        workstreamId: proj.workstreamId,
        isCompleted: proj.status === 'completed',
      });
    }
    for (const task of tasks) {
      if (task.projectId && projectMap.has(task.projectId)) {
        ensureBucket({
          key: task.projectId,
          label: projectMap.get(task.projectId)!.title,
          color: projectMap.get(task.projectId)!.color || spaceColor,
          projectId: task.projectId,
        }).tasks.push(task);
      } else {
        ensureBucket({
          key: '__no_project__',
          label: 'بدون مشروع',
          color: '#87909e',
        }).tasks.push(task);
      }
    }
  } else if (config.groupBy === 'workstream') {
    for (const ws of workstreams) {
      ensureBucket({
        key: ws.id,
        label: ws.name,
        color: ws.color || spaceColor,
        icon: ws.icon,
        workstreamId: ws.id,
      });
    }
    for (const task of tasks) {
      const wsId =
        task.workstreamId ??
        (task.projectId ? projectMap.get(task.projectId)?.workstreamId : undefined);
      if (wsId && workstreamMap.has(wsId)) {
        const ws = workstreamMap.get(wsId)!;
        ensureBucket({
          key: ws.id,
          label: ws.name,
          color: ws.color || spaceColor,
          icon: ws.icon,
          workstreamId: ws.id,
        }).tasks.push(task);
      } else {
        ensureBucket({
          key: '__no_workstream__',
          label: 'بدون جهة عمل',
          color: '#87909e',
        }).tasks.push(task);
      }
    }
  } else if (config.groupBy === 'milestone') {
    const filteredMs = milestones
      .filter((m) => !planId || m.planId === planId)
      .sort((a, b) => a.order - b.order);
    for (const ms of filteredMs) {
      ensureBucket({
        key: ms.id,
        label: ms.title,
        color: ms.isCompleted ? '#10b981' : spaceColor,
        dueDate: ms.targetDate,
        isMilestone: true,
        milestoneId: ms.id,
        isCompleted: ms.isCompleted,
      });
    }
    for (const task of tasks) {
      if (task.milestoneId && groupBuckets.has(task.milestoneId)) {
        groupBuckets.get(task.milestoneId)!.tasks.push(task);
      } else {
        ensureBucket({
          key: '__no_milestone__',
          label: 'مهام عامة للخطة',
          color: '#87909e',
        }).tasks.push(task);
      }
    }
  } else if (config.groupBy === 'status') {
    for (const st of CAL_STATUS_LIST) {
      ensureBucket({
        key: st.key,
        label: st.labelAr,
        color: st.color,
      });
    }
    for (const task of tasks) {
      const st = normalizeCalStatus(task);
      const meta = CAL_STATUS_MAP[st] ?? CAL_STATUS_MAP.TODO;
      ensureBucket({
        key: meta.key,
        label: meta.labelAr,
        color: meta.color,
      }).tasks.push(task);
    }
  } else if (config.groupBy === 'priority') {
    for (const pr of CAL_PRIORITY_LIST) {
      ensureBucket({
        key: pr.key,
        label: pr.labelAr,
        color: pr.color,
      });
    }
    for (const task of tasks) {
      const meta = CAL_PRIORITY_MAP[task.priority] ?? CAL_PRIORITY_MAP.medium;
      ensureBucket({
        key: meta.key,
        label: meta.labelAr,
        color: meta.color,
      }).tasks.push(task);
    }
  } else {
    // 'none' — single flat group without clutter
    ensureBucket({
      key: '__all__',
      label: 'جميع المهام',
      color: spaceColor,
    }).tasks.push(...tasks);
  }

  // Keep non-empty groups; keep empty projects/milestones only if they have no search/filters active
  const hasFilters =
    config.filters.priorities.length > 0 ||
    config.filters.statuses.length > 0 ||
    config.filters.searchQuery.trim().length > 0 ||
    config.filters.assigneeMode !== 'all';

  const isPortfolio = dataSource === 'plans-portfolio';
  const effectiveGroupBy = isPortfolio ? 'project' : config.groupBy;

  const groups: BuiltGanttGroupBucket[] = [];
  for (const key of orderedKeys) {
    const bucket = groupBuckets.get(key)!;
    if (isPortfolio) {
      groups.push(bucket);
      continue;
    }
    const isUnassignedKey =
      key === '__no_project__' ||
      key === '__no_workstream__' ||
      key === '__no_milestone__';
    const isMetaGroup =
      Boolean(bucket.group.isMilestone) || Boolean(bucket.group.projectId) || Boolean(bucket.group.workstreamId);

    if (bucket.tasks.length === 0) {
      if (isUnassignedKey) continue;
      if (hasFilters && effectiveGroupBy !== 'none') continue;
      if (!isMetaGroup && effectiveGroupBy !== 'none') continue;
    }
    groups.push(bucket);
  }

  const rows: GanttRow[] = [];
  const taskRowMap = new Map<string, Extract<GanttRow, { kind: 'task' }>>();
  const groupExtraDates: string[] = [];
  let cursorY = 0;

  for (const bucket of groups) {
    const isCollapsed = collapsedGroupKeys.has(bucket.group.key);
    const rollup = computeRollupBar(
      bucket.tasks,
      bucket.group.startDate,
      bucket.group.dueDate,
      bucket.group.progressPctOverride
    );
    if (rollup) {
      groupExtraDates.push(rollup.startDate, rollup.dueDate);
    }

    if (effectiveGroupBy !== 'none') {
      const groupRow: GanttRow = {
        kind: 'group',
        rowId: `grp:${bucket.group.key}`,
        group: bucket.group,
        tasks: bucket.tasks,
        rollup,
        isCollapsed,
        top: cursorY,
        height: GANTT_ROW_HEIGHTS.GROUP,
      };
      rows.push(groupRow);
      cursorY += GANTT_ROW_HEIGHTS.GROUP;
    }

    if (effectiveGroupBy !== 'none' && isCollapsed) {
      continue;
    }

    for (const task of bucket.tasks) {
      const dates = getTaskGanttDates(task);
      const subtasks = task.subtasks ?? [];
      const hasSubtasks = config.toggles.showSubtasks && subtasks.length > 0;
      const isExpanded = hasSubtasks && expandedTaskIds.has(task.id);

      const taskRow: Extract<GanttRow, { kind: 'task' }> = {
        kind: 'task',
        rowId: `task:${task.id}`,
        groupKey: bucket.group.key,
        groupColor: bucket.group.color,
        task,
        startDate: dates.startDate,
        dueDate: dates.dueDate,
        isScheduled: dates.isScheduled,
        hasSubtasks,
        isExpanded,
        top: cursorY,
        height: GANTT_ROW_HEIGHTS.TASK,
      };
      rows.push(taskRow);
      taskRowMap.set(task.id, taskRow);
      cursorY += GANTT_ROW_HEIGHTS.TASK;

      if (isExpanded) {
        const sortedSubs = [...subtasks].sort((a, b) => a.order - b.order);
        const parentBarColor = getBarColor(task, bucket.group.color, config.colorBy);
        for (const sub of sortedSubs) {
          const subDates = getTaskGanttDates(sub);
          rows.push({
            kind: 'subtask',
            rowId: `sub:${task.id}:${sub.id}`,
            groupKey: bucket.group.key,
            parentTaskId: task.id,
            subtask: sub,
            startDate: subDates.startDate,
            dueDate: subDates.dueDate,
            isScheduled: subDates.isScheduled,
            parentBarColor,
            top: cursorY,
            height: GANTT_ROW_HEIGHTS.SUBTASK,
          });
          cursorY += GANTT_ROW_HEIGHTS.SUBTASK;
        }
      }
    }

    rows.push({
      kind: 'inline-add',
      rowId: `add:${bucket.group.key}`,
      groupKey: bucket.group.key,
      group: bucket.group,
      top: cursorY,
      height: GANTT_ROW_HEIGHTS.INLINE_ADD,
    });
    cursorY += GANTT_ROW_HEIGHTS.INLINE_ADD;
  }

  return {
    rows,
    groups,
    totalHeight: cursorY,
    taskRowMap,
    groupExtraDates,
  };
}

const STATUS_BAR_CSS_VAR: Record<TaskStatus, string> = {
  TODO: 'var(--cu-gantt-bar-todo)',
  IN_PROGRESS: 'var(--cu-gantt-bar-in-progress)',
  IN_REVIEW: 'var(--cu-gantt-bar-in-review)',
  WAITING: 'var(--cu-gantt-bar-waiting)',
  DONE: 'var(--cu-gantt-bar-done)',
};

const STATUS_BAR_HEX_LIGHT: Record<TaskStatus, string> = {
  TODO: '#5b6ef5',
  IN_PROGRESS: '#2b8af0',
  IN_REVIEW: '#8b5cf6',
  WAITING: '#e5921a',
  DONE: '#22b07d',
};

const STATUS_BAR_HEX_DARK: Record<TaskStatus, string> = {
  TODO: '#6374f7',
  IN_PROGRESS: '#3b96f6',
  IN_REVIEW: '#9b72fa',
  WAITING: '#eca334',
  DONE: '#2ac08a',
};

export function getBarColor(
  task: LifeTask,
  groupColor: string,
  colorBy: GanttColorBy
): string {
  if (colorBy === 'group') {
    return groupColor || SPACE_META[task.spaceId]?.color || '#7b68ee';
  }
  if (colorBy === 'priority') {
    return CAL_PRIORITY_MAP[task.priority]?.color ?? '#f59e0b';
  }
  const status = normalizeCalStatus(task);
  return STATUS_BAR_CSS_VAR[status] ?? 'var(--cu-gantt-bar-todo)';
}

export function getBarHexColor(
  task: LifeTask,
  groupColor: string,
  colorBy: GanttColorBy,
  isDark = false
): string {
  if (colorBy === 'group') {
    return groupColor || SPACE_META[task.spaceId]?.color || '#7b68ee';
  }
  if (colorBy === 'priority') {
    return CAL_PRIORITY_MAP[task.priority]?.color ?? '#f59e0b';
  }
  const status = normalizeCalStatus(task);
  const map = isDark ? STATUS_BAR_HEX_DARK : STATUS_BAR_HEX_LIGHT;
  return map[status] ?? map.TODO;
}

export function buildGroupDependencyEdges(
  groups: GanttGroupMeta[]
): GanttDependencyEdge[] {
  const visibleIds = new Set(groups.map((g) => g.key));
  const edges: GanttDependencyEdge[] = [];
  for (const group of groups) {
    for (const predId of group.dependsOnGroupIds ?? []) {
      if (!visibleIds.has(predId) || predId === group.key) continue;
      edges.push({
        key: `grp:${predId}->${group.key}`,
        predecessorId: predId,
        successorId: group.key,
        isCritical: false,
      });
    }
  }
  return edges;
}

export interface CreateGanttTaskInput {
  title: string;
  spaceId: GanttSpaceId;
  status?: TaskStatus;
  priority?: TaskPriority;
  startDate?: string;
  dueDate?: string;
  estimatedMinutes?: number;
  projectId?: string;
  workstreamId?: string;
  planId?: string;
  milestoneId?: string;
  description?: string;
}

export function createGanttTask(input: CreateGanttTaskInput): LifeTask {
  const now = new Date().toISOString();
  const status: TaskStatus = input.status ?? 'TODO';
  const startDate = input.startDate || input.dueDate || undefined;
  const dueDate =
    input.dueDate && startDate
      ? input.dueDate >= startDate
        ? input.dueDate
        : startDate
      : input.dueDate || startDate || undefined;

  return {
    id: `task_${input.spaceId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    spaceId: input.spaceId,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    status,
    isCompleted: status === 'DONE',
    completedAt: status === 'DONE' ? now : undefined,
    priority: input.priority ?? 'medium',
    startDate,
    dueDate,
    isAllDay: true,
    estimatedMinutes:
      typeof input.estimatedMinutes === 'number' && input.estimatedMinutes > 0
        ? Math.round(input.estimatedMinutes)
        : undefined,
    projectId: input.projectId || undefined,
    workstreamId: input.workstreamId || undefined,
    planId: input.planId || undefined,
    milestoneId: input.planId && input.milestoneId ? input.milestoneId : undefined,
    sourceType: input.planId ? 'plan' : input.projectId ? 'project' : 'manual',
    boardOrder: Date.now(),
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateGanttTask(source: LifeTask): LifeTask {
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
    dependsOnTaskIds: undefined,
    focusSessions: undefined,
    actualMinutes: undefined,
    subtasks: subtasks.length > 0 ? subtasks : undefined,
    boardOrder: (source.boardOrder ?? Date.now()) + 1,
    createdAt: now,
    updatedAt: now,
  };
}

export async function exportGanttAsPng(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const computed = window.getComputedStyle(element);
  const bg =
    computed.backgroundColor && computed.backgroundColor !== 'rgba(0, 0, 0, 0)'
      ? computed.backgroundColor
      : document.documentElement.classList.contains('dark')
      ? '#16181f'
      : '#ffffff';

  const { toPng } = await import('html-to-image');
  const dataUrl = await toPng(element, {
    backgroundColor: bg,
    pixelRatio: 2,
    cacheBust: true,
    filter: (node) => {
      if (node instanceof HTMLElement && node.dataset.ganttExportIgnore === 'true') {
        return false;
      }
      return true;
    },
  });

  const link = document.createElement('a');
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportGanttAsSvg(svgMarkup: string, filename: string): void {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** True when a keyboard event originated inside a text-editable form field. */
export function isGanttEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

/** True when a dialog, alert dialog, or Radix popper overlay is currently mounted. */
export function hasGanttOpenOverlay(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      '[role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper]'
    )
  );
}
