import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  LifeTask,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';

export type CalendarViewMode = 'month' | 'week' | '4days' | 'day' | 'schedule';
export type CalendarColorBy = 'status' | 'priority' | 'space';
export type CalendarMonthRowHeight = 'auto' | 'compact';
export type CalendarTimeFormat = '12h' | '24h';
export type CalendarOpenTaskMode = 'drawer' | 'modal';
export type CalendarWeekStart = 0 | 6; // 0 = Sunday, 6 = Saturday

export interface CalendarContextLayers {
  prayers: boolean;
  workouts: boolean;
  milestones: boolean;
}

export interface CalendarVisibleFields {
  priority: boolean;
  timeEstimate: boolean;
  tags: boolean;
  spaceBadge: boolean;
  subtasks: boolean;
}

export interface CalendarFilterState {
  spaces: LifeSpaceId[];
  statuses: TaskStatus[];
  priorities: TaskPriority[];
  itemTypes: CalendarItemType[];
  tags: string[];
  assigneeMode: 'all' | 'me' | 'unassigned';
  showArchived: boolean;
  searchQuery: string;
}

export interface CalendarSavedFilter {
  id: string;
  name: string;
  filters: CalendarFilterState;
}

export interface CalendarViewConfig {
  id: string;
  scopeKey: string;
  viewMode: CalendarViewMode;
  weekStartsOn: CalendarWeekStart;
  weekendDays: number[];
  showWeekends: boolean;
  timeFormat: CalendarTimeFormat;
  colorBy: CalendarColorBy;
  monthRowHeight: CalendarMonthRowHeight;
  showWeekNumbers: boolean;
  stackFields: boolean;
  showSubtasks: boolean;
  showClosed: boolean;
  visibleFields: CalendarVisibleFields;
  filters: CalendarFilterState;
  savedFilters: CalendarSavedFilter[];
  autosave: boolean;
  isPinned: boolean;
  isDefault: boolean;
  openTasksIn: CalendarOpenTaskMode;
  contextLayers: CalendarContextLayers;
  restDays: string[];
  updatedAt: string;
}

export interface CalendarSpanSegment {
  task: LifeTask;
  startDate: string;
  endDate: string;
  startCol: number;
  spanCols: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
  isPast: boolean;
}

export interface TimedEventLayout {
  task: LifeTask;
  startMinutes: number;
  endMinutes: number;
  colIndex: number;
  totalCols: number;
  topPct: number;
  heightPct: number;
  isPast: boolean;
}

export interface CalendarDayCell {
  dateStr: string;
  dayOfMonth: number;
  dayOfWeek: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export interface CalendarGridWeek {
  weekKey: string;
  isoWeekNumber: number;
  days: CalendarDayCell[];
}
