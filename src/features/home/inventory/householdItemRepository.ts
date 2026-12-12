import { db, type RoutineDatabase } from '../../../db/database';
import { CURRENT_WORKSPACE, workspaceGuard } from '../../../db/workspaceScope';
import { entityKey, SYNC_ENTITIES, syncFingerprint } from '../../../db/syncEntities';
import { normalizeFoodText } from '../recipes/recipeModel';
import {
  cleanHouseholdItem,
  type HouseholdItem,
  type HouseholdItemDraft,
} from './householdItemModel';

const makeId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `hi_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const ownerId = () => (CURRENT_WORKSPACE === 'guest' ? null : CURRENT_WORKSPACE.slice(5));

function guard(database: RoutineDatabase) {
  if (database === db && CURRENT_WORKSPACE !== 'guest') {
    workspaceGuard.assertAccount(CURRENT_WORKSPACE.slice(5));
  }
}

export async function queueHouseholdItemSync(
  database: RoutineDatabase,
  row: HouseholdItem,
  owner: string | null,
  action: 'upsert' | 'delete'
) {
  if (!owner) return;
  const entity = SYNC_ENTITIES.find(item => item.cloud === 'household_items');
  if (!entity) return;
  const payload = entity.toCloud(owner, row as unknown as Record<string, unknown>);
  const key = entityKey('household_items', row.id);
  if (!(await database.syncBaselines.get(key))) {
    await database.syncBaselines.put({
      key,
      table: 'household_items',
      entityId: row.id,
      localKey: row.id,
      revision: 0,
      deleted: false,
      fingerprint: syncFingerprint(payload),
    });
  }
  await database.pendingSync
    .where('[userId+table+entityId]')
    .equals([owner, 'household_items', row.id])
    .delete();
  await database.pendingSync.add({
    table: 'household_items',
    entityId: row.id,
    userId: owner,
    action,
    data: action === 'upsert' ? payload : null,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  });
}

/**
 * Ensures a HouseholdItem exists in the catalog for a given name/category/unit.
 * Must be called inside a transaction that includes `householdItems`, `pendingSync`, `syncBaselines`.
 */
export async function ensureHouseholdItemTx(
  database: RoutineDatabase,
  input: {
    id?: string | null;
    name: string;
    category?: string;
    defaultUnit?: string;
    lowThreshold?: number | null;
    targetQuantity?: number | null;
    estimatedUnitPrice?: number | null;
  },
  owner: string | null
): Promise<HouseholdItem> {
  if (input.id) {
    const byId = await database.householdItems.get(input.id);
    if (byId) return byId;
  }
  const normalized = normalizeFoodText(input.name);
  const existing = normalized
    ? await database.householdItems.where('normalizedName').equals(normalized).first()
    : undefined;

  if (existing) {
    let changed = false;
    const updated: HouseholdItem = { ...existing };
    if (!updated.category && input.category) {
      updated.category = input.category.trim();
      changed = true;
    }
    if (!updated.defaultUnit && input.defaultUnit) {
      updated.defaultUnit = input.defaultUnit.trim();
      changed = true;
    }
    if (updated.lowThreshold === null && input.lowThreshold !== undefined && input.lowThreshold !== null) {
      updated.lowThreshold = input.lowThreshold;
      changed = true;
    }
    if (changed) {
      updated.updatedAt = new Date().toISOString();
      await database.householdItems.put(updated);
      await queueHouseholdItemSync(database, updated, owner, 'upsert');
    }
    return updated;
  }

  const now = new Date().toISOString();
  const cleaned = cleanHouseholdItem({
    name: input.name,
    category: input.category ?? '',
    defaultUnit: input.defaultUnit ?? '',
    lowThreshold: input.lowThreshold ?? null,
    targetQuantity: input.targetQuantity ?? null,
    estimatedUnitPrice: input.estimatedUnitPrice ?? null,
  });
  const created: HouseholdItem = {
    id: makeId(),
    ...cleaned,
    createdAt: now,
    updatedAt: now,
  };
  await database.householdItems.put(created);
  await queueHouseholdItemSync(database, created, owner, 'upsert');
  return created;
}

export async function saveHouseholdItem(
  draft: HouseholdItemDraft,
  original?: HouseholdItem,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<HouseholdItem> {
  const cleaned = cleanHouseholdItem(draft);
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.householdItems, database.inventoryItems, database.pendingSync, database.syncBaselines],
    async () => {
      guard(database);
      const duplicate = await database.householdItems
        .where('normalizedName')
        .equals(cleaned.normalizedName)
        .first();
      if (duplicate && duplicate.id !== original?.id) {
        throw new Error(`الصنف «${duplicate.name}» موجود بالفعل في كتالوج البيت.`);
      }

      const row: HouseholdItem = {
        ...cleaned,
        id: original?.id ?? makeId(),
        createdAt: original?.createdAt ?? now,
        updatedAt: now,
      };
      await database.householdItems.put(row);
      await queueHouseholdItemSync(database, row, owner, 'upsert');

      // Keep linked batch display names/categories in sync when catalog item is renamed
      if (original && (original.name !== row.name || original.category !== row.category)) {
        const linkedBatches = await database.inventoryItems
          .where('householdItemId')
          .equals(row.id)
          .toArray();
        for (const batch of linkedBatches) {
          await database.inventoryItems.put({
            ...batch,
            name: row.name,
            category: row.category || batch.category,
            updatedAt: now,
          });
        }
      }
      return row;
    }
  );
}

export async function deleteHouseholdItem(
  original: HouseholdItem,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<void> {
  await database.transaction(
    'rw',
    [database.householdItems, database.inventoryItems, database.pendingSync, database.syncBaselines],
    async () => {
      guard(database);
      const linked = await database.inventoryItems
        .where('householdItemId')
        .equals(original.id)
        .count();
      if (linked > 0) {
        throw new Error('لا يمكن حذف الصنف العام لوجود دفعات مرتبطة به؛ احذف الدفعات أولاً.');
      }
      await queueHouseholdItemSync(database, original, owner, 'delete');
      await database.householdItems.delete(original.id);
    }
  );
}
