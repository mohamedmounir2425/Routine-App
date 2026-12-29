import type { LifeProject, LifeTask, WorkFolder, Workstream } from '../../../types';
import {
  addChecklist,
  addChecklistItem,
  addSubtask,
  buildProjectMap,
  computeKanbanDropPatch,
  computeSidebarCounts,
  computeTaskAutoProgress,
  deleteChecklist,
  deleteChecklistItem,
  deleteSubtask,
  filterWorkTasks,
  formatBoardDateRange,
  formatRelativeDueDate,
  getActiveFilterCount,
  getBlockedByCount,
  getBlockingTasks,
  getChecklistStats,
  getSubtaskStats,
  groupTasks,
  isSharedScope,
  parseStoredWorkScope,
  renameChecklist,
  resolveValidWorkScope,
  serializeWorkScope,
  toggleChecklistItem,
  toggleSubtask,
  updateSubtask,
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

  // 6. Smart Views scope filtering, counts, and tag search
  const todayStr = '2026-12-28';
  const smartTasks: LifeTask[] = [
    { ...tasks[0], id: 'sv-today', dueDate: todayStr, isFavorite: true, tags: ['backend', 'urgent'] },
    { ...tasks[0], id: 'sv-overdue', dueDate: '2026-12-20', status: 'IN_PROGRESS', isCompleted: false },
    { ...tasks[0], id: 'sv-overdue-done', dueDate: '2026-12-19', status: 'DONE', isCompleted: true },
    { ...tasks[2], id: 'sv-waiting', status: 'WAITING', isCompleted: false },
    { ...tasks[1], id: 'sv-fav-done', status: 'DONE', isCompleted: true, isFavorite: true },
  ];
  const baseFilters = { searchQuery: '', priority: 'all' as const, showCompleted: true };

  check(
    'work-os: today, overdue, waiting, and favorites scopes filter accurately',
    filterWorkTasks(smartTasks, projects, { type: 'today' }, baseFilters, { todayStr }).map((t) => t.id).join(',') === 'sv-today' &&
      filterWorkTasks(smartTasks, projects, { type: 'overdue' }, baseFilters, { todayStr }).map((t) => t.id).join(',') === 'sv-overdue' &&
      filterWorkTasks(smartTasks, projects, { type: 'waiting' }, baseFilters, { todayStr }).map((t) => t.id).join(',') === 'sv-waiting' &&
      filterWorkTasks(smartTasks, projects, { type: 'favorites' }, baseFilters, { todayStr }).length === 2
  );

  const sidebarCounts = computeSidebarCounts(smartTasks, projects, todayStr);
  check(
    'work-os: computeSidebarCounts counts active buckets accurately',
    sidebarCounts.totalActive === 3 &&
      sidebarCounts.today === 1 &&
      sidebarCounts.overdue === 1 &&
      sidebarCounts.waiting === 1 &&
      sidebarCounts.favorites === 1 &&
      sidebarCounts.unassigned === 1 &&
      sidebarCounts.byProject.get('proj_api') === 2 &&
      sidebarCounts.byWorkstream.get('ws_co') === 2
  );

  const tagMatches = filterWorkTasks(
    smartTasks,
    projects,
    { type: 'all' },
    { searchQuery: 'BACKend', priority: 'all', showCompleted: true },
    { todayStr }
  );
  check(
    'work-os: searchQuery matches task tags case-insensitively',
    tagMatches.length === 1 && tagMatches[0].id === 'sv-today'
  );

  // 7. Scope serialization, parsing, and validation
  const serializedWs = serializeWorkScope({ type: 'workstream', workstreamId: 'ws_co' });
  const parsedWs = parseStoredWorkScope(serializedWs);
  const parsedInvalid = parseStoredWorkScope('{not-json');
  const parsedUnknown = parseStoredWorkScope(JSON.stringify({ type: 'bogus' }));
  const parsedMissingId = parseStoredWorkScope(JSON.stringify({ type: 'project' }));
  const validProjectScope = resolveValidWorkScope({ type: 'project', projectId: 'proj_api' }, workstreams, projects);
  const deletedProjectScope = resolveValidWorkScope({ type: 'project', projectId: 'proj_deleted' }, workstreams, projects);
  const deletedWsScope = resolveValidWorkScope({ type: 'workstream', workstreamId: 'ws_deleted' }, workstreams, projects);
  check(
    'work-os: scope persistence helpers parse, validate, and fall back to all on stale/invalid values',
    parsedWs.type === 'workstream' &&
      parsedWs.workstreamId === 'ws_co' &&
      parsedInvalid.type === 'all' &&
      parsedUnknown.type === 'all' &&
      parsedMissingId.type === 'all' &&
      validProjectScope.type === 'project' &&
      deletedProjectScope.type === 'all' &&
      deletedWsScope.type === 'all'
  );

  // 8. Board project grouping, project DnD drop, blocked count & date range
  const projGroups = groupTasks(tasks, projects, workstreams, 'project', { includeEmptyGroups: true });
  const projectMap = buildProjectMap(projects);
  const dropToProject = computeKanbanDropPatch(tasks[2], 'proj_client', 0, [], 'project', now, projectMap);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const blockedTask: LifeTask = { ...tasks[0], dependsOnTaskIds: ['t2', 't4', 'missing'] };
  const singleDate = formatBoardDateRange(undefined, '2026-12-28');
  const rangeDate = formatBoardDateRange('2026-12-25', '2026-12-30');
  check(
    'work-os: board project grouping, drop inheritance, blocked count, and date range formatting work',
    projGroups.some((g) => g.key === 'proj_api') &&
      projGroups.some((g) => g.key === '__none__') &&
      dropToProject.patch.projectId === 'proj_client' &&
      dropToProject.patch.workstreamId === 'ws_pt' &&
      dropToProject.patch.sourceType === 'project' &&
      getBlockedByCount(blockedTask, taskMap) === 1 &&
      Boolean(singleDate) &&
      rangeDate.includes(' - ')
  );

  // 9. Folders scope, counts, persistence & blocking tasks
  const folders: WorkFolder[] = [
    {
      id: 'fld_alpha',
      workstreamId: 'ws_co',
      name: 'Sprint 1',
      color: '#3b82f6',
      sortOrder: 1000,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];
  const folderedProjects: LifeProject[] = [
    { ...projects[0], folderId: 'fld_alpha' },
    projects[1],
  ];
  const folderFiltered = filterWorkTasks(
    tasks,
    folderedProjects,
    { type: 'folder', folderId: 'fld_alpha' },
    baseFilters
  );
  const folderCounts = computeSidebarCounts(tasks, folderedProjects, todayStr);
  const serializedFolder = parseStoredWorkScope(serializeWorkScope({ type: 'folder', folderId: 'fld_alpha' }));
  const validFolder = resolveValidWorkScope({ type: 'folder', folderId: 'fld_alpha' }, workstreams, folderedProjects, folders);
  const staleFolder = resolveValidWorkScope({ type: 'folder', folderId: 'fld_missing' }, workstreams, folderedProjects, folders);
  const serializedShared = parseStoredWorkScope(
    serializeWorkScope({ type: 'shared_project', grantId: 'g1', ownerId: 'u1', projectId: 'p1' })
  );
  const blockingList = getBlockingTasks(tasks[0], [
    tasks[0],
    { ...tasks[1], dependsOnTaskIds: ['t1'] },
    { ...tasks[2], dependsOnTaskIds: ['t2'] },
  ]);
  check(
    'work-os: folder scope, counts, non-persisted shared scopes, and getBlockingTasks work accurately',
    folderFiltered.length === 2 &&
      folderCounts.byFolder.get('fld_alpha') === 1 &&
      serializedFolder.type === 'folder' &&
      validFolder.type === 'folder' &&
      staleFolder.type === 'all' &&
      isSharedScope({ type: 'shared_folder', grantId: 'g1', ownerId: 'u1', folderId: 'f1' }) &&
      serializedShared.type === 'all' &&
      blockingList.length === 1 &&
      blockingList[0].id === 't2'
  );

  // 10. Checklists CRUD/stats and subtask priority/dueDate updates
  let clTask = addChecklist(tasks[0], 'Pre-launch', now);
  const clId = clTask.checklists![0].id;
  clTask = renameChecklist(clTask, clId, 'Launch QA', now);
  clTask = addChecklistItem(clTask, clId, 'Verify mobile', now);
  clTask = addChecklistItem(clTask, clId, 'Check dark mode', now);
  const item1Id = clTask.checklists![0].items[0].id;
  clTask = toggleChecklistItem(clTask, clId, item1Id, now);
  const clStats = getChecklistStats(clTask);
  clTask = deleteChecklistItem(clTask, clId, item1Id, now);
  clTask = deleteChecklist(clTask, clId, now);

  let richSub = addSubtask(tasks[0], 'Design spec', now, { priority: 'high', dueDate: '2026-12-30' });
  const richSubId = richSub.subtasks![0].id;
  richSub = updateSubtask(richSub, richSubId, { priority: 'low', dueDate: '2027-01-05' }, now);
  check(
    'work-os: checklists CRUD/stats and subtask priority/dueDate metadata work accurately',
    clStats.total === 2 &&
      clStats.completed === 1 &&
      clStats.open === 1 &&
      clStats.percent === 50 &&
      clTask.checklists === undefined &&
      richSub.subtasks?.[0].priority === 'low' &&
      richSub.subtasks?.[0].dueDate === '2027-01-05'
  );

  // 11. Phase 2A: auto progress, relative dates, multi-criteria filtering, and new groupBy modes
  const progressTask: LifeTask = {
    ...tasks[0],
    subtasks: [
      { id: 's1', title: 'Sub 1', isCompleted: true, order: 1 },
      { id: 's2', title: 'Sub 2', isCompleted: false, order: 2 },
    ],
    checklists: [
      {
        id: 'c1',
        title: 'QA',
        items: [
          { id: 'ci1', title: 'Item 1', isDone: true },
          { id: 'ci2', title: 'Item 2', isDone: true },
        ],
      },
    ],
  };
  const autoProg = computeTaskAutoProgress(progressTask);
  const relToday = formatRelativeDueDate('2026-12-28', 'ltr', false, '2026-12-28');
  const relYesterday = formatRelativeDueDate('2026-12-27', 'ltr', false, '2026-12-28');
  const relTomorrow = formatRelativeDueDate('2026-12-29', 'ltr', false, '2026-12-28');
  const relDonePast = formatRelativeDueDate('2026-12-20', 'ltr', true, '2026-12-28');

  const richTasks: LifeTask[] = [
    { ...tasks[0], assignedUserId: 'u_me', tags: ['backend'], dueDate: '2026-12-27' },
    { ...tasks[1], assignedUserId: 'u_partner', tags: ['ui'], dueDate: '2026-12-28' },
    { ...tasks[2], assignedUserId: undefined, tags: [], dueDate: undefined },
  ];
  const filteredMe = filterWorkTasks(
    richTasks,
    projects,
    { type: 'all' },
    { searchQuery: '', priority: 'all', showCompleted: true, meMode: true },
    { currentUserId: 'u_me', todayStr: '2026-12-28' }
  );
  const filteredTagAndDue = filterWorkTasks(
    richTasks,
    projects,
    { type: 'all' },
    { searchQuery: '', priority: 'all', showCompleted: true, tags: ['ui'], dueFilter: 'today' },
    { todayStr: '2026-12-28' }
  );
  const filteredUnassigned = filterWorkTasks(
    richTasks,
    projects,
    { type: 'all' },
    { searchQuery: '', priority: 'all', showCompleted: true, assigneeIds: ['__unassigned__'] },
    { todayStr: '2026-12-28' }
  );
  const activeCount = getActiveFilterCount({
    searchQuery: '',
    priority: 'all',
    showCompleted: true,
    tags: ['ui'],
    dueFilter: 'today',
    meMode: true,
  });

  const assigneeGroups = groupTasks(richTasks, projects, workstreams, 'assignee', {
    includeEmptyGroups: false,
    currentUserId: 'u_me',
    participantNames: { u_me: 'Me', u_partner: 'Nour' },
    dir: 'ltr',
  });
  const tagGroups = groupTasks(richTasks, projects, workstreams, 'tags', {
    includeEmptyGroups: false,
    dir: 'ltr',
  });
  const dueGroups = groupTasks(richTasks, projects, workstreams, 'dueDate', {
    includeEmptyGroups: false,
    dir: 'ltr',
    todayStr: '2026-12-28',
  });
  const dueGroupsDesc = groupTasks(richTasks, projects, workstreams, 'dueDate', {
    includeEmptyGroups: false,
    direction: 'desc',
    dir: 'ltr',
    todayStr: '2026-12-28',
  });
  const flatGroups = groupTasks(richTasks, projects, workstreams, 'none', { dir: 'ltr' });

  check(
    'work-os: auto progress, relative dates, multi-criteria filter, and assignee/tags/dueDate/none grouping',
    autoProg.total === 4 &&
      autoProg.completed === 3 &&
      autoProg.percent === 75 &&
      relToday.label === 'Today' &&
      relToday.tone === 'today' &&
      relYesterday.label === 'Yesterday' &&
      relYesterday.tone === 'overdue' &&
      relTomorrow.label === 'Tomorrow' &&
      relDonePast.tone === 'none' &&
      filteredMe.length === 1 &&
      filteredMe[0].id === 't1' &&
      filteredTagAndDue.length === 1 &&
      filteredTagAndDue[0].id === 't2' &&
      filteredUnassigned.length === 1 &&
      filteredUnassigned[0].id === 't3' &&
      activeCount === 3 &&
      assigneeGroups.length === 3 &&
      assigneeGroups[0].key === 'u_me' &&
      tagGroups.length === 3 &&
      dueGroups[0].key === 'overdue' &&
      dueGroupsDesc[0].key === 'no_date' &&
      flatGroups.length === 1 &&
      flatGroups[0].tasks.length === 3
  );

  return results;
}
