import { RoutineDatabase } from './database';
import { SYNC_ENTITIES, entityKey, type SyncRow } from './syncEntities';
import { captureUnversionedRows, resolveSyncConflict, synchronizeVersioned, VERSIONED_SYNC_ORDER, type VersionedTransport, type MutationRequest, type MutationReply } from './versionedSync';
import { createDefaultCalendarViewConfig } from '../shared/calendar/calendarMath';
import { createDefaultGanttViewConfig } from '../shared/gantt/ganttMath';
import type { LifeTask } from '../types';
import { emptyRecipe } from '../features/home/recipes/recipeModel';
import { saveRecipe, deleteRecipe } from '../features/home/recipes/recipeRepository';
import { emptyInventory } from '../features/home/inventory/inventoryModel';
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
      if (request.action === 'delete' && ['projects', 'plans'].includes(request.table)) {
        for (const [childKey, child] of records) if (child.row && (request.table === 'projects' ? child.row.project_id === request.id : child.row.plan_id === request.id)) records.set(childKey, { row: null, deleted: true, revision: child.revision + 1, last_operation_id: request.operationId });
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
    check(
      'VERSIONED_SYNC_ORDER covers every SYNC_ENTITIES table with workstreams before projects and life_tasks',
      allCovered && wsIdx >= 0 && wsIdx < projIdx && wsIdx < taskIdx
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
  return results;
}
