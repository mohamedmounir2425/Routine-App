import { LifeSpaceId } from './spaces';
import type { WorkCustomFieldValue } from './lifeOs';

export type TaskPriority = 'high' | 'medium' | 'low';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'WAITING' | 'IN_REVIEW' | 'DONE';

export type CalendarItemType = 'task' | 'focus_time' | 'event' | 'reminder' | 'ooo' | 'time_off';

export interface TaskSubtask {
  id: string;
  title: string;
  isCompleted: boolean;
  order: number;
  priority?: TaskPriority;
  completedAt?: string;
  startDate?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  dependsOnIds?: string[];
}

export interface TaskChecklistItem {
  id: string;
  title: string;
  isDone: boolean;
}

export interface TaskChecklist {
  id: string;
  title: string;
  items: TaskChecklistItem[];
}

export interface TaskAttachment {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  contentHash?: string;
  isCover?: boolean;
  createdAt: string;
}

export interface TaskAssignee {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  isExternal?: boolean;
}

export interface TaskFocusSession {
  id: string;               // Unique session identifier e.g. "sess_1710400000_abc"
  taskId: string;           // Target task ID
  startedAt: string;        // ISO timestamp when focus began
  endedAt?: string;         // ISO timestamp when focus paused or completed (undefined if active)
  durationMinutes: number;  // Rounded elapsed duration in minutes
  note?: string;            // Optional session note
  tags?: string[];          // Optional session tags
  billable?: boolean;       // Optional billable toggle
  userName?: string;        // Optional display name of logger
  createdAt: string;        // ISO timestamp
}

export interface TaskWaitingContext {
  waitingOn?: string;         // e.g. "م. أحمد (Backend API)" or "Manager approval"
  waitingReason?: string;     // e.g. "Waiting for Swagger endpoint deployment"
  blockedSince?: string;      // ISO timestamp when task entered waiting state
  followUpDate?: string;      // YYYY-MM-DD
  alternativeTaskId?: string; // Optional task to switch to while waiting
}

export interface TaskInterruptionContext {
  interruptedAt?: string;         // ISO timestamp when interruption occurred
  interruptionReason?: string;    // e.g. "Urgent manager request", "Review colleague PR"
  interruptedBy?: string;         // e.g. "Manager", "Colleague", "QA"
  previousFocusedTaskId?: string; // Task ID that was active when interrupted
}

export interface LifeTask {
  id: string;
  spaceId: LifeSpaceId;
  title: string;
  description?: string;
  dueDate?: string; // YYYY-MM-DD
  scheduledTime?: string; // HH:mm
  estimatedMinutes?: number;
  // Actual minutes derived strictly from focusSessions, preserved on interface for fast reads
  actualMinutes?: number;
  priority: TaskPriority;

  // Task Status (Separate from focused state)
  status?: TaskStatus;

  // Preserved for 100% backward compatibility across all existing queries and views
  isCompleted: boolean;
  completedAt?: string;

  // Explicit Focus Sessions (Source of truth for actual task time)
  focusSessions?: TaskFocusSession[];

  // Waiting & Interruption contexts
  waitingContext?: TaskWaitingContext;
  interruptionContext?: TaskInterruptionContext;

  // Source Lineage & Project Relationship
  sourceType?: 'manual' | 'plan' | 'project' | 'routine';
  sourceId?: string;
  projectId?: string;
  planId?: string;
  milestoneId?: string;

  isRecurring?: boolean;
  recurrenceRule?: 'daily' | 'weekdays' | 'weekly';
  // History of completion dates for recurring tasks
  recurringCompletionDates?: string[];
  createdAt: string;
  updatedAt?: string;
  // dueDate is the planned day; deadlineAt is a fixed delivery deadline.
  deadlineAt?: string;
  commitment?: 'must' | 'should' | 'could';
  goalImpact?: 'high' | 'medium' | 'low';
  dependsOnTaskIds?: string[];

  // Stage 0 orthogonal scheduling, deferral & household scope attributes
  availableFrom?: string; // YYYY-MM-DD
  isSomeday?: boolean;
  reviewDate?: string; // YYYY-MM-DD
  taskCategory?: 'general' | 'maintenance';
  householdId?: string;
  visibility?: 'private' | 'household';
  assignedUserId?: string;
  completedByUserId?: string;

  // Work OS / ClickUp workspace attributes (v3)
  workstreamId?: string;
  startDate?: string; // YYYY-MM-DD
  boardOrder?: number;
  subtasks?: TaskSubtask[];

  // Shared ClickUp-quality Calendar attributes (v4)
  isAllDay?: boolean;
  startAt?: string; // UTC ISO timestamp for timed tasks/events
  endAt?: string; // UTC ISO timestamp for timed tasks/events
  calendarItemType?: CalendarItemType;
  tags?: string[];
  isFavorite?: boolean;
  isArchived?: boolean;

  // Work ClickUp checklists & attachments metadata (v5 — no Base64)
  checklists?: TaskChecklist[];
  attachments?: TaskAttachment[];

  // Work multi-select & external assignees (v6)
  assignees?: TaskAssignee[];

  // Work lightweight custom field values keyed by field id (v7)
  customFieldValues?: Record<string, WorkCustomFieldValue>;
}

export type DayPlanSourceType = 'task' | 'project_step' | 'routine_occurrence';

export type DayPlanSelectedItem =
  | {
      /** Canonical key: `task:${taskId}` */
      refKey: string;
      sourceType: 'task';
      taskId: string;
      position: number;
      isEssential?: boolean;
      addedAt: string;
    }
  | {
      /** Canonical key: `project_step:${projectId}:${stepId}` */
      refKey: string;
      sourceType: 'project_step';
      projectId: string;
      stepId: string;
      position: number;
      isEssential?: boolean;
      addedAt: string;
    }
  | {
      /** Canonical key: `routine_occurrence:${taskId}:${occurrenceDate}` */
      refKey: string;
      sourceType: 'routine_occurrence';
      taskId: string;
      occurrenceDate: string; // YYYY-MM-DD
      position: number;
      isEssential?: boolean;
      addedAt: string;
    };

export interface DayPlan {
  date: string;
  availableMinutes: number;
  endTime: string;
  essentialTaskIds: string[];
  selectedItems?: DayPlanSelectedItem[];
  updatedAt: string;
}

