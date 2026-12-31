import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from './database';
import { DEFAULT_USER_SETTINGS } from './seedData';
import type { DayPlan, HomeProject, LifeTask, QuickNote, Routine, WorkFolder, Workstream } from '../types';
import { taskToCloud, taskFromCloud, projectToCloud, projectFromCloud, workstreamToCloud, workstreamFromCloud, workFolderToCloud, workFolderFromCloud, calendarViewConfigToCloud, calendarViewConfigFromCloud, ganttViewConfigToCloud, ganttViewConfigFromCloud, routineToCloud, routineFromCloud, dayPlanToCloud, dayPlanFromCloud, quickNoteToCloud, quickNoteFromCloud } from './cloudMappers';
import { createDefaultCalendarViewConfig } from '../shared/calendar/calendarMath';
import { createDefaultGanttViewConfig } from '../shared/gantt/ganttMath';
import { pullUserDataFromCloud, pushLocalDataToCloud, syncSingleTask, syncSingleProject, syncSingleDayPlan, syncSingleSettings } from './syncEngine';

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, entry]) => entry !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  return JSON.stringify(value);
}

export async function runCloudMapperTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const stamp = '2026-11-01T10:00:00.000Z';
  const task: LifeTask = {
    id: 'complete-task', spaceId: 'work', title: 'Complete metadata', description: 'Details',
    dueDate: '2026-11-01', scheduledTime: '11:00', estimatedMinutes: 30, actualMinutes: 999,
    priority: 'high', status: 'WAITING', isCompleted: false, createdAt: stamp, updatedAt: stamp,
    focusSessions: [{ id: 'session', taskId: 'complete-task', startedAt: stamp, endedAt: stamp, durationMinutes: 6, createdAt: stamp }],
    waitingContext: { waitingOn: 'Review', waitingReason: 'Approval' },
    interruptionContext: { interruptionReason: 'Meeting', interruptedAt: stamp },
    sourceType: 'plan', sourceId: 'goal', planId: 'goal', milestoneId: 'milestone', projectId: 'project',
    isRecurring: true, recurrenceRule: 'weekly', recurringCompletionDates: ['2026-10-25'],
    deadlineAt: '2026-11-01T18:00:00.000Z', commitment: 'must', goalImpact: 'high', dependsOnTaskIds: ['dependency'],
    availableFrom: '2026-10-30', isSomeday: true, reviewDate: '2026-11-10', taskCategory: 'maintenance',
    householdId: '11111111-1111-1111-1111-111111111111', visibility: 'household',
    assignedUserId: '22222222-2222-2222-2222-222222222222',
  };
  const taskRow = taskToCloud('account-a', task);
  check('Task round trip preserves all planning, recurrence, focus and lineage fields', canonical(taskFromCloud(taskRow)) === canonical({ ...task, actualMinutes: 6 }));
  check('Cloud payload derives actual minutes from focus sessions rather than a stale cached total', taskRow.actual_minutes === 6);
  const cleared = taskToCloud('account-a', { ...task, description: undefined, deadlineAt: undefined, planId: undefined, waitingContext: undefined, dependsOnTaskIds: [], focusSessions: [], availableFrom: undefined, isSomeday: undefined, reviewDate: undefined, taskCategory: undefined, householdId: undefined, visibility: undefined, assignedUserId: undefined });
  const clearedLocal = taskFromCloud(cleared, task);
  check('Explicit nulls and empty arrays clear removed cloud fields on another device', cleared.description === null && cleared.deadline_at === null && clearedLocal.description === undefined && clearedLocal.deadlineAt === undefined && clearedLocal.planId === undefined && clearedLocal.waitingContext === undefined && clearedLocal.dependsOnTaskIds?.length === 0 && clearedLocal.focusSessions?.length === 0 && clearedLocal.availableFrom === undefined && clearedLocal.isSomeday === undefined && clearedLocal.reviewDate === undefined && clearedLocal.taskCategory === undefined);
  const legacy = taskFromCloud({ id: task.id, title: 'Old client', space_id: 'work', is_completed: false, created_at: stamp, client_data_version: 0, deadline_at: null }, task);
  check('Legacy rows do not erase newer local planning fields after additive schema migration', legacy.deadlineAt === task.deadlineAt && legacy.planId === task.planId && legacy.focusSessions?.length === 1 && legacy.isSomeday === true && legacy.reviewDate === task.reviewDate);
  const v1Row = taskFromCloud({ ...taskRow, client_data_version: 1, available_from: null, is_someday: false, review_date: null, task_category: null }, task);
  check('Version 1 cloud rows preserve local Stage 0 fields until client_data_version 2 is written', v1Row.availableFrom === task.availableFrom && v1Row.isSomeday === true && v1Row.reviewDate === task.reviewDate && v1Row.taskCategory === 'maintenance');
  const legacyCompleted = taskFromCloud({ id: task.id, title: task.title, space_id: 'work', is_completed: true, created_at: stamp }, task);
  check('Legacy completion remains consistent with the task status', legacyCompleted.status === 'DONE' && legacyCompleted.isCompleted);
  const legacyLinks = taskFromCloud({ id: task.id, title: task.title, space_id: 'work', is_completed: false, created_at: stamp, source_type: 'plan', plan_id: 'goal', recurring_completion_dates: ['2026-10-25'] });
  check('Partial legacy cloud rows retain lineage and recurrence history on a fresh device', legacyLinks.sourceType === 'plan' && legacyLinks.planId === 'goal' && legacyLinks.recurringCompletionDates?.[0] === '2026-10-25');
  const project: HomeProject = { id: 'project', spaceId: 'work', title: 'Work project', description: 'Details', status: 'in_progress', steps: [{ id: 'step', title: 'Step', order: 0, isCompleted: false }], nextActionId: 'step', nextActionTitle: 'Step', targetDate: '2026-11-07', reviewDate: '2026-11-15', visibility: 'private', createdAt: stamp, repositoryUrl: 'https://example.com/repo', devUrl: 'https://example.com/dev', apiUrl: 'https://example.com/api', branch: 'main', runCommand: 'npm run dev', requiresVpn: true, setupNotes: 'Setup' };
  check('Work projects round trip without turning into Home projects or losing development context', canonical(projectFromCloud(projectToCloud('account-a', project))) === canonical(project));
  check('Legacy projects without a space retain the Home compatibility rule', projectToCloud('account-a', { ...project, spaceId: undefined }).space_id === 'home');
  const routine: Routine = { id: 'custom-routine', name: 'Routine', description: 'Test', exerciseIds: ['exercise'], totalEstimatedMinutes: 10, level: 'gentle', tag: 'Custom', isCustom: true, isDefault: false, isMiniRescue: true, planSessionId: 'plan-session', weekNumber: 2, sessionCode: 'A', prescriptions: [{ exerciseId: 'exercise', sets: 2, reps: 8 }], customExerciseConfigs: { exercise: { reps: 8 } } };
  check('Custom routine round trip preserves prescriptions and plan session settings', canonical(routineFromCloud(routineToCloud('account-a', routine))) === canonical(routine));
  const day: DayPlan = {
    date: '2026-11-01', availableMinutes: 90, endTime: '21:00', essentialTaskIds: [task.id],
    selectedItems: [
      { refKey: `task:${task.id}`, sourceType: 'task', taskId: task.id, position: 0, isEssential: true, addedAt: stamp },
      { refKey: 'project_step:project:step', sourceType: 'project_step', projectId: 'project', stepId: 'step', position: 1, addedAt: stamp },
    ],
    updatedAt: stamp,
  };
  check('Day plans round trip with selectedItems and have different cloud IDs for two users on the same date', canonical(dayPlanFromCloud(dayPlanToCloud('account-a', day))) === canonical(day) && dayPlanToCloud('account-a', day).id !== dayPlanToCloud('account-b', day).id);

  await db.transaction('rw', db.tables, async () => { for (const table of db.tables) await table.clear(); });
  await db.tasks.put(task); await db.projects.put(project); await db.routines.put(routine); await db.dayPlans.put(day);
  const settings = { ...DEFAULT_USER_SETTINGS, todayPreferences: { ...DEFAULT_USER_SETTINGS.todayPreferences!, showWork: false } };
  await db.settings.put(settings);
  const payloads: Record<string, Record<string, unknown>[]> = {};
  const client = { from(table: string) {
    const query = {
      upsert(payload: Record<string, unknown> | Record<string, unknown>[]) { payloads[table] = Array.isArray(payload) ? payload : [payload]; return query; },
      async throwOnError() { return { error: null }; },
      select() { return query; }, eq() { return query; }, order() { return query; },
      async range(start: number, end: number) { return { data: (payloads[table] ?? []).slice(start, end + 1), error: null }; },
    };
    return query;
  } } as unknown as SupabaseClient;
  const pushed = await pushLocalDataToCloud('account-a', client);
  check('Bulk upload uses complete mapper payloads for tasks, projects, routines and Today', pushed.success && canonical(payloads.life_tasks[0]) === canonical(taskRow) && canonical(payloads.projects[0]) === canonical(projectToCloud('account-a', project)) && canonical(payloads.custom_routines[0]) === canonical(routineToCloud('account-a', routine)) && canonical(payloads.day_plans[0]) === canonical(dayPlanToCloud('account-a', day)));
  await syncSingleTask('account-a', task); await syncSingleProject('account-a', project); await syncSingleDayPlan('account-a', day); await syncSingleSettings('account-a', settings);
  const queued = await db.pendingSync.toArray();
  check('Individual online/offline saves persist the same complete payload as bulk sync', ['life_tasks', 'projects', 'day_plans'].every(table => canonical(queued.find(item => item.table === table)?.data) === canonical(payloads[table][0])));
  check('Today preferences are present in both individual and bulk profile uploads', canonical(queued.find(item => item.table === 'profiles')?.data?.today_preferences) === canonical(payloads.profiles[0].today_preferences));
  await db.transaction('rw', db.tables, async () => { for (const table of db.tables) await table.clear(); });
  const pulled = await pullUserDataFromCloud('account-a', client);
  check('A second empty device receives full tasks, Work project context and Today plan', pulled.success && canonical(await db.tasks.get(task.id)) === canonical({ ...task, actualMinutes: 6 }) && canonical(await db.projects.get(project.id)) === canonical(project) && canonical(await db.dayPlans.get(day.date)) === canonical(day));
  check('Cloud Today preferences survive a fresh-device profile pull', canonical((await db.settings.get('current_settings'))?.todayPreferences) === canonical(settings.todayPreferences));
  await db.settings.update('current_settings', { todayPreferences: { ...settings.todayPreferences, showWork: true } });
  const refreshed = await pullUserDataFromCloud('account-a', client);
  check('Synced Today preferences replace stale local preferences without being shadowed by the local spread', refreshed.success && (await db.settings.get('current_settings'))?.todayPreferences?.showWork === false);

  // Work OS v3 (ClickUp) round-trip and backward compatibility tests
  const ws: Workstream = {
    id: 'ws_full_time',
    name: 'الشركة الأساسية',
    engagementType: 'full_time',
    color: '#3b82f6',
    icon: '🏢',
    hourlyRate: 250,
    currency: 'EGP',
    weeklyTargetHours: 40,
    sortOrder: 1000,
    isArchived: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  check('Workstream round trip preserves engagement type, billing rate, and sortOrder', canonical(workstreamFromCloud(workstreamToCloud('account-a', ws))) === canonical(ws));
  const favWs: Workstream = { ...ws, id: 'ws_fav', isFavorite: true };
  check('Workstream round trip preserves isFavorite flag', canonical(workstreamFromCloud(workstreamToCloud('account-a', favWs))) === canonical(favWs));
  const v3Project: HomeProject = {
    ...project,
    workstreamId: ws.id,
    startDate: '2026-11-01',
    color: '#7b68ee',
    hourlyRate: 300,
  };
  check('Work project v3 round trip preserves workstreamId, startDate, color, and hourlyRate', canonical(projectFromCloud(projectToCloud('account-a', v3Project))) === canonical(v3Project));
  const favArchivedProject: HomeProject = {
    ...v3Project,
    id: 'proj_fav_arch',
    folderId: 'fld_1',
    icon: '🚀',
    isFavorite: true,
    isArchived: true,
  };
  check('Work project round trip preserves folderId, icon, isFavorite, and isArchived flags', canonical(projectFromCloud(projectToCloud('account-a', favArchivedProject))) === canonical(favArchivedProject));
  const richWs: Workstream = {
    ...ws,
    id: 'ws_rich',
    description: 'Primary engineering space',
    defaultPermission: 'full_edit',
    isPrivate: true,
  };
  check('Workstream round trip preserves description, defaultPermission, and isPrivate', canonical(workstreamFromCloud(workstreamToCloud('account-a', richWs))) === canonical(richWs));
  const folder: WorkFolder = {
    id: 'fld_1',
    workstreamId: ws.id,
    name: 'Client Portal',
    description: 'Active sprint lists',
    color: '#7b68ee',
    icon: '📁',
    isFavorite: true,
    isPrivate: true,
    sortOrder: 1000,
    createdAt: stamp,
    updatedAt: stamp,
  };
  check('WorkFolder round trip preserves all hierarchy, favorite, and privacy fields', canonical(workFolderFromCloud(workFolderToCloud('account-a', folder))) === canonical(folder));
  const v3Task: LifeTask = {
    ...task,
    status: 'IN_REVIEW',
    workstreamId: ws.id,
    startDate: '2026-11-01',
    boardOrder: 2000,
    subtasks: [{ id: 'st_1', title: 'Write unit tests', isCompleted: false, order: 1 }],
  };
  const v3TaskRow = taskToCloud('account-a', v3Task);
  check('Task v3 round trip preserves IN_REVIEW, workstreamId, startDate, boardOrder, and subtasks', v3TaskRow.client_data_version >= 3 && canonical(taskFromCloud(v3TaskRow)) === canonical({ ...v3Task, actualMinutes: 6 }));
  const v2Row = taskFromCloud({ ...v3TaskRow, client_data_version: 2, workstream_id: null, start_date: null, board_order: null, subtasks: [] }, v3Task);
  check('Version 2 cloud rows preserve local Work OS v3 fields until client_data_version 3 is written', v2Row.workstreamId === ws.id && v2Row.startDate === '2026-11-01' && v2Row.boardOrder === 2000 && v2Row.subtasks?.length === 1);

  // Shared Calendar v4 round-trip and v3 legacy preservation tests
  const v4Task: LifeTask = {
    ...v3Task,
    isAllDay: false,
    startAt: '2026-12-28T09:00:00.000Z',
    endAt: '2026-12-28T10:30:00.000Z',
    calendarItemType: 'focus_time',
    tags: ['deep-work', 'sprint'],
    isFavorite: true,
    isArchived: false,
  };
  const v4TaskRow = taskToCloud('account-a', v4Task);
  check(
    'Task v4 round trip preserves calendar fields (isAllDay, startAt, endAt, itemType, tags, isFavorite)',
    v4TaskRow.client_data_version >= 4 &&
      canonical(taskFromCloud(v4TaskRow)) === canonical({ ...v4Task, isArchived: undefined, actualMinutes: 6 })
  );
  const v4Cleared = taskToCloud('account-a', {
    ...v4Task,
    isAllDay: undefined,
    startAt: undefined,
    endAt: undefined,
    calendarItemType: undefined,
    tags: [],
    isFavorite: undefined,
    isArchived: undefined,
  });
  const v4ClearedLocal = taskFromCloud(v4Cleared, v4Task);
  check(
    'Task v4 explicit nulls and empty tags clear removed calendar fields on another device',
    v4Cleared.is_all_day === null &&
      v4Cleared.start_at === null &&
      v4ClearedLocal.isAllDay === undefined &&
      v4ClearedLocal.startAt === undefined &&
      v4ClearedLocal.endAt === undefined &&
      v4ClearedLocal.calendarItemType === undefined &&
      v4ClearedLocal.tags === undefined &&
      v4ClearedLocal.isFavorite === undefined &&
      v4ClearedLocal.isArchived === undefined
  );
  const v3LegacyRow = taskFromCloud(
    {
      ...v4TaskRow,
      client_data_version: 3,
      is_all_day: null,
      start_at: null,
      end_at: null,
      calendar_item_type: null,
      tags: [],
      is_favorite: false,
      is_archived: false,
    },
    v4Task
  );
  check(
    'Version 3 cloud rows preserve local Calendar v4 fields until client_data_version 4 is written',
    v3LegacyRow.isAllDay === false &&
      v3LegacyRow.startAt === v4Task.startAt &&
      v3LegacyRow.endAt === v4Task.endAt &&
      v3LegacyRow.calendarItemType === 'focus_time' &&
      v3LegacyRow.tags?.length === 2 &&
      v3LegacyRow.isFavorite === true
  );
  // ClickUp Polish v5: checklists + attachments metadata
  const v5Task: LifeTask = {
    ...v4Task,
    checklists: [
      { id: 'cl_1', title: 'QA', items: [{ id: 'ci_1', title: 'Check mobile', isDone: true }] },
    ],
    attachments: [
      {
        id: 'att_1',
        name: 'spec.webp',
        storagePath: 'account-a/complete-task/att_1.webp',
        mimeType: 'image/webp',
        sizeBytes: 94000,
        isCover: true,
        createdAt: stamp,
      },
    ],
  };
  const v5Row = taskToCloud('account-a', v5Task);
  const v4LegacyForV5 = taskFromCloud(
    { ...v5Row, client_data_version: 4, checklists: [], attachments: [] },
    v5Task
  );
  check(
    'Task v5 round trip preserves checklists and attachments metadata without erasing on v4 rows',
    v5Row.client_data_version === 7 &&
      canonical(taskFromCloud(v5Row)) === canonical({ ...v5Task, isArchived: undefined, actualMinutes: 6 }) &&
      v4LegacyForV5.checklists?.length === 1 &&
      v4LegacyForV5.attachments?.length === 1
  );
  const calCfg = {
    ...createDefaultCalendarViewConfig('work', 'space'),
    viewMode: 'week' as const,
    showWeekNumbers: true,
    updatedAt: stamp,
  };
  check(
    'CalendarViewConfig round trips cleanly through cloud mappers',
    canonical(calendarViewConfigFromCloud(calendarViewConfigToCloud('account-a', calCfg))) === canonical(calCfg)
  );
  const ganttCfg = {
    ...createDefaultGanttViewConfig('work', 'milestone'),
    zoomScale: 'month' as const,
    colorBy: 'group' as const,
    timelineDirection: 'rtl' as const,
    baselines: [
      {
        id: 'bl_1',
        name: 'Baseline Q4',
        createdAt: stamp,
        items: {
          t1: { startDate: '2026-12-01', dueDate: '2026-12-10' },
        },
      },
    ],
    activeBaselineId: 'bl_1',
    weekendDays: [0, 6],
    visibleColumns: { dueDate: true, status: true, priority: false, duration: true, assignee: false },
    toggles: {
      ...createDefaultGanttViewConfig('work', 'milestone').toggles,
      showCriticalPath: true,
      autoRescheduleDependents: true,
      showSlackTime: true,
      showProgressOnBars: false,
    },
    updatedAt: stamp,
  };
  const roundTrippedGantt = ganttViewConfigFromCloud(ganttViewConfigToCloud('account-a', ganttCfg));
  const legacyGantt = ganttViewConfigFromCloud({
    id: 'gantt_cfg_legacy',
    scope_key: 'plans',
    config: { zoomScale: 'week' },
    updated_at: stamp,
  });
  check(
    'GanttViewConfig round trips cleanly through cloud mappers',
    canonical(roundTrippedGantt) === canonical(ganttCfg) &&
      roundTrippedGantt.timelineDirection === 'rtl' &&
      roundTrippedGantt.baselines.length === 1 &&
      roundTrippedGantt.activeBaselineId === 'bl_1' &&
      roundTrippedGantt.toggles.showSlackTime === true &&
      roundTrippedGantt.toggles.showProgressOnBars === false &&
      legacyGantt.timelineDirection === 'ltr' &&
      legacyGantt.baselines.length === 0 &&
      legacyGantt.activeBaselineId === null &&
      legacyGantt.toggles.showSlackTime === false &&
      legacyGantt.toggles.showProgressOnBars === true
  );

  // Quick Notes Phase 2 cloud mapper tests
  const qNoteWithImages: QuickNote = {
    id: 'qnote_sync_1',
    title: 'أفكار المنتج',
    content: 'ملاحظة مهمة مع صورة',
    checklist: [{ id: 'c1', text: 'إرسال العرض', isDone: true }],
    imageIds: ['qimg_1'],
    images: [
      {
        id: 'qimg_1',
        name: 'wireframe.webp',
        storagePath: 'account-a/qnote_sync_1/qimg_1.webp',
        mimeType: 'image/webp',
        sizeBytes: 42000,
        width: 800,
        height: 600,
        createdAt: stamp,
      },
    ],
    color: 'amber',
    isPinned: true,
    isArchived: false,
    spaceId: 'work',
    createdAt: stamp,
    updatedAt: stamp,
  };
  const qNoteRow = quickNoteToCloud('account-a', qNoteWithImages);
  const qNoteRoundTrip = quickNoteFromCloud(qNoteRow);
  const qNoteNoImg: QuickNote = {
    ...qNoteWithImages,
    id: 'qnote_no_img',
    imageIds: ['pending_local'],
    images: [
      {
        id: 'pending_local',
        name: 'offline.webp',
        storagePath: '',
        mimeType: 'image/webp',
        sizeBytes: 12000,
        createdAt: stamp,
      },
    ],
    spaceId: undefined,
  };
  const qNoteNoImgRow = quickNoteToCloud('account-a', qNoteNoImg);
  const qNoteNoImgBack = quickNoteFromCloud(qNoteNoImgRow);
  const qNoteInvalid = quickNoteFromCloud({
    id: 'qnote_invalid',
    color: 'unknown_color',
    space_id: 'unknown_space',
    created_at: stamp,
  });
  check(
    'QuickNote round trip preserves text, checklist, color, pin, archive, spaceId, and uploaded images metadata',
    canonical(qNoteRoundTrip) === canonical(qNoteWithImages) &&
      qNoteRow.space_id === 'work' &&
      qNoteRow.is_pinned === true &&
      qNoteRoundTrip.imageIds.join(',') === 'qimg_1'
  );
  check(
    'QuickNote mapper excludes un-uploaded images, clears null space_id, and sanitizes invalid enums',
    qNoteNoImgRow.images.length === 0 &&
      qNoteNoImgRow.space_id === null &&
      qNoteNoImgBack.images === undefined &&
      qNoteNoImgBack.imageIds.length === 0 &&
      qNoteNoImgBack.spaceId === undefined &&
      qNoteInvalid.color === 'default' &&
      qNoteInvalid.spaceId === undefined
  );
  return results;
}
