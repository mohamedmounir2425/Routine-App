import { db } from './database';
import { createWorkProject, duplicateProject, MAX_DUPLICATE_PROJECT_TASKS } from './projectQueries';
import {
  collectTaskAttachmentPaths,
  reconcileOrphanTaskAttachments,
} from './taskAttachmentStorage';
import {
  applyRealtimeEventToSharedBundles,
  buildCloudTaskPatch,
  computeWorkShareImpact,
  describeWorkShareScope,
  findMatchingSharedScope,
  subscribeWorkSharingRealtime,
  WORK_SHARING_COLUMNS,
  WORK_SHARING_LIMITS,
  type SharedWorkBundle,
} from '../features/work/sharing/workSharingService';
import { flattenWorkPresenceState } from '../features/work/sharing/workPresenceService';
import {
  mergeOwnerRealtimeRow,
  pushVersionedChanges,
  type VersionedTransport,
} from './versionedSync';
import { entityKey, SYNC_ENTITIES, syncFingerprint } from './syncEntities';
import { taskToCloud } from './cloudMappers';
import {
  addTaskNote,
  deleteTaskActivityEntry,
} from '../features/work/workspace/taskActivityStore';
import { canAccessWorkSpace, canAccessProtectedSpace } from '../features/work/workAuthGate';
import { seedDevDemoDatabase } from './devDemoSeed';
import { RoutineDatabase } from './database';
import { createWorkspaceStorage } from './workspaceScope';
import { validateInventoryRecord } from '../features/home/inventory/inventoryModel';
import { validateHealthRecord } from './healthValidation';
import { getWorkoutOccurrences } from '../features/health/public';
import type { LifeTask } from '../types';

export interface Phase0TestResult {
  name: string;
  passed: boolean;
  details?: string;
}

export async function runWorkPhase0SafetyTests(): Promise<Phase0TestResult[]> {
  const results: Phase0TestResult[] = [];
  const check = (name: string, passed: boolean, details?: string) => {
    results.push({ name, passed, details });
  };

  // 1. Explicit column projections — no wildcard '*'
  const wildcardTables = Object.entries(WORK_SHARING_COLUMNS)
    .filter(([, cols]) => cols.includes('*') || cols.trim().length === 0)
    .map(([tbl]) => tbl);
  check(
    'workSharingService explicit columns exclude wildcard *',
    wildcardTables.length === 0,
    wildcardTables.length ? `Wildcard found in: ${wildcardTables.join(', ')}` : undefined
  );

  // 2. Bounded Free Tier query limits exist
  const positiveLimits = Object.values(WORK_SHARING_LIMITS).every((n) => typeof n === 'number' && n > 0);
  check('workSharingService query limits are positive integers', positiveLimits);

  // 3. Guest/unauthenticated Realtime returns clean no-op
  let fired = false;
  const unsub = subscribeWorkSharingRealtime({
    currentUserId: null,
    ownerIds: ['owner_1'],
    onChange: () => {
      fired = true;
    },
  });
  unsub();
  check('subscribeWorkSharingRealtime returns no-op when unauthenticated', !fired);

  // 4. collectTaskAttachmentPaths deduplicates and ignores blanks
  const collected = collectTaskAttachmentPaths([
    {
      attachments: [
        { id: 'a1', name: '1.png', storagePath: 'u1/t1/a1.webp', mimeType: 'image/webp', sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' },
        { id: 'a2', name: '2.png', storagePath: 'u1/t1/a1.webp', mimeType: 'image/webp', sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' },
        { id: 'a3', name: 'bad.png', storagePath: '   ', mimeType: 'image/webp', sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' },
      ],
    },
    { attachments: undefined },
    {
      attachments: [
        { id: 'a4', name: '3.pdf', storagePath: 'u1/t2/a4.pdf', mimeType: 'application/pdf', sizeBytes: 200, createdAt: '2026-01-01T00:00:00Z' },
      ],
    },
  ]);
  check(
    'collectTaskAttachmentPaths deduplicates and ignores blanks',
    collected.length === 2 && collected[0] === 'u1/t1/a1.webp' && collected[1] === 'u1/t2/a4.pdf',
    `Got: ${JSON.stringify(collected)}`
  );

  // 5. reconcileOrphanTaskAttachments refuses empty active set without opt-in
  const guardResult = await reconcileOrphanTaskAttachments('user_abc', []);
  check(
    'reconcileOrphanTaskAttachments guards empty active set',
    guardResult.skippedReason === 'empty_active_set' &&
      guardResult.deletedCount === 0 &&
      Array.isArray(guardResult.failedFolders) &&
      guardResult.truncated === false,
    JSON.stringify(guardResult)
  );

  // 6. duplicateProject strips attachments, resets focusSessions/isFavorite, and enforces cap
  const projId = `proj_p0_${Date.now()}`;
  const created = await createWorkProject({
    id: projId,
    title: 'Phase 0 Cap Test',
    status: 'in_progress',
    steps: [],
  });
  const totalSeed = 5;
  const seedTasks: LifeTask[] = Array.from({ length: totalSeed }, (_, i) => ({
    id: `task_p0_${Date.now()}_${i}`,
    spaceId: 'work',
    projectId: created.id,
    title: `Task ${i}`,
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    isFavorite: true,
    focusSessions: [
      { id: `fs_${i}`, taskId: `task_p0_${i}`, startedAt: '2026-01-01T00:00:00Z', durationMinutes: 15, createdAt: '2026-01-01T00:00:00Z' },
    ],
    actualMinutes: 15,
    attachments: [
      { id: `att_${i}`, name: `f${i}.webp`, storagePath: `u1/t${i}/att_${i}.webp`, mimeType: 'image/webp', sizeBytes: 512, createdAt: '2026-01-01T00:00:00Z' },
    ],
    createdAt: '2026-01-01T00:00:00Z',
  }));
  await db.tasks.bulkPut(seedTasks);

  let truncatedArgs: { total: number; copied: number } | null = null;
  const clonedProject = await duplicateProject(created.id, {
    includeTasks: true,
    maxTasks: 3,
    onTruncated: (total, copied) => {
      truncatedArgs = { total, copied };
    },
  });

  const clonedTasks = clonedProject
    ? await db.tasks.where('projectId').equals(clonedProject.id).toArray()
    : [];

  check(
    'duplicateProject caps tasks and invokes onTruncated',
    MAX_DUPLICATE_PROJECT_TASKS === 50 &&
      clonedTasks.length === 3 &&
      truncatedArgs !== null &&
      (truncatedArgs as { total: number; copied: number }).total === totalSeed &&
      (truncatedArgs as { total: number; copied: number }).copied === 3,
    `cloned=${clonedTasks.length}, truncated=${JSON.stringify(truncatedArgs)}`
  );

  const safeClones = clonedTasks.every(
    (t) =>
      Array.isArray(t.attachments) &&
      t.attachments.length === 0 &&
      Array.isArray(t.focusSessions) &&
      t.focusSessions.length === 0 &&
      t.actualMinutes === 0 &&
      t.isFavorite === false
  );
  check('duplicateProject strips attachments, focusSessions, and isFavorite', safeClones);

  // Clean up test records from in-memory DB
  await db.tasks.where('projectId').equals(created.id).delete();
  await db.projects.delete(created.id);
  if (clonedProject) {
    await db.tasks.where('projectId').equals(clonedProject.id).delete();
    await db.projects.delete(clonedProject.id);
  }

  // 7. P0: pushVersionedChanges pushes dirty task via mutate with 0 snapshot() calls
  const p0Uid = 'owner_p0_sync_test';
  const p0TaskId = `task_p0_push_${Date.now()}`;
  const p0Task: LifeTask = {
    id: p0TaskId,
    spaceId: 'work',
    title: 'Fast Push Task',
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
  };
  await db.tasks.put(p0Task);
  let snapshotCalls = 0;
  const mutatedIds: string[] = [];
  const pushTransport: VersionedTransport = {
    async snapshot() {
      snapshotCalls++;
      throw new Error('snapshot() must not be called during fast push');
    },
    async mutate(req) {
      mutatedIds.push(`${req.table}:${req.id}`);
      return {
        status: 'applied',
        revision: 1,
        deleted: req.action === 'delete',
        row: req.data,
      };
    },
  };
  const pushRes = await pushVersionedChanges(db, p0Uid, pushTransport);
  const p0Baseline = await db.syncBaselines.get(entityKey('life_tasks', p0TaskId));
  check(
    'pushVersionedChanges pushes dirty row with 0 snapshot calls',
    pushRes.success &&
      pushRes.pushedCount >= 1 &&
      snapshotCalls === 0 &&
      mutatedIds.includes(`life_tasks:${p0TaskId}`) &&
      p0Baseline?.revision === 1,
    `res=${JSON.stringify(pushRes)}, snapshotCalls=${snapshotCalls}, mutatedIds=${JSON.stringify(mutatedIds)}, rev=${p0Baseline?.revision}`
  );

  // 8. P0: pushVersionedChanges flags needsFullSync on CAS conflict
  await db.tasks.put({ ...p0Task, title: 'Owner Local Edit', updatedAt: '2026-12-29T00:01:00.000Z' });
  const conflictTransport: VersionedTransport = {
    async snapshot() {
      snapshotCalls++;
      throw new Error('snapshot() should not be called directly inside pushVersionedChanges');
    },
    async mutate() {
      return { status: 'conflict', revision: 2, deleted: false, row: null };
    },
  };
  const conflictRes = await pushVersionedChanges(db, p0Uid, conflictTransport);
  check(
    'pushVersionedChanges returns needsFullSync on conflict',
    conflictRes.needsFullSync && !conflictRes.success && snapshotCalls === 0,
    JSON.stringify(conflictRes)
  );

  // Restore clean baseline for echo & teammate merge tests
  const cleanPayload = taskToCloud(p0Uid, p0Task);
  await db.tasks.put(p0Task);
  await db.pendingSync.where('[userId+table+entityId]').equals([p0Uid, 'life_tasks', p0TaskId]).delete();
  await db.syncBaselines.put({
    key: entityKey('life_tasks', p0TaskId),
    table: 'life_tasks',
    entityId: p0TaskId,
    localKey: p0TaskId,
    revision: 1,
    deleted: false,
    fingerprint: syncFingerprint(cleanPayload),
  });

  // 9. P0: mergeOwnerRealtimeRow ignores echo with 0 read RPCs
  let readCalls = 0;
  const echoTransport: VersionedTransport = {
    async snapshot() { throw new Error('unexpected snapshot'); },
    async mutate() { throw new Error('unexpected mutate'); },
    async read() {
      readCalls++;
      return { status: 'read', revision: 1, deleted: false, row: cleanPayload };
    },
  };
  const echoRes = await mergeOwnerRealtimeRow(db, p0Uid, 'life_tasks', p0TaskId, 'UPDATE', cleanPayload, echoTransport);
  check(
    'mergeOwnerRealtimeRow ignores owner push echo with 0 reads',
    !echoRes.merged && !echoRes.needsFullSync && readCalls === 0,
    `res=${JSON.stringify(echoRes)}, readCalls=${readCalls}`
  );

  // 10. P0: mergeOwnerRealtimeRow merges teammate update and prevents follow-up push echo
  const teammatePayload = { ...cleanPayload, title: 'Teammate Renamed', updated_at: '2026-12-29T00:02:00.000Z' };
  const mergeTransport: VersionedTransport = {
    async snapshot() { throw new Error('unexpected snapshot'); },
    async mutate() { throw new Error('unexpected mutate'); },
    async read() {
      readCalls++;
      return { status: 'read', revision: 2, deleted: false, row: teammatePayload };
    },
  };
  const mergeRes = await mergeOwnerRealtimeRow(db, p0Uid, 'life_tasks', p0TaskId, 'UPDATE', teammatePayload, mergeTransport);
  const mergedLocal = await db.tasks.get(p0TaskId);
  const mergedBaseline = await db.syncBaselines.get(entityKey('life_tasks', p0TaskId));
  let afterMergeMutates = 0;
  const afterMergePush = await pushVersionedChanges(db, p0Uid, {
    async snapshot() { throw new Error('unexpected snapshot'); },
    async mutate() { afterMergeMutates++; return { status: 'applied', revision: 3, deleted: false, row: null }; },
  });
  check(
    'mergeOwnerRealtimeRow merges teammate update and aligns baseline',
    mergeRes.merged &&
      !mergeRes.needsFullSync &&
      readCalls === 1 &&
      mergedLocal?.title === 'Teammate Renamed' &&
      mergedBaseline?.revision === 2 &&
      afterMergePush.pushedCount === 0 &&
      afterMergeMutates === 0,
    `merge=${JSON.stringify(mergeRes)}, title=${mergedLocal?.title}, rev=${mergedBaseline?.revision}, mutates=${afterMergeMutates}`
  );

  // Clean up P0 test records
  await db.tasks.delete(p0TaskId);
  await db.syncBaselines.delete(entityKey('life_tasks', p0TaskId));
  await db.pendingSync.where('userId').equals(p0Uid).delete();
  await db.syncConflicts.delete(entityKey('life_tasks', p0TaskId));

  // 11. P0: applyRealtimeEventToSharedBundles patches INSERT/UPDATE/DELETE without full refetch
  const sampleBundle: SharedWorkBundle = {
    grant: {
      id: 'sg_test_1',
      invitedByUserId: 'partner_1',
      sharedWithUserId: 'viewer_1',
      invitedEmail: 'viewer@example.com',
      userSpaceId: null,
      taskId: null,
      projectId: null,
      goalPlanId: null,
      workstreamId: 'ws_shared_1',
      folderId: null,
      sectionScope: 'all',
      permission: 'edit',
      status: 'accepted',
      invitedAt: '2026-12-29T00:00:00.000Z',
      respondedAt: '2026-12-29T00:00:00.000Z',
      revokedAt: null,
      partnerDisplayName: 'Partner',
    },
    targetKind: 'workstream',
    targetId: 'ws_shared_1',
    includeChildren: true,
    title: 'Shared Space',
    color: '#7b68ee',
    ownerName: 'Partner',
    workstreams: [],
    folders: [],
    projects: [],
    tasks: [],
  };
  const insPatch = applyRealtimeEventToSharedBundles([sampleBundle], {
    table: 'life_tasks',
    eventType: 'INSERT',
    newRow: {
      id: 't_rt_1',
      user_id: 'partner_1',
      space_id: 'work',
      workstream_id: 'ws_shared_1',
      title: 'Live Task',
      priority: 'high',
      status: 'TODO',
      is_completed: false,
      client_data_version: 5,
      created_at: '2026-12-29T00:00:00.000Z',
      updated_at: '2026-12-29T00:00:00.000Z',
    },
    oldRow: null,
  });
  const delPatch = applyRealtimeEventToSharedBundles(insPatch.bundles, {
    table: 'life_tasks',
    eventType: 'DELETE',
    newRow: null,
    oldRow: { id: 't_rt_1', user_id: 'partner_1' },
  });
  const grantPatch = applyRealtimeEventToSharedBundles(delPatch.bundles, {
    table: 'share_grants',
    eventType: 'UPDATE',
    newRow: { id: 'sg_test_1' },
    oldRow: null,
  });
  check(
    'applyRealtimeEventToSharedBundles patches incrementally and refetches on share_grants',
    insPatch.changed &&
      !insPatch.needsRefetch &&
      insPatch.bundles[0].tasks.length === 1 &&
      delPatch.changed &&
      !delPatch.needsRefetch &&
      delPatch.bundles[0].tasks.length === 0 &&
      grantPatch.needsRefetch,
    `ins=${insPatch.bundles[0].tasks.length}, del=${delPatch.bundles[0].tasks.length}, grantRefetch=${grantPatch.needsRefetch}`
  );

  // 12. P1: buildCloudTaskPatch includes ONLY patched fields (+ updated_at, client_data_version)
  const patchOut = buildCloudTaskPatch(
    'owner_1',
    {
      ...p0Task,
      status: 'IN_PROGRESS',
      subtasks: [{ id: 'st1', title: 'Keep me', isCompleted: false, order: 0 }],
      checklists: [{ id: 'cl1', title: 'CL', items: [] }],
    },
    { status: 'IN_PROGRESS' }
  );
  check(
    'buildCloudTaskPatch sends only changed columns without subtasks/checklists',
    patchOut.status === 'IN_PROGRESS' &&
      patchOut.is_completed === false &&
      'updated_at' in patchOut &&
      patchOut.client_data_version === 7 &&
      !('subtasks' in patchOut) &&
      !('checklists' in patchOut) &&
      !('assignees' in patchOut) &&
      !('custom_field_values' in patchOut) &&
      !('title' in patchOut),
    JSON.stringify(patchOut)
  );

  // 13. P1: findMatchingSharedScope matches workstream, folder, and project deep-links
  const deepBundle: SharedWorkBundle = {
    ...sampleBundle,
    folders: [
      {
        id: 'fld_shared_1',
        workstreamId: 'ws_shared_1',
        name: 'Shared Folder',
        color: '#7b68ee',
        isFavorite: false,
        isPrivate: false,
        isArchived: false,
        sortOrder: 0,
        createdAt: '2026-12-29T00:00:00.000Z',
        updatedAt: '2026-12-29T00:00:00.000Z',
      },
    ],
    projects: [
      {
        id: 'proj_shared_1',
        spaceId: 'work',
        workstreamId: 'ws_shared_1',
        folderId: 'fld_shared_1',
        title: 'Shared List',
        status: 'in_progress',
        steps: [],
        createdAt: '2026-12-29T00:00:00.000Z',
      },
    ],
  };
  const matchWs = findMatchingSharedScope([deepBundle], { kind: 'workstream', id: 'ws_shared_1' });
  const matchFld = findMatchingSharedScope([deepBundle], { kind: 'folder', id: 'fld_shared_1' });
  const matchProj = findMatchingSharedScope([deepBundle], { kind: 'project', id: 'proj_shared_1' });
  const matchMiss = findMatchingSharedScope([deepBundle], { kind: 'project', id: 'proj_missing' });
  check(
    'findMatchingSharedScope resolves shared workstream/folder/project deep-links',
    matchWs?.type === 'shared_workstream' &&
      matchWs.grantId === 'sg_test_1' &&
      matchWs.ownerId === 'partner_1' &&
      matchFld?.type === 'shared_folder' &&
      matchFld.grantId === 'sg_test_1' &&
      matchProj?.type === 'shared_project' &&
      matchProj.grantId === 'sg_test_1' &&
      matchMiss === null
  );

  // 14. P1: taskActivityStore writes into account-scoped workspaceStorage (not raw localStorage)
  const actTaskId = `task_act_scope_${Date.now()}`;
  const rawBefore = typeof localStorage !== 'undefined' ? localStorage.getItem('work_task_activity_v1') : null;
  const noteEntry = addTaskNote(actTaskId, 'Scoped note');
  const rawAfter = typeof localStorage !== 'undefined' ? localStorage.getItem('work_task_activity_v1') : null;
  if (noteEntry) deleteTaskActivityEntry(actTaskId, noteEntry.id);
  check(
    'taskActivityStore isolates entries inside workspaceStorage',
    noteEntry !== null && rawAfter === rawBefore,
    `rawBefore=${String(rawBefore)}, rawAfter=${String(rawAfter)}`
  );

  // 15. P2: share_grants include predicate excludes Work grants while preserving Home/Plans grants
  const sgEntity = SYNC_ENTITIES.find((e) => e.cloud === 'share_grants');
  const sgInc = sgEntity?.include;
  const homeGrantOk = Boolean(sgInc?.({ userSpaceId: 'home', goalPlanId: null, workstreamId: null, folderId: null, projectId: null }));
  const legacyShareCloud = sgEntity?.toCloud('u_owner', {
    id: 'sg_legacy',
    invitedByUserId: 'u_owner',
    sharedWithUserId: null,
    invitedEmail: 'partner@example.com',
    userSpaceId: 'home',
    taskId: null,
    projectId: null,
    goalPlanId: null,
    workstreamId: null,
    folderId: null,
    sectionScope: 'all',
    permission: 'edit',
    status: 'pending',
    invitedAt: '2026-12-30T00:00:00.000Z',
    respondedAt: null,
    revokedAt: null,
    partnerDisplayName: null,
  });
  check(
    'share_grants toCloud defaults missing includeChildren to boolean true (never null)',
    legacyShareCloud?.include_children === true && legacyShareCloud?.target_title === null,
    JSON.stringify({ include_children: legacyShareCloud?.include_children, target_title: legacyShareCloud?.target_title })
  );
  const planGrantOk = Boolean(sgInc?.({ userSpaceId: null, goalPlanId: 'plan_1', workstreamId: null, folderId: null, projectId: null }));
  const workWsExcluded = !sgInc?.({ userSpaceId: null, goalPlanId: null, workstreamId: 'ws_1', folderId: null, projectId: null });
  const workSpaceExcluded = !sgInc?.({ userSpaceId: 'work', goalPlanId: null, workstreamId: null, folderId: null, projectId: null });
  const workFldExcluded = !sgInc?.({ userSpaceId: null, goalPlanId: null, workstreamId: null, folderId: 'fld_1', projectId: null });
  const workProjExcluded = !sgInc?.({ userSpaceId: null, goalPlanId: null, workstreamId: null, folderId: null, projectId: 'proj_1' });
  check(
    'share_grants sync include excludes Work grants and keeps Home/Plans grants',
    homeGrantOk && planGrantOk && workSpaceExcluded && workWsExcluded && workFldExcluded && workProjExcluded,
    JSON.stringify({ homeGrantOk, planGrantOk, workSpaceExcluded, workWsExcluded, workFldExcluded, workProjExcluded })
  );

  // 17. Whole Workspace & selective includeChildren scope helpers
  const impactData = {
    workstreams: [
      { id: 'ws_a', name: 'IDSC', engagementType: 'full_time' as const, color: '#5e6ad2', sortOrder: 0, createdAt: '2026-12-29T00:00:00.000Z', updatedAt: '2026-12-29T00:00:00.000Z' },
    ],
    folders: [
      { id: 'fld_a', workstreamId: 'ws_a', name: 'MES', color: '#7b68ee', isFavorite: false, isPrivate: false, isArchived: false, sortOrder: 0, createdAt: '2026-12-29T00:00:00.000Z', updatedAt: '2026-12-29T00:00:00.000Z' },
    ],
    projects: [
      { id: 'p_direct', spaceId: 'work' as const, workstreamId: 'ws_a', folderId: null, title: 'Direct', status: 'in_progress' as const, steps: [], createdAt: '2026-12-29T00:00:00.000Z' },
      { id: 'p_nested', spaceId: 'work' as const, workstreamId: 'ws_a', folderId: 'fld_a', title: 'Nested', status: 'in_progress' as const, steps: [], createdAt: '2026-12-29T00:00:00.000Z' },
    ],
    tasks: [
      { ...p0Task, id: 't_direct', projectId: 'p_direct', workstreamId: 'ws_a', dependsOnTaskIds: ['t_nested'] },
      { ...p0Task, id: 't_nested', projectId: 'p_nested', workstreamId: 'ws_a' },
    ],
  };
  const impAll = computeWorkShareImpact({ kind: 'workspace', id: 'work', name: 'All' }, true, impactData);
  const impWsFull = computeWorkShareImpact({ kind: 'workstream', id: 'ws_a', name: 'IDSC' }, true, impactData);
  const impWsDirect = computeWorkShareImpact({ kind: 'workstream', id: 'ws_a', name: 'IDSC' }, false, impactData);
  const impFldOverview = computeWorkShareImpact({ kind: 'folder', id: 'fld_a', name: 'MES' }, false, impactData);
  const impProjWithDeps = computeWorkShareImpact({ kind: 'project', id: 'p_direct', name: 'Direct' }, true, impactData);
  const impProjOnly = computeWorkShareImpact({ kind: 'project', id: 'p_direct', name: 'Direct' }, false, impactData);
  const descWsAr = describeWorkShareScope('workspace', true, 'rtl');
  const descProjOnlyEn = describeWorkShareScope('project', false, 'ltr');
  check(
    'computeWorkShareImpact and describeWorkShareScope match all 4 targets accurately',
    impAll.spaces === 1 && impAll.folders === 1 && impAll.lists === 2 && impAll.tasks === 2 &&
      impWsFull.folders === 1 && impWsFull.lists === 2 && impWsFull.tasks === 2 &&
      impWsDirect.folders === 0 && impWsDirect.lists === 1 && impWsDirect.tasks === 1 &&
      impFldOverview.lists === 1 && impFldOverview.tasks === 0 &&
      impProjWithDeps.tasks === 1 && impProjWithDeps.linkedDeps === 1 &&
      impProjOnly.tasks === 1 && impProjOnly.linkedDeps === 0 &&
      descWsAr.kindLabel.length > 0 && descProjOnlyEn.modeBadge === 'List only',
    JSON.stringify({ impAll, impWsFull, impWsDirect, impFldOverview, impProjWithDeps, impProjOnly })
  );

  // 18. findMatchingSharedScope + realtime on whole workspace and direct-only space
  const fullWsBundle: SharedWorkBundle = {
    ...sampleBundle,
    grant: { ...sampleBundle.grant, id: 'sg_full_ws', userSpaceId: 'work', workstreamId: null },
    targetKind: 'workspace',
    targetId: 'work',
    includeChildren: true,
    title: 'Whole Workspace',
  };
  const matchWorkspace = findMatchingSharedScope([fullWsBundle], { kind: 'workspace', id: 'work' });
  const wsRtInsert = applyRealtimeEventToSharedBundles([fullWsBundle], {
    table: 'workstreams',
    eventType: 'INSERT',
    newRow: {
      id: 'ws_new',
      user_id: 'partner_1',
      name: 'New Space',
      engagement_type: 'full_time',
      color: '#5e6ad2',
      created_at: '2026-12-30T00:00:00.000Z',
      updated_at: '2026-12-30T00:00:00.000Z',
    },
    oldRow: null,
  });
  const directOnlyBundle: SharedWorkBundle = { ...sampleBundle, includeChildren: false };
  const directSkipFolder = applyRealtimeEventToSharedBundles([directOnlyBundle], {
    table: 'work_folders',
    eventType: 'INSERT',
    newRow: {
      id: 'fld_skip',
      user_id: 'partner_1',
      workstream_id: 'ws_shared_1',
      name: 'Hidden Folder',
      color: '#7b68ee',
      created_at: '2026-12-30T00:00:00.000Z',
      updated_at: '2026-12-30T00:00:00.000Z',
    },
    oldRow: null,
  });
  check(
    'whole-workspace deep-link & realtime patching respect includeChildren',
    matchWorkspace?.type === 'shared_workspace' &&
      matchWorkspace.grantId === 'sg_full_ws' &&
      wsRtInsert.changed &&
      wsRtInsert.bundles[0].workstreams.length === 1 &&
      !directSkipFolder.changed &&
      directSkipFolder.bundles[0].folders.length === 0
  );

  // 16. Auth Gate: block guest scope whenever Supabase is configured, keep Offline-First for signed-in users
  check(
    'canAccessWorkSpace blocks guest and preserves offline cached account',
    canAccessWorkSpace({ isConfigured: true, hasUser: false, isOfflineWorkspace: false, workspaceScope: 'guest' }) === false &&
      canAccessWorkSpace({ isConfigured: true, hasUser: false, isOfflineWorkspace: true, workspaceScope: 'guest' }) === false &&
      canAccessWorkSpace({ isConfigured: true, hasUser: true, isOfflineWorkspace: false, workspaceScope: 'guest' }) === false &&
      canAccessWorkSpace({ isConfigured: true, hasUser: true, isOfflineWorkspace: false, workspaceScope: 'user:abc' }) === true &&
      canAccessWorkSpace({ isConfigured: true, hasUser: false, isOfflineWorkspace: true, workspaceScope: 'user:abc' }) === true &&
      canAccessWorkSpace({ isConfigured: false, hasUser: false, isOfflineWorkspace: false, workspaceScope: 'guest' }) === true &&
      canAccessProtectedSpace({ isConfigured: true, hasUser: false, isOfflineWorkspace: false, workspaceScope: 'demo', isDemoMode: false }) === false &&
      canAccessProtectedSpace({ isConfigured: true, hasUser: false, isOfflineWorkspace: false, workspaceScope: 'demo', isDemoMode: true }) === true
  );

  // 17. Dev Demo Seeder populates valid Home + Work data idempotently inside an isolated DB
  const demoDb = new RoutineDatabase('dev-demo-seed-test');
  await demoDb.open();
  const demoStorage = createWorkspaceStorage('demo', localStorage);
  demoStorage.clear();
  const seededFirst = await seedDevDemoDatabase(demoDb, { storage: demoStorage });
  const seededSecond = await seedDevDemoDatabase(demoDb, { storage: demoStorage });
  const demoInventory = await demoDb.inventoryItems.toArray();
  let allInvValid = demoInventory.length > 0;
  for (const inv of demoInventory) {
    try { validateInventoryRecord(inv); } catch { allInvValid = false; }
  }
  const demoWorkTasks = (await demoDb.tasks.toArray()).filter((t) => t.spaceId === 'work');
  const demoHomeTasks = (await demoDb.tasks.toArray()).filter((t) => t.spaceId === 'home');
  const demoHealthTasks = (await demoDb.tasks.toArray()).filter((t) => t.spaceId === 'health');
  const demoHealthRecords = await demoDb.healthRecords.toArray();
  const healthErrors: string[] = [];
  for (const hr of demoHealthRecords) {
    try { validateHealthRecord(hr); } catch (e) { healthErrors.push(`${hr.id}(${hr.kind}): ${e instanceof Error ? e.message : e}`); }
  }
  const allHealthValid = demoHealthRecords.length > 0 && healthErrors.length === 0;
  const demoTodayOccurrences = await getWorkoutOccurrences(undefined, demoDb);
  const demoWeightRecords = demoHealthRecords.filter((r) => r.kind === 'weight');
  const demoNutLogs = demoHealthRecords.filter((r) => r.kind === 'nutritionLog');
  const demoPlans = demoHealthRecords.filter((r) => r.kind === 'plan');
  const demoWorkoutLogs = await demoDb.workoutLogs.toArray();
  const demoExCount = await demoDb.exercises.count();
  check(
    'seedDevDemoDatabase populates valid Home, Work, and Health demo data idempotently',
    seededFirst === true &&
      seededSecond === false &&
      allInvValid &&
      allHealthValid &&
      demoWorkTasks.length >= 6 &&
      demoHomeTasks.length >= 2 &&
      demoHealthTasks.length >= 3 &&
      demoPlans.length >= 4 &&
      demoTodayOccurrences.length >= 1 &&
      demoWeightRecords.length >= 5 &&
      demoNutLogs.length >= 5 &&
      demoWorkoutLogs.length >= 6 &&
      demoExCount >= 10 &&
      (await demoDb.workstreams.count()) >= 2 &&
      (await demoDb.recipes.count()) >= 3 &&
      (await demoDb.shoppingItems.count()) >= 4,
    JSON.stringify({
      seededFirst, seededSecond, allInvValid, allHealthValid, healthErrors,
      work: demoWorkTasks.length, home: demoHomeTasks.length, health: demoHealthTasks.length,
      plans: demoPlans.length, todayOcc: demoTodayOccurrences.length,
      weights: demoWeightRecords.length, nutLogs: demoNutLogs.length, wLogs: demoWorkoutLogs.length,
      ex: demoExCount,
    })
  );
  demoStorage.clear();
  demoDb.close();

  // 19. Live Presence: flattenWorkPresenceState excludes self, dedups tabs, sorts by name
  const peers = flattenWorkPresenceState(
    {
      me: [{ userId: 'u_me', name: 'Me', scopeKind: 'all', scopeId: 'all', updatedAt: '2026-12-30T10:00:00Z' }],
      u1: [
        { userId: 'u_1', name: 'Sara', scopeKind: 'project', scopeId: 'p1', updatedAt: '2026-12-30T09:59:00Z' },
        { userId: 'u_1', name: 'Sara', scopeKind: 'project', scopeId: 'p2', taskId: 't_9', updatedAt: '2026-12-30T10:05:00Z' },
      ],
      u2: [{ userId: 'u_2', name: 'Ahmed', scopeKind: 'workstream', scopeId: 'ws1', updatedAt: '2026-12-30T10:02:00Z' }],
    },
    'u_me'
  );
  check(
    'flattenWorkPresenceState filters self, deduplicates tabs by latest timestamp, and sorts',
    peers.length === 2 &&
      peers[0].userId === 'u_2' &&
      peers[1].userId === 'u_1' &&
      peers[1].scopeId === 'p2' &&
      peers[1].taskId === 't_9',
    JSON.stringify(peers)
  );

  return results;
}
