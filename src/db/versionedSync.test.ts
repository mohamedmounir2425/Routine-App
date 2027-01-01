import { RoutineDatabase } from './database';
import { SYNC_ENTITIES, entityKey, type SyncRow } from './syncEntities';
import { captureUnversionedRows, pushVersionedChanges, resolveSyncConflict, resolveSyncConflictMerged, synchronizeVersioned, VERSIONED_SYNC_ORDER, type VersionedTransport, type MutationRequest, type MutationReply } from './versionedSync';
import { createDefaultCalendarViewConfig } from '../shared/calendar/calendarMath';
import { createDefaultGanttViewConfig } from '../shared/gantt/ganttMath';
import type { LifeTask } from '../types';
import { emptyRecipe } from '../features/home/recipes/recipeModel';
import { saveRecipe, deleteRecipe } from '../features/home/recipes/recipeRepository';
import { emptyInventory, validateInventoryRecord } from '../features/home/inventory/inventoryModel';
import { saveInventoryBatch } from '../features/home/inventory/inventoryRepository';

function fakeCloud() {
  const records = new Map<string, { row: SyncRow | null; revision: number; deleted: boolean; last_operation_id: string }>();
  let before: ((request: MutationRequest) => Promise<void>) | undefined;
  let after: (() => Promise<void>) | undefined;
  let failAcknowledgement = false;
  let writes = 0;
  const transport: VersionedTransport = {
    async snapshot() {
      const tables = Object.fromEntries(SYNC_ENTITIES.map(entity => [entity.cloud, [] as SyncRow[]]));
      const versions = [...records].map(([key, item]) => {
        const split = key.indexOf(':');
        const table = key.slice(0, split), id = key.slice(split + 1);
        if (item.row) tables[table].push(structuredClone(item.row));
        return { entity_table: table, entity_id: id, revision: item.revision, deleted: item.deleted, last_operation_id: item.last_operation_id };
      });
      return { tables, versions };
    },
    async mutate(request) {
      const intercept = before; before = undefined; if (intercept) await intercept(request);
      const key = entityKey(request.table, request.id), current = records.get(key);
      const reply = (status: MutationReply['status']): MutationReply => ({ status, revision: records.get(key)?.revision ?? 0, deleted: records.get(key)?.deleted ?? true, row: structuredClone(records.get(key)?.row ?? null) });
      if (current?.last_operation_id === request.operationId || request.action === 'delete' && current?.deleted) return reply('applied');
      if ((current?.revision ?? 0) !== request.expectedRevision) return reply('conflict');
      writes++;
      records.set(key, { row: request.data ? structuredClone(request.data) : null, revision: (current?.revision ?? 0) + 1, deleted: request.action === 'delete', last_operation_id: request.operationId });
      if (request.action === 'delete' && request.table === 'projects') {
        for (const [childKey, child] of records) {
          if (child.row && child.row.project_id === request.id) {
            records.set(childKey, { row: null, deleted: true, revision: child.revision + 1, last_operation_id: request.operationId });
          }
        }
      }
      if (request.action === 'delete' && request.table === 'plans') {
        for (const [childKey, child] of records) {
          if (!child.row) continue;
          if (childKey.startsWith('life_tasks:') && child.row.plan_id === request.id) {
            records.set(childKey, {
              row: { ...structuredClone(child.row), plan_id: null, milestone_id: null },
              deleted: false,
              revision: child.revision + 1,
              last_operation_id: request.operationId,
            });
          } else if (
            (childKey.startsWith('plan_milestones:') ||
              childKey.startsWith('goal_targets:') ||
              childKey.startsWith('goal_checkins:')) &&
            child.row.plan_id === request.id
          ) {
            records.set(childKey, { row: null, deleted: true, revision: child.revision + 1, last_operation_id: request.operationId });
          }
        }
      }
      const callback = after; after = undefined; if (callback) await callback();
      if (failAcknowledgement) { failAcknowledgement = false; throw new Error('Acknowledgement lost'); }
      return reply('applied');
    },
  };
  return { transport, records, before: (hook: typeof before) => { before = hook; }, after: (hook: typeof after) => { after = hook; }, loseAck: () => { failAcknowledgement = true; }, writes: () => writes };
}

export async function runVersionedSyncTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  let serial = 0;
  const fixture = async () => {
    const a = new RoutineDatabase('version-test-a-' + serial), b = new RoutineDatabase('version-test-b-' + serial++);
    await a.open(); await b.open();
    const cloud = fakeCloud();
    return { a, b, cloud, syncA: () => synchronizeVersioned(a, 'owner', cloud.transport), syncB: () => synchronizeVersioned(b, 'owner', cloud.transport) };
  };
  const task: LifeTask = { id: 'task', title: 'Original', spaceId: 'work', priority: 'medium', isCompleted: false, createdAt: '2026-11-01T10:00:00Z' };
  const key = entityKey('life_tasks', task.id);
  {
    const f = await fixture();
    await f.a.tasks.put(task);
    const up = await f.syncA(); const down = await f.syncB();
    check('Versioned sync creates a record once and a second device reads it', up.success && down.success && (await f.b.tasks.get(task.id))?.title === 'Original' && f.cloud.writes() === 1);
    await f.a.tasks.update(task.id, { title: 'Offline A' });
    await f.b.tasks.update(task.id, { title: 'Offline B' });
    await f.syncA(); const conflict = await f.syncB();
    check('Offline edits made without a session callback are discovered and conflicting copies are preserved', !conflict.success && (await f.b.tasks.get(task.id))?.title === 'Offline B' && f.cloud.records.get(key)?.row?.title === 'Offline A' && (await f.b.syncConflicts.get(key))?.remote?.title === 'Offline A');
    await resolveSyncConflict(f.b, 'owner', key, 'local'); await f.syncB();
    check('Choosing the local copy performs an explicit version-checked overwrite', f.cloud.records.get(key)?.row?.title === 'Offline B' && await f.b.syncConflicts.count() === 0);
    await f.a.tasks.update(task.id, { title: 'Changed during review' }); await f.syncA();
    let protectedEdit = false;
    await f.a.tasks.update(task.id, { title: 'Newer than displayed conflict' });
    try { await resolveSyncConflict(f.a, 'owner', key, 'remote'); } catch { protectedEdit = true; }
    check('Conflict resolution cannot discard edits made after the comparison opened', protectedEdit && (await f.a.tasks.get(task.id))?.title === 'Newer than displayed conflict');
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture(); await f.a.tasks.put(task); await f.syncA(); await f.syncB();
    await f.a.tasks.update(task.id, { title: 'A race' });
    f.cloud.before(async () => { await f.b.tasks.update(task.id, { title: 'B wins race' }); await f.syncB(); });
    const raced = await f.syncA();
    check('Server CAS catches a remote edit that arrives after the client snapshot', !raced.success && f.cloud.records.get(key)?.row?.title === 'B wins race' && (await f.a.tasks.get(task.id))?.title === 'A race');
    await resolveSyncConflict(f.a, 'owner', key, 'remote');
    check('Choosing the cloud version resolves the local copy without another cloud write', (await f.a.tasks.get(task.id))?.title === 'B wins race');
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture(); await f.a.tasks.put(task); await f.syncA(); await f.syncB();
    await f.a.tasks.delete(task.id); await f.syncA(); await f.syncB();
    check('A delete is propagated and retained as a tombstone on the second device', !await f.b.tasks.get(task.id) && f.cloud.records.get(key)?.deleted === true && (await f.b.syncBaselines.get(key))?.deleted === true);
    await f.b.tasks.put(task); const stale = await f.syncB();
    check('Restoring stale data from an old backup cannot silently resurrect a deleted item', !stale.success && f.cloud.records.get(key)?.deleted === true && await f.b.syncConflicts.count() === 1);
    await resolveSyncConflict(f.b, 'owner', key, 'local'); const restored = await f.syncB();
    check('Deleted data is restored only after an explicit local-copy choice', restored.success && f.cloud.records.get(key)?.deleted === false);
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture(); await f.a.tasks.put(task); await f.syncA(); await f.syncB();
    await f.a.tasks.delete(task.id); await f.b.tasks.update(task.id, { title: 'Offline work worth keeping' });
    await f.syncA(); const result = await f.syncB();
    check('Remote deletion versus an offline edit is reviewed rather than deleting the offline edit', !result.success && (await f.b.tasks.get(task.id))?.title === 'Offline work worth keeping' && (await f.b.syncConflicts.get(key))?.remoteDeleted === true);
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture(); await f.a.tasks.put(task); await f.syncA();
    await f.a.tasks.update(task.id, { title: 'Sent once' });
    f.cloud.after(async () => { await f.a.tasks.update(task.id, { title: 'Edited while sending' }); });
    await f.syncA(); await f.syncA();
    check('An acknowledgement advances the baseline without overwriting a newer in-flight local edit', f.cloud.records.get(key)?.row?.title === 'Edited while sending' && (await f.a.tasks.get(task.id))?.title === 'Edited while sending');
    await f.a.tasks.update(task.id, { title: 'Applied but ack lost' }); f.cloud.loseAck(); await f.syncA();
    await f.a.tasks.update(task.id, { title: 'After lost ack' }); const recovered = await f.syncA();
    check('A lost acknowledgement is recognized by operation ID and later edits are not falsely overwritten', recovered.success && f.cloud.records.get(key)?.row?.title === 'After lost ack' && await f.a.pendingSync.count() === 0);
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture(); await f.a.tasks.put(task); await f.syncA();
    await f.b.tasks.put(task); await captureUnversionedRows(f.b, 'owner'); await f.b.tasks.delete(task.id);
    const result = await f.syncB();
    check('An offline delete before the first versioned sync remains a deletion intent', !result.success && !await f.b.tasks.get(task.id) && (await f.b.syncConflicts.get(key))?.local === null);
    await resolveSyncConflict(f.b, 'owner', key, 'local'); await f.syncB();
    check('Confirming an unversioned deletion creates the server tombstone', f.cloud.records.get(key)?.deleted === true);
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture();
    await f.a.projects.put({ id: 'project', title: 'Project', status: 'in_progress', steps: [], createdAt: task.createdAt });
    await f.a.tasks.put({ ...task, projectId: 'project' }); await f.syncA(); await f.syncB();
    await f.a.projects.delete('project'); await f.a.tasks.delete(task.id); await f.syncA(); await f.syncB();
    check('Parent deletion cascades to tasks and a second device cannot re-upload the deleted children', !await f.b.projects.get('project') && !await f.b.tasks.get(task.id) && f.cloud.records.get(key)?.deleted === true);
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture();
    const recipe = await saveRecipe({ ...emptyRecipe(), title: 'فطار الشغل', mealTypes: ['breakfast', 'sandwich'], ingredients: [{ name: 'جبنة', quantity: 'شريحة' }], steps: ['نجهز السندوتشات'] }, undefined, f.a, 'owner');
    const up = await f.syncA(), down = await f.syncB();
    check('Recipes sync offline creation and full details to a second device', up.success && down.success && (await f.b.recipes.get(recipe.id))?.steps[0] === 'نجهز السندوتشات' && (await f.b.recipes.get(recipe.id))?.durationMinutes === null);
    await f.a.recipes.update(recipe.id, { notes: 'نسخة الجهاز الأول' });
    await f.b.recipes.update(recipe.id, { notes: 'نسخة الجهاز الثاني' });
    await f.syncA(); const conflict = await f.syncB();
    check('Concurrent recipe edits preserve both copies for explicit review', !conflict.success && (await f.b.syncConflicts.get('recipes:' + recipe.id))?.remote?.notes === 'نسخة الجهاز الأول' && (await f.b.recipes.get(recipe.id))?.notes === 'نسخة الجهاز الثاني');
    await resolveSyncConflict(f.b, 'owner', 'recipes:' + recipe.id, 'remote');
    await deleteRecipe((await f.a.recipes.get(recipe.id))!, f.a, 'owner'); await f.syncA(); await f.syncB();
    check('Recipe deletion propagates without resurrecting another device copy', !await f.b.recipes.get(recipe.id) && f.cloud.records.get('recipes:' + recipe.id)?.deleted === true);
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture();
    const [item] = await saveInventoryBatch([{ mode: 'count', draft: { ...emptyInventory(), name: 'Milk', quantity: 4, unit: 'كيس' } }], f.a, 'owner');
    const up = await f.syncA(), down = await f.syncB();
    check('Inventory and its history synchronize together to a second device', up.success && down.success && (await f.b.inventoryItems.get(item.id))?.history.length === 1 && (await f.b.inventoryItems.get(item.id))?.packageSize === null);
    const second = (await f.b.inventoryItems.get(item.id))!;
    await saveInventoryBatch([{ original: item, mode: 'count', draft: { ...item, quantity: 2 } }], f.a, 'owner');
    await saveInventoryBatch([{ original: second, mode: 'count', draft: { ...second, quantity: 3 } }], f.b, 'owner');
    await f.syncA(); const conflict = await f.syncB();
    check('Concurrent audits preserve both quantities and histories for review', !conflict.success && (await f.b.inventoryItems.get(item.id))?.quantity === 3 && f.cloud.records.get('inventory_items:' + item.id)?.row?.quantity === 2 && !!await f.b.syncConflicts.get('inventory_items:' + item.id));
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture();
    const legacyTransport = { ...f.cloud.transport, snapshot: async () => { const result = await f.cloud.transport.snapshot(); delete result.tables.inventory_items; return result; } };
    await f.a.tasks.put(task);
    const result = await synchronizeVersioned(f.a, 'owner', legacyTransport);
    check('An older cloud schema can still synchronize existing spaces without an inventory table', result.success && f.cloud.records.get(key)?.row?.title === task.title);
    await saveInventoryBatch([{ mode: 'count', draft: { ...emptyInventory(), name: 'Pending inventory' } }], f.a, 'owner');
    const pending = await synchronizeVersioned(f.a, 'owner', legacyTransport);
    check('Pending inventory remains local and reports incomplete sync until its cloud schema is enabled', !pending.success && await f.a.inventoryItems.count() === 1 && await f.a.pendingSync.count() > 0);
    f.a.close(); f.b.close();
  }
  {
    const orderSet = new Set<string>(VERSIONED_SYNC_ORDER);
    const entitySet = new Set(SYNC_ENTITIES.map(e => e.cloud));
    const allCovered =
      VERSIONED_SYNC_ORDER.length === SYNC_ENTITIES.length &&
      orderSet.size === entitySet.size &&
      [...entitySet].every(name => orderSet.has(name));
    const wsIdx = VERSIONED_SYNC_ORDER.indexOf('workstreams');
    const projIdx = VERSIONED_SYNC_ORDER.indexOf('projects');
    const taskIdx = VERSIONED_SYNC_ORDER.indexOf('life_tasks');
    const plansIdx = VERSIONED_SYNC_ORDER.indexOf('plans');
    const msIdx = VERSIONED_SYNC_ORDER.indexOf('plan_milestones');
    const gtIdx = VERSIONED_SYNC_ORDER.indexOf('goal_targets');
    const gcIdx = VERSIONED_SYNC_ORDER.indexOf('goal_checkins');
    check(
      'VERSIONED_SYNC_ORDER covers every SYNC_ENTITIES table with workstreams before projects and life_tasks, and plans before targets/checkins',
      allCovered && wsIdx >= 0 && wsIdx < projIdx && wsIdx < taskIdx && plansIdx >= 0 && plansIdx < msIdx && plansIdx < gtIdx && plansIdx < gcIdx
    );

    const f = await fixture();
    const ws = {
      id: 'ws_sync_1',
      name: 'Main Company',
      engagementType: 'full_time' as const,
      color: '#4f46e5',
      sortOrder: 1,
      createdAt: '2026-12-28T10:00:00Z',
      updatedAt: '2026-12-28T10:00:00Z',
    };
    const calCfg = {
      ...createDefaultCalendarViewConfig('work', 'space'),
      id: 'cal_cfg_work',
      viewMode: 'schedule' as const,
    };
    const ganttCfg = {
      ...createDefaultGanttViewConfig('plans:portfolio', 'project'),
      id: 'gantt_cfg_plans',
      timelineDirection: 'ltr' as const,
      baselines: [
        {
          id: 'bl_1',
          name: 'Initial Plan',
          createdAt: '2026-12-28T10:00:00Z',
          items: { plan_a: { startDate: '2026-12-28', dueDate: '2027-01-10' } },
        },
      ],
      activeBaselineId: 'bl_1',
    };
    const planA = {
      id: 'plan_a',
      title: 'Plan A',
      category: 'career' as const,
      startDate: '2026-12-28',
      targetDate: '2027-01-10',
      status: 'active' as const,
      createdAt: '2026-12-28T10:00:00Z',
      updatedAt: '2026-12-28T10:00:00Z',
    };
    const planB = {
      id: 'plan_b',
      title: 'Plan B',
      category: 'career' as const,
      startDate: '2027-01-11',
      targetDate: '2027-01-30',
      dependsOnPlanIds: ['plan_a'],
      status: 'active' as const,
      createdAt: '2026-12-28T10:00:00Z',
      updatedAt: '2026-12-28T10:00:00Z',
    };
    const ms1 = {
      id: 'ms_1',
      planId: 'plan_a',
      title: 'Milestone 1',
      order: 0,
      isCompleted: false,
      startDate: '2026-12-28',
      targetDate: '2027-01-03',
    };
    const ms2 = {
      id: 'ms_2',
      planId: 'plan_a',
      title: 'Milestone 2',
      order: 1,
      isCompleted: false,
      startDate: '2027-01-04',
      targetDate: '2027-01-10',
      dependsOnMilestoneIds: ['ms_1'],
    };

    await f.a.workstreams.put(ws);
    await f.a.calendarViewConfigs.put(calCfg);
    await f.a.ganttViewConfigs.put(ganttCfg);
    await f.a.plans.bulkPut([planA, planB]);
    await f.a.planMilestones.bulkPut([ms1, ms2]);

    const up = await f.syncA();
    const down = await f.syncB();
    const pulledPlanB = await f.b.plans.get('plan_b');
    const pulledMs2 = await f.b.planMilestones.get('ms_2');
    const pulledGantt = await f.b.ganttViewConfigs.get('gantt_cfg_plans');
    const pulledCal = await f.b.calendarViewConfigs.get('cal_cfg_work');
    const pulledWs = await f.b.workstreams.get('ws_sync_1');

    check(
      'Versioned sync pushes and pulls workstreams, calendar/gantt configs, and plan timeline fields cleanly',
      up.success &&
        down.success &&
        pulledWs?.name === 'Main Company' &&
        pulledCal?.viewMode === 'schedule' &&
        pulledGantt?.timelineDirection === 'ltr' &&
        pulledGantt?.activeBaselineId === 'bl_1' &&
        pulledGantt?.baselines?.[0]?.name === 'Initial Plan' &&
        pulledPlanB?.startDate === '2027-01-11' &&
        pulledPlanB?.dependsOnPlanIds?.[0] === 'plan_a' &&
        pulledMs2?.startDate === '2027-01-04' &&
        pulledMs2?.dependsOnMilestoneIds?.[0] === 'ms_1'
    );
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture();
    const nowIso = '2026-12-28T10:00:00.000Z';
    await f.a.financeProfile.put({
      id: 'default',
      currency: 'ج.م',
      paydayDay: 25,
      monthlyIncome: 16000,
      incomeType: 'fixed',
      hideBalances: false,
      lastPaydaySplitCycle: '2026-12',
      isDemoMode: false,
      categoryLimits: { groceries: 3000, custom_cat_car1: 1200 },
      customCategories: [{ id: 'custom_cat_car1', labelAr: 'صيانة السيارة', iconKey: 'wrench' }],
      cycleIncomes: { '2026-12': 16000 },
      autoImportHomeShopping: true,
      autoImportWorshipCharity: true,
      updatedAt: nowIso,
    });
    await f.a.financeCommitments.put({
      id: 'fcm_1',
      title: 'جمعية الشغل',
      kind: 'gameya',
      amount: 8000,
      dueDay: 1,
      isActive: true,
      paidCycles: ['2026-12'],
      remindInToday: true,
      totalMonths: 10,
      paidMonthsCount: 4,
      myTurnMonth: 7,
      countsAsSavings: true,
      payoutAllocations: [{ id: 'ga_1', targetType: 'vault', targetId: 'fvlt_1', label: 'العربية', amount: 60000 }],
      payoutReceived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await f.a.financeVaults.put({
      id: 'fvlt_1',
      title: 'صندوق العربية',
      icon: 'car',
      currentAmount: 35000,
      targetAmount: 200000,
      monthlyTarget: 500,
      linkedPlanId: 'plan_car',
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await f.a.financeWishlist.put({
      id: 'fwsh_1',
      title: 'كيبورد ميكانيكال',
      estimatedPrice: 3000,
      priority: 'soon',
      status: 'waiting',
      tier: 'quick_reward',
      rewardTrigger: 'إنهاء ميزة',
      rewardUnlocked: false,
      savedAmount: 500,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await f.a.financeTransactions.put({
      id: 'ftx_1',
      cycleKey: '2026-12',
      kind: 'expense',
      amount: 450,
      title: 'تغيير زيت',
      categoryId: 'custom_cat_car1',
      date: '2026-12-18',
      isImpulse: false,
      sourceType: 'manual',
      operationId: 'op_fin_test_1',
      paymentMethod: 'instapay',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const up = await f.syncA();
    const down = await f.syncB();
    const writesAfterInitial = f.cloud.writes();
    const resync = await f.syncB();
    const profB = await f.b.financeProfile.get('default');
    const commB = await f.b.financeCommitments.get('fcm_1');
    const vaultB = await f.b.financeVaults.get('fvlt_1');
    const wishB = await f.b.financeWishlist.get('fwsh_1');
    const txB = await f.b.financeTransactions.get('ftx_1');
    check(
      'All 5 finance tables sync losslessly across devices with stable fingerprints and zero extra writes',
      up.success &&
        down.success &&
        resync.success &&
        f.cloud.writes() === writesAfterInitial &&
        profB?.customCategories?.[0]?.id === 'custom_cat_car1' &&
        profB?.cycleIncomes?.['2026-12'] === 16000 &&
        commB?.payoutAllocations?.[0]?.amount === 60000 &&
        vaultB?.linkedPlanId === 'plan_car' &&
        wishB?.savedAmount === 500 &&
        txB?.categoryId === 'custom_cat_car1' &&
        txB?.paymentMethod === 'instapay' &&
        txB?.operationId === 'op_fin_test_1'
    );

    // Concurrent edit conflict on finance_transactions
    await f.a.financeTransactions.update('ftx_1', { amount: 500 });
    await f.b.financeTransactions.update('ftx_1', { amount: 650 });
    await f.syncA();
    const finConflict = await f.syncB();
    check(
      'Concurrent finance transaction edits preserve both amounts for explicit review',
      !finConflict.success &&
        (await f.b.financeTransactions.get('ftx_1'))?.amount === 650 &&
        (await f.b.syncConflicts.get('finance_transactions:ftx_1'))?.remote?.amount === 500
    );
    await resolveSyncConflict(f.b, 'owner', 'finance_transactions:ftx_1', 'local');
    const resolvedPush = await f.syncB();
    check(
      'Resolving finance conflict with local choice updates cloud cleanly',
      resolvedPush.success && f.cloud.records.get('finance_transactions:ftx_1')?.row?.amount === 650
    );

    // Device A syncs B's resolved edit before testing delete tombstone propagation
    const aBeforeDel = await f.syncA();
    if (!aBeforeDel.success) {
      await resolveSyncConflict(f.a, 'owner', 'finance_transactions:ftx_1', 'remote');
      await f.syncA();
    }
    await f.a.financeTransactions.delete('ftx_1');
    await f.syncA();
    // Device B sees tombstone on remote delete
    const bAfterDel = await f.syncB();
    check(
      'Finance transaction deletion propagates as a tombstone to the second device',
      bAfterDel.success && !await f.b.financeTransactions.get('ftx_1') && f.cloud.records.get('finance_transactions:ftx_1')?.deleted === true
    );
    f.a.close(); f.b.close();
  }
  {
    const f = await fixture();
    const legacyTransport = {
      ...f.cloud.transport,
      snapshot: async () => {
        const result = await f.cloud.transport.snapshot();
        delete result.tables.finance_profiles;
        delete result.tables.finance_commitments;
        delete result.tables.finance_vaults;
        delete result.tables.finance_wishlist;
        delete result.tables.finance_transactions;
        return result;
      },
    };
    await f.a.tasks.put(task);
    const okWithoutFinance = await synchronizeVersioned(f.a, 'owner', legacyTransport);
    await f.a.financeTransactions.put({
      id: 'ftx_local_only',
      cycleKey: '2026-12',
      kind: 'expense',
      amount: 90,
      title: 'قهوة',
      categoryId: 'dining',
      date: '2026-12-20',
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });
    const pendingFin = await synchronizeVersioned(f.a, 'owner', legacyTransport);
    check(
      'Older cloud schemas without finance tables still sync other spaces and keep local finance records safe',
      okWithoutFinance.success &&
        !pendingFin.success &&
        Boolean(pendingFin.error?.includes('الماليات')) &&
        await f.a.financeTransactions.count() === 1
    );
    f.a.close(); f.b.close();
  }
  {
    // Field-level 3-way auto-merge: disjoint offline edits merge automatically with zero conflicts
    const f = await fixture();
    await f.a.tasks.put({ ...task, id: 'task_merge', description: 'Initial desc', status: 'TODO', priority: 'low', tags: ['v1'] });
    await f.syncA();
    await f.syncB();
    await f.a.tasks.update('task_merge', { description: 'Updated from laptop', tags: ['v1', 'laptop'] });
    await f.b.tasks.update('task_merge', { status: 'DONE', isCompleted: true, completedAt: '2026-12-30T10:00:00Z', priority: 'high' });
    const aPush = await f.syncA();
    const bMerge = await f.syncB();
    const aAfter = await f.syncA();
    const finalA = await f.a.tasks.get('task_merge');
    const finalB = await f.b.tasks.get('task_merge');
    check(
      'Field-level 3-way auto-merge combines disjoint offline edits without raising a conflict',
      aPush.success &&
        bMerge.success &&
        aAfter.success &&
        (await f.b.syncConflicts.count()) === 0 &&
        finalA?.description === 'Updated from laptop' &&
        finalA?.status === 'DONE' &&
        finalA?.isCompleted === true &&
        finalA?.priority === 'high' &&
        finalB?.description === 'Updated from laptop' &&
        finalB?.status === 'DONE' &&
        finalB?.isCompleted === true &&
        finalB?.priority === 'high'
    );
    f.a.close(); f.b.close();
  }
  {
    // Field-level 3-way auto-merge handles server CAS race cleanly
    const f = await fixture();
    await f.a.tasks.put({ ...task, id: 'task_race_merge', description: 'Base desc', priority: 'low' });
    await f.syncA();
    await f.syncB();
    await f.a.tasks.update('task_race_merge', { description: 'Laptop desc' });
    f.cloud.before(async () => {
      await f.b.tasks.update('task_race_merge', { priority: 'high' });
      await f.syncB();
    });
    const raced = await f.syncA();
    await f.syncB();
    const mergedA = await f.a.tasks.get('task_race_merge');
    const mergedB = await f.b.tasks.get('task_race_merge');
    check(
      'Field-level 3-way auto-merge resolves disjoint server CAS races silently',
      raced.success &&
        (await f.a.syncConflicts.count()) === 0 &&
        mergedA?.description === 'Laptop desc' &&
        mergedA?.priority === 'high' &&
        mergedB?.description === 'Laptop desc' &&
        mergedB?.priority === 'high'
    );
    f.a.close(); f.b.close();
  }
  {
    // Overlapping edit on the SAME field still creates a real conflict
    const f = await fixture();
    await f.a.tasks.put({ ...task, id: 'task_real_conflict', description: 'Shared base' });
    await f.syncA();
    await f.syncB();
    await f.a.tasks.update('task_real_conflict', { description: 'Laptop text' });
    await f.b.tasks.update('task_real_conflict', { description: 'Phone text' });
    await f.syncA();
    const res = await f.syncB();
    check(
      'Overlapping edits on the same field still raise a conflict instead of dropping data',
      !res.success &&
        (await f.b.syncConflicts.count()) === 1 &&
        (await f.b.tasks.get('task_real_conflict'))?.description === 'Phone text'
    );
    f.a.close(); f.b.close();
  }
  {
    // Silent technical-noise resolution: only board_order, completed_at (same status), updated_at differ
    const f = await fixture();
    await f.a.tasks.put({
      ...task,
      id: 'task_noise',
      status: 'DONE',
      isCompleted: true,
      completedAt: '2026-12-30T09:00:00Z',
      boardOrder: 1000,
      updatedAt: '2026-12-30T09:00:00Z',
    });
    await f.syncA();
    await f.syncB();
    await f.a.tasks.update('task_noise', {
      completedAt: '2026-12-30T09:05:00Z',
      boardOrder: 2000,
      updatedAt: '2026-12-30T09:05:00Z',
    });
    await f.b.tasks.update('task_noise', {
      completedAt: '2026-12-30T09:10:00Z',
      boardOrder: 3000,
      updatedAt: '2026-12-30T09:10:00Z',
    });
    await f.syncA();
    const noiseRes = await f.syncB();
    check(
      'Technical-noise-only differences (board_order, redundant completed_at, updated_at) resolve silently',
      noiseRes.success && (await f.b.syncConflicts.count()) === 0
    );
    f.a.close(); f.b.close();
  }
  {
    // Manual field-by-field merge preserves chosen fields and coupled completion invariant
    const f = await fixture();
    const mergeKey = entityKey('life_tasks', 'task_manual_merge');
    await f.a.tasks.put({
      ...task,
      id: 'task_manual_merge',
      title: 'Initial',
      description: 'Base',
      status: 'TODO',
      isCompleted: false,
    });
    await f.syncA();
    await f.syncB();
    await f.a.tasks.update('task_manual_merge', {
      title: 'Cloud Title',
      description: 'Cloud Desc',
      status: 'TODO',
      isCompleted: false,
    });
    await f.b.tasks.update('task_manual_merge', {
      title: 'Local Title',
      description: 'Local Desc',
      status: 'DONE',
      isCompleted: true,
      completedAt: '2026-12-30T11:00:00Z',
    });
    await f.syncA();
    const conflictRes = await f.syncB();
    await resolveSyncConflictMerged(f.b, 'owner', mergeKey, {
      title: 'local',
      description: 'remote',
      status: 'local',
    });
    const pushMerged = await f.syncB();
    await f.syncA();
    const finalMergedA = await f.a.tasks.get('task_manual_merge');
    const finalMergedB = await f.b.tasks.get('task_manual_merge');
    check(
      'Manual field-level merge keeps chosen fields and coupled status/isCompleted invariant',
      !conflictRes.success &&
        pushMerged.success &&
        finalMergedA?.title === 'Local Title' &&
        finalMergedA?.description === 'Cloud Desc' &&
        finalMergedA?.status === 'DONE' &&
        finalMergedA?.isCompleted === true &&
        finalMergedB?.title === 'Local Title' &&
        finalMergedB?.description === 'Cloud Desc'
    );
    f.a.close(); f.b.close();
  }
  {
    // Home Shopping item 3-way auto-merge (bought state vs notes & storeContext)
    const f = await fixture();
    await f.a.shoppingItems.put({
      id: 'shop_merge_1',
      title: 'لبن',
      category: 'dairy',
      storeContext: 'any',
      quantityNeeded: 2,
      unit: 'لتر',
      quantityText: '2 لتر',
      quantityPurchased: null,
      quantityStocked: 0,
      isBought: false,
      boughtAt: null,
      boughtByUserId: null,
      priority: 'medium',
      sourceType: 'manual',
      sourceInventoryItemId: null,
      householdItemId: null,
      sourceRecipeId: null,
      legacyTaskId: null,
      notes: '',
      archivedAt: null,
      createdAt: '2026-12-30T08:00:00Z',
      updatedAt: '2026-12-30T08:00:00Z',
    });
    await f.syncA();
    await f.syncB();
    await f.a.shoppingItems.update('shop_merge_1', {
      isBought: true,
      boughtAt: '2026-12-30T09:00:00Z',
      boughtByUserId: 'owner',
      quantityPurchased: 2,
      updatedAt: '2026-12-30T09:00:00Z',
    });
    await f.b.shoppingItems.update('shop_merge_1', {
      notes: 'خالي الدسم',
      storeContext: 'supermarket',
      updatedAt: '2026-12-30T09:05:00Z',
    });
    await f.syncA();
    const shopMergeRes = await f.syncB();
    await f.syncA();
    const finalShopA = await f.a.shoppingItems.get('shop_merge_1');
    const finalShopB = await f.b.shoppingItems.get('shop_merge_1');
    check(
      'Home shopping 3-way auto-merge keeps bought state and notes/storeContext without conflict',
      shopMergeRes.success &&
        (await f.b.syncConflicts.count()) === 0 &&
        finalShopA?.isBought === true &&
        finalShopA?.quantityPurchased === 2 &&
        finalShopA?.notes === 'خالي الدسم' &&
        finalShopA?.storeContext === 'supermarket' &&
        finalShopB?.isBought === true &&
        finalShopB?.notes === 'خالي الدسم' &&
        finalShopB?.storeContext === 'supermarket'
    );
    f.a.close(); f.b.close();
  }
  {
    // Home Shopping silent purchase convergence (same bought state & qty, different boughtAt)
    const f = await fixture();
    await f.a.shoppingItems.put({
      id: 'shop_noise_1',
      title: 'خبز',
      category: 'bakery',
      storeContext: 'supermarket',
      quantityNeeded: 1,
      unit: 'كيس',
      quantityText: '1 كيس',
      quantityPurchased: null,
      quantityStocked: 0,
      isBought: false,
      boughtAt: null,
      boughtByUserId: null,
      priority: 'low',
      sourceType: 'manual',
      sourceInventoryItemId: null,
      householdItemId: null,
      sourceRecipeId: null,
      legacyTaskId: null,
      notes: '',
      archivedAt: null,
      createdAt: '2026-12-30T08:00:00Z',
      updatedAt: '2026-12-30T08:00:00Z',
    });
    await f.syncA();
    await f.syncB();
    await f.a.shoppingItems.update('shop_noise_1', {
      isBought: true,
      boughtAt: '2026-12-30T10:00:00Z',
      boughtByUserId: 'owner',
      quantityPurchased: 1,
      updatedAt: '2026-12-30T10:00:00Z',
    });
    await f.b.shoppingItems.update('shop_noise_1', {
      isBought: true,
      boughtAt: '2026-12-30T10:02:00Z',
      boughtByUserId: 'partner',
      quantityPurchased: 1,
      updatedAt: '2026-12-30T10:02:00Z',
    });
    await f.syncA();
    const convRes = await f.syncB();
    check(
      'Home shopping simultaneous identical purchase converges silently with zero conflicts',
      convRes.success && (await f.b.syncConflicts.count()) === 0
    );
    f.a.close(); f.b.close();
  }
  {
    // Home Inventory 3-way auto-merge (notes & expiresOn vs count/quantity/state/history)
    const f = await fixture();
    const [inv] = await saveInventoryBatch(
      [{ mode: 'count', draft: { ...emptyInventory(), name: 'رز', quantity: 5, unit: 'كيلو' } }],
      f.a,
      'owner'
    );
    await f.syncA();
    await f.syncB();
    await f.a.inventoryItems.update(inv.id, {
      notes: 'في الرف العلوي',
      expiresOn: '2027-06-01',
    });
    const invB = (await f.b.inventoryItems.get(inv.id))!;
    await saveInventoryBatch(
      [{ original: invB, mode: 'count', draft: { ...invB, quantity: 3, state: 'available' } }],
      f.b,
      'owner'
    );
    await f.syncA();
    const invMergeRes = await f.syncB();
    await f.syncA();
    const finalInvA = (await f.a.inventoryItems.get(inv.id))!;
    const finalInvB = (await f.b.inventoryItems.get(inv.id))!;
    let validA = true;
    let validB = true;
    try { validateInventoryRecord(finalInvA); } catch { validA = false; }
    try { validateInventoryRecord(finalInvB); } catch { validB = false; }
    check(
      'Home inventory 3-way auto-merge preserves both stock count and notes/expiresOn validly',
      invMergeRes.success &&
        (await f.b.syncConflicts.count()) === 0 &&
        validA &&
        validB &&
        finalInvA.quantity === 3 &&
        finalInvA.notes === 'في الرف العلوي' &&
        finalInvA.expiresOn === '2027-06-01' &&
        finalInvB.quantity === 3 &&
        finalInvB.notes === 'في الرف العلوي'
    );
    f.a.close(); f.b.close();
  }
  {
    // Home Inventory manual merge keeps coupled quantity+state+history invariant
    const f = await fixture();
    const [inv] = await saveInventoryBatch(
      [{ mode: 'count', draft: { ...emptyInventory(), name: 'سكر', quantity: 4, unit: 'كيلو' } }],
      f.a,
      'owner'
    );
    await f.syncA();
    await f.syncB();
    const invA = (await f.a.inventoryItems.get(inv.id))!;
    const invB = (await f.b.inventoryItems.get(inv.id))!;
    await saveInventoryBatch(
      [{ original: invA, mode: 'count', draft: { ...invA, quantity: 2, notes: 'ملاحظة السحابة' } }],
      f.a,
      'owner'
    );
    await saveInventoryBatch(
      [{ original: invB, mode: 'count', draft: { ...invB, quantity: 0, state: 'out', notes: 'ملاحظة الجهاز' } }],
      f.b,
      'owner'
    );
    await f.syncA();
    const invConf = await f.syncB();
    await resolveSyncConflictMerged(f.b, 'owner', entityKey('inventory_items', inv.id), {
      quantity: 'local',
      notes: 'remote',
    });
    const invPush = await f.syncB();
    await f.syncA();
    const mergedInvA = (await f.a.inventoryItems.get(inv.id))!;
    const mergedInvB = (await f.b.inventoryItems.get(inv.id))!;
    let validMergedA = true;
    let validMergedB = true;
    try { validateInventoryRecord(mergedInvA); } catch { validMergedA = false; }
    try { validateInventoryRecord(mergedInvB); } catch { validMergedB = false; }
    check(
      'Home inventory manual merge keeps quantity+state+history coupled and valid',
      !invConf.success &&
        invPush.success &&
        validMergedA &&
        validMergedB &&
        mergedInvA.quantity === 0 &&
        mergedInvA.state === 'out' &&
        mergedInvA.notes === 'ملاحظة السحابة' &&
        mergedInvB.quantity === 0 &&
        mergedInvB.notes === 'ملاحظة السحابة'
    );
    f.a.close(); f.b.close();
  }
  {
    // Plans OS v2: two-device sync of GoalPlan v2 fields, GoalTarget, GoalCheckin + optional backward compatibility
    const f = await fixture();
    const nowIso = '2026-12-30T10:00:00.000Z';
    await f.a.plans.put({
      id: 'plan_v2_sync',
      title: 'إتقان النظام الموزع',
      category: 'career',
      whyStatement: 'بناء خبرة معمارية عميقة',
      horizon: 'quarter',
      cycleLabel: 'Q1-2027',
      weeklyTargetMinutes: 240,
      isFavorite: true,
      isArchived: false,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await f.a.goalTargets.put({
      id: 'gt_sync_1',
      planId: 'plan_v2_sync',
      title: 'بناء 3 خدمات مصغرة',
      kind: 'number',
      startValue: 0,
      currentValue: 1,
      targetValue: 3,
      unit: 'خدمة',
      sortOrder: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await f.a.goalCheckins.put({
      id: 'gc_sync_1',
      planId: 'plan_v2_sync',
      logDate: '2026-12-30',
      kind: 'checkin',
      healthStatus: 'on_track',
      progressPercent: 33,
      note: 'بداية قوية للخدمة الأولى',
      durationMinutes: 60,
      createdAt: nowIso,
    });

    const up = await f.syncA();
    const down = await f.syncB();
    const pulledPlan = await f.b.plans.get('plan_v2_sync');
    const pulledTarget = await f.b.goalTargets.get('gt_sync_1');
    const pulledCheckin = await f.b.goalCheckins.get('gc_sync_1');
    check(
      'Plans OS v2 fields, goal_targets, and goal_checkins sync losslessly across two devices',
      up.success &&
        down.success &&
        pulledPlan?.whyStatement === 'بناء خبرة معمارية عميقة' &&
        pulledPlan?.horizon === 'quarter' &&
        pulledPlan?.cycleLabel === 'Q1-2027' &&
        pulledPlan?.weeklyTargetMinutes === 240 &&
        pulledPlan?.isFavorite === true &&
        pulledTarget?.currentValue === 1 &&
        pulledTarget?.targetValue === 3 &&
        pulledTarget?.unit === 'خدمة' &&
        pulledCheckin?.healthStatus === 'on_track' &&
        pulledCheckin?.durationMinutes === 60
    );

    // Optional tables missing on older cloud schemas must not block other spaces
    const legacyTransport = {
      ...f.cloud.transport,
      snapshot: async () => {
        const res = await f.cloud.transport.snapshot();
        delete res.tables.goal_targets;
        delete res.tables.goal_checkins;
        return res;
      },
    };
    const fLegacy = await fixture();
    await fLegacy.a.tasks.put({ ...task, id: 'task_with_legacy_cloud' });
    const okWithoutPlansV2 = await synchronizeVersioned(fLegacy.a, 'owner', legacyTransport);
    await fLegacy.a.goalTargets.put({
      id: 'gt_local_only',
      planId: 'plan_v2_sync',
      title: 'مقياس محلي',
      kind: 'number',
      startValue: 0,
      currentValue: 1,
      targetValue: 5,
      sortOrder: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const pendingPlansV2 = await synchronizeVersioned(fLegacy.a, 'owner', legacyTransport);
    check(
      'Older cloud schemas without goal_targets/goal_checkins still sync other spaces and report local goal data safely',
      okWithoutPlansV2.success &&
        !pendingPlansV2.success &&
        Boolean(pendingPlansV2.error?.includes('الخطط v2')) &&
        (await fLegacy.a.goalTargets.count()) === 1
    );

    f.a.close(); f.b.close(); fLegacy.a.close(); fLegacy.b.close();
  }
  {
    const nowIso = '2026-12-31T14:00:00.000Z';
    const f = await fixture();
    const noteId = 'qnote_v2_sync_1';
    const qNoteKey = entityKey('quick_notes', noteId);
    await f.a.quickNotes.put({
      id: noteId,
      title: 'مسودة الفكرة',
      content: 'تفاصيل الملاحظة الأولى',
      checklist: [{ id: 'c1', text: 'خطوة 1', isDone: false }],
      imageIds: ['img_1'],
      images: [
        {
          id: 'img_1',
          name: 'sketch.webp',
          storagePath: 'owner/qnote_v2_sync_1/img_1.webp',
          mimeType: 'image/webp',
          sizeBytes: 31000,
          createdAt: nowIso,
        },
      ],
      color: 'sky',
      isPinned: true,
      isArchived: false,
      spaceId: 'work',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const up = await f.syncA();
    const down = await f.syncB();
    const pulled = await f.b.quickNotes.get(noteId);
    check(
      'QuickNotes sync losslessly across two devices with derived imageIds',
      up.success &&
        down.success &&
        pulled?.title === 'مسودة الفكرة' &&
        pulled?.color === 'sky' &&
        pulled?.isPinned === true &&
        pulled?.imageIds.join(',') === 'img_1' &&
        pulled?.images?.[0]?.storagePath === 'owner/qnote_v2_sync_1/img_1.webp'
    );

    // Disjoint concurrent edits auto-merge cleanly via 3-way merge
    await f.a.quickNotes.update(noteId, { title: 'عنوان جديد من A', updatedAt: '2026-12-31T14:05:00.000Z' });
    await f.b.quickNotes.update(noteId, { color: 'emerald', updatedAt: '2026-12-31T14:06:00.000Z' });
    await f.syncA();
    const mergedSync = await f.syncB();
    await f.syncA();
    const mergedA = await f.a.quickNotes.get(noteId);
    const mergedB = await f.b.quickNotes.get(noteId);
    check(
      'QuickNotes disjoint concurrent edits auto-merge cleanly without raising a conflict',
      mergedSync.success &&
        (await f.b.syncConflicts.count()) === 0 &&
        mergedA?.title === 'عنوان جديد من A' &&
        mergedA?.color === 'emerald' &&
        mergedB?.title === 'عنوان جديد من A' &&
        mergedB?.color === 'emerald'
    );

    // Overlapping same-field edits still raise conflict for explicit review
    await f.a.quickNotes.update(noteId, { content: 'محتوى الجهاز A', updatedAt: '2026-12-31T14:10:00.000Z' });
    await f.b.quickNotes.update(noteId, { content: 'محتوى الجهاز B', updatedAt: '2026-12-31T14:11:00.000Z' });
    await f.syncA();
    const conflictSync = await f.syncB();
    check(
      'QuickNotes overlapping same-field edits preserve both versions for conflict review',
      !conflictSync.success &&
        (await f.b.quickNotes.get(noteId))?.content === 'محتوى الجهاز B' &&
        (await f.b.syncConflicts.get(qNoteKey))?.remote?.content === 'محتوى الجهاز A'
    );
    await resolveSyncConflict(f.b, 'owner', qNoteKey, 'remote');
    check(
      'QuickNotes conflict resolution applies remote copy cleanly',
      (await f.b.quickNotes.get(noteId))?.content === 'محتوى الجهاز A'
    );

    // Delete propagates as tombstone and removes from second device
    await f.a.quickNotes.delete(noteId);
    const delA = await f.syncA();
    const delB = await f.syncB();
    check(
      'QuickNotes deletion propagates as tombstone and never resurrects',
      delA.success &&
        delB.success &&
        !(await f.b.quickNotes.get(noteId)) &&
        f.cloud.records.get(qNoteKey)?.deleted === true
    );

    // Legacy cloud schema without quick_notes table does not break other spaces
    const legacyTransport = {
      ...f.cloud.transport,
      snapshot: async () => {
        const res = await f.cloud.transport.snapshot();
        delete res.tables.quick_notes;
        return res;
      },
    };
    const fLegacy = await fixture();
    await fLegacy.a.tasks.put({ ...task, id: 'task_without_qnotes_cloud' });
    const okWithoutQNotes = await synchronizeVersioned(fLegacy.a, 'owner', legacyTransport);
    await fLegacy.a.quickNotes.put({
      id: 'qnote_local_only',
      title: 'محلية فقط',
      content: '',
      checklist: [],
      imageIds: [],
      color: 'default',
      isPinned: false,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const pendingQNotes = await synchronizeVersioned(fLegacy.a, 'owner', legacyTransport);
    check(
      'Older cloud schemas without quick_notes still sync other spaces and keep local notes safe',
      okWithoutQNotes.success &&
        !pendingQNotes.success &&
        Boolean(pendingQNotes.error?.includes('quick_notes')) &&
        (await fLegacy.a.quickNotes.count()) === 1
    );

    f.a.close(); f.b.close(); fLegacy.a.close(); fLegacy.b.close();
  }

  // Test: captureUnversionedRows bulk-inserts missing baselines while preserving existing revisions
  {
    const f = await fixture();
    const nowIso = '2026-12-31T15:00:00.000Z';
    const t1: LifeTask = { ...task, id: 'bulk_task_1', title: 'Task 1', updatedAt: nowIso };
    const t2: LifeTask = { ...task, id: 'bulk_task_2', title: 'Task 2', updatedAt: nowIso };
    await f.a.tasks.bulkPut([t1, t2]);
    await f.a.quickNotes.put({
      id: 'bulk_qnote_1',
      title: 'Note 1',
      content: 'Body',
      checklist: [],
      imageIds: [],
      color: 'default',
      isPinned: false,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    // Pre-sync t1 so it has revision >= 1
    await f.syncA();
    const t1BaselineBefore = await f.a.syncBaselines.get(entityKey('life_tasks', t1.id));
    // Add a third task directly without syncing
    const t3: LifeTask = { ...task, id: 'bulk_task_3', title: 'Task 3', updatedAt: nowIso };
    await f.a.tasks.put(t3);
    await f.a.syncBaselines.delete(entityKey('life_tasks', t2.id));
    await captureUnversionedRows(f.a, 'owner');
    const t1BaselineAfter = await f.a.syncBaselines.get(entityKey('life_tasks', t1.id));
    const t2BaselineAfter = await f.a.syncBaselines.get(entityKey('life_tasks', t2.id));
    const t3BaselineAfter = await f.a.syncBaselines.get(entityKey('life_tasks', t3.id));
    const noteBaselineAfter = await f.a.syncBaselines.get(entityKey('quick_notes', 'bulk_qnote_1'));
    check(
      'captureUnversionedRows bulk-inserts missing baselines across tables without overwriting existing revisions',
      Boolean(
        t1BaselineBefore &&
          t1BaselineAfter &&
          t1BaselineBefore.revision > 0 &&
          t1BaselineAfter.revision === t1BaselineBefore.revision &&
          t2BaselineAfter?.revision === 0 &&
          t3BaselineAfter?.revision === 0 &&
          noteBaselineAfter &&
          noteBaselineAfter.revision > 0
      )
    );
    f.a.close(); f.b.close();
  }

  // Test: scoped pushVersionedChanges pushes requested tables + pendingSync tables + direct-Dexie tables, skipping untouched ones
  {
    const f = await fixture();
    const nowIso = '2026-12-31T16:00:00.000Z';
    const taskDirty: LifeTask = { ...task, id: 'scoped_task_dirty', title: 'Scoped Dirty Task', updatedAt: nowIso };
    const noteUntouched = {
      id: 'scoped_note_untouched',
      title: 'Untouched Note',
      content: 'Should not be pushed',
      checklist: [],
      imageIds: [],
      color: 'default' as const,
      isPinned: false,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const txDirect = {
      id: 'scoped_tx_direct',
      kind: 'expense' as const,
      amount: 120,
      title: 'Direct Dexie Expense',
      categoryId: 'groceries',
      notes: 'Direct Dexie write',
      date: '2026-12-31',
      cycleKey: '2026-12',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const notePending = {
      id: 'scoped_note_pending',
      title: 'Pending Note',
      content: 'Via pendingSync',
      checklist: [],
      imageIds: [],
      color: 'default' as const,
      isPinned: false,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await f.a.tasks.put(taskDirty);
    await f.a.quickNotes.bulkPut([noteUntouched, notePending]);
    // Queue only notePending in pendingSync (noteUntouched has no pendingSync row)
    await f.a.pendingSync.put({
      userId: 'owner',
      table: 'quick_notes',
      entityId: notePending.id,
      action: 'upsert',
      data: { id: notePending.id, user_id: 'owner' },
      timestamp: nowIso,
      retryCount: 0,
      status: 'pending',
    });
    // Actually wait: we want noteUntouched NOT pushed when scoping to ['tasks'] without quick_notes.
    // Let's first test scoping to ['tasks'] while financeTransactions has an untouched dirty row.
    await f.a.financeTransactions.put(txDirect);
    await f.a.pendingSync.clear();

    const pushedTaskOnly = await pushVersionedChanges(f.a, 'owner', f.cloud.transport, {
      onlyTables: ['tasks'],
    });
    check(
      'Scoped pushVersionedChanges pushes requested table and skips untouched tables',
      pushedTaskOnly.success &&
        pushedTaskOnly.pushedCount === 1 &&
        f.cloud.records.has(entityKey('life_tasks', taskDirty.id)) &&
        !f.cloud.records.has(entityKey('quick_notes', noteUntouched.id)) &&
        !f.cloud.records.has(entityKey('finance_transactions', txDirect.id))
    );

    // Now push a direct-Dexie table (financeTransactions) with zero pendingSync rows
    const pushedDirect = await pushVersionedChanges(f.a, 'owner', f.cloud.transport, {
      onlyTables: ['financeTransactions'],
    });
    check(
      'Scoped pushVersionedChanges pushes direct-Dexie table writes without requiring pendingSync rows',
      pushedDirect.success &&
        pushedDirect.pushedCount === 1 &&
        f.cloud.records.has(entityKey('finance_transactions', txDirect.id)) &&
        !f.cloud.records.has(entityKey('quick_notes', noteUntouched.id))
    );

    // Empty onlyTables with a pendingSync row in quick_notes still pushes the pending table
    await f.a.pendingSync.put({
      userId: 'owner',
      table: 'quick_notes',
      entityId: notePending.id,
      action: 'upsert',
      data: { id: notePending.id, user_id: 'owner' },
      timestamp: nowIso,
      retryCount: 0,
      status: 'pending',
    });
    const pushedWithPendingUnion = await pushVersionedChanges(f.a, 'owner', f.cloud.transport, {
      onlyTables: [],
    });
    check(
      'Scoped pushVersionedChanges always unions pendingSync tables so queued mutations are never skipped',
      pushedWithPendingUnion.success &&
        pushedWithPendingUnion.pushedCount >= 1 &&
        f.cloud.records.has(entityKey('quick_notes', notePending.id))
    );

    f.a.close(); f.b.close();
  }
  return results;
}
