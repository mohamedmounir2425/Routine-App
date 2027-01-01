import { type RoutineDatabase, type SyncBaseline, type SyncConflict } from './database';
import { SYNC_ENTITIES, entityKey, syncFingerprint, type SyncEntity, type SyncRow } from './syncEntities';
import {
  buildMergedConflictPayload,
  compareUpdatedAtSide,
  isTechnicalNoiseOnlyConflict,
  tryThreeWayAutoMerge,
  type SyncSide,
} from './syncMerge';
import { DEFAULT_USER_SETTINGS, INITIAL_WEEKLY_SCHEDULE } from './seedData';

export interface RemoteVersion { entity_table: string; entity_id: string; revision: number; deleted: boolean; last_operation_id?: string | null }
export interface CloudSnapshot { tables: Record<string, SyncRow[]>; versions: RemoteVersion[] }
export interface MutationReply { status: 'applied' | 'conflict'; revision: number; deleted: boolean; row: SyncRow | null }
export interface ReadReply { status: 'read'; revision: number; deleted: boolean; row: SyncRow | null }
export interface MutationRequest { table: string; id: string; action: 'upsert' | 'delete'; data: SyncRow | null; expectedRevision: number; operationId: string }
export interface VersionedTransport {
  snapshot(): Promise<CloudSnapshot>;
  mutate(request: MutationRequest): Promise<MutationReply>;
  read?(table: string, id: string): Promise<ReadReply>;
}

const operationId = () => globalThis.crypto.randomUUID();
const stores = (database: RoutineDatabase) => [...SYNC_ENTITIES.map(entity => database.table(entity.local)), database.syncBaselines, database.syncConflicts, database.pendingSync];
const payloadFingerprint = (row: SyncRow | null) => row ? syncFingerprint(row) : null;
export async function captureUnversionedRows(database: RoutineDatabase, uid: string) {
  await database.transaction('rw', stores(database), async () => {
    const existingKeys = new Set(
      (await database.syncBaselines.toCollection().primaryKeys()).map(String)
    );
    const entityRowPairs = await Promise.all(
      SYNC_ENTITIES.map(async (entity) => [
        entity,
        (await database.table(entity.local).toArray()) as SyncRow[],
      ] as const)
    );
    const toInsert: SyncBaseline[] = [];
    for (const [entity, rows] of entityRowPairs) {
      for (const row of rows) {
        if (entity.include && !entity.include(row)) continue;
        const payload = entity.toCloud(uid, row);
        const key = entityKey(entity.cloud, String(payload.id));
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        toInsert.push({
          key,
          table: entity.cloud,
          entityId: String(payload.id),
          localKey: entity.localKey(row),
          revision: 0,
          deleted: false,
          fingerprint: syncFingerprint(payload),
          basePayload: payload,
        });
      }
    }
    if (toInsert.length > 0) {
      await database.syncBaselines.bulkPut(toInsert);
    }
  });
}
export async function countUnresolvedChanges(database: RoutineDatabase, uid: string) {
  return database.transaction('r', stores(database), async () => {
    const dirty = new Set((await database.pendingSync.where('userId').equals(uid).toArray()).map(item => entityKey(item.table, item.entityId)));
    for (const item of await database.syncConflicts.toArray()) dirty.add(item.key);
    const baselines = new Map((await database.syncBaselines.toArray()).map(item => [item.key, item]));
    const present = new Set<string>();
    for (const entity of SYNC_ENTITIES) for (const row of await database.table(entity.local).toArray() as SyncRow[]) {
      if (entity.include && !entity.include(row)) continue;
      const payload = entity.toCloud(uid, row), key = entityKey(entity.cloud, String(payload.id));
      present.add(key);
      const baseline = baselines.get(key);
      if (!baseline || baseline.revision === 0 || syncFingerprint(payload) !== baseline.fingerprint) dirty.add(key);
    }
    for (const baseline of baselines.values()) if (!baseline.deleted && baseline.fingerprint !== null && !present.has(baseline.key)) dirty.add(baseline.key);
    return dirty.size;
  });
}
function keyFor(entity: SyncEntity, id: string, local: SyncRow | undefined, remote: SyncRow | undefined, baseline?: SyncBaseline): string | number | undefined {
  if (local) return entity.localKey(local);
  if (remote) return entity.localKey(entity.fromCloud(remote));
  if (baseline?.localKey !== undefined) return baseline.localKey;
  if (entity.cloud === 'profiles') return 'current_settings';
  if (entity.cloud === 'finance_profiles') return 'default';
  if (entity.cloud === 'weekly_schedule') return /_day_([0-6])$/.test(id) ? Number(id.slice(-1)) : undefined;
  if (entity.cloud === 'day_plans') return id.match(/_date_(\d{4}-\d{2}-\d{2})$/)?.[1];
  return id;
}
function pristineSeed(entity: SyncEntity, value: SyncRow, uid: string) {
  if (entity.cloud === 'profiles') return syncFingerprint(entity.toCloud(uid, value)) === syncFingerprint(entity.toCloud(uid, DEFAULT_USER_SETTINGS as unknown as SyncRow));
  if (entity.cloud === 'finance_profiles') {
    if (value.isDemoMode === true) return true;
    const limitsEmpty = !value.categoryLimits || Object.keys(value.categoryLimits as object).length === 0;
    const customEmpty = !Array.isArray(value.customCategories) || value.customCategories.length === 0;
    const incomesEmpty = !value.cycleIncomes || Object.keys(value.cycleIncomes as object).length === 0;
    return Number(value.monthlyIncome ?? 0) === 0 && Number(value.paydayDay ?? 1) === 1 && limitsEmpty && customEmpty && incomesEmpty;
  }
  if (entity.cloud === 'weekly_schedule') {
    const initial = INITIAL_WEEKLY_SCHEDULE.find(item => item.dayOfWeek === value.dayOfWeek);
    return !!initial && syncFingerprint(entity.toCloud(uid, value)) === syncFingerprint(entity.toCloud(uid, initial as unknown as SyncRow));
  }
  return false;
}

export const VERSIONED_SYNC_ORDER = [
  'profiles','custom_routines','weekly_schedule','workout_logs','azkar_logs',
  'workstreams','work_folders','projects','plans','plan_milestones','goal_targets','goal_checkins','life_tasks','workout_schedules','day_plans',
  'recipes','household_items','inventory_items','shopping_items','stock_receipts','share_grants',
  'health_records',
  'worship_settings','prayer_daily_logs','worship_seasons','wird_targets','wird_logs',
  'quran_hifz_tracker','quran_logs','learning_items','learning_logs',
  'calendar_view_configs','gantt_view_configs',
  'finance_profiles','finance_commitments','finance_vaults','finance_wishlist','finance_transactions',
  'quick_notes',
] as const;

/** Full three-way reconciliation. Never pull over a changed local record. */
export async function synchronizeVersioned(database: RoutineDatabase, uid: string, transport: VersionedTransport) {
  let changedDuringSync = false;
  let localMutations = 0;
  const failures: string[] = [];
  const local = await database.transaction('r', stores(database), async () => ({
    rows: Object.fromEntries(await Promise.all(SYNC_ENTITIES.map(async entity => [entity.cloud, await database.table(entity.local).toArray()] as const))),
    baselines: new Map((await database.syncBaselines.toArray()).map(item => [item.key, item])),
    pending: new Map((await database.pendingSync.where('userId').equals(uid).toArray()).map(item => [entityKey(item.table, item.entityId), item])),
  }));
  const snapshot = await transport.snapshot();
  if (!snapshot || !Array.isArray(snapshot.versions)) throw new Error('الخادم يحتاج تحديث بروتوكول المزامنة.');
  const versions = new Map(snapshot.versions.map(item => [entityKey(item.entity_table, item.entity_id), { ...item, revision: Number(item.revision) }]));
  for (const entity of SYNC_ENTITIES) if (!entity.optional && !Array.isArray(snapshot.tables[entity.cloud])) throw new Error('استجابة ناقصة من ' + entity.cloud);
  // Parents before milestones/tasks. Deletion cascades are acknowledged safely by the server.
  const order = VERSIONED_SYNC_ORDER;
  const isBrowserRuntime = typeof window !== 'undefined';
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let lastYieldAt = nowMs();
  for (const name of order) {
    if (isBrowserRuntime && nowMs() - lastYieldAt >= 12) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      lastYieldAt = nowMs();
    }
    const entity = SYNC_ENTITIES.find(item => item.cloud === name)!;
    if (entity.optional && !Array.isArray(snapshot.tables[name])) {
      if ((local.rows[name] as SyncRow[]).length || [...local.baselines.values()].some(item => item.table === name) || [...local.pending.values()].some(item => item.table === name)) failures.push(name === 'health_records' ? 'خطط الصحة والتغذية محفوظة على الجهاز؛ يلزم تطبيق ترحيل health_records لإكمال مزامنتها.' : name === 'goal_targets' || name === 'goal_checkins' ? 'مقاييس وتحديثات الأهداف محفوظة على الجهاز؛ يلزم تطبيق ترحيل جداول الخطط v2 في Supabase لإكمال مزامنتها.' : name === 'quick_notes' ? 'ملاحظات المفكرة السريعة محفوظة على الجهاز؛ يلزم تطبيق ترحيل quick_notes في Supabase لإكمال مزامنتها.' : name.startsWith('finance_') ? 'بيانات الماليات محفوظة على الجهاز؛ يلزم تطبيق ترحيل جداول الماليات في Supabase لإكمال مزامنتها.' : 'بعض بيانات المنزل محفوظة محليًا؛ يلزم تحديث مخطط Supabase لإكمال مزامنتها.');
      continue;
    }
    const localRows = new Map<string, SyncRow>((local.rows[name] as SyncRow[]).filter(row => !entity.include || entity.include(row)).map(row => [String(entity.toCloud(uid, row).id), row]));
    const excludedRemoteIds = new Set<string>();
    const remoteRows = new Map<string, SyncRow>();
    for (const row of snapshot.tables[name]) {
      const id = String(row.id);
      if (entity.include && !entity.include(entity.fromCloud(row))) {
        excludedRemoteIds.add(id);
        continue;
      }
      remoteRows.set(id, row);
    }
    const ids = new Set([
      ...localRows.keys(),
      ...remoteRows.keys(),
      ...[...local.baselines.values()].filter(item => item.table === name && !excludedRemoteIds.has(item.entityId)).map(item => item.entityId),
      ...snapshot.versions.filter(item => item.entity_table === name && !excludedRemoteIds.has(item.entity_id)).map(item => item.entity_id),
      ...[...local.pending.values()].filter(item => item.table === name && !excludedRemoteIds.has(item.entityId)).map(item => item.entityId),
    ]);
    for (const id of ids) {
      const key = entityKey(name, id);
      const localRow = localRows.get(id);
      const localPayload = localRow ? entity.toCloud(uid, localRow) : null;
      const localFp = payloadFingerprint(localPayload);
      const remoteRow = remoteRows.get(id);
      const version = versions.get(key);
      let baseline = local.baselines.get(key);
      if (remoteRow && (!version || version.deleted) || !version && baseline && baseline.revision > 0) throw new Error('بيانات النسخ غير متسقة؛ لم نستبدل نسخ الجهاز.');
      const remoteRevision = version?.revision ?? 0;
      const remoteDeleted = version?.deleted ?? !remoteRow;
      const remotePayload = remoteRow ? entity.toCloud(uid, entity.fromCloud(remoteRow, localRow)) : null;
      const remoteFp = payloadFingerprint(remotePayload);
      const pending = local.pending.get(key);
      // Recover a lost acknowledgement before considering later local edits a conflict.
      if (pending?.operationId && version?.last_operation_id === pending.operationId) baseline = { key, table: name, entityId: id, revision: remoteRevision, deleted: remoteDeleted, fingerprint: remoteFp, basePayload: remotePayload };
      const localKey = keyFor(entity, id, localRow, remoteRow, baseline);
      const latestFingerprint = async () => {
        const current = localKey === undefined ? undefined : await database.table(entity.local).get(localKey) as SyncRow | undefined;
        return current && (!entity.include || entity.include(current)) ? syncFingerprint(entity.toCloud(uid, current)) : null;
      };
      const saveAlignment = async (reply: MutationReply, overwrite: boolean, sentFp = localFp) => {
        await database.transaction('rw', stores(database), async () => {
          const currentFp = await latestFingerprint();
          if (overwrite && currentFp !== localFp) { changedDuringSync = true; return; }
          if (overwrite && localKey !== undefined) {
            if (reply.deleted || !reply.row) {
              await database.table(entity.local).delete(localKey);
              localMutations += 1;
            } else {
              await database.table(entity.local).put(entity.fromCloud(reply.row, localRow));
              localMutations += 1;
            }
          }
          const alignedPayload = overwrite && reply.row
            ? entity.toCloud(uid, entity.fromCloud(reply.row, localRow))
            : (sentFp !== null ? localPayload : null);
          const alignedFp = overwrite && reply.row ? syncFingerprint(alignedPayload!) : sentFp;
          await database.syncBaselines.put({ key, table: name, entityId: id, localKey,
            revision: reply.revision, deleted: reply.deleted, fingerprint: reply.deleted ? null : alignedFp,
            basePayload: reply.deleted ? null : alignedPayload });
          const queued = await database.pendingSync.where('[userId+table+entityId]').equals([uid, name, id]).toArray();
          for (const item of queued) {
            if (currentFp === sentFp || pending?.operationId && item.operationId === pending.operationId) await database.pendingSync.delete(item.id!);
          }
          if (currentFp === localFp) await database.syncConflicts.delete(key);
          else changedDuringSync = true;
        });
      };
      const tryAutoReconcile = async (targetRevision: number, targetRow: SyncRow | null, targetDeleted: boolean): Promise<boolean> => {
        if (!localPayload || !targetRow || targetDeleted) return false;
        const normalizedRemote = entity.toCloud(uid, entity.fromCloud(targetRow, localRow));
        const normalizedRemoteFp = payloadFingerprint(normalizedRemote);

        // Case A: Only technical metadata differs (board_order, updated_at, redundant completed_at, mirror UUID)
        if (isTechnicalNoiseOnlyConflict(localPayload, normalizedRemote)) {
          const newer = compareUpdatedAtSide(localPayload, normalizedRemote);
          if (newer !== 'local') {
            await saveAlignment({ status: 'applied', revision: targetRevision, deleted: false, row: targetRow }, true);
            return true;
          }
          if (await latestFingerprint() !== localFp) { changedDuringSync = true; return true; }
          try {
            const noiseReply = await transport.mutate({
              table: name,
              id,
              action: 'upsert',
              data: localPayload,
              expectedRevision: targetRevision,
              operationId: operationId(),
            });
            if (noiseReply.status === 'conflict') return false;
            const ackPayload = noiseReply.deleted
              ? null
              : (noiseReply.row ? entity.toCloud(uid, entity.fromCloud(noiseReply.row, localRow)) : localPayload);
            await database.transaction('rw', stores(database), async () => {
              const currentFp = await latestFingerprint();
              await database.syncBaselines.put({
                key, table: name, entityId: id, localKey,
                revision: Number(noiseReply.revision), deleted: noiseReply.deleted,
                fingerprint: noiseReply.deleted ? null : localFp,
                basePayload: ackPayload,
              });
              const queued = await database.pendingSync.where('[userId+table+entityId]').equals([uid, name, id]).toArray();
              for (const item of queued) await database.pendingSync.delete(item.id!);
              if (currentFp === localFp) {
                if (noiseReply.row && localKey !== undefined) await database.table(entity.local).put(entity.fromCloud(noiseReply.row, localRow));
                await database.syncConflicts.delete(key);
              } else changedDuringSync = true;
            });
            return true;
          } catch (error) {
            failures.push(error instanceof Error ? error.message : 'تعذر رفع تعديل');
            return true;
          }
        }

        // Case B: Field-level 3-way auto-merge when a previous base payload is stored
        if (!baseline || baseline.revision <= 0 || !baseline.basePayload) return false;
        const mergeResult = tryThreeWayAutoMerge(baseline.basePayload, localPayload, normalizedRemote);
        if (mergeResult.status !== 'merged') return false;

        const mappedMerged = entity.fromCloud(mergeResult.merged, localRow);
        const normalizedMerged = entity.toCloud(uid, mappedMerged);
        const mergedFp = syncFingerprint(normalizedMerged);

        if (mergedFp === normalizedRemoteFp) {
          await saveAlignment({ status: 'applied', revision: targetRevision, deleted: false, row: targetRow }, true);
          return true;
        }
        if (await latestFingerprint() !== localFp) { changedDuringSync = true; return true; }
        try {
          const mergeReply = await transport.mutate({
            table: name,
            id,
            action: 'upsert',
            data: normalizedMerged,
            expectedRevision: targetRevision,
            operationId: operationId(),
          });
          if (mergeReply.status === 'conflict') return false;
          const ackPayload = mergeReply.deleted
            ? null
            : (mergeReply.row ? entity.toCloud(uid, entity.fromCloud(mergeReply.row, localRow)) : normalizedMerged);
          const ackFp = ackPayload ? syncFingerprint(ackPayload) : mergedFp;
          await database.transaction('rw', stores(database), async () => {
            const currentFp = await latestFingerprint();
            await database.syncBaselines.put({
              key, table: name, entityId: id, localKey,
              revision: Number(mergeReply.revision), deleted: mergeReply.deleted,
              fingerprint: mergeReply.deleted ? null : ackFp,
              basePayload: ackPayload,
            });
            const queued = await database.pendingSync.where('[userId+table+entityId]').equals([uid, name, id]).toArray();
            for (const item of queued) await database.pendingSync.delete(item.id!);
            if (currentFp === localFp) {
              if (localKey !== undefined) {
                await database.table(entity.local).put(mergeReply.row ? entity.fromCloud(mergeReply.row, localRow) : mappedMerged);
              }
              await database.syncConflicts.delete(key);
            } else changedDuringSync = true;
          });
          return true;
        } catch (error) {
          failures.push(error instanceof Error ? error.message : 'تعذر رفع تعديل');
          return true;
        }
      };
      const conflict = async (reply: MutationReply) => {
        await database.transaction('rw', stores(database), async () => {
          const current = localKey === undefined ? undefined : await database.table(entity.local).get(localKey) as SyncRow | undefined;
          await database.syncConflicts.put({ key, table: name, entityId: id,
            local: current ? entity.toCloud(uid, current) : null, remote: reply.row,
            remoteRevision: reply.revision, remoteDeleted: reply.deleted, detectedAt: new Date().toISOString() });
        });
      };
      if (localPayload && baseline?.deleted && !baseline.allowRestore) {
        await conflict({ status: 'conflict', revision: remoteRevision, deleted: remoteDeleted, row: remoteRow ?? null });
        continue;
      }
      if (localFp === remoteFp && !(localFp === null && !version && (pending || baseline?.fingerprint))) {
        // Upgrade legacy task metadata using CAS rather than silently losing local-only fields.
        if (!(localPayload && (name === 'life_tasks' && Number(remoteRow?.client_data_version ?? 0) < 1 || name === 'profiles' && remoteRow?.today_preferences === null && localPayload.today_preferences !== null))) {
          await saveAlignment({ status: 'applied', revision: remoteRevision, deleted: remoteDeleted, row: remoteRow ?? null }, false);
          continue;
        }
      } else {
        const unknown = !baseline || baseline.revision === 0;
        const localDirty = !baseline || localFp !== baseline.fingerprint;
        const remoteDirty = !baseline || remoteRevision !== baseline.revision;
        if ((!localDirty && !unknown) || unknown && !pending && (!localRow && !baseline || localRow && pristineSeed(entity, localRow, uid) && !!version)) {
          await saveAlignment({ status: 'applied', revision: remoteRevision, deleted: remoteDeleted, row: remoteRow ?? null }, true);
          continue;
        }
        if (remoteDirty && (remoteRow || version?.deleted) && (unknown || localDirty)) {
          if (await tryAutoReconcile(remoteRevision, remoteRow ?? null, remoteDeleted)) continue;
          await conflict({ status: 'conflict', revision: remoteRevision, deleted: remoteDeleted, row: remoteRow ?? null });
          continue;
        }
      }
      if (!localPayload && !pending && !baseline && !version) continue;
      const request: MutationRequest = { table: name, id, action: localPayload ? 'upsert' : 'delete', data: localPayload,
        expectedRevision: baseline && baseline.revision > 0 ? baseline.revision : remoteRevision,
        operationId: pending?.operationId && payloadFingerprint(pending.data) === localFp && pending.expectedRevision === (baseline?.revision ?? remoteRevision) ? pending.operationId : operationId() };
      let queuedId: number | undefined;
      await database.transaction('rw', stores(database), async () => {
        if (await latestFingerprint() !== localFp) { changedDuringSync = true; return; }
        const current = await database.pendingSync.where('[userId+table+entityId]').equals([uid, name, id]).first();
        queuedId = await database.pendingSync.put({ ...current, userId: uid, table: name as import('./database').PendingSyncItem['table'], entityId: id,
          action: request.action, data: request.data, expectedRevision: request.expectedRevision, operationId: request.operationId,
          timestamp: new Date().toISOString(), status: 'pending', retryCount: current?.retryCount ?? 0 });
      });
      if (queuedId === undefined) continue;
      try {
        const reply = await transport.mutate(request);
        if (reply.status === 'conflict') {
          if (!(await tryAutoReconcile(reply.revision, reply.row, reply.deleted))) {
            await conflict(reply);
          }
        } else {
          // Server acknowledgement is a new baseline, even if the user edited again in-flight.
          const ackPayload = reply.deleted
            ? null
            : (reply.row ? entity.toCloud(uid, entity.fromCloud(reply.row, localRow)) : localPayload);
          await database.transaction('rw', stores(database), async () => {
            const currentFp = await latestFingerprint();
            await database.syncBaselines.put({ key, table: name, entityId: id, localKey, revision: Number(reply.revision), deleted: reply.deleted, fingerprint: reply.deleted ? null : localFp, basePayload: ackPayload });
            const queued = await database.pendingSync.get(queuedId!);
            if (queued?.operationId === request.operationId) await database.pendingSync.delete(queuedId!);
            if (currentFp === localFp) {
              if (reply.row && localKey !== undefined) await database.table(entity.local).put(entity.fromCloud(reply.row, localRow));
              await database.syncConflicts.delete(key);
            } else changedDuringSync = true;
          });
        }
      } catch (error) {
        failures.push(error instanceof Error ? error.message : 'تعذر رفع تعديل');
        await database.transaction('rw', database.pendingSync, async () => {
          const current = await database.pendingSync.get(queuedId!);
          if (current?.operationId === request.operationId) await database.pendingSync.put({ ...current, status: 'failed', retryCount: current.retryCount + 1, lastError: failures[failures.length - 1] });
        });
      }
    }
  }
  const conflicts = await database.syncConflicts.count();
  const queued = await countUnresolvedChanges(database, uid);
  return { success: !conflicts && !queued && !failures.length && !changedDuringSync,
    localMutations,
    error: conflicts ? 'يوجد ' + conflicts + ' تعارض. راجع النسختين من الإعدادات.' : failures[0] ?? (queued || changedDuringSync ? 'توجد تعديلات جديدة لم تكتمل مزامنتها؛ أعد المحاولة.' : undefined) };
}

export async function pushVersionedChanges(
  database: RoutineDatabase,
  uid: string,
  transport: VersionedTransport,
  options?: { onlyTables?: Iterable<string> }
): Promise<{ success: boolean; pushedCount: number; needsFullSync: boolean; error?: string }> {
  let pushedCount = 0;
  let needsFullSync = false;
  let changedDuringSync = false;
  const failures: string[] = [];

  const isScoped = options?.onlyTables !== undefined;
  let selectedEntities: readonly SyncEntity[] = SYNC_ENTITIES;
  let preloadedPending: import('./database').PendingSyncItem[] | null = null;

  if (isScoped) {
    const requestedSet = new Set<string>(options.onlyTables);
    preloadedPending = await database.pendingSync.where('userId').equals(uid).toArray();
    const pendingTables = new Set(preloadedPending.map((item) => item.table as string));
    selectedEntities = SYNC_ENTITIES.filter(
      (entity) =>
        requestedSet.has(entity.local) ||
        requestedSet.has(entity.cloud) ||
        pendingTables.has(entity.cloud)
    );
    if (selectedEntities.length === 0) {
      return { success: true, pushedCount: 0, needsFullSync: false };
    }
  }

  const selectedCloudNames = new Set(selectedEntities.map((e) => e.cloud));
  const readStores = isScoped
    ? [
        ...selectedEntities.map((e) => database.table(e.local)),
        database.syncBaselines,
        database.pendingSync,
      ]
    : stores(database);

  const local = await database.transaction('r', readStores, async () => {
    const rows = Object.fromEntries(
      await Promise.all(
        selectedEntities.map(
          async (entity) => [entity.cloud, await database.table(entity.local).toArray()] as const
        )
      )
    );
    const baselineRows = isScoped
      ? await database.syncBaselines.where('table').anyOf([...selectedCloudNames]).toArray()
      : await database.syncBaselines.toArray();
    const pendingRows =
      preloadedPending ?? (await database.pendingSync.where('userId').equals(uid).toArray());
    return {
      rows,
      baselines: new Map(baselineRows.map((item) => [item.key, item])),
      pending: new Map(
        pendingRows.map((item) => [entityKey(item.table, item.entityId), item])
      ),
    };
  });

  const syncOrder = isScoped
    ? VERSIONED_SYNC_ORDER.filter((name) => selectedCloudNames.has(name))
    : VERSIONED_SYNC_ORDER;

  for (const name of syncOrder) {
    const entity = selectedEntities.find((item) => item.cloud === name)!;
    const entityWriteStores = [
      database.table(entity.local),
      database.syncBaselines,
      database.syncConflicts,
      database.pendingSync,
    ];
    const localRows = new Map<string, SyncRow>(
      (local.rows[name] as SyncRow[])
        .filter((row) => !entity.include || entity.include(row))
        .map((row) => [String(entity.toCloud(uid, row).id), row])
    );
    const ids = new Set<string>([
      ...localRows.keys(),
      ...[...local.baselines.values()].filter((item) => item.table === name).map((item) => item.entityId),
      ...[...local.pending.values()].filter((item) => item.table === name).map((item) => item.entityId),
    ]);

    for (const id of ids) {
      const key = entityKey(name, id);
      const localRow = localRows.get(id);
      const localPayload = localRow ? entity.toCloud(uid, localRow) : null;
      const localFp = payloadFingerprint(localPayload);
      const baseline = local.baselines.get(key);
      const pending = local.pending.get(key);

      // Skip clean rows with no pending mutation
      const isDirty = Boolean(
        pending ||
          (localPayload && (!baseline || baseline.revision === 0 || localFp !== baseline.fingerprint)) ||
          (!localPayload && baseline && !baseline.deleted && baseline.fingerprint !== null)
      );
      if (!isDirty) continue;

      // Never push pristine default seeds before initial server reconciliation
      if (!pending && (!baseline || baseline.revision === 0) && localRow && pristineSeed(entity, localRow, uid)) {
        continue;
      }

      // Deleted remote baseline requires full 3-way conflict resolution
      if (localPayload && baseline?.deleted && !baseline.allowRestore) {
        needsFullSync = true;
        continue;
      }

      const localKey = keyFor(entity, id, localRow, undefined, baseline);
      const latestFingerprint = async () => {
        const current =
          localKey === undefined
            ? undefined
            : ((await database.table(entity.local).get(localKey)) as SyncRow | undefined);
        return current && (!entity.include || entity.include(current))
          ? syncFingerprint(entity.toCloud(uid, current))
          : null;
      };

      const expectedRevision = baseline && baseline.revision > 0 ? baseline.revision : 0;
      const request: MutationRequest = {
        table: name,
        id,
        action: localPayload ? 'upsert' : 'delete',
        data: localPayload,
        expectedRevision,
        operationId:
          pending?.operationId &&
          payloadFingerprint(pending.data) === localFp &&
          pending.expectedRevision === expectedRevision
            ? pending.operationId
            : operationId(),
      };

      let queuedId: number | undefined;
      await database.transaction('rw', entityWriteStores, async () => {
        if ((await latestFingerprint()) !== localFp) {
          changedDuringSync = true;
          return;
        }
        const current = await database.pendingSync
          .where('[userId+table+entityId]')
          .equals([uid, name, id])
          .first();
        queuedId = await database.pendingSync.put({
          ...current,
          userId: uid,
          table: name as import('./database').PendingSyncItem['table'],
          entityId: id,
          action: request.action,
          data: request.data,
          expectedRevision: request.expectedRevision,
          operationId: request.operationId,
          timestamp: new Date().toISOString(),
          status: 'pending',
          retryCount: current?.retryCount ?? 0,
        });
      });
      if (queuedId === undefined) continue;

      try {
        const reply = await transport.mutate(request);
        if (reply.status === 'conflict') {
          needsFullSync = true;
        } else {
          pushedCount++;
          const ackPayload = reply.deleted
            ? null
            : (reply.row ? entity.toCloud(uid, entity.fromCloud(reply.row, localRow)) : localPayload);
          await database.transaction('rw', entityWriteStores, async () => {
            const currentFp = await latestFingerprint();
            await database.syncBaselines.put({
              key,
              table: name,
              entityId: id,
              localKey,
              revision: Number(reply.revision),
              deleted: reply.deleted,
              fingerprint: reply.deleted ? null : localFp,
              basePayload: ackPayload,
            });
            const queued = await database.pendingSync.get(queuedId!);
            if (queued?.operationId === request.operationId) {
              await database.pendingSync.delete(queuedId!);
            }
            if (currentFp === localFp) {
              if (reply.row && localKey !== undefined) {
                await database.table(entity.local).put(entity.fromCloud(reply.row, localRow));
              }
              await database.syncConflicts.delete(key);
            } else {
              changedDuringSync = true;
            }
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'تعذر رفع تعديل';
        failures.push(message);
        await database.transaction('rw', database.pendingSync, async () => {
          const current = await database.pendingSync.get(queuedId!);
          if (current?.operationId === request.operationId) {
            await database.pendingSync.put({
              ...current,
              status: 'failed',
              retryCount: current.retryCount + 1,
              lastError: message,
            });
          }
        });
      }
    }
  }

  const conflicts = await database.syncConflicts.count();
  return {
    success: !conflicts && !failures.length && !changedDuringSync && !needsFullSync,
    pushedCount,
    needsFullSync: needsFullSync || conflicts > 0,
    error: conflicts
      ? 'يوجد ' + conflicts + ' تعارض. راجع النسختين من الإعدادات.'
      : failures[0] ?? (changedDuringSync ? 'توجد تعديلات جديدة لم تكتمل مزامنتها؛ أعد المحاولة.' : undefined),
  };
}

export type OwnerRealtimeWorkTable = 'workstreams' | 'work_folders' | 'projects' | 'life_tasks';

export async function mergeOwnerRealtimeRow(
  database: RoutineDatabase,
  uid: string,
  table: OwnerRealtimeWorkTable,
  entityId: string,
  eventType: 'INSERT' | 'UPDATE' | 'DELETE',
  incomingRow: SyncRow | null,
  transport: VersionedTransport
): Promise<{ merged: boolean; needsFullSync: boolean }> {
  const entity = SYNC_ENTITIES.find((item) => item.cloud === table);
  if (!entity) return { merged: false, needsFullSync: false };

  const key = entityKey(table, entityId);
  const preState = await database.transaction('r', stores(database), async () => {
    const baseline = await database.syncBaselines.get(key);
    const pending = await database.pendingSync
      .where('[userId+table+entityId]')
      .equals([uid, table, entityId])
      .first();
    const localKey = keyFor(entity, entityId, undefined, incomingRow ?? undefined, baseline);
    const localRow =
      localKey === undefined
        ? undefined
        : ((await database.table(entity.local).get(localKey)) as SyncRow | undefined);
    return { baseline, pending, localKey, localRow };
  });

  // Owner has an unpushed mutation for this record; skip to avoid overwriting it
  if (preState.pending) {
    return { merged: false, needsFullSync: false };
  }

  const localFp = preState.localRow ? syncFingerprint(entity.toCloud(uid, preState.localRow)) : null;

  // Echo check for INSERT/UPDATE: ignore if local row already matches incoming payload
  if (eventType !== 'DELETE' && incomingRow) {
    const mappedIncoming = entity.fromCloud(incomingRow, preState.localRow);
    const incomingFp = syncFingerprint(entity.toCloud(uid, mappedIncoming));
    if (localFp === incomingFp) {
      return { merged: false, needsFullSync: false };
    }
  }

  // Already deleted locally
  if (eventType === 'DELETE' && !preState.localRow) {
    return { merged: false, needsFullSync: false };
  }

  // Owner has an unsynced local edit relative to baseline -> defer to full 3-way sync
  if (preState.baseline && preState.baseline.revision > 0 && localFp !== preState.baseline.fingerprint) {
    return { merged: false, needsFullSync: true };
  }

  if (!transport.read) {
    return { merged: false, needsFullSync: true };
  }

  const readReply = await transport.read(table, entityId);

  let merged = false;
  let needsFullSync = false;
  await database.transaction('rw', stores(database), async () => {
    const pendingNow = await database.pendingSync
      .where('[userId+table+entityId]')
      .equals([uid, table, entityId])
      .first();
    const localKey = keyFor(entity, entityId, preState.localRow, readReply.row ?? undefined, preState.baseline);
    const currentRow =
      localKey === undefined
        ? undefined
        : ((await database.table(entity.local).get(localKey)) as SyncRow | undefined);
    const currentFp = currentRow ? syncFingerprint(entity.toCloud(uid, currentRow)) : null;

    if (pendingNow || currentFp !== localFp) {
      needsFullSync = true;
      return;
    }

    if (readReply.deleted || !readReply.row) {
      if (localKey !== undefined) {
        await database.table(entity.local).delete(localKey);
      }
      await database.syncBaselines.put({
        key,
        table,
        entityId,
        localKey,
        revision: Number(readReply.revision),
        deleted: true,
        fingerprint: null,
        basePayload: null,
      });
    } else {
      const mapped = entity.fromCloud(readReply.row, currentRow);
      await database.table(entity.local).put(mapped);
      const nextPayload = entity.toCloud(uid, mapped);
      const nextFp = syncFingerprint(nextPayload);
      await database.syncBaselines.put({
        key,
        table,
        entityId,
        localKey,
        revision: Number(readReply.revision),
        deleted: false,
        fingerprint: nextFp,
        basePayload: nextPayload,
      });
    }
    await database.syncConflicts.delete(key);
    merged = true;
  });

  return { merged, needsFullSync };
}

export async function resolveSyncConflict(database: RoutineDatabase, uid: string, key: string, choice: 'local' | 'remote') {
  const result = await resolveSyncConflictsBulk(database, uid, [key], choice);
  if (result.errors.length > 0) throw new Error(result.errors[0]);
}

export async function resolveSyncConflictsBulk(
  database: RoutineDatabase,
  uid: string,
  keys: string[],
  choice: 'local' | 'remote'
): Promise<{ resolved: number; errors: string[] }> {
  let resolved = 0;
  const errors: string[] = [];
  await database.transaction('rw', stores(database), async () => {
    for (const key of keys) {
      const conflict: SyncConflict | undefined = await database.syncConflicts.get(key);
      if (!conflict) continue;
      const entity = SYNC_ENTITIES.find(item => item.cloud === conflict.table)!;
      const baseline = await database.syncBaselines.get(key);
      const localKey = keyFor(entity, conflict.entityId, conflict.local ? entity.fromCloud(conflict.local) : undefined, conflict.remote ?? undefined, baseline);
      const current = localKey === undefined ? undefined : await database.table(entity.local).get(localKey) as SyncRow | undefined;
      if (payloadFingerprint(current ? entity.toCloud(uid, current) : null) !== payloadFingerprint(conflict.local)) {
        errors.push('اتعدلت نسخة الجهاز بعد عرض التعارض. اعمل مزامنة وراجع النسخة الجديدة.');
        continue;
      }
      const remoteLocal = conflict.remote ? entity.fromCloud(conflict.remote, current) : null;
      const remoteCloud = remoteLocal ? entity.toCloud(uid, remoteLocal) : null;
      if (choice === 'remote' && localKey !== undefined) {
        if (remoteLocal) await database.table(entity.local).put(remoteLocal);
        else await database.table(entity.local).delete(localKey);
      }
      await database.syncBaselines.put({ key, table: conflict.table, entityId: conflict.entityId, localKey,
        revision: conflict.remoteRevision, deleted: conflict.remoteDeleted,
        allowRestore: choice === 'local' && conflict.remoteDeleted,
        fingerprint: remoteCloud ? syncFingerprint(remoteCloud) : null,
        basePayload: conflict.remoteDeleted ? null : remoteCloud });
      const pending = await database.pendingSync.where('[userId+table+entityId]').equals([uid, conflict.table, conflict.entityId]).toArray();
      for (const item of pending) await database.pendingSync.delete(item.id!);
      await database.syncConflicts.delete(key);
      resolved += 1;
    }
  });
  return { resolved, errors };
}

export async function resolveSyncConflictMerged(
  database: RoutineDatabase,
  uid: string,
  key: string,
  fieldChoices: Record<string, SyncSide>
): Promise<void> {
  await database.transaction('rw', stores(database), async () => {
    const conflict: SyncConflict | undefined = await database.syncConflicts.get(key);
    if (!conflict) return;
    if (!conflict.local || !conflict.remote || conflict.remoteDeleted) {
      throw new Error('لا يمكن دمج هذا التعارض لأنه يحتوي على حذف.');
    }
    const entity = SYNC_ENTITIES.find((item) => item.cloud === conflict.table)!;
    const baseline = await database.syncBaselines.get(key);
    const localKey = keyFor(
      entity,
      conflict.entityId,
      entity.fromCloud(conflict.local),
      conflict.remote,
      baseline
    );
    const current =
      localKey === undefined
        ? undefined
        : ((await database.table(entity.local).get(localKey)) as SyncRow | undefined);
    if (
      payloadFingerprint(current ? entity.toCloud(uid, current) : null) !==
      payloadFingerprint(conflict.local)
    ) {
      throw new Error('اتعدلت نسخة الجهاز بعد عرض التعارض. اعمل مزامنة وراجع النسخة الجديدة.');
    }
    const mergedCloud = buildMergedConflictPayload(conflict.local, conflict.remote, fieldChoices);
    const mergedLocal = entity.fromCloud(mergedCloud, current);
    if (localKey !== undefined) {
      await database.table(entity.local).put(mergedLocal);
    }
    const remoteLocal = entity.fromCloud(conflict.remote, current);
    const remoteCloud = entity.toCloud(uid, remoteLocal);
    await database.syncBaselines.put({
      key,
      table: conflict.table,
      entityId: conflict.entityId,
      localKey,
      revision: conflict.remoteRevision,
      deleted: false,
      fingerprint: syncFingerprint(remoteCloud),
      basePayload: remoteCloud,
    });
    const pending = await database.pendingSync
      .where('[userId+table+entityId]')
      .equals([uid, conflict.table, conflict.entityId])
      .toArray();
    for (const item of pending) await database.pendingSync.delete(item.id!);
    await database.syncConflicts.delete(key);
  });
}
