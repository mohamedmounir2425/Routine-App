import type { LifeProject, LifeTask, Workstream } from '../../../types';
import {
  addSubtask,
  computeKanbanDropPatch,
  deleteSubtask,
  filterWorkTasks,
  getSubtaskStats,
  groupTasks,
  toggleSubtask,
  updateSubtaskTitle,
} from './workWorkspaceEngine';

export function runWorkWorkspaceEngineTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const now = new Date('2026-12-28T10:00:00.000Z');
  const stamp = now.toISOString();

  const workstreams: Workstream[] = [
    {
      id: 'ws_co',
      name: 'Company',
      engagementType: 'full_time',
      color: '#3b82f6',
      hourlyRate: 100,
      currency: 'USD',
      sortOrder: 1000,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'ws_pt',
      name: 'Part-Time',
      engagementType: 'part_time',
      color: '#7b68ee',
      hourlyRate: 200,
      currency: 'USD',
      sortOrder: 2000,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];

  const projects: LifeProject[] = [
    {
      id: 'proj_api',
      spaceId: 'work',
      workstreamId: 'ws_co',
      title: 'Core API',
      status: 'in_progress',
      steps: [],
      createdAt: stamp,
    },
    {
      id: 'proj_client',
      spaceId: 'work',
      workstreamId: 'ws_pt',
      title: 'Client Portal',
      hourlyRate: 300, // Overrides ws_pt 200
      status: 'in_progress',
      steps: [],
      createdAt: stamp,
    },
  ];

  const tasks: LifeTask[] = [
    {
      id: 't1',
      spaceId: 'work',
      projectId: 'proj_api',
      title: 'Fix auth token',
      priority: 'high',
      status: 'TODO',
      isCompleted: false,
      estimatedMinutes: 60,
      actualMinutes: 30,
      boardOrder: 1000,
      createdAt: stamp,
    },
    {
      id: 't2',
      spaceId: 'work',
      workstreamId: 'ws_pt',
      projectId: 'proj_client',
      title: 'Build invoice UI',
      priority: 'medium',
      status: 'IN_PROGRESS',
      isCompleted: false,
      estimatedMinutes: 120,
      focusSessions: [
        { id: 's1', taskId: 't2', startedAt: stamp, endedAt: stamp, durationMinutes: 60, createdAt: stamp },
      ],
      boardOrder: 2000,
      createdAt: stamp,
    },
    {
      id: 't3',
      spaceId: 'work',
      title: 'Unassigned inbox item',
      priority: 'low',
      status: 'IN_REVIEW',
      isCompleted: false,
      boardOrder: 1000,
      createdAt: stamp,
    },
    {
      id: 't4',
      spaceId: 'work',
      projectId: 'proj_api',
      title: 'Completed deploy',
      priority: 'medium',
      status: 'DONE',
      isCompleted: true,
      completedAt: stamp,
      createdAt: stamp,
    },
  ];

  // 1. Scope filtering
  const coTasks = filterWorkTasks(tasks, projects, { type: 'workstream', workstreamId: 'ws_co' }, {
    searchQuery: '',
    priority: 'all',
    showCompleted: true,
  });
  check(
    'work-os: workstream scope inherits tasks linked via projectId',
    coTasks.length === 2 && coTasks.every((t) => t.projectId === 'proj_api')
  );

  const coActiveOnly = filterWorkTasks(tasks, projects, { type: 'workstream', workstreamId: 'ws_co' }, {
    searchQuery: '',
    priority: 'all',
    showCompleted: false,
  });
  check(
    'work-os: showCompleted=false hides DONE tasks',
    coActiveOnly.length === 1 && coActiveOnly[0].id === 't1'
  );

  const unassigned = filterWorkTasks(tasks, projects, { type: 'unassigned' }, {
    searchQuery: '',
    priority: 'all',
    showCompleted: true,
  });
  check(
    'work-os: unassigned scope isolates tasks with neither projectId nor workstreamId',
    unassigned.length === 1 && unassigned[0].id === 't3'
  );

  // 2. Grouping & billing rollups (project hourlyRate overrides workstream hourlyRate)
  const statusGroups = groupTasks(tasks, projects, workstreams, 'status', { includeEmptyGroups: true });
  const inProgress = statusGroups.find((g) => g.key === 'IN_PROGRESS');
  const todo = statusGroups.find((g) => g.key === 'TODO');
  check(
    'work-os: 5-status grouping orders columns properly and rolls up tracked minutes & billable amount',
    statusGroups.map((g) => g.key).join(',') === 'TODO,IN_PROGRESS,WAITING,IN_REVIEW,DONE' &&
      inProgress?.totalTrackedMinutes === 60 &&
      inProgress?.totalBillableAmount === 300 &&
      todo?.totalBillableAmount === 50
  );

  // 3. Kanban drop transitions
  const dropToWaiting = computeKanbanDropPatch(tasks[0], 'WAITING', 0, [], 'status', now);
  check(
    'work-os: dragging task into WAITING sets status and flags shouldPromptWaiting',
    dropToWaiting.patch.status === 'WAITING' &&
      dropToWaiting.patch.isCompleted === false &&
      dropToWaiting.shouldPromptWaiting === true
  );

  const dropToDone = computeKanbanDropPatch(tasks[1], 'DONE', 0, [tasks[3]], 'status', now);
  check(
    'work-os: dragging task into DONE sets isCompleted=true and completedAt',
    dropToDone.patch.status === 'DONE' &&
      dropToDone.patch.isCompleted === true &&
      typeof dropToDone.patch.completedAt === 'string' &&
      dropToDone.reorderedSiblings.length === 2
  );

  const dropReopen = computeKanbanDropPatch(tasks[3], 'TODO', 0, [tasks[0]], 'status', now);
  check(
    'work-os: dragging DONE task back to TODO clears completion and computes monotonic boardOrder',
    dropReopen.patch.status === 'TODO' &&
      dropReopen.patch.isCompleted === false &&
      dropReopen.patch.completedAt === undefined &&
      dropReopen.reorderedSiblings[0].id === 't4' &&
      dropReopen.reorderedSiblings[0].boardOrder === 1000 &&
      dropReopen.reorderedSiblings[1].boardOrder === 2000
  );

  // 4. Subtasks CRUD
  let withSubs = addSubtask(tasks[0], 'Check JWT expiry', now);
  withSubs = addSubtask(withSubs, 'Add unit test', now);
  const sub1Id = withSubs.subtasks![0].id;
  withSubs = toggleSubtask(withSubs, sub1Id, now);
  withSubs = updateSubtaskTitle(withSubs, sub1Id, 'Verify JWT expiry', now);
  const stats = getSubtaskStats(withSubs);
  withSubs = deleteSubtask(withSubs, sub1Id, now);
  check(
    'work-os: subtasks add, toggle, rename, compute progress, and delete accurately',
    stats.total === 2 &&
      stats.completed === 1 &&
      stats.percent === 50 &&
      withSubs.subtasks?.length === 1
  );

  // 5. excludeCalendarOnlyTypes hides Event & Reminder while keeping Task & Focus Block on Kanban
  const boardCandidateTasks: LifeTask[] = [
    { ...tasks[0], id: 'b-task', calendarItemType: 'task' },
    { ...tasks[0], id: 'b-focus', calendarItemType: 'focus_time' },
    { ...tasks[0], id: 'b-event', calendarItemType: 'event' },
    { ...tasks[0], id: 'b-reminder', calendarItemType: 'reminder' },
  ];
  const boardFiltered = filterWorkTasks(
    boardCandidateTasks,
    projects,
    { type: 'all' },
    { searchQuery: '', priority: 'all', showCompleted: true },
    { excludeCalendarOnlyTypes: true }
  );
  check(
    'work-os: excludeCalendarOnlyTypes hides event and reminder from Kanban while keeping task and focus_time',
    boardFiltered.length === 2 &&
      boardFiltered.some((t) => t.id === 'b-task') &&
      boardFiltered.some((t) => t.id === 'b-focus')
  );

  return results;
}
