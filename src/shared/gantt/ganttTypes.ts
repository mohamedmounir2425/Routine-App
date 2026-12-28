import type {
  LifeTask,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
} from '../../types/tasks';

export type GanttZoomScale = 'day' | 'week' | 'month' | 'quarter';
export type GanttGroupBy =
  | 'project'
  | 'workstream'
  | 'milestone'
  | 'status'
  | 'priority'
  | 'none';
export type GanttSortBy = 'manual' | 'startDate' | 'dueDate' | 'priority' | 'title';
export type GanttSortDir = 'asc' | 'desc';
export type GanttColorBy = 'status' | 'priority' | 'group';
export type GanttDirection = 'rtl' | 'ltr';
export type GanttWeekStart = 0 | 6; // 0 = Sunday, 6 = Saturday

export interface GanttVisibleColumns {
  dueDate: boolean;
  status: boolean;
  priority: boolean;
  duration: boolean;
  assignee: boolean;
}

export interface GanttBaselineItem {
  startDate: string;
  dueDate: string;
}

export interface GanttBaselineSnapshot {
  id: string;
  name: string;
  createdAt: string;
  items: Record<string, GanttBaselineItem>;
}

export interface GanttToggles {
  showCriticalPath: boolean;
  showDependencies: boolean;
  showSubtasks: boolean;
  showClosed: boolean;
  showWeekends: boolean;
  showRollupBars: boolean;
  autoRescheduleDependents: boolean;
  showTodayLine: boolean;
  showSlackTime: boolean;
  showProgressOnBars: boolean;
}

export interface GanttFilterState {
  priorities: TaskPriority[];
  statuses: TaskStatus[];
  assigneeMode: 'all' | 'me' | 'unassigned';
  searchQuery: string;
}

export interface GanttViewConfig {
  id: string;
  scopeKey: string;
  zoomScale: GanttZoomScale;
  groupBy: GanttGroupBy;
  sortBy: GanttSortBy;
  sortDir: GanttSortDir;
  colorBy: GanttColorBy;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  weekStartsOn: GanttWeekStart;
  weekendDays: number[];
  visibleColumns: GanttVisibleColumns;
  toggles: GanttToggles;
  filters: GanttFilterState;
  timelineDirection: GanttDirection;
  baselines: GanttBaselineSnapshot[];
  activeBaselineId: string | null;
  autosave: boolean;
  updatedAt: string;
}

export const GANTT_ROW_HEIGHTS = {
  HEADER: 56,
  GROUP: 40,
  TASK: 38,
  SUBTASK: 34,
  INLINE_ADD: 34,
} as const;

export interface GanttRollupBar {
  startDate: string;
  dueDate: string;
  totalCount: number;
  completedCount: number;
  progressPct: number;
}

export interface GanttGroupMeta {
  key: string;
  label: string;
  color: string;
  startDate?: string;
  dueDate?: string;
  icon?: string;
  isMilestone?: boolean;
  milestoneId?: string;
  projectId?: string;
  planId?: string;
  workstreamId?: string;
  dependsOnGroupIds?: string[];
  progressPctOverride?: number;
  isCompleted?: boolean;
}

export type GanttRow =
  | {
      kind: 'group';
      rowId: string;
      group: GanttGroupMeta;
      tasks: LifeTask[];
      rollup: GanttRollupBar | null;
      isCollapsed: boolean;
      top: number;
      height: number;
    }
  | {
      kind: 'task';
      rowId: string;
      groupKey: string;
      groupColor: string;
      task: LifeTask;
      startDate: string | null;
      dueDate: string | null;
      isScheduled: boolean;
      hasSubtasks: boolean;
      isExpanded: boolean;
      top: number;
      height: number;
    }
  | {
      kind: 'subtask';
      rowId: string;
      groupKey: string;
      parentTaskId: string;
      subtask: TaskSubtask;
      startDate: string | null;
      dueDate: string | null;
      isScheduled: boolean;
      parentBarColor: string;
      top: number;
      height: number;
    }
  | {
      kind: 'inline-add';
      rowId: string;
      groupKey: string;
      group: GanttGroupMeta;
      top: number;
      height: number;
    };

export interface GanttBarRect {
  left: number;
  right: number;
  width: number;
  top: number;
  height: number;
  centerY: number;
  startX: number;
  finishX: number;
}

export interface GanttHeaderCell {
  key: string;
  label: string;
  left: number;
  width: number;
  isToday?: boolean;
  isWeekend?: boolean;
  dateStr?: string;
}

export interface GanttDayColumn {
  index: number;
  dateStr: string;
  dayOfWeek: number;
  left: number;
  width: number;
  isToday: boolean;
  isWeekend: boolean;
}

export interface GanttTimelineWindow {
  startDate: string;
  endDate: string;
  totalDays: number;
}

export interface GanttDependencyEdge {
  key: string;
  predecessorId: string;
  successorId: string;
  isCritical: boolean;
}

export interface GanttAutoReschedulePatch {
  taskId: string;
  startDate: string;
  dueDate: string;
  previousStartDate: string;
  previousDueDate: string;
}

export interface GanttRoutedPath {
  pathD: string;
  arrowPoints: string;
  midPoint: { x: number; y: number };
}

export type GanttOffscreenSide = 'earlier' | 'later' | null;
