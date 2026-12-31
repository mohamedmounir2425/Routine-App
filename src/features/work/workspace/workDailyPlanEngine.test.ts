import { db } from '../../../db/database';
import {
  addItemsToDayPlan,
  buildTaskRefKey,
  computeReorderedSubsetRefKeys,
  getPreviousDayPlan,
  removeItemsFromDayPlan,
  reorderDayPlanSubset,
  saveDayPlan,
  toggleItemEssentialInDayPlan,
} from '../../../db/dayPlanQueries';
import type { DayPlan, LifeProject, LifeTask, Workstream } from '../../../types';
import {
  buildDailyPlanSnapshot,
  classifyDailyItemContext,
  computeSlotPreservingTaskOrder,
  computeWorkdayCapacityMinutes,
  formatCompactDuration,
  type WorkDailySharedBundleInput,
} from './workDailyPlanEngine';

function makeTask(partial: Partial<LifeTask> & { id: string; title: string }): LifeTask {
  return {
    spaceId: 'work',
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    createdAt: '2026-12-30T08:00:00.000Z',
    ...partial,
  };
}

export async function runWorkDailyPlanEngineTests(): Promise<Array<{ name: string; passed: boolean }>> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const todayStr = '2026-12-31';
  const yesterdayStr = '2026-12-30';

  const workstreams: Workstream[] = [
    {
      id: 'ws-main',
      name: 'الشركة الأساسية',
      engagementType: 'full_time',
      color: '#3b82f6',
      sortOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'ws-personal',
      name: 'شخصي',
      engagementType: 'personal',
      color: '#10b981',
      sortOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const projects: LifeProject[] = [
    {
      id: 'proj-api',
      title: 'API',
      spaceId: 'work',
      workstreamId: 'ws-main',
      status: 'in_progress',
      createdAt: '2026-01-01T00:00:00.000Z',
      steps: [],
    },
  ];

  // 1. Pure subset reorder keeps non-work items anchored at exact original slots
  const mixedItems: NonNullable<DayPlan['selectedItems']> = [
    { refKey: 'task:home-1', sourceType: 'task', taskId: 'home-1', position: 0, addedAt: '2026-12-31T06:00:00Z' },
    { refKey: 'task:work-a', sourceType: 'task', taskId: 'work-a', position: 1, addedAt: '2026-12-31T06:01:00Z' },
    { refKey: 'project_step:hp:s1', sourceType: 'project_step', projectId: 'hp', stepId: 's1', position: 2, addedAt: '2026-12-31T06:02:00Z' },
    { refKey: 'task:work-b', sourceType: 'task', taskId: 'work-b', position: 3, addedAt: '2026-12-31T06:03:00Z' },
    { refKey: 'task:work-c', sourceType: 'task', taskId: 'work-c', position: 4, addedAt: '2026-12-31T06:04:00Z' },
    { refKey: 'task:plans-1', sourceType: 'task', taskId: 'plans-1', position: 5, addedAt: '2026-12-31T06:05:00Z' },
  ];
  const reorderedKeys = computeReorderedSubsetRefKeys(mixedItems, ['task:work-c', 'task:work-a', 'task:work-b']);
  check(
    'workDailyPlan: subset reorder preserves exact Home/Plans/project_step slots',
    reorderedKeys.join(',') === 'task:home-1,task:work-c,project_step:hp:s1,task:work-a,task:work-b,task:plans-1'
  );

  // 2. Snapshot ordering, completion split, sums, rollover dedupe, dismissed & filtering
  const tasks: LifeTask[] = [
    makeTask({ id: 'w1', title: 'First planned', projectId: 'proj-api', estimatedMinutes: 45, actualMinutes: 15 }),
    makeTask({ id: 'w2', title: 'Second planned', workstreamId: 'ws-personal', estimatedMinutes: 60 }),
    makeTask({ id: 'w-wait', title: 'Waiting backend', status: 'WAITING', workstreamId: 'ws-main', estimatedMinutes: 90 }),
    makeTask({ id: 'w3', title: 'Done today', status: 'DONE', isCompleted: true, estimatedMinutes: 30, actualMinutes: 25 }),
    makeTask({ id: 'w-arch', title: 'Archived', isArchived: true, estimatedMinutes: 50 }),
    makeTask({ id: 'home-task', title: 'Buy milk', spaceId: 'home', estimatedMinutes: 20 }),
    makeTask({ id: 'w-roll', title: 'Rollover', dueDate: todayStr, estimatedMinutes: 40 }),
    makeTask({ id: 'w-dismissed', title: 'Dismissed rollover' }),
    makeTask({ id: 'w-due-today', title: 'Due today low', dueDate: todayStr, priority: 'low' }),
    makeTask({ id: 'w-overdue', title: 'Overdue high', dueDate: '2026-12-28', priority: 'high' }),
    makeTask({ id: 'w-event', title: 'Calendar event', calendarItemType: 'event', dueDate: todayStr }),
  ];

  const todayPlan: DayPlan = {
    date: todayStr,
    availableMinutes: 480,
    endTime: '17:00',
    essentialTaskIds: [],
    selectedItems: [
      { refKey: 'task:w2', sourceType: 'task', taskId: 'w2', position: 0, addedAt: '2026-12-31T07:00:00Z' },
      { refKey: 'task:w-arch', sourceType: 'task', taskId: 'w-arch', position: 1, addedAt: '2026-12-31T07:01:00Z' },
      { refKey: 'task:home-task', sourceType: 'task', taskId: 'home-task', position: 2, addedAt: '2026-12-31T07:02:00Z' },
      { refKey: 'task:w3', sourceType: 'task', taskId: 'w3', position: 3, addedAt: '2026-12-31T07:03:00Z' },
      { refKey: 'task:w1', sourceType: 'task', taskId: 'w1', position: 4, addedAt: '2026-12-31T07:04:00Z' },
      { refKey: 'task:w-wait', sourceType: 'task', taskId: 'w-wait', position: 5, addedAt: '2026-12-31T07:04:30Z' },
      { refKey: 'task:missing', sourceType: 'task', taskId: 'missing', position: 6, addedAt: '2026-12-31T07:05:00Z' },
    ],
    updatedAt: '2026-12-31T07:05:00Z',
  };

  const previousPlan: DayPlan = {
    date: yesterdayStr,
    availableMinutes: 480,
    endTime: '17:00',
    essentialTaskIds: [],
    selectedItems: [
      { refKey: 'task:w-roll', sourceType: 'task', taskId: 'w-roll', position: 0, addedAt: '2026-12-30T07:00:00Z' },
      { refKey: 'task:w-dismissed', sourceType: 'task', taskId: 'w-dismissed', position: 1, addedAt: '2026-12-30T07:01:00Z' },
      { refKey: 'task:w3', sourceType: 'task', taskId: 'w3', position: 2, addedAt: '2026-12-30T07:02:00Z' },
    ],
    updatedAt: '2026-12-30T07:02:00Z',
  };

  const snapshot = buildDailyPlanSnapshot({
    todayStr,
    todayPlan,
    previousPlan,
    tasks,
    projects,
    workstreams,
    dismissedRolloverIds: new Set(['w-dismissed']),
  });

  check(
    'workDailyPlan: snapshot preserves manual order, separates waiting & completed, excludes archived/non-work/missing',
    snapshot.activeItems.map((i) => i.task.id).join(',') === 'w2,w1' &&
      snapshot.waitingItems.map((i) => i.task.id).join(',') === 'w-wait' &&
      snapshot.completedItems.map((i) => i.task.id).join(',') === 'w3' &&
      snapshot.plannedTaskIds.has('w-wait') &&
      snapshot.totalCount === 4 &&
      snapshot.activeCount === 2 &&
      snapshot.waitingCount === 1 &&
      snapshot.completedCount === 1 &&
      snapshot.activeItems[1].project?.id === 'proj-api' &&
      snapshot.activeItems[1].workstream?.id === 'ws-main' &&
      classifyDailyItemContext(snapshot.activeItems[0]) === 'personal' &&
      classifyDailyItemContext(snapshot.activeItems[1]) === 'work'
  );

  check(
    'workDailyPlan: snapshot computes estimated and tracked minutes excluding waiting from active estimate',
    snapshot.activeEstimatedMinutes === 105 &&
      snapshot.totalEstimatedMinutes === 225 &&
      snapshot.totalTrackedMinutes === 40
  );

  check(
    'workDailyPlan: rollover and due-today suggestions deduplicate and sort overdue first',
    snapshot.previousPlanDate === yesterdayStr &&
      snapshot.rolloverTasks.map((i) => i.task.id).join(',') === 'w-roll' &&
      snapshot.dueTodayOrOverdueTasks.map((i) => i.task.id).join(',') === 'w-overdue,w-due-today'
  );

  // 3. Capacity & duration formatting
  const cap = computeWorkdayCapacityMinutes({ workStart: '08:30', workEnd: '15:30' });
  check(
    'workDailyPlan: capacity and duration formatting return expected values',
    cap.availableMinutes === 420 &&
      cap.endTime === '15:30' &&
      formatCompactDuration(0, 'rtl') === '' &&
      formatCompactDuration(45, 'rtl') === '45د' &&
      formatCompactDuration(90, 'rtl') === '1س 30د' &&
      formatCompactDuration(120, 'ltr') === '2h'
  );

  // 4. Dexie integration tests for atomic batch helpers, defaults, reorderDayPlanSubset, and getPreviousDayPlan
  await db.dayPlans.clear();

  const created = await addItemsToDayPlan(
    todayStr,
    [
      { refKey: buildTaskRefKey('home-x'), sourceType: 'task', taskId: 'home-x' },
      { refKey: buildTaskRefKey('work-1'), sourceType: 'task', taskId: 'work-1' },
      { refKey: buildTaskRefKey('work-2'), sourceType: 'task', taskId: 'work-2' },
    ],
    { availableMinutes: 420, endTime: '16:30' }
  );
  check(
    'workDailyPlan DB: addItemsToDayPlan applies defaults on fresh plan creation',
    created.availableMinutes === 420 &&
      created.endTime === '16:30' &&
      (created.selectedItems?.length ?? 0) === 3
  );

  const appended = await addItemsToDayPlan(
    todayStr,
    [{ refKey: buildTaskRefKey('work-3'), sourceType: 'task', taskId: 'work-3' }],
    { availableMinutes: 300, endTime: '18:00' }
  );
  check(
    'workDailyPlan DB: addItemsToDayPlan preserves existing availableMinutes & endTime',
    appended.availableMinutes === 420 &&
      appended.endTime === '16:30' &&
      (appended.selectedItems?.length ?? 0) === 4
  );

  const reordered = await reorderDayPlanSubset(todayStr, [
    buildTaskRefKey('work-3'),
    buildTaskRefKey('work-1'),
    buildTaskRefKey('work-2'),
  ]);
  check(
    'workDailyPlan DB: reorderDayPlanSubset keeps home-x anchored at slot 0',
    (reordered.selectedItems ?? []).map((i) => i.refKey).join(',') ===
      'task:home-x,task:work-3,task:work-1,task:work-2'
  );

  const removed = await removeItemsFromDayPlan(todayStr, [
    buildTaskRefKey('work-1'),
    buildTaskRefKey('work-3'),
  ]);
  check(
    'workDailyPlan DB: removeItemsFromDayPlan removes multiple keys cleanly in one write',
    (removed.selectedItems ?? []).map((i) => i.refKey).join(',') === 'task:home-x,task:work-2'
  );

  await saveDayPlan({
    date: '2026-12-29',
    availableMinutes: 360,
    endTime: '17:00',
    essentialTaskIds: [],
    selectedItems: [
      { refKey: buildTaskRefKey('prev-task'), sourceType: 'task', taskId: 'prev-task', position: 0, addedAt: '2026-12-29T08:00:00Z' },
    ],
    updatedAt: '2026-12-29T08:00:00Z',
  });
  await saveDayPlan({
    date: yesterdayStr,
    availableMinutes: 360,
    endTime: '17:00',
    essentialTaskIds: [],
    selectedItems: [],
    updatedAt: '2026-12-30T08:00:00Z',
  });
  const prev = await getPreviousDayPlan(todayStr, 7);
  check(
    'workDailyPlan DB: getPreviousDayPlan skips empty plans and returns most recent populated plan',
    prev?.date === '2026-12-29'
  );

  // 5. toggleItemEssentialInDayPlan toggles isEssential and syncs essentialTaskIds
  await db.dayPlans.clear();
  await addItemsToDayPlan(todayStr, [
    { refKey: buildTaskRefKey('home-keep'), sourceType: 'task', taskId: 'home-keep' },
    { refKey: buildTaskRefKey('work-ess'), sourceType: 'task', taskId: 'work-ess' },
  ]);
  const toggledOn = await toggleItemEssentialInDayPlan(todayStr, buildTaskRefKey('work-ess'));
  const toggledOff = await toggleItemEssentialInDayPlan(todayStr, buildTaskRefKey('work-ess'));
  check(
    'workDailyPlan DB: toggleItemEssentialInDayPlan toggles flag and preserves non-work items',
    toggledOn.essentialTaskIds.includes('work-ess') &&
      toggledOn.selectedItems?.find((i) => i.refKey === 'task:work-ess')?.isEssential === true &&
      toggledOn.selectedItems?.some((i) => i.refKey === 'task:home-keep') === true &&
      !toggledOff.essentialTaskIds.includes('work-ess') &&
      toggledOff.selectedItems?.find((i) => i.refKey === 'task:work-ess')?.isEssential === false
  );

  // 6. Shared bundles resolve in snapshot (edit & view readOnly) with originScope and rollover
  const sharedBundles: WorkDailySharedBundleInput[] = [
    {
      grantId: 'grant-edit',
      ownerId: 'owner-ahmed',
      ownerName: 'أحمد',
      permission: 'edit',
      workstreams: [
        {
          id: 'sws-1',
          name: 'مشروع مشترك',
          engagementType: 'freelance',
          color: '#10b981',
          sortOrder: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      projects: [
        {
          id: 'sproj-1',
          title: 'Sprint 4',
          spaceId: 'work',
          workstreamId: 'sws-1',
          status: 'in_progress',
          createdAt: '2026-01-01T00:00:00.000Z',
          steps: [],
        },
      ],
      tasks: [
        makeTask({ id: 'sh-edit', title: 'Shared edit task', projectId: 'sproj-1', estimatedMinutes: 30 }),
        makeTask({ id: 'sh-roll', title: 'Shared rollover task', workstreamId: 'sws-1' }),
      ],
    },
    {
      grantId: 'grant-view',
      ownerId: 'owner-mona',
      ownerName: 'منى',
      permission: 'view',
      workstreams: [],
      projects: [],
      tasks: [
        makeTask({ id: 'sh-view', title: 'Shared view-only task' }),
      ],
    },
  ];
  const sharedSnapshot = buildDailyPlanSnapshot({
    todayStr,
    todayPlan: {
      date: todayStr,
      availableMinutes: 360,
      endTime: '17:00',
      essentialTaskIds: ['sh-edit'],
      selectedItems: [
        { refKey: 'task:sh-edit', sourceType: 'task', taskId: 'sh-edit', position: 0, isEssential: true, addedAt: '2026-12-31T08:00:00Z' },
        { refKey: 'task:sh-view', sourceType: 'task', taskId: 'sh-view', position: 1, addedAt: '2026-12-31T08:01:00Z' },
      ],
      updatedAt: '2026-12-31T08:01:00Z',
    },
    previousPlan: {
      date: yesterdayStr,
      availableMinutes: 360,
      endTime: '17:00',
      essentialTaskIds: [],
      selectedItems: [
        { refKey: 'task:sh-roll', sourceType: 'task', taskId: 'sh-roll', position: 0, addedAt: '2026-12-30T08:00:00Z' },
      ],
      updatedAt: '2026-12-30T08:00:00Z',
    },
    tasks: [],
    projects: [],
    workstreams: [],
    sharedBundles,
  });
  check(
    'workDailyPlan: shared bundles resolve with accurate sharedMeta, originScope, essentialCount, and rollover',
    sharedSnapshot.activeItems.length === 2 &&
      sharedSnapshot.essentialCount === 1 &&
      sharedSnapshot.activeItems[0].sharedMeta?.ownerName === 'أحمد' &&
      sharedSnapshot.activeItems[0].sharedMeta?.readOnly === false &&
      sharedSnapshot.activeItems[0].sharedMeta?.originScope.type === 'shared_project' &&
      sharedSnapshot.activeItems[1].sharedMeta?.ownerName === 'منى' &&
      sharedSnapshot.activeItems[1].sharedMeta?.readOnly === true &&
      sharedSnapshot.activeItems[1].sharedMeta?.originScope.type === 'shared_workspace' &&
      classifyDailyItemContext(sharedSnapshot.activeItems[1]) === 'work' &&
      classifyDailyItemContext(sharedSnapshot.activeItems[0], { 'grant-edit': 'personal' }) === 'personal' &&
      classifyDailyItemContext(sharedSnapshot.activeItems[1], { 'grant-edit': 'personal' }) === 'work' &&
      classifyDailyItemContext(snapshot.activeItems[0], { 'ws-personal': 'work' }) === 'personal' &&
      classifyDailyItemContext(snapshot.activeItems[1], { 'ws-main': 'personal' }) === 'work' &&
      sharedSnapshot.rolloverTasks.map((i) => i.task.id).join(',') === 'sh-roll'
  );

  // 7. computeSlotPreservingTaskOrder preserves hidden slots across context filters and essential partitions
  const workReordered = computeSlotPreservingTaskOrder(
    ['w1', 'p1', 'w2', 'p2', 'w3'],
    ['w1', 'w2', 'w3'],
    'w3',
    'w1'
  );
  const essentialReordered = computeSlotPreservingTaskOrder(
    ['e1', 'r1', 'e2', 'r2'],
    ['e1', 'e2'],
    'e1',
    'e2'
  );
  check(
    'workDailyPlan: computeSlotPreservingTaskOrder keeps hidden items in exact slots and blocks invalid/cross-group drops',
    workReordered?.join(',') === 'w3,p1,w1,p2,w2' &&
      essentialReordered?.join(',') === 'e2,r1,e1,r2' &&
      computeSlotPreservingTaskOrder(['e1', 'r1'], ['e1'], 'e1', 'e1') === null &&
      computeSlotPreservingTaskOrder(['e1', 'r1'], ['e1'], 'e1', 'r1') === null
  );

  await db.dayPlans.clear();
  return results;
}
