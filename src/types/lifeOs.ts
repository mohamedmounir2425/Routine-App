/**
 * Domain types for Life OS extended features:
 * - Home Projects & Steps (Domestic maintenance & multi-step projects)
 * - Goals & Milestones (Long-term roadmaps e.g. .NET, Quran memorization)
 * - Workout Schedule Entries (Multi-workout daily scheduling)
 * - Today Preferences (Customizable view toggles)
 */

export interface ProjectStep {
  id: string;
  title: string;
  isCompleted: boolean;
  completedAt?: string;
  order: number;
}

export type WorkstreamEngagementType = 'full_time' | 'part_time' | 'freelance' | 'personal';

export type WorkDefaultPermission = 'full_edit' | 'edit' | 'view';

export interface Workstream {
  id: string;
  name: string;
  description?: string;
  engagementType: WorkstreamEngagementType;
  color: string; // Hex e.g. '#3b82f6'
  icon?: string; // Emoji or short glyph e.g. '🏢'
  defaultPermission?: WorkDefaultPermission;
  isPrivate?: boolean;
  hourlyRate?: number;
  currency?: string; // e.g. 'EGP' | 'USD' | 'SAR'
  weeklyTargetHours?: number;
  sortOrder: number;
  isFavorite?: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkFolder {
  id: string;
  workstreamId: string;
  name: string;
  description?: string;
  color: string;
  icon?: string;
  isFavorite?: boolean;
  isPrivate?: boolean;
  isArchived?: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type WorkCustomFieldType =
  | 'money'
  | 'number'
  | 'dropdown'
  | 'checkbox'
  | 'text'
  | 'phone_url'
  | 'formula';

export interface WorkCustomFieldOption {
  id: string;
  label: string;
  color: string;
}

export type WorkFormulaOp = 'multiply' | 'divide' | 'add' | 'subtract';
export type WorkFormulaFormat = 'money' | 'number' | 'percent';
export type WorkFormulaOperand =
  | { kind: 'field'; fieldId: string } // another custom field id OR '__estimate_hours__' | '__tracked_hours__'
  | { kind: 'constant'; value: number };

export interface WorkFormulaConfig {
  left: WorkFormulaOperand;
  op: WorkFormulaOp;
  right: WorkFormulaOperand;
  format: WorkFormulaFormat;
  currency?: string;
}

export interface WorkCustomFieldDef {
  id: string;
  name: string;
  type: WorkCustomFieldType;
  currency?: string;
  options?: WorkCustomFieldOption[];
  formula?: WorkFormulaConfig;
}

export type WorkCustomFieldValue = string | number | boolean | null;

export interface LifeProject {
  id: string;
  spaceId?: 'home' | 'work'; // Optional for backward compatibility: undefined or 'home' = home project
  title: string;
  description?: string;
  status: 'backlog' | 'in_progress' | 'waiting' | 'completed';
  steps: ProjectStep[];
  nextActionId?: string;
  nextActionTitle?: string;
  targetDate?: string; // YYYY-MM-DD
  reviewDate?: string; // YYYY-MM-DD
  householdId?: string;
  visibility?: 'private' | 'household';
  createdAt: string;
  completedAt?: string;

  // Work OS / ClickUp hierarchy & billing (v3)
  workstreamId?: string;
  folderId?: string | null;
  startDate?: string; // YYYY-MM-DD
  color?: string;
  icon?: string;
  hourlyRate?: number;
  isFavorite?: boolean;
  isArchived?: boolean;

  // Work Project Hub Dev Context (Phase 2 - No secrets/tokens)
  repositoryUrl?: string;
  devUrl?: string;
  apiUrl?: string;
  branch?: string;
  runCommand?: string;
  requiresVpn?: boolean;
  setupNotes?: string;

  // Work lightweight custom field definitions (v7, capped at 8 per list)
  customFields?: WorkCustomFieldDef[];
}

// Backward compatibility aliases
export type HomeProject = LifeProject;
export type WorkProject = LifeProject;

export type PlanCategory = 'career' | 'faith' | 'health' | 'finance' | 'personal';

export type PlanHorizon = 'quarter' | 'year' | 'ambition';

export type GoalTargetKind =
  | 'number'
  | 'currency'
  | 'linked_project'
  | 'linked_learning'
  | 'habit_signal';

export type GoalHabitSignalSource =
  | 'worship_prayers'
  | 'worship_quran'
  | 'worship_wird'
  | 'health_workouts'
  | 'focus_minutes';

export type GoalHealthStatus = 'on_track' | 'at_risk' | 'off_track';

export interface GoalPlan {
  id: string;
  title: string;
  category: PlanCategory;
  description?: string;
  whyStatement?: string;
  horizon?: PlanHorizon;
  cycleLabel?: string;
  weeklyTargetMinutes?: number;
  isFavorite?: boolean;
  isArchived?: boolean;
  startDate?: string; // YYYY-MM-DD
  targetDate?: string; // YYYY-MM-DD
  status: 'active' | 'paused' | 'completed';
  color?: string;
  icon?: string;
  dependsOnPlanIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GoalTarget {
  id: string;
  planId: string;
  title: string;
  kind: GoalTargetKind;
  startValue: number;
  currentValue: number;
  targetValue: number;
  unit?: string;
  currency?: string;
  linkedProjectId?: string;
  linkedLearningId?: string;
  linkedVaultId?: string;
  habitSignalSource?: GoalHabitSignalSource;
  habitWindowDays?: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface GoalCheckin {
  id: string;
  planId: string;
  logDate: string; // YYYY-MM-DD
  kind: 'checkin' | 'proof' | 'focus';
  healthStatus?: GoalHealthStatus;
  progressPercent?: number;
  stepTitle?: string;
  note: string;
  durationMinutes?: number;
  pointsAwarded?: number;
  createdAt: string;
}

export interface PlanMilestone {
  id: string;
  planId: string;
  title: string;
  order: number;
  isCompleted: boolean;
  startDate?: string; // YYYY-MM-DD
  targetDate?: string; // YYYY-MM-DD
  completedAt?: string;
  dependsOnMilestoneIds?: string[];
}

export interface WorkoutScheduleEntry {
  id: string;
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  routineId: string;
  scheduledTime: string; // HH:mm
  sessionLabel?: string; // e.g. "صباحي - فك التيبس", "مسائي - تقوية الجذع"
  durationMinutes: number;
  isEnabled: boolean;
}

export type TodayFocusAnchor = 'balanced' | 'worship_first' | 'deep_work_first' | 'health_first';

export interface TodayRhythmOptions {
  workStart?: string; // HH:mm, default '08:30'
  workEnd?: string; // HH:mm, default '15:00'
  weekendDays?: number[]; // 0=Sun..6=Sat, default [5, 6]
  postureBreakEnabled?: boolean; // default true
  postureBreakIntervalMinutes?: number; // default 50
  restBreakMinutes?: number; // default 15
  focusAnchor?: TodayFocusAnchor; // default 'balanced'
}

export interface TodayPreferences {
  showWorship: boolean;
  showHealth: boolean;
  showWork: boolean;
  showHome: boolean;
  showPlans: boolean;
  showFinance?: boolean;
  worshipOptions?: {
    prayers?: boolean;
    azkar?: boolean;
    quran?: boolean;
  };
  workOptions?: {
    top3Only?: boolean;
    focusTimer?: boolean;
  };
  homeOptions?: {
    routines?: boolean;
    nextActionsOnly?: boolean;
  };
  plansOptions?: {
    showActiveProgress?: boolean;
    showDailyActions?: boolean;
  };
  rhythmOptions?: TodayRhythmOptions;
}

export const DEFAULT_TODAY_PREFERENCES: TodayPreferences = {
  showWorship: true,
  showHealth: true,
  showWork: true,
  showHome: true,
  showPlans: true,
  showFinance: true,
  worshipOptions: {
    prayers: true,
    azkar: true,
    quran: true,
  },
  workOptions: {
    top3Only: false,
    focusTimer: true,
  },
  homeOptions: {
    routines: true,
    nextActionsOnly: false,
  },
  plansOptions: {
    showActiveProgress: true,
    showDailyActions: true,
  },
  rhythmOptions: {
    workStart: '08:30',
    workEnd: '15:00',
    weekendDays: [5, 6],
    postureBreakEnabled: true,
    postureBreakIntervalMinutes: 50,
    restBreakMinutes: 15,
    focusAnchor: 'balanced',
  },
};
