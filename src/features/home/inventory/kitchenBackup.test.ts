import { RoutineDatabase } from '../../../db/database';
import { entityKey } from '../../../db/syncEntities';
import {
  exportInventoryCsv,
  exportKitchenBackup,
  importKitchenBackup,
  previewKitchenBackup,
} from './kitchenBackup';
import type { HouseholdItem } from './householdItemModel';
import type { InventoryItem } from './inventoryModel';
import type { StockReceipt } from '../shopping/shoppingModel';

interface TestResult {
  name: string;
  passed: boolean;
}

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

async function runCase(name: string, fn: () => Promise<void>): Promise<TestResult> {
  try {
    await fn();
    return { name, passed: true };
  } catch (error) {
    console.error(`FAIL ${name}:`, error);
    return { name, passed: false };
  }
}

const makeCatalog = (overrides: Partial<HouseholdItem> = {}): HouseholdItem => ({
  id: 'hi_1',
  name: 'لبن',
  normalizedName: 'لبن',
  category: 'ألبان',
  defaultUnit: 'لتر',
  lowThreshold: 1,
  targetQuantity: 4,
  estimatedUnitPrice: 45,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const makeBatch = (overrides: Partial<InventoryItem> = {}): InventoryItem => ({
  id: 'inv_1',
  householdItemId: 'hi_1',
  brand: 'جهينة',
  name: 'لبن',
  category: 'ألبان',
  location: 'الثلاجة',
  quantity: 2,
  unit: 'لتر',
  state: 'available',
  approximate: false,
  packageSize: null,
  packageUnit: '',
  expiresOn: '2026-12-20',
  useFirst: false,
  lowThreshold: 1,
  notes: '',
  lastCountedAt: '2026-12-01T10:00:00.000Z',
  history: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const makeReceipt = (overrides: Partial<StockReceipt> = {}): StockReceipt => ({
  id: 'rec_1',
  operationId: 'op_1',
  shoppingItemId: 'shop_1',
  inventoryItemId: 'inv_1',
  quantityAdded: 2,
  unit: 'لتر',
  location: 'الثلاجة',
  expiresOn: '2026-12-20',
  totalCost: 90,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

export async function runKitchenBackupTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];

  results.push(
    await runCase('kitchen backup: exports JSON + Arabic CSV and does not touch other spaces', async () => {
      const testDb = new RoutineDatabase(`KitchenBackupTest_1_${Date.now()}`);
      try {
        await testDb.householdItems.put(makeCatalog());
        await testDb.inventoryItems.put(makeBatch());
        await testDb.tasks.put({
          id: 't_keep',
          spaceId: 'work',
          title: 'مهمة عمل يجب ألا تتأثر',
          isCompleted: false,
          priority: 'high',
          createdAt: '2026-12-01T10:00:00.000Z',
        });

        const json = await exportKitchenBackup(testDb);
        const csv = await exportInventoryCsv(testDb);
        assert(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM for Arabic Excel');
        assert(csv.includes('جهينة') && csv.includes('لبن'), 'CSV must include item name and brand');

        // Wipe kitchen and restore in replace-kitchen mode
        await testDb.inventoryItems.clear();
        await testDb.householdItems.clear();
        const res = await importKitchenBackup(json, 'replace-kitchen', {
          database: testDb,
          owner: null,
          skipSafetySnapshot: true,
        });
        assert(res.success, `Import failed: ${res.message}`);
        assert((await testDb.inventoryItems.count()) === 1, 'Expected 1 restored batch');
        assert((await testDb.tasks.get('t_keep')) !== undefined, 'Work task must remain untouched');
      } finally {
        await testDb.delete();
      }
    })
  );

  results.push(
    await runCase('kitchen backup: remaps householdItemId by normalizedName without ConstraintError', async () => {
      const srcDb = new RoutineDatabase(`KitchenBackupSrc_2_${Date.now()}`);
      const dstDb = new RoutineDatabase(`KitchenBackupDst_2_${Date.now()}`);
      try {
        await srcDb.householdItems.put(makeCatalog({ id: 'hi_old' }));
        await srcDb.inventoryItems.put(makeBatch({ id: 'inv_old', householdItemId: 'hi_old', location: 'الديب فريزر' }));
        await srcDb.stockReceipts.put(makeReceipt({ id: 'rec_old', operationId: 'op_same', inventoryItemId: 'inv_old' }));
        const json = await exportKitchenBackup(srcDb);

        // Destination already has "لبن" under a DIFFERENT ID + same operationId receipt
        await dstDb.householdItems.put(makeCatalog({ id: 'hi_local' }));
        await dstDb.stockReceipts.put(makeReceipt({ id: 'rec_local', operationId: 'op_same', inventoryItemId: 'inv_other' }));

        const preview = await previewKitchenBackup(json, 'add-missing', dstDb);
        assert(preview.remappedCatalogItems === 1, 'Expected 1 remapped catalog item');
        assert(preview.tables.find(t => t.key === 'stockReceipts')?.willAdd === 0, 'Duplicate operationId must be skipped');

        const res = await importKitchenBackup(json, 'add-missing', {
          database: dstDb,
          owner: null,
          skipSafetySnapshot: true,
        });
        assert(res.success, `Expected conflict-free import, got: ${res.message}`);
        assert((await dstDb.householdItems.count()) === 1, 'Catalog must not duplicate normalizedName');
        const importedBatch = await dstDb.inventoryItems.get('inv_old');
        assert(importedBatch?.householdItemId === 'hi_local', 'Batch must remap FK to existing local householdItemId');
        assert((await dstDb.stockReceipts.count()) === 1, 'Duplicate stockReceipt operationId must be skipped');
      } finally {
        await srcDb.delete();
        await dstDb.delete();
      }
    })
  );

  results.push(
    await runCase('kitchen backup: merge-newest updates older records and keeps newer local edits', async () => {
      const srcDb = new RoutineDatabase(`KitchenBackupSrc_3_${Date.now()}`);
      const dstDb = new RoutineDatabase(`KitchenBackupDst_3_${Date.now()}`);
      try {
        await srcDb.householdItems.put(makeCatalog({ id: 'hi_1' }));
        await srcDb.inventoryItems.put(
          makeBatch({ id: 'inv_1', quantity: 5, updatedAt: '2026-12-10T10:00:00.000Z' })
        );
        await srcDb.inventoryItems.put(
          makeBatch({ id: 'inv_2', location: 'التموين', quantity: 1, updatedAt: '2026-12-01T10:00:00.000Z' })
        );
        const json = await exportKitchenBackup(srcDb);

        await dstDb.householdItems.put(makeCatalog({ id: 'hi_1' }));
        // inv_1 is older locally -> should update to 5
        await dstDb.inventoryItems.put(
          makeBatch({ id: 'inv_1', quantity: 2, updatedAt: '2026-12-02T10:00:00.000Z' })
        );
        // inv_2 is newer locally -> should keep 9
        await dstDb.inventoryItems.put(
          makeBatch({ id: 'inv_2', location: 'التموين', quantity: 9, updatedAt: '2026-12-12T10:00:00.000Z' })
        );

        const res = await importKitchenBackup(json, 'merge-newest', {
          database: dstDb,
          owner: null,
          skipSafetySnapshot: true,
        });
        assert(res.success, `Merge failed: ${res.message}`);
        assert((await dstDb.inventoryItems.get('inv_1'))?.quantity === 5, 'Older local batch should update');
        assert((await dstDb.inventoryItems.get('inv_2'))?.quantity === 9, 'Newer local batch should be preserved');
      } finally {
        await srcDb.delete();
        await dstDb.delete();
      }
    })
  );

  results.push(
    await runCase('kitchen backup: sync-safe restore preserves server revision and marks allowRestore on tombstones', async () => {
      const srcDb = new RoutineDatabase(`KitchenBackupSrc_4_${Date.now()}`);
      const dstDb = new RoutineDatabase(`KitchenBackupDst_4_${Date.now()}`);
      try {
        await srcDb.householdItems.put(makeCatalog({ id: 'hi_1' }));
        await srcDb.inventoryItems.put(makeBatch({ id: 'inv_1' }));
        const json = await exportKitchenBackup(srcDb);

        // Simulate a previously deleted cloud tombstone at revision 5
        const key = entityKey('inventory_items', 'inv_1');
        await dstDb.syncBaselines.put({
          key,
          table: 'inventory_items',
          entityId: 'inv_1',
          localKey: 'inv_1',
          revision: 5,
          deleted: true,
          fingerprint: null,
        });

        const res = await importKitchenBackup(json, 'add-missing', {
          database: dstDb,
          owner: 'user_abc',
          skipSafetySnapshot: true,
        });
        assert(res.success, `Sync-safe import failed: ${res.message}`);

        const baseline = await dstDb.syncBaselines.get(key);
        assert(baseline?.revision === 5, 'Must preserve existing cloud revision 5 (not reset to 0)');
        assert(baseline?.allowRestore === true, 'Must set allowRestore=true on restored tombstone');

        const queued = await dstDb.pendingSync
          .where('[userId+table+entityId]')
          .equals(['user_abc', 'inventory_items', 'inv_1'])
          .first();
        assert(queued !== undefined, 'Imported record must be queued in pendingSync');
        assert(queued?.expectedRevision === 5, 'Pending mutation must carry expectedRevision=5');
      } finally {
        await srcDb.delete();
        await dstDb.delete();
      }
    })
  );

  return results;
}
