import { db, type PendingSyncItem, type RoutineDatabase } from '../../../db/database';
import { entityKey, SYNC_ENTITIES, syncFingerprint } from '../../../db/syncEntities';
import { CURRENT_WORKSPACE, workspaceStorage } from '../../../db/workspaceScope';
import { normalizeFoodText, validateRecipeRecord, type Recipe } from '../recipes/recipeModel';
import { validateHouseholdItemRecord, type HouseholdItem } from './householdItemModel';
import { validateInventoryRecord, type InventoryItem } from './inventoryModel';
import {
  validateShoppingRecord,
  validateStockReceiptRecord,
  type ShoppingItem,
  type StockReceipt,
} from '../shopping/shoppingModel';

export const KITCHEN_BACKUP_FORMAT = 'lifeos-kitchen-backup';
export const KITCHEN_BACKUP_VERSION = 1;
export const KITCHEN_SAFETY_BACKUP_KEY = 'lifeos_kitchen_pre_import_backup';

export type KitchenImportMode = 'add-missing' | 'merge-newest' | 'replace-kitchen';

export interface KitchenBackupPayload {
  format: typeof KITCHEN_BACKUP_FORMAT;
  version: typeof KITCHEN_BACKUP_VERSION;
  exportedAt: string;
  workspace: string;
  data: {
    householdItems: HouseholdItem[];
    inventoryItems: InventoryItem[];
    recipes: Recipe[];
    shoppingItems: ShoppingItem[];
    stockReceipts: StockReceipt[];
  };
}

export interface KitchenTablePreview {
  key: keyof KitchenBackupPayload['data'];
  label: string;
  total: number;
  willAdd: number;
  willUpdate: number;
  unchanged: number;
  remappedByName?: number;
}

export interface KitchenImportPreview {
  exportedAt: string | null;
  sourceWorkspace: string | null;
  mode: KitchenImportMode;
  tables: KitchenTablePreview[];
  totalAdded: number;
  totalUpdated: number;
  totalSkipped: number;
  remappedCatalogItems: number;
}

export interface KitchenImportResult {
  success: boolean;
  message: string;
  added: number;
  updated: number;
  skipped: number;
  remappedCatalogItems: number;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const defaultOwner = () => (CURRENT_WORKSPACE === 'guest' ? null : CURRENT_WORKSPACE.slice(5));

function makeNaturalBatchKey(item: InventoryItem, resolvedHouseholdId: string | null): string {
  const base = resolvedHouseholdId || normalizeFoodText(item.name);
  const loc = normalizeFoodText(item.location || 'غير محدد');
  const brand = normalizeFoodText(item.brand || '');
  const exp = item.expiresOn || '';
  return `${base}|${loc}|${brand}|${exp}`;
}

function isNewer(incomingUpdatedAt: string | undefined, localUpdatedAt: string | undefined): boolean {
  const inc = incomingUpdatedAt ? Date.parse(incomingUpdatedAt) : 0;
  const loc = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;
  if (!Number.isFinite(inc)) return false;
  if (!Number.isFinite(loc)) return true;
  return inc > loc;
}

export async function exportKitchenBackup(database: RoutineDatabase = db): Promise<string> {
  const [householdItems, inventoryItems, recipes, shoppingItems, stockReceipts] =
    await database.transaction(
      'r',
      [
        database.householdItems,
        database.inventoryItems,
        database.recipes,
        database.shoppingItems,
        database.stockReceipts,
      ],
      async () =>
        Promise.all([
          database.householdItems.toArray(),
          database.inventoryItems.toArray(),
          database.recipes.toArray(),
          database.shoppingItems.toArray(),
          database.stockReceipts.toArray(),
        ])
    );

  const payload: KitchenBackupPayload = {
    format: KITCHEN_BACKUP_FORMAT,
    version: KITCHEN_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    workspace: CURRENT_WORKSPACE,
    data: {
      householdItems,
      inventoryItems,
      recipes,
      shoppingItems,
      stockReceipts,
    },
  };
  return JSON.stringify(payload, null, 2);
}

function csvCell(value: string | number | boolean | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function exportInventoryCsv(database: RoutineDatabase = db): Promise<string> {
  const [items, catalog] = await database.transaction(
    'r',
    [database.inventoryItems, database.householdItems],
    async () => Promise.all([database.inventoryItems.toArray(), database.householdItems.toArray()])
  );
  const catalogMap = new Map(catalog.map(c => [c.id, c]));
  const headers = [
    'الاسم',
    'الماركة',
    'التصنيف',
    'المكان',
    'الكمية',
    'الوحدة',
    'الحالة',
    'الصلاحية',
    'حد النقص',
    'الكمية المستهدفة',
    'السعر التقديري',
    'ملاحظات',
  ];
  const rows = items.map(item => {
    const cat = item.householdItemId ? catalogMap.get(item.householdItemId) : undefined;
    return [
      item.name,
      item.brand ?? '',
      item.category || cat?.category || '',
      item.location,
      item.quantity ?? '',
      item.unit || cat?.defaultUnit || '',
      item.state,
      item.expiresOn ?? '',
      item.lowThreshold ?? cat?.lowThreshold ?? '',
      cat?.targetQuantity ?? '',
      cat?.estimatedUnitPrice ?? '',
      item.notes,
    ]
      .map(csvCell)
      .join(',');
  });
  // UTF-8 BOM so Excel opens Arabic characters cleanly.
  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}

export function parseKitchenBackup(jsonText: string): KitchenBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('ملف JSON غير صالح.');
  }
  if (!isObject(parsed) || !isObject(parsed.data)) {
    throw new Error('تنسيق ملف النسخة الاحتياطية غير مدعوم.');
  }

  // Support both dedicated Kitchen backup AND full LifeOS v3 backup files seamlessly!
  const isKitchenFormat =
    parsed.format === KITCHEN_BACKUP_FORMAT && Number(parsed.version) === KITCHEN_BACKUP_VERSION;
  const isFullBackup = [1, 2, 3].includes(Number(parsed.version)) && !parsed.format;
  if (!isKitchenFormat && !isFullBackup) {
    throw new Error('إصدار ملف النسخة الاحتياطية غير مدعوم.');
  }

  const rawData = parsed.data;
  const readArray = <T>(
    key: keyof KitchenBackupPayload['data'],
    validate: (value: unknown) => asserts value is T
  ): T[] => {
    const list = rawData[key];
    if (list === undefined) return [];
    if (!Array.isArray(list)) throw new Error(`بيانات ${key} غير صالحة.`);
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of list) {
      validate(item);
      const id = (item as unknown as { id: string }).id;
      if (seen.has(id)) throw new Error(`معرف مكرر داخل ${key}: ${id}`);
      seen.add(id);
      out.push(item);
    }
    return out;
  };

  const householdItems = readArray('householdItems', validateHouseholdItemRecord);
  const inventoryItems = readArray('inventoryItems', validateInventoryRecord);
  const recipes = readArray('recipes', validateRecipeRecord);
  const shoppingItems = readArray('shoppingItems', validateShoppingRecord);
  const stockReceipts = readArray('stockReceipts', validateStockReceiptRecord);

  const totalCount =
    householdItems.length +
    inventoryItems.length +
    recipes.length +
    shoppingItems.length +
    stockReceipts.length;
  if (totalCount === 0) {
    throw new Error('الملف لا يحتوي على أي بيانات مطبخ أو خزين.');
  }

  return {
    format: KITCHEN_BACKUP_FORMAT,
    version: KITCHEN_BACKUP_VERSION,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    workspace: typeof parsed.workspace === 'string' ? parsed.workspace : '',
    data: {
      householdItems,
      inventoryItems,
      recipes,
      shoppingItems,
      stockReceipts,
    },
  };
}

interface PlannedTableOps<T> {
  toPut: T[];
  toDeleteIds: string[];
  willAdd: number;
  willUpdate: number;
  unchanged: number;
  remappedByName?: number;
}

interface ImportPlan {
  householdItems: PlannedTableOps<HouseholdItem>;
  inventoryItems: PlannedTableOps<InventoryItem>;
  recipes: PlannedTableOps<Recipe>;
  shoppingItems: PlannedTableOps<ShoppingItem>;
  stockReceipts: PlannedTableOps<StockReceipt>;
}

async function buildImportPlan(
  backup: KitchenBackupPayload,
  mode: KitchenImportMode,
  database: RoutineDatabase
): Promise<ImportPlan> {
  const [localCatalog, localBatches, localRecipes, localShopping, localReceipts] =
    await database.transaction(
      'r',
      [
        database.householdItems,
        database.inventoryItems,
        database.recipes,
        database.shoppingItems,
        database.stockReceipts,
      ],
      async () =>
        Promise.all([
          database.householdItems.toArray(),
          database.inventoryItems.toArray(),
          database.recipes.toArray(),
          database.shoppingItems.toArray(),
          database.stockReceipts.toArray(),
        ])
    );

  // 1. HOUSEHOLD_ITEM: match by id OR normalizedName to avoid &normalizedName ConstraintError!
  const catalogIdMap = new Map<string, string>(); // incomingId -> effectiveLocalId
  const localCatalogById = new Map(localCatalog.map(row => [row.id, row]));
  const localCatalogByNorm = new Map(localCatalog.map(row => [row.normalizedName, row]));

  const householdOps: PlannedTableOps<HouseholdItem> = {
    toPut: [],
    toDeleteIds: [],
    willAdd: 0,
    willUpdate: 0,
    unchanged: 0,
    remappedByName: 0,
  };

  if (mode === 'replace-kitchen') {
    const incomingIds = new Set(backup.data.householdItems.map(r => r.id));
    for (const local of localCatalog) {
      if (!incomingIds.has(local.id)) householdOps.toDeleteIds.push(local.id);
    }
    for (const incoming of backup.data.householdItems) {
      catalogIdMap.set(incoming.id, incoming.id);
      const prev = localCatalogById.get(incoming.id);
      if (!prev) householdOps.willAdd++;
      else if (JSON.stringify(prev) !== JSON.stringify(incoming)) householdOps.willUpdate++;
      else householdOps.unchanged++;
      householdOps.toPut.push(incoming);
    }
  } else {
    const usedNorms = new Set(localCatalog.map(r => r.normalizedName));
    for (const incoming of backup.data.householdItems) {
      const byId = localCatalogById.get(incoming.id);
      const byNorm = localCatalogByNorm.get(incoming.normalizedName);
      const existing = byId ?? byNorm;

      if (!existing) {
        if (usedNorms.has(incoming.normalizedName)) {
          householdOps.unchanged++;
          continue;
        }
        usedNorms.add(incoming.normalizedName);
        catalogIdMap.set(incoming.id, incoming.id);
        householdOps.toPut.push(incoming);
        householdOps.willAdd++;
      } else {
        catalogIdMap.set(incoming.id, existing.id);
        if (!byId && byNorm) householdOps.remappedByName = (householdOps.remappedByName ?? 0) + 1;

        if (mode === 'merge-newest' && isNewer(incoming.updatedAt, existing.updatedAt)) {
          const merged: HouseholdItem = { ...incoming, id: existing.id };
          if (JSON.stringify(merged) !== JSON.stringify(existing)) {
            householdOps.toPut.push(merged);
            householdOps.willUpdate++;
          } else {
            householdOps.unchanged++;
          }
        } else {
          householdOps.unchanged++;
        }
      }
    }
  }

  // 2. INVENTORY_ITEM (batches): remap householdItemId + match by id or natural batch key
  const batchIdMap = new Map<string, string>();
  const localBatchById = new Map(localBatches.map(row => [row.id, row]));
  const localBatchByNatural = new Map(
    localBatches.map(row => [makeNaturalBatchKey(row, row.householdItemId ?? null), row])
  );
  const batchOps: PlannedTableOps<InventoryItem> = {
    toPut: [],
    toDeleteIds: [],
    willAdd: 0,
    willUpdate: 0,
    unchanged: 0,
  };

  if (mode === 'replace-kitchen') {
    const incomingIds = new Set(backup.data.inventoryItems.map(r => r.id));
    for (const local of localBatches) {
      if (!incomingIds.has(local.id)) batchOps.toDeleteIds.push(local.id);
    }
    for (const incoming of backup.data.inventoryItems) {
      batchIdMap.set(incoming.id, incoming.id);
      const prev = localBatchById.get(incoming.id);
      if (!prev) batchOps.willAdd++;
      else if (JSON.stringify(prev) !== JSON.stringify(incoming)) batchOps.willUpdate++;
      else batchOps.unchanged++;
      batchOps.toPut.push(incoming);
    }
  } else {
    for (const incoming of backup.data.inventoryItems) {
      const remappedHouseholdId = incoming.householdItemId
        ? (catalogIdMap.get(incoming.householdItemId) ?? incoming.householdItemId)
        : null;
      const normalizedIncoming: InventoryItem = {
        ...incoming,
        householdItemId: remappedHouseholdId,
      };
      const byId = localBatchById.get(incoming.id);
      const byNatural = localBatchByNatural.get(
        makeNaturalBatchKey(normalizedIncoming, remappedHouseholdId)
      );
      const existing = byId ?? byNatural;

      if (!existing) {
        batchIdMap.set(incoming.id, incoming.id);
        batchOps.toPut.push(normalizedIncoming);
        batchOps.willAdd++;
      } else {
        batchIdMap.set(incoming.id, existing.id);
        if (mode === 'merge-newest' && isNewer(incoming.updatedAt, existing.updatedAt)) {
          const merged: InventoryItem = { ...normalizedIncoming, id: existing.id };
          if (JSON.stringify(merged) !== JSON.stringify(existing)) {
            batchOps.toPut.push(merged);
            batchOps.willUpdate++;
          } else {
            batchOps.unchanged++;
          }
        } else {
          batchOps.unchanged++;
        }
      }
    }
  }

  // 3. RECIPES: remap ingredient.householdItemId + match by id
  const localRecipeById = new Map(localRecipes.map(row => [row.id, row]));
  const recipeOps: PlannedTableOps<Recipe> = {
    toPut: [],
    toDeleteIds: [],
    willAdd: 0,
    willUpdate: 0,
    unchanged: 0,
  };

  if (mode === 'replace-kitchen') {
    const incomingIds = new Set(backup.data.recipes.map(r => r.id));
    for (const local of localRecipes) {
      if (!incomingIds.has(local.id)) recipeOps.toDeleteIds.push(local.id);
    }
    for (const incoming of backup.data.recipes) {
      const prev = localRecipeById.get(incoming.id);
      if (!prev) recipeOps.willAdd++;
      else if (JSON.stringify(prev) !== JSON.stringify(incoming)) recipeOps.willUpdate++;
      else recipeOps.unchanged++;
      recipeOps.toPut.push(incoming);
    }
  } else {
    for (const incoming of backup.data.recipes) {
      const remappedRecipe: Recipe = {
        ...incoming,
        ingredients: incoming.ingredients.map(ing =>
          ing.householdItemId
            ? { ...ing, householdItemId: catalogIdMap.get(ing.householdItemId) ?? ing.householdItemId }
            : ing
        ),
      };
      const existing = localRecipeById.get(incoming.id);
      if (!existing) {
        recipeOps.toPut.push(remappedRecipe);
        recipeOps.willAdd++;
      } else if (mode === 'merge-newest' && isNewer(incoming.updatedAt, existing.updatedAt)) {
        if (JSON.stringify(remappedRecipe) !== JSON.stringify(existing)) {
          recipeOps.toPut.push(remappedRecipe);
          recipeOps.willUpdate++;
        } else {
          recipeOps.unchanged++;
        }
      } else {
        recipeOps.unchanged++;
      }
    }
  }

  // 4. SHOPPING_ITEMS: remap householdItemId & sourceInventoryItemId
  const localShoppingById = new Map(localShopping.map(row => [row.id, row]));
  const shoppingOps: PlannedTableOps<ShoppingItem> = {
    toPut: [],
    toDeleteIds: [],
    willAdd: 0,
    willUpdate: 0,
    unchanged: 0,
  };

  if (mode === 'replace-kitchen') {
    const incomingIds = new Set(backup.data.shoppingItems.map(r => r.id));
    for (const local of localShopping) {
      if (!incomingIds.has(local.id)) shoppingOps.toDeleteIds.push(local.id);
    }
    for (const incoming of backup.data.shoppingItems) {
      const prev = localShoppingById.get(incoming.id);
      if (!prev) shoppingOps.willAdd++;
      else if (JSON.stringify(prev) !== JSON.stringify(incoming)) shoppingOps.willUpdate++;
      else shoppingOps.unchanged++;
      shoppingOps.toPut.push(incoming);
    }
  } else {
    for (const incoming of backup.data.shoppingItems) {
      const remappedShopping: ShoppingItem = {
        ...incoming,
        householdItemId: incoming.householdItemId
          ? (catalogIdMap.get(incoming.householdItemId) ?? incoming.householdItemId)
          : null,
        sourceInventoryItemId: incoming.sourceInventoryItemId
          ? (batchIdMap.get(incoming.sourceInventoryItemId) ?? incoming.sourceInventoryItemId)
          : null,
      };
      const existing = localShoppingById.get(incoming.id);
      if (!existing) {
        shoppingOps.toPut.push(remappedShopping);
        shoppingOps.willAdd++;
      } else if (mode === 'merge-newest' && isNewer(incoming.updatedAt, existing.updatedAt)) {
        if (JSON.stringify(remappedShopping) !== JSON.stringify(existing)) {
          shoppingOps.toPut.push(remappedShopping);
          shoppingOps.willUpdate++;
        } else {
          shoppingOps.unchanged++;
        }
      } else {
        shoppingOps.unchanged++;
      }
    }
  }

  // 5. STOCK_RECEIPTS: match by id OR &operationId (idempotent!)
  const localReceiptById = new Map(localReceipts.map(row => [row.id, row]));
  const localReceiptByOp = new Map(localReceipts.map(row => [row.operationId, row]));
  const receiptOps: PlannedTableOps<StockReceipt> = {
    toPut: [],
    toDeleteIds: [],
    willAdd: 0,
    willUpdate: 0,
    unchanged: 0,
  };

  if (mode === 'replace-kitchen') {
    const incomingIds = new Set(backup.data.stockReceipts.map(r => r.id));
    for (const local of localReceipts) {
      if (!incomingIds.has(local.id)) receiptOps.toDeleteIds.push(local.id);
    }
    for (const incoming of backup.data.stockReceipts) {
      const prev = localReceiptById.get(incoming.id);
      if (!prev) receiptOps.willAdd++;
      else if (JSON.stringify(prev) !== JSON.stringify(incoming)) receiptOps.willUpdate++;
      else receiptOps.unchanged++;
      receiptOps.toPut.push(incoming);
    }
  } else {
    for (const incoming of backup.data.stockReceipts) {
      const existing = localReceiptById.get(incoming.id) ?? localReceiptByOp.get(incoming.operationId);
      if (!existing) {
        receiptOps.toPut.push({
          ...incoming,
          inventoryItemId: batchIdMap.get(incoming.inventoryItemId) ?? incoming.inventoryItemId,
        });
        receiptOps.willAdd++;
      } else {
        // Stock receipts are immutable ledger entries; never overwrite an existing operationId.
        receiptOps.unchanged++;
      }
    }
  }

  return {
    householdItems: householdOps,
    inventoryItems: batchOps,
    recipes: recipeOps,
    shoppingItems: shoppingOps,
    stockReceipts: receiptOps,
  };
}

export async function previewKitchenBackup(
  jsonText: string,
  mode: KitchenImportMode = 'add-missing',
  database: RoutineDatabase = db
): Promise<KitchenImportPreview> {
  const backup = parseKitchenBackup(jsonText);
  const plan = await buildImportPlan(backup, mode, database);
  const tables: KitchenTablePreview[] = [
    {
      key: 'householdItems',
      label: 'كتالوج الأصناف',
      total: backup.data.householdItems.length,
      willAdd: plan.householdItems.willAdd,
      willUpdate: plan.householdItems.willUpdate,
      unchanged: plan.householdItems.unchanged,
      remappedByName: plan.householdItems.remappedByName,
    },
    {
      key: 'inventoryItems',
      label: 'دفعات الخزين',
      total: backup.data.inventoryItems.length,
      willAdd: plan.inventoryItems.willAdd,
      willUpdate: plan.inventoryItems.willUpdate,
      unchanged: plan.inventoryItems.unchanged,
    },
    {
      key: 'recipes',
      label: 'مكتبة الوصفات',
      total: backup.data.recipes.length,
      willAdd: plan.recipes.willAdd,
      willUpdate: plan.recipes.willUpdate,
      unchanged: plan.recipes.unchanged,
    },
    {
      key: 'shoppingItems',
      label: 'قائمة المشتريات',
      total: backup.data.shoppingItems.length,
      willAdd: plan.shoppingItems.willAdd,
      willUpdate: plan.shoppingItems.willUpdate,
      unchanged: plan.shoppingItems.unchanged,
    },
    {
      key: 'stockReceipts',
      label: 'إيصالات التوريد',
      total: backup.data.stockReceipts.length,
      willAdd: plan.stockReceipts.willAdd,
      willUpdate: plan.stockReceipts.willUpdate,
      unchanged: plan.stockReceipts.unchanged,
    },
  ];

  return {
    exportedAt: backup.exportedAt || null,
    sourceWorkspace: backup.workspace || null,
    mode,
    tables,
    totalAdded: tables.reduce((sum, t) => sum + t.willAdd, 0),
    totalUpdated: tables.reduce((sum, t) => sum + t.willUpdate, 0),
    totalSkipped: tables.reduce((sum, t) => sum + t.unchanged, 0),
    remappedCatalogItems: plan.householdItems.remappedByName ?? 0,
  };
}

async function queueKitchenMutationTx(
  database: RoutineDatabase,
  localTable: keyof KitchenBackupPayload['data'],
  id: string,
  row: Record<string, unknown> | null,
  action: 'upsert' | 'delete',
  owner: string | null
) {
  if (!owner) return;
  const entity = SYNC_ENTITIES.find(item => item.local === localTable);
  if (!entity) return;

  const cloudTable = entity.cloud as PendingSyncItem['table'];
  const payload = action === 'upsert' && row ? entity.toCloud(owner, row) : null;
  const key = entityKey(entity.cloud, id);
  const existingBaseline = await database.syncBaselines.get(key);

  // Sync-safe baseline handling:
  // - Never overwrite an existing server revision with 0 (prevents false CAS conflicts).
  // - If restoring a previously deleted record (tombstone), mark allowRestore: true.
  if (!existingBaseline) {
    await database.syncBaselines.put({
      key,
      table: entity.cloud,
      entityId: id,
      localKey: id,
      revision: 0,
      deleted: false,
      fingerprint: payload ? syncFingerprint(payload) : null,
      allowRestore: action === 'upsert',
    });
  } else if (action === 'upsert' && existingBaseline.deleted) {
    await database.syncBaselines.put({
      ...existingBaseline,
      allowRestore: true,
    });
  }

  await database.pendingSync
    .where('[userId+table+entityId]')
    .equals([owner, cloudTable, id])
    .delete();

  await database.pendingSync.add({
    table: cloudTable,
    entityId: id,
    userId: owner,
    action,
    data: payload,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
    expectedRevision: existingBaseline?.revision,
  });
}

export async function importKitchenBackup(
  jsonText: string,
  mode: KitchenImportMode = 'add-missing',
  options?: { database?: RoutineDatabase; owner?: string | null; skipSafetySnapshot?: boolean }
): Promise<KitchenImportResult> {
  const database = options?.database ?? db;
  const owner = options?.owner !== undefined ? options.owner : defaultOwner();

  try {
    const backup = parseKitchenBackup(jsonText);
    const plan = await buildImportPlan(backup, mode, database);

    // Save a local safety snapshot before mutating anything.
    if (!options?.skipSafetySnapshot && typeof workspaceStorage !== 'undefined') {
      try {
        workspaceStorage.setItem(KITCHEN_SAFETY_BACKUP_KEY, await exportKitchenBackup(database));
      } catch {
        // Non-fatal if storage quota is full; proceed only if non-destructive mode.
        if (mode === 'replace-kitchen') {
          throw new Error('تعذر حفظ نسخة أمان قبل الاستبدال الكامل.');
        }
      }
    }

    await database.transaction(
      'rw',
      [
        database.householdItems,
        database.inventoryItems,
        database.recipes,
        database.shoppingItems,
        database.stockReceipts,
        database.syncBaselines,
        database.pendingSync,
      ],
      async () => {
        const applyTable = async <T extends { id: string }>(
          localName: keyof KitchenBackupPayload['data'],
          ops: PlannedTableOps<T>
        ) => {
          const table = database.table(localName);
          if (ops.toDeleteIds.length) {
            await table.bulkDelete(ops.toDeleteIds);
            for (const delId of ops.toDeleteIds) {
              await queueKitchenMutationTx(database, localName, delId, null, 'delete', owner);
            }
          }
          if (ops.toPut.length) {
            await table.bulkPut(ops.toPut);
            for (const row of ops.toPut) {
              await queueKitchenMutationTx(
                database,
                localName,
                row.id,
                row as unknown as Record<string, unknown>,
                'upsert',
                owner
              );
            }
          }
        };

        // Apply in dependency order: catalog -> batches -> recipes -> shopping -> receipts
        await applyTable('householdItems', plan.householdItems);
        await applyTable('inventoryItems', plan.inventoryItems);
        await applyTable('recipes', plan.recipes);
        await applyTable('shoppingItems', plan.shoppingItems);
        await applyTable('stockReceipts', plan.stockReceipts);
      }
    );

    const added =
      plan.householdItems.willAdd +
      plan.inventoryItems.willAdd +
      plan.recipes.willAdd +
      plan.shoppingItems.willAdd +
      plan.stockReceipts.willAdd;
    const updated =
      plan.householdItems.willUpdate +
      plan.inventoryItems.willUpdate +
      plan.recipes.willUpdate +
      plan.shoppingItems.willUpdate +
      plan.stockReceipts.willUpdate;
    const skipped =
      plan.householdItems.unchanged +
      plan.inventoryItems.unchanged +
      plan.recipes.unchanged +
      plan.shoppingItems.unchanged +
      plan.stockReceipts.unchanged;

    return {
      success: true,
      message:
        added === 0 && updated === 0
          ? 'كل بيانات الملف موجودة بالفعل، لم يتم تعديل أي سجل.'
          : `تم الاستيراد بنجاح: +${added} جديد، ${updated} محدّث، ${skipped} بدون تغيير.`,
      added,
      updated,
      skipped,
      remappedCatalogItems: plan.householdItems.remappedByName ?? 0,
    };
  } catch (error: unknown) {
    return {
      success: false,
      message: `فشل استيراد نسخة المطبخ: ${error instanceof Error ? error.message : 'خطأ غير متوقع'}`,
      added: 0,
      updated: 0,
      skipped: 0,
      remappedCatalogItems: 0,
    };
  }
}
