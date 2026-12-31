import { GoalHealthStatus, LifeSpaceId, TaskPriority } from '../../types';

export type TodayItemType =
  | 'prayer'
  | 'dhikr'
  | 'quran'
  | 'workout'
  | 'work_task'
  | 'health_task'
  | 'home_task'
  | 'worship_task'
  | 'home_routine'
  | 'project_action'
  | 'plan_action'
  | 'focus_session'
  | 'finance_commitment';

export type TodayItemTimeTag =
  | 'now'        // Current window (e.g. current prayer window, workout due right now)
  | 'overdue'    // Scheduled earlier today or past due date
  | 'scheduled'  // Bound to a specific time today (HH:mm)
  | 'flexible'   // Unscheduled / flexible anytime today
  | 'completed'; // Finished for today

export type TodayItemStatus =
  | 'skipped'
  | 'partial'
  | 'pending'    // Awaiting execution
  | 'now'        // In the active execution window right now
  | 'overdue'    // Scheduled window passed or overdue
  | 'completed'; // Completed for today

export type TodayActionType =
  | 'log_prayer'
  | 'start_workout'
  | 'open_azkar'
  | 'open_quran'
  | 'log_learning'
  | 'toggle_task'
  | 'complete_project_step'
  | 'start_focus'
  | 'toggle_finance_commitment';

/**
 * Normalized read-model item for Today Execution Center.
 * Generated purely in-memory by todayAggregator.ts (NOT a Dexie table).
 */
export interface TodayItem {
  id: string; // Unique instance ID for today (e.g. 'prayer_dhuhr_2026-09-07')
  sourceId: string; // ID of the underlying entity (taskId, projectId, routineId, prayer name)
  refKey?: string; // Canonical DayPlanSelectedItem key (e.g. 'task:123', 'project_step:p1:s1')
  type: TodayItemType;
  space: LifeSpaceId;
  title: string;
  subtitle?: string;
  categoryLabel?: string; // e.g. "مشروع ضلفة الدولاب", "تعلم .NET"
  projectId?: string;
  projectTitle?: string;
  planId?: string;
  planTitle?: string;
  milestoneId?: string;
  milestoneTitle?: string;
  scheduledTime?: string; // HH:mm
  estimatedMinutes?: number;
  priority?: TaskPriority; // 'high' | 'medium' | 'low'
  timeTag: TodayItemTimeTag;
  status: TodayItemStatus;
  isCompleted: boolean;
  completedAt?: string;
  isSelectedForToday?: boolean;
  isEssentialForToday?: boolean;
  selectionPosition?: number;
  suggestionReason?: string;
  actionType: TodayActionType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  actionPayload?: Record<string, any>;
  sortKey: number; // Deterministic sorting rank
}

export type TodaySectionId =
  | 'skipped'
  | 'now'
  | 'overdue'
  | 'scheduled'
  | 'selected'
  | 'high_priority'
  | 'next_actions'
  | 'tasks'
  | 'plans'
  | 'completed';

export interface TodaySection {
  id: TodaySectionId;
  title: string;
  items: TodayItem[];
  badgeCount?: number;
}

export interface ActivePlanSummary {
  id: string;
  title: string;
  category: string;
  progressPercent: number;
  nextMilestoneTitle?: string;
  todayActionCount: number;
  healthStatus?: GoalHealthStatus | null;
  weeklyLoggedMinutes?: number;
  weeklyTargetMinutes?: number;
  nextTargetLabel?: string;
}

export interface TodayPlanQuickCard {
  id: string;
  title: string;
  progressPercent: number;
  idleDays: number;
  isIdle: boolean;
  nextMilestone?: { id: string; title: string };
  manualTarget?: {
    id: string;
    title: string;
    kind: 'number' | 'currency';
    currentValue: number;
    targetValue: number;
    unit?: string;
    currency?: string;
  };
  linkedCourse?: {
    id: string;
    title: string;
    completedUnits: number;
    totalUnits: number;
    unitLabel?: string;
    targetDailyUnits?: number;
  };
}

export interface TodaySpaceSnapshots {
  worship?: {
    prayersDone: number;
    prayersTotal: number;
    prayerDots: Array<{ code: string; done: boolean }>;
    nextPrayerNameAr?: string;
    nextPrayerTime?: string;
    nextPrayerCountdown?: string;
    quranPagesToday: number;
    quranDailyTarget: number;
    azkarTitleAr?: string;
    azkarKey?: string;
    azkarDone: boolean;
    morningAzkarDone?: boolean;
    eveningAzkarDone?: boolean;
    activeCourse?: {
      id: string;
      title: string;
      completedUnits: number;
      totalUnits: number;
      unitLabel?: string;
      targetDailyUnits?: number;
    };
  };
  work?: {
    openCount: number;
    doneCount: number;
    topTask?: { id: string; title: string; estimatedMinutes?: number };
  };
  health?: {
    workoutsDone: number;
    workoutsTotal: number;
    nextWorkoutTitle?: string;
    nextWorkoutItemId?: string;
    nextWorkoutCanStart?: boolean;
    nutritionStatus?: 'yes' | 'partial' | 'no' | null;
    nutritionPlanName?: string;
  };
  home?: {
    openTasksCount: number;
    urgentShoppingCount: number;
    topItemTitle?: string;
    topItemId?: string;
  };
  plans?: {
    activeCount: number;
    avgProgress: number;
    idlePlan?: { id: string; title: string; idleDays: number };
    idlePlans?: Array<{ id: string; title: string; idleDays: number }>;
    topPlan?: { id: string; title: string; progressPercent: number };
    activeCards?: TodayPlanQuickCard[];
  };
  finance?: {
    nearestVault?: {
      id: string;
      title: string;
      currentAmount: number;
      targetAmount: number;
      currency: string;
    };
    activeVaults?: Array<{
      id: string;
      title: string;
      currentAmount: number;
      targetAmount: number;
      currency: string;
    }>;
    dueCommitment?: {
      id: string;
      title: string;
      amount: number;
      cycleKey: string;
      isPaid: boolean;
    };
    dueCommitments?: Array<{
      id: string;
      title: string;
      amount: number;
      cycleKey: string;
      isPaid: boolean;
      daysUntilDue?: number;
      currency: string;
    }>;
  };
}

/**
 * The consolidated result returned by todayAggregator
 */
export interface TodayAggregationResult {
  dateStr: string; // YYYY-MM-DD
  items: TodayItem[];
  sections: TodaySection[];
  suggestions?: TodayItem[];
  nextUp: TodayItem | null;
  totalCount: number;
  completedCount: number;
  completionRate: number; // 0 to 100
  spaceBreakdown: Record<LifeSpaceId, { total: number; completed: number }>;
  activePlansSummary: ActivePlanSummary[];
  spaceSnapshots?: TodaySpaceSnapshots;
}
