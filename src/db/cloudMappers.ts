import type { DayPlan, LifeTask, HomeProject, Routine, UserSettings, WorkoutScheduleEntry, WorkoutLog, NutritionPlan } from '../types';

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
    created_at: task.createdAt, updated_at: task.updatedAt ?? task.createdAt, client_data_version: 1,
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
  if ((row.client_data_version ?? 0) < 1) {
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
  return {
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
}

export function projectToCloud(userId: string, project: HomeProject) {
  return {
    id: project.id, user_id: userId, space_id: project.spaceId ?? 'home', title: project.title,
    description: project.description ?? null, status: project.status, steps: project.steps,
    next_action_id: project.nextActionId ?? null, next_action_title: project.nextActionTitle ?? null,
    target_date: project.targetDate ?? null, created_at: project.createdAt, completed_at: project.completedAt ?? null,
    repository_url: project.repositoryUrl ?? null, dev_url: project.devUrl ?? null, api_url: project.apiUrl ?? null,
    branch: project.branch ?? null, run_command: project.runCommand ?? null,
    requires_vpn: project.requiresVpn ?? false, setup_notes: project.setupNotes ?? null,
  };
}

export function projectFromCloud(row: ReturnType<typeof projectToCloud>): HomeProject {
  return {
    id: row.id, spaceId: row.space_id ?? 'home', title: row.title, description: row.description ?? undefined,
    status: row.status, steps: row.steps ?? [], nextActionId: row.next_action_id ?? undefined,
    nextActionTitle: row.next_action_title ?? undefined, targetDate: row.target_date ?? undefined,
    createdAt: row.created_at, completedAt: row.completed_at ?? undefined,
    repositoryUrl: row.repository_url ?? undefined, devUrl: row.dev_url ?? undefined, apiUrl: row.api_url ?? undefined,
    branch: row.branch ?? undefined, runCommand: row.run_command ?? undefined,
    requiresVpn: row.requires_vpn ?? false, setupNotes: row.setup_notes ?? undefined,
  };
}

export function routineToCloud(userId: string, routine: Routine) {
  const configs: Record<string, unknown> = { ...(routine.customExerciseConfigs ?? {}) };
  const hasExtendedPlanMeta =
    routine.healthGoal !== undefined ||
    routine.sessions !== undefined ||
    routine.weeks !== undefined ||
    routine.enrollment !== undefined ||
    routine.isTemplate !== undefined ||
    routine.isArchived !== undefined ||
    routine.painTrackingEnabled !== undefined ||
    routine.createdAt !== undefined ||
    routine.updatedAt !== undefined;

  if (hasExtendedPlanMeta) {
    configs.__planMeta = {
      healthGoal: routine.healthGoal,
      sessions: routine.sessions,
      weeks: routine.weeks,
      enrollment: routine.enrollment,
      isTemplate: routine.isTemplate,
      isArchived: routine.isArchived,
      painTrackingEnabled: routine.painTrackingEnabled,
      createdAt: routine.createdAt,
      updatedAt: routine.updatedAt,
    };
  }

  return {
    id: routine.id, user_id: userId, name: routine.name, description: routine.description,
    exercise_ids: routine.exerciseIds, total_estimated_minutes: routine.totalEstimatedMinutes,
    level: routine.level, tag: routine.tag, custom_exercise_configs: configs,
    is_default: routine.isDefault ?? false, is_mini_rescue: routine.isMiniRescue ?? false,
    plan_session_id: routine.planSessionId ?? null, week_number: routine.weekNumber ?? null,
    session_code: routine.sessionCode ?? null, prescriptions: routine.prescriptions ?? null,
  };
}

export function routineFromCloud(row: ReturnType<typeof routineToCloud>): Routine {
  const rawConfigs = { ...(row.custom_exercise_configs ?? {}) } as Record<string, unknown>;
  const meta = rawConfigs.__planMeta as Partial<Routine> | undefined;
  delete rawConfigs.__planMeta;

  const base: Routine = {
    id: row.id, name: row.name, description: row.description ?? '', exerciseIds: row.exercise_ids ?? [],
    totalEstimatedMinutes: row.total_estimated_minutes ?? 10, level: row.level ?? 'gentle',
    tag: row.tag ?? 'تمرين مخصص', isCustom: true, customExerciseConfigs: rawConfigs as Routine['customExerciseConfigs'],
    isDefault: row.is_default ?? false, isMiniRescue: row.is_mini_rescue ?? false,
    planSessionId: row.plan_session_id ?? undefined, weekNumber: row.week_number ?? undefined,
    sessionCode: row.session_code ?? undefined, prescriptions: row.prescriptions ?? undefined,
  };
  if (meta && typeof meta === 'object') {
    if (meta.healthGoal !== undefined) base.healthGoal = meta.healthGoal;
    if (meta.sessions !== undefined) base.sessions = meta.sessions;
    if (meta.weeks !== undefined) base.weeks = meta.weeks;
    if (meta.enrollment !== undefined) base.enrollment = meta.enrollment;
    if (meta.isTemplate !== undefined) base.isTemplate = meta.isTemplate;
    if (meta.isArchived !== undefined) base.isArchived = meta.isArchived;
    if (meta.painTrackingEnabled !== undefined) base.painTrackingEnabled = meta.painTrackingEnabled;
    if (meta.createdAt !== undefined) base.createdAt = meta.createdAt;
    if (meta.updatedAt !== undefined) base.updatedAt = meta.updatedAt;
  }
  return base;
}

const WS_META_MARKER = '\n__wsMeta:';

export function workoutScheduleToCloud(userId: string, entry: WorkoutScheduleEntry) {
  const validHHmm = /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.scheduledTime || '');
  const hasExtended =
    !validHHmm ||
    !entry.routineId ||
    entry.sessionId !== undefined ||
    entry.sessionName !== undefined ||
    entry.isRestDay !== undefined ||
    entry.restReason !== undefined ||
    entry.startDate !== undefined ||
    entry.endDate !== undefined ||
    entry.durationWeeks !== undefined ||
    entry.enrollmentId !== undefined ||
    entry.weekNumber !== undefined ||
    entry.sessionCode !== undefined ||
    (entry.overrides !== undefined && entry.overrides.length > 0) ||
    entry.conflictReview !== undefined ||
    entry.migratedFromLegacy !== undefined;

  let sessionLabel: string | null = entry.sessionLabel ?? null;
  if (hasExtended) {
    const meta = {
      hasTime: validHHmm,
      sessionId: entry.sessionId,
      sessionName: entry.sessionName,
      isRestDay: entry.isRestDay,
      restReason: entry.restReason,
      startDate: entry.startDate,
      endDate: entry.endDate,
      durationWeeks: entry.durationWeeks,
      enrollmentId: entry.enrollmentId,
      weekNumber: entry.weekNumber,
      sessionCode: entry.sessionCode,
      overrides: entry.overrides,
      conflictReview: entry.conflictReview,
      migratedFromLegacy: entry.migratedFromLegacy,
    };
    sessionLabel = `${entry.sessionLabel ?? ''}${WS_META_MARKER}${JSON.stringify(meta)}`;
  }

  return {
    id: entry.id,
    user_id: userId,
    day_of_week: entry.dayOfWeek,
    routine_id: entry.routineId || '__rest__',
    scheduled_time: validHHmm ? entry.scheduledTime : '00:00',
    session_label: sessionLabel,
    duration_minutes: Math.max(0, Math.min(1440, Math.round(entry.durationMinutes || 0))),
    is_enabled: entry.isEnabled ?? true,
  };
}

export function workoutScheduleFromCloud(row: ReturnType<typeof workoutScheduleToCloud>): WorkoutScheduleEntry {
  const rawLabel = row.session_label ?? undefined;
  let cleanLabel = rawLabel;
  let meta: Record<string, unknown> | null = null;
  if (typeof rawLabel === 'string' && rawLabel.includes(WS_META_MARKER)) {
    const idx = rawLabel.indexOf(WS_META_MARKER);
    const labelPart = rawLabel.slice(0, idx);
    cleanLabel = labelPart ? labelPart : undefined;
    try {
      meta = JSON.parse(rawLabel.slice(idx + WS_META_MARKER.length));
    } catch {
      meta = null;
    }
  }

  const base: WorkoutScheduleEntry = {
    id: row.id,
    dayOfWeek: row.day_of_week,
    routineId: row.routine_id === '__rest__' ? '' : row.routine_id,
    scheduledTime: meta && meta.hasTime === false ? '' : row.scheduled_time,
    sessionLabel: cleanLabel,
    durationMinutes: row.duration_minutes ?? 15,
    isEnabled: row.is_enabled ?? true,
  };

  if (meta) {
    if (meta.sessionId !== undefined) base.sessionId = String(meta.sessionId);
    if (meta.sessionName !== undefined) base.sessionName = String(meta.sessionName);
    if (meta.isRestDay !== undefined) base.isRestDay = Boolean(meta.isRestDay);
    if (meta.restReason !== undefined) base.restReason = String(meta.restReason);
    if (meta.startDate !== undefined) base.startDate = String(meta.startDate);
    if (meta.endDate !== undefined) base.endDate = String(meta.endDate);
    if (meta.durationWeeks !== undefined) base.durationWeeks = Number(meta.durationWeeks);
    if (meta.enrollmentId !== undefined) base.enrollmentId = String(meta.enrollmentId);
    if (meta.weekNumber !== undefined) base.weekNumber = Number(meta.weekNumber);
    if (meta.sessionCode !== undefined) base.sessionCode = String(meta.sessionCode);
    if (Array.isArray(meta.overrides)) base.overrides = meta.overrides as WorkoutScheduleEntry['overrides'];
    if (meta.conflictReview !== undefined) base.conflictReview = Boolean(meta.conflictReview);
    if (meta.migratedFromLegacy !== undefined) base.migratedFromLegacy = Boolean(meta.migratedFromLegacy);
  }

  return base;
}

const WL_META_MARKER = '\n__wlMeta:';

export function workoutLogToCloud(userId: string, log: WorkoutLog) {
  const hasExtended =
    log.occurrenceId !== undefined ||
    log.scheduleId !== undefined ||
    log.enrollmentId !== undefined ||
    log.sessionId !== undefined ||
    log.sessionName !== undefined ||
    log.status !== undefined ||
    log.isAdHoc !== undefined ||
    log.snapshot !== undefined;

  let notes: string | null = log.notes ?? null;
  if (hasExtended) {
    const meta = {
      occurrenceId: log.occurrenceId,
      scheduleId: log.scheduleId,
      enrollmentId: log.enrollmentId,
      sessionId: log.sessionId,
      sessionName: log.sessionName,
      status: log.status,
      isAdHoc: log.isAdHoc,
      snapshot: log.snapshot,
    };
    notes = `${log.notes ?? ''}${WL_META_MARKER}${JSON.stringify(meta)}`;
  }

  return {
    id: log.id,
    user_id: userId,
    routine_id: log.routineId,
    routine_name: log.routineName,
    completed_at: log.completedAt,
    duration_minutes: log.durationMinutes,
    exercises_completed: log.exercisesCompleted,
    total_exercises: log.totalExercises,
    week_number: log.weekNumber ?? null,
    session_code: log.sessionCode ?? null,
    pre_pain_score: log.prePainScore ?? null,
    post_pain_score: log.postPainScore ?? null,
    difficulty_rating: log.difficultyRating ?? null,
    notes,
  };
}

export function workoutLogFromCloud(row: ReturnType<typeof workoutLogToCloud>): WorkoutLog {
  const rawNotes = row.notes ?? undefined;
  let cleanNotes = rawNotes;
  let meta: Record<string, unknown> | null = null;
  if (typeof rawNotes === 'string' && rawNotes.includes(WL_META_MARKER)) {
    const idx = rawNotes.indexOf(WL_META_MARKER);
    const notesPart = rawNotes.slice(0, idx);
    cleanNotes = notesPart ? notesPart : undefined;
    try {
      meta = JSON.parse(rawNotes.slice(idx + WL_META_MARKER.length));
    } catch {
      meta = null;
    }
  }

  const base: WorkoutLog = {
    id: row.id,
    routineId: row.routine_id,
    routineName: row.routine_name,
    completedAt: row.completed_at,
    durationMinutes: row.duration_minutes ?? 0,
    exercisesCompleted: row.exercises_completed ?? 0,
    totalExercises: row.total_exercises ?? 0,
    weekNumber: row.week_number ?? undefined,
    sessionCode: (row.session_code as WorkoutLog['sessionCode']) ?? undefined,
    prePainScore: row.pre_pain_score ?? undefined,
    postPainScore: row.post_pain_score ?? undefined,
    difficultyRating: (row.difficulty_rating as WorkoutLog['difficultyRating']) ?? undefined,
    notes: cleanNotes,
  };

  if (meta) {
    if (meta.occurrenceId !== undefined) base.occurrenceId = String(meta.occurrenceId);
    if (meta.scheduleId !== undefined) base.scheduleId = String(meta.scheduleId);
    if (meta.enrollmentId !== undefined) base.enrollmentId = String(meta.enrollmentId);
    if (meta.sessionId !== undefined) base.sessionId = String(meta.sessionId);
    if (meta.sessionName !== undefined) base.sessionName = String(meta.sessionName);
    if (meta.status === 'completed' || meta.status === 'partial') base.status = meta.status;
    if (meta.isAdHoc !== undefined) base.isAdHoc = Boolean(meta.isAdHoc);
    if (meta.snapshot && typeof meta.snapshot === 'object') base.snapshot = meta.snapshot as WorkoutLog['snapshot'];
  }

  return base;
}

export function nutritionPlanToCloud(userId: string, plan: NutritionPlan) {
  return {
    id: plan.id,
    user_id: userId,
    name: plan.name,
    description: plan.description ?? null,
    duration_text: plan.durationText ?? null,
    start_date: plan.startDate ?? null,
    end_date: plan.endDate ?? null,
    display_mode: plan.displayMode,
    written_content: plan.writtenContent ?? '',
    rules_and_notes: plan.rulesAndNotes ?? '',
    meals: plan.meals ?? [],
    tracking_enabled: plan.trackingEnabled ?? true,
    weight_tracking_enabled: plan.weightTrackingEnabled ?? false,
    is_active: plan.isActive ?? false,
    is_archived: plan.isArchived ?? false,
    daily_logs: plan.dailyLogs ?? [],
    weight_logs: plan.weightLogs ?? [],
    created_at: plan.createdAt,
    updated_at: plan.updatedAt,
  };
}

export function nutritionPlanFromCloud(row: ReturnType<typeof nutritionPlanToCloud>): NutritionPlan {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    durationText: row.duration_text ?? undefined,
    startDate: row.start_date ?? undefined,
    endDate: row.end_date ?? undefined,
    displayMode: row.display_mode === 'written' ? 'written' : 'meals',
    writtenContent: row.written_content ?? '',
    rulesAndNotes: row.rules_and_notes ?? '',
    meals: Array.isArray(row.meals) ? row.meals : [],
    trackingEnabled: Boolean(row.tracking_enabled),
    weightTrackingEnabled: Boolean(row.weight_tracking_enabled),
    isActive: Boolean(row.is_active),
    isArchived: Boolean(row.is_archived),
    dailyLogs: Array.isArray(row.daily_logs) ? row.daily_logs : [],
    weightLogs: Array.isArray(row.weight_logs) ? row.weight_logs : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function dayPlanToCloud(userId: string, plan: DayPlan) {
  return {
    id: `${userId}_date_${plan.date}`, user_id: userId, date: plan.date,
    available_minutes: plan.availableMinutes, end_time: plan.endTime,
    essential_task_ids: [...new Set(plan.essentialTaskIds)], updated_at: plan.updatedAt,
  };
}

export function dayPlanFromCloud(row: ReturnType<typeof dayPlanToCloud>): DayPlan {
  return { date: row.date, availableMinutes: row.available_minutes, endTime: row.end_time,
    essentialTaskIds: row.essential_task_ids ?? [], updatedAt: row.updated_at };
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
