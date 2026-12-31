import type {
  DayPlan,
  LifeTask,
  HomeProject,
  Workstream,
  WorkFolder,
  Routine,
  UserSettings,
  QuickNote,
  QuickNoteChecklistItem,
  QuickNoteColor,
  QuickNoteImageMeta,
  QuickNoteSpaceId,
} from '../types';
import { createDefaultCalendarViewConfig } from '../shared/calendar/calendarMath';
import type { CalendarViewConfig } from '../shared/calendar/calendarTypes';
import { createDefaultGanttViewConfig } from '../shared/gantt/ganttMath';
import type { GanttViewConfig } from '../shared/gantt/ganttTypes';

/** Explicit nulls clear removed values; omitted JSON keys would leave old cloud values. */
export function taskToCloud(userId: string, task: LifeTask) {
  const status = task.status ?? (task.isCompleted ? 'DONE' : 'TODO');
  return {
    id: task.id, user_id: userId, space_id: task.spaceId, title: task.title,
    description: task.description ?? null, due_date: task.dueDate ?? null,
    scheduled_time: task.scheduledTime ?? null, estimated_minutes: task.estimatedMinutes ?? null,
    priority: task.priority, status, is_completed: status === 'DONE', completed_at: task.completedAt ?? null,
    is_recurring: task.isRecurring ?? false, recurrence_rule: task.recurrenceRule ?? null,
    recurring_completion_dates: task.recurringCompletionDates ?? [],
    source_type: task.sourceType ?? null, source_id: task.sourceId ?? null,
    project_id: task.projectId ?? null, plan_id: task.planId ?? null, milestone_id: task.milestoneId ?? null,
    focus_sessions: task.focusSessions ?? [],
    actual_minutes: task.focusSessions ? task.focusSessions.reduce((sum, session) => sum + session.durationMinutes, 0) : task.actualMinutes ?? 0,
    waiting_context: task.waitingContext ?? null, interruption_context: task.interruptionContext ?? null,
    deadline_at: task.deadlineAt ?? null, commitment: task.commitment ?? null,
    goal_impact: task.goalImpact ?? null, depends_on_task_ids: task.dependsOnTaskIds ?? [],
    available_from: task.availableFrom ?? null, is_someday: task.isSomeday ?? false,
    review_date: task.reviewDate ?? null, task_category: task.taskCategory ?? null,
    household_id: task.householdId ?? null, visibility: task.visibility ?? 'private',
    assigned_user_id: task.assignedUserId ?? null,
    completed_by_user_id: task.completedByUserId ?? null,
    workstream_id: task.workstreamId ?? null,
    start_date: task.startDate ?? null,
    board_order: typeof task.boardOrder === 'number' ? task.boardOrder : null,
    subtasks: task.subtasks ?? [],
    is_all_day: task.isAllDay ?? null,
    start_at: task.startAt ?? null,
    end_at: task.endAt ?? null,
    calendar_item_type: task.calendarItemType ?? null,
    tags: task.tags ?? [],
    is_favorite: task.isFavorite ?? false,
    is_archived: task.isArchived ?? false,
    checklists: task.checklists ?? [],
    attachments: task.attachments ?? [],
    assignees: task.assignees ?? [],
    custom_field_values: task.customFieldValues ?? {},
    created_at: task.createdAt, updated_at: task.updatedAt ?? task.createdAt, client_data_version: 7,
  };
}

export type CloudTask = Partial<ReturnType<typeof taskToCloud>> & {
  id: string; title: string; space_id: LifeTask['spaceId']; is_completed: boolean; created_at: string;
};

export function taskFromCloud(row: CloudTask, local?: LifeTask): LifeTask {
  const base: LifeTask = {
    ...local, id: row.id, title: row.title, spaceId: row.space_id,
    description: row.description ?? undefined, dueDate: row.due_date ?? undefined,
    scheduledTime: row.scheduled_time ?? undefined, estimatedMinutes: row.estimated_minutes ?? undefined,
    priority: row.priority ?? 'medium', isCompleted: row.is_completed,
    completedAt: row.completed_at ?? undefined, isRecurring: row.is_recurring ?? false,
    recurrenceRule: row.recurrence_rule ?? undefined, createdAt: row.created_at,
  };
  // Newly added NULL columns on old rows are not evidence that local metadata was removed.
  const version = row.client_data_version ?? 0;
  if (version < 1) {
    base.status = row.is_completed ? 'DONE' : local?.status === 'DONE' ? 'TODO' : local?.status ?? 'TODO';
    // Older clients already write some lineage fields, even without the version marker.
    base.sourceType = row.source_type ?? local?.sourceType;
    base.sourceId = row.source_id ?? local?.sourceId;
    base.projectId = row.project_id ?? local?.projectId;
    base.planId = row.plan_id ?? local?.planId;
    base.milestoneId = row.milestone_id ?? local?.milestoneId;
    base.recurringCompletionDates = row.recurring_completion_dates ?? local?.recurringCompletionDates;
    return base;
  }
  const v1: LifeTask = {
    ...base, status: row.status ?? (row.is_completed ? 'DONE' : 'TODO'),
    sourceType: row.source_type ?? undefined, sourceId: row.source_id ?? undefined,
    projectId: row.project_id ?? undefined, planId: row.plan_id ?? undefined, milestoneId: row.milestone_id ?? undefined,
    recurringCompletionDates: row.recurring_completion_dates ?? [],
    focusSessions: row.focus_sessions ?? [], actualMinutes: row.actual_minutes ?? undefined,
    waitingContext: row.waiting_context ?? undefined, interruptionContext: row.interruption_context ?? undefined,
    deadlineAt: row.deadline_at ?? undefined, commitment: row.commitment ?? undefined,
    goalImpact: row.goal_impact ?? undefined, dependsOnTaskIds: row.depends_on_task_ids ?? [],
    updatedAt: row.updated_at ?? undefined,
  };
  if (version < 2) {
    return v1;
  }
  const v2: LifeTask = {
    ...v1,
    availableFrom: row.available_from ?? undefined,
    isSomeday: row.is_someday ? true : undefined,
    reviewDate: row.review_date ?? undefined,
    taskCategory: row.task_category ?? undefined,
    householdId: row.household_id ?? undefined,
    visibility: row.visibility && row.visibility !== 'private' ? row.visibility : local?.visibility ? row.visibility ?? undefined : undefined,
    assignedUserId: row.assigned_user_id ?? undefined,
    completedByUserId: row.completed_by_user_id ?? undefined,
  };
  if (version < 3) {
    return v2;
  }
  const v3: LifeTask = {
    ...v2,
    workstreamId: row.workstream_id ?? undefined,
    startDate: row.start_date ?? undefined,
    boardOrder: typeof row.board_order === 'number' ? row.board_order : undefined,
    subtasks: Array.isArray(row.subtasks) && row.subtasks.length > 0 ? row.subtasks : undefined,
  };
  if (version < 4) {
    return v3;
  }
  const v4: LifeTask = {
    ...v3,
    isAllDay: typeof row.is_all_day === 'boolean' ? row.is_all_day : undefined,
    startAt: row.start_at ?? undefined,
    endAt: row.end_at ?? undefined,
    calendarItemType: row.calendar_item_type ?? undefined,
    tags: Array.isArray(row.tags) && row.tags.length > 0 ? row.tags : undefined,
    isFavorite: row.is_favorite ? true : undefined,
    isArchived: row.is_archived ? true : undefined,
  };
  if (version < 5) {
    return v4;
  }
  const v5: LifeTask = {
    ...v4,
    checklists: Array.isArray(row.checklists) && row.checklists.length > 0 ? row.checklists : undefined,
    attachments: Array.isArray(row.attachments) && row.attachments.length > 0 ? row.attachments : undefined,
  };
  if (version < 6) {
    return local?.assignees ? { ...v5, assignees: local.assignees } : v5;
  }
  const v6: LifeTask = {
    ...v5,
    assignees: Array.isArray(row.assignees) && row.assignees.length > 0 ? row.assignees : undefined,
  };
  if (version < 7) {
    return local?.customFieldValues ? { ...v6, customFieldValues: local.customFieldValues } : v6;
  }
  const rawCf = row.custom_field_values;
  const hasCf = rawCf && typeof rawCf === 'object' && !Array.isArray(rawCf) && Object.keys(rawCf).length > 0;
  return {
    ...v6,
    customFieldValues: hasCf ? rawCf : undefined,
  };
}

export function calendarViewConfigToCloud(userId: string, config: CalendarViewConfig) {
  const { id, scopeKey, updatedAt, ...rest } = config;
  return {
    id,
    user_id: userId,
    scope_key: scopeKey,
    config: rest,
    updated_at: updatedAt,
  };
}

export type CloudCalendarViewConfig = {
  id: string;
  user_id?: string;
  scope_key: string;
  config?: Partial<CalendarViewConfig> | null;
  updated_at: string;
};

export function calendarViewConfigFromCloud(row: CloudCalendarViewConfig): CalendarViewConfig {
  const mode = row.scope_key === 'global' ? 'global' : 'space';
  const defaults = createDefaultCalendarViewConfig(row.scope_key, mode);
  const raw = row.config ?? {};
  return {
    ...defaults,
    ...raw,
    visibleFields: {
      ...defaults.visibleFields,
      ...(raw.visibleFields ?? {}),
    },
    filters: {
      ...defaults.filters,
      ...(raw.filters ?? {}),
    },
    id: row.id,
    scopeKey: row.scope_key,
    updatedAt: row.updated_at,
  };
}

export function ganttViewConfigToCloud(userId: string, config: GanttViewConfig) {
  const { id, scopeKey, updatedAt, ...rest } = config;
  return {
    id,
    user_id: userId,
    scope_key: scopeKey,
    config: rest,
    updated_at: updatedAt,
  };
}

export type CloudGanttViewConfig = {
  id: string;
  user_id?: string;
  scope_key: string;
  config?: Partial<GanttViewConfig> | null;
  updated_at: string;
};

export function ganttViewConfigFromCloud(row: CloudGanttViewConfig): GanttViewConfig {
  const defaults = createDefaultGanttViewConfig(row.scope_key);
  const raw = row.config ?? {};
  return {
    ...defaults,
    ...raw,
    timelineDirection:
      raw.timelineDirection === 'ltr' || raw.timelineDirection === 'rtl'
        ? raw.timelineDirection
        : 'ltr',
    baselines: Array.isArray(raw.baselines) ? raw.baselines : [],
    activeBaselineId:
      typeof raw.activeBaselineId === 'string' ? raw.activeBaselineId : null,
    weekendDays: Array.isArray(raw.weekendDays) ? raw.weekendDays : defaults.weekendDays,
    visibleColumns: {
      ...defaults.visibleColumns,
      ...(raw.visibleColumns ?? {}),
    },
    toggles: {
      ...defaults.toggles,
      ...(raw.toggles ?? {}),
    },
    filters: {
      ...defaults.filters,
      ...(raw.filters ?? {}),
    },
    id: row.id,
    scopeKey: row.scope_key,
    updatedAt: row.updated_at,
  };
}

export function workstreamToCloud(userId: string, workstream: Workstream) {
  return {
    id: workstream.id,
    user_id: userId,
    name: workstream.name,
    description: workstream.description ?? null,
    engagement_type: workstream.engagementType,
    color: workstream.color,
    icon: workstream.icon ?? null,
    default_permission: workstream.defaultPermission ?? null,
    is_private: workstream.isPrivate ?? false,
    hourly_rate: typeof workstream.hourlyRate === 'number' ? workstream.hourlyRate : null,
    currency: workstream.currency ?? null,
    weekly_target_hours: typeof workstream.weeklyTargetHours === 'number' ? workstream.weeklyTargetHours : null,
    sort_order: workstream.sortOrder ?? 0,
    is_favorite: workstream.isFavorite ?? false,
    is_archived: workstream.isArchived ?? false,
    created_at: workstream.createdAt,
    updated_at: workstream.updatedAt,
  };
}

export function workstreamFromCloud(
  row: Partial<ReturnType<typeof workstreamToCloud>> & {
    id: string;
    name: string;
    engagement_type: Workstream['engagementType'];
    color: string;
    created_at: string;
    updated_at: string;
  }
): Workstream {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    engagementType: row.engagement_type,
    color: row.color,
    icon: row.icon ?? undefined,
    defaultPermission: row.default_permission ?? undefined,
    isPrivate: row.is_private ? true : undefined,
    hourlyRate: row.hourly_rate !== null && row.hourly_rate !== undefined ? Number(row.hourly_rate) : undefined,
    currency: row.currency ?? undefined,
    weeklyTargetHours:
      row.weekly_target_hours !== null && row.weekly_target_hours !== undefined
        ? Number(row.weekly_target_hours)
        : undefined,
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : Number(row.sort_order ?? 0),
    isFavorite: row.is_favorite ? true : undefined,
    isArchived: row.is_archived ?? false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function workFolderToCloud(userId: string, folder: WorkFolder) {
  return {
    id: folder.id,
    user_id: userId,
    workstream_id: folder.workstreamId,
    name: folder.name,
    description: folder.description ?? null,
    color: folder.color,
    icon: folder.icon ?? null,
    is_favorite: folder.isFavorite ?? false,
    is_private: folder.isPrivate ?? false,
    is_archived: folder.isArchived ?? false,
    sort_order: folder.sortOrder ?? 0,
    created_at: folder.createdAt,
    updated_at: folder.updatedAt,
  };
}

export function workFolderFromCloud(
  row: Partial<ReturnType<typeof workFolderToCloud>> & {
    id: string;
    workstream_id: string;
    name: string;
    color: string;
    created_at: string;
    updated_at: string;
  }
): WorkFolder {
  return {
    id: row.id,
    workstreamId: row.workstream_id,
    name: row.name,
    description: row.description ?? undefined,
    color: row.color,
    icon: row.icon ?? undefined,
    isFavorite: row.is_favorite ? true : undefined,
    isPrivate: row.is_private ? true : undefined,
    isArchived: row.is_archived ? true : undefined,
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : Number(row.sort_order ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function projectToCloud(userId: string, project: HomeProject) {
  return {
    id: project.id, user_id: userId, space_id: project.spaceId ?? 'home', title: project.title,
    description: project.description ?? null, status: project.status, steps: project.steps,
    next_action_id: project.nextActionId ?? null, next_action_title: project.nextActionTitle ?? null,
    target_date: project.targetDate ?? null, review_date: project.reviewDate ?? null,
    household_id: project.householdId ?? null, visibility: project.visibility ?? 'private',
    created_at: project.createdAt, completed_at: project.completedAt ?? null,
    repository_url: project.repositoryUrl ?? null, dev_url: project.devUrl ?? null, api_url: project.apiUrl ?? null,
    branch: project.branch ?? null, run_command: project.runCommand ?? null,
    requires_vpn: project.requiresVpn ?? false, setup_notes: project.setupNotes ?? null,
    workstream_id: project.workstreamId ?? null,
    folder_id: project.folderId ?? null,
    start_date: project.startDate ?? null,
    color: project.color ?? null,
    icon: project.icon ?? null,
    hourly_rate: typeof project.hourlyRate === 'number' ? project.hourlyRate : null,
    is_favorite: project.isFavorite ?? false,
    is_archived: project.isArchived ?? false,
    custom_fields: project.customFields ?? [],
  };
}

export function projectFromCloud(row: Partial<ReturnType<typeof projectToCloud>> & { id: string; title: string; status: HomeProject['status']; created_at: string }): HomeProject {
  return {
    id: row.id, spaceId: row.space_id ?? 'home', title: row.title, description: row.description ?? undefined,
    status: row.status, steps: row.steps ?? [], nextActionId: row.next_action_id ?? undefined,
    nextActionTitle: row.next_action_title ?? undefined, targetDate: row.target_date ?? undefined,
    reviewDate: row.review_date ?? undefined, householdId: row.household_id ?? undefined,
    visibility: row.visibility ?? (row.review_date !== undefined || row.household_id !== undefined ? 'private' : undefined),
    createdAt: row.created_at, completedAt: row.completed_at ?? undefined,
    repositoryUrl: row.repository_url ?? undefined, devUrl: row.dev_url ?? undefined, apiUrl: row.api_url ?? undefined,
    branch: row.branch ?? undefined, runCommand: row.run_command ?? undefined,
    requiresVpn: row.requires_vpn ?? false, setupNotes: row.setup_notes ?? undefined,
    workstreamId: row.workstream_id ?? undefined,
    folderId: row.folder_id ?? undefined,
    startDate: row.start_date ?? undefined,
    color: row.color ?? undefined,
    icon: row.icon ?? undefined,
    hourlyRate: row.hourly_rate !== null && row.hourly_rate !== undefined ? Number(row.hourly_rate) : undefined,
    isFavorite: row.is_favorite ? true : undefined,
    isArchived: row.is_archived ? true : undefined,
    customFields:
      Array.isArray(row.custom_fields) && row.custom_fields.length > 0
        ? row.custom_fields
        : undefined,
  };
}

export function routineToCloud(userId: string, routine: Routine) {
  return {
    id: routine.id, user_id: userId, name: routine.name, description: routine.description,
    exercise_ids: routine.exerciseIds, total_estimated_minutes: routine.totalEstimatedMinutes,
    level: routine.level, tag: routine.tag, custom_exercise_configs: routine.customExerciseConfigs ?? {},
    is_default: routine.isDefault ?? false, is_mini_rescue: routine.isMiniRescue ?? false,
    plan_session_id: routine.planSessionId ?? null, week_number: routine.weekNumber ?? null,
    session_code: routine.sessionCode ?? null, prescriptions: routine.prescriptions ?? null,
  };
}

export function routineFromCloud(row: ReturnType<typeof routineToCloud>): Routine {
  return {
    id: row.id, name: row.name, description: row.description ?? '', exerciseIds: row.exercise_ids ?? [],
    totalEstimatedMinutes: row.total_estimated_minutes ?? 10, level: row.level ?? 'gentle',
    tag: row.tag ?? 'تمرين مخصص', isCustom: true, customExerciseConfigs: row.custom_exercise_configs ?? {},
    isDefault: row.is_default ?? false, isMiniRescue: row.is_mini_rescue ?? false,
    planSessionId: row.plan_session_id ?? undefined, weekNumber: row.week_number ?? undefined,
    sessionCode: row.session_code ?? undefined, prescriptions: row.prescriptions ?? undefined,
  };
}

export function dayPlanToCloud(userId: string, plan: DayPlan) {
  const seen = new Set<string>();
  const selected = (plan.selectedItems ?? []).filter(item => {
    if (!item || typeof item.refKey !== 'string' || seen.has(item.refKey)) return false;
    seen.add(item.refKey);
    return true;
  }).map((item, idx) => ({ ...item, position: idx }));
  return {
    id: `${userId}_date_${plan.date}`, user_id: userId, date: plan.date,
    available_minutes: plan.availableMinutes, end_time: plan.endTime,
    essential_task_ids: [...new Set(plan.essentialTaskIds)],
    selected_items: selected,
    updated_at: plan.updatedAt,
  };
}

export function dayPlanFromCloud(row: Partial<ReturnType<typeof dayPlanToCloud>> & { date: string; available_minutes: number; end_time: string; updated_at: string }): DayPlan {
  const plan: DayPlan = {
    date: row.date, availableMinutes: row.available_minutes, endTime: row.end_time,
    essentialTaskIds: row.essential_task_ids ?? [], updatedAt: row.updated_at,
  };
  if (Array.isArray(row.selected_items) && row.selected_items.length > 0) {
    plan.selectedItems = row.selected_items;
  }
  return plan;
}

export function settingsToCloud(userId: string, settings: UserSettings) {
  return {
        id: userId,
        user_name: settings.userName,
        theme: settings.theme || 'dark',
        active_plan_type: settings.activePlanType || '4-weeks',
        current_week_number: settings.currentWeekNumber || 1,
        current_level_number: settings.currentLevelNumber || 1,
        sound_beeps_enabled: settings.soundBeepsEnabled,
        voice_coach_enabled: settings.voiceCoachEnabled,
        voice_language: settings.voiceLanguage || 'ar',
        default_rest_seconds: settings.defaultRestSeconds || 20,
        reminder_enabled: settings.reminderEnabled,
        reminder_time: settings.reminderTime || '18:30',
        reminder_days: settings.reminderDays || [6, 1, 3, 4],
        work_break_reminder_enabled: settings.workBreakReminderEnabled,
        work_break_interval_minutes: settings.workBreakIntervalMinutes || 45,
        screen_wake_lock: settings.screenWakeLock,
        workout_video_autoplay: settings.workoutVideoAutoplay ?? true,
        workout_video_muted: settings.workoutVideoMuted ?? true,
        workout_video_loop: settings.workoutVideoLoop ?? true,
        workout_default_view_mode: settings.workoutDefaultViewMode || 'video',
        today_preferences: settings.todayPreferences ?? null,
        enabled_spaces: settings.enabledSpaces || ['worship', 'health', 'work', 'plans'],
        has_completed_onboarding: settings.hasCompletedOnboarding ?? true,
        updated_at: new Date().toISOString(),

  };
}

const VALID_QUICK_NOTE_COLORS = new Set<QuickNoteColor>([
  'default',
  'amber',
  'emerald',
  'sky',
  'violet',
  'rose',
]);

const VALID_QUICK_NOTE_SPACES = new Set<QuickNoteSpaceId>([
  'work',
  'home',
  'health',
  'worship',
  'plans',
  'finance',
  'marsa',
  'today',
  'calendar',
  'progress',
  'settings',
]);

const MAX_SYNCED_QUICK_NOTE_IMAGES = 10;

function normalizeQuickNoteChecklist(raw: unknown): QuickNoteChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `qci_${idx}`,
      text: typeof item.text === 'string' ? item.text : '',
      isDone: Boolean(item.isDone),
    }));
}

function normalizeQuickNoteImages(raw: unknown): QuickNoteImageMeta[] {
  if (!Array.isArray(raw)) return [];
  const out: QuickNoteImageMeta[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const storagePath = typeof rec.storagePath === 'string' ? rec.storagePath.trim() : '';
    if (!id || !storagePath || seen.has(id)) continue;
    seen.add(id);
    const width =
      typeof rec.width === 'number' && Number.isFinite(rec.width) && rec.width > 0
        ? Math.round(rec.width)
        : undefined;
    const height =
      typeof rec.height === 'number' && Number.isFinite(rec.height) && rec.height > 0
        ? Math.round(rec.height)
        : undefined;
    out.push({
      id,
      name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'note-image.webp',
      storagePath,
      mimeType:
        typeof rec.mimeType === 'string' && rec.mimeType.trim()
          ? rec.mimeType.trim()
          : 'image/webp',
      sizeBytes:
        typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) && rec.sizeBytes >= 0
          ? Math.round(rec.sizeBytes)
          : 0,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      createdAt:
        typeof rec.createdAt === 'string' && rec.createdAt.trim()
          ? rec.createdAt
          : new Date().toISOString(),
    });
    if (out.length >= MAX_SYNCED_QUICK_NOTE_IMAGES) break;
  }
  return out;
}

export function quickNoteToCloud(userId: string, note: QuickNote) {
  const checklist = normalizeQuickNoteChecklist(note.checklist);
  const images = normalizeQuickNoteImages(note.images);
  const color: QuickNoteColor = VALID_QUICK_NOTE_COLORS.has(note.color) ? note.color : 'default';
  const space_id: QuickNoteSpaceId | null =
    note.spaceId && VALID_QUICK_NOTE_SPACES.has(note.spaceId) ? note.spaceId : null;
  return {
    id: note.id,
    user_id: userId,
    title: note.title ?? '',
    content: note.content ?? '',
    checklist,
    images,
    color,
    is_pinned: Boolean(note.isPinned),
    is_archived: Boolean(note.isArchived),
    space_id,
    created_at: note.createdAt,
    updated_at: note.updatedAt ?? note.createdAt,
  };
}

export type CloudQuickNote = {
  id: string;
  user_id?: string;
  title?: string | null;
  content?: string | null;
  checklist?: QuickNoteChecklistItem[] | null;
  images?: QuickNoteImageMeta[] | null;
  color?: string | null;
  is_pinned?: boolean | null;
  is_archived?: boolean | null;
  space_id?: string | null;
  created_at: string;
  updated_at?: string | null;
};

export function quickNoteFromCloud(row: CloudQuickNote): QuickNote {
  const checklist = normalizeQuickNoteChecklist(row.checklist);
  const images = normalizeQuickNoteImages(row.images);
  const rawColor = typeof row.color === 'string' ? (row.color as QuickNoteColor) : 'default';
  const color: QuickNoteColor = VALID_QUICK_NOTE_COLORS.has(rawColor) ? rawColor : 'default';
  const rawSpace = typeof row.space_id === 'string' ? (row.space_id as QuickNoteSpaceId) : null;
  const spaceId: QuickNoteSpaceId | undefined =
    rawSpace && VALID_QUICK_NOTE_SPACES.has(rawSpace) ? rawSpace : undefined;
  return {
    id: row.id,
    title: typeof row.title === 'string' ? row.title : '',
    content: typeof row.content === 'string' ? row.content : '',
    checklist,
    imageIds: images.map((img) => img.id),
    ...(images.length > 0 ? { images } : {}),
    color,
    isPinned: Boolean(row.is_pinned),
    isArchived: Boolean(row.is_archived),
    ...(spaceId ? { spaceId } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}
