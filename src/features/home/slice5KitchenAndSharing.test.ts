import { RoutineDatabase } from '../../db/database';
import {
  cleanHouseholdItem,
  summarizeHouseholdCatalog,
  type HouseholdItem,
} from './inventory/householdItemModel';
import { saveHouseholdItem } from './inventory/householdItemRepository';
import { saveInventoryBatch } from './inventory/inventoryRepository';
import { emptyInventory } from './inventory/inventoryModel';
import { evaluateRecipeMatch, type Recipe } from './recipes/recipeModel';
import {
  addRecipeIngredientsToShopping,
  addShortagesFromInventoryToShopping,
  receiveShoppingToInventory,
} from './shopping/shoppingRepository';
import {
  assertSharePrivacyGuard,
  validateShareGrantRecord,
  type ShareGrant,
} from './sharing/shareModel';
import {
  createShareInvite,
  respondToShareInvite,
  revokeShareGrant,
  updateShareGrantPermission,
} from './sharing/shareRepository';

export async function runSlice5Tests(): Promise<Array<{ name: string; passed: boolean }>> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  let serial = 0;

  const makeDb = async () => {
    const db = new RoutineDatabase(`test_slice5_${Date.now()}_${++serial}`);
    await db.open();
    return db;
  };

  // 1. HOUSEHOLD_ITEM separation + Par Level + Estimated Cost + Branded Batch Receiving
  {
    const db = await makeDb();
    try {
      const [b1] = await saveInventoryBatch(
        [{ mode: 'count', draft: { ...emptyInventory(), name: 'لبن', brand: 'جهينة', quantity: 1, unit: 'لتر', location: 'الثلاجة', state: 'available' } }],
        db,
        null
      );
      const [b2] = await saveInventoryBatch(
        [{ mode: 'count', draft: { ...emptyInventory(), name: 'لبن', brand: 'المراعي', quantity: 1, unit: 'لتر', location: 'الثلاجة', state: 'available' } }],
        db,
        null
      );
      const catalogItem = b1.householdItemId ? await db.householdItems.get(b1.householdItemId) : undefined;
      check(
        'slice5: separates HOUSEHOLD_ITEM catalog from branded INVENTORY_BATCH rows',
        Boolean(b1.householdItemId && b1.householdItemId === b2.householdItemId && catalogItem && b1.brand === 'جهينة' && b2.brand === 'المراعي')
      );

      await saveHouseholdItem(
        {
          name: catalogItem!.name,
          category: 'ألبان',
          defaultUnit: 'لتر',
          lowThreshold: 2,
          targetQuantity: 5,
          estimatedUnitPrice: 40,
        },
        catalogItem,
        db,
        null
      );

      const [allCatalog, allBatches] = await Promise.all([
        db.householdItems.toArray(),
        db.inventoryItems.toArray(),
      ]);
      const overview = summarizeHouseholdCatalog(allCatalog, allBatches, '2026-12-12');
      const milk = overview.summaries[0];
      check(
        'slice5: Par Level aggregates all brand batches and computes deficit + estimated cost',
        overview.summaries.length === 1 &&
          milk.totalQuantity === 2 &&
          milk.deficit === 3 &&
          milk.isBelowPar &&
          milk.estimatedRestockCost === 120 &&
          overview.totalEstimatedShortageCost === 120
      );

      const { added } = await addShortagesFromInventoryToShopping(allBatches, '2026-12-12', db, '');
      const shopItems = await db.shoppingItems.toArray();
      const received = await receiveShoppingToInventory(
        {
          shoppingItemId: shopItems[0].id,
          operationId: 'op-par-1',
          quantityAdded: 3,
          unit: 'لتر',
          location: 'الثلاجة',
          brand: 'المراعي',
          totalCost: 125,
        },
        db,
        'user-1'
      );
      check(
        'slice5: Par Level shortage transfers exact deficit to shopping and records totalCost + brand on receive',
        added === 1 &&
          shopItems[0].quantityNeeded === 3 &&
          shopItems[0].householdItemId === b1.householdItemId &&
          received.receipt.totalCost === 125 &&
          received.receipt.receivedByUserId === 'user-1' &&
          received.inventoryItem.brand === 'المراعي'
      );

      let rejectedEmpty = false;
      try {
        cleanHouseholdItem({
          name: '   ',
          category: '',
          defaultUnit: '',
          lowThreshold: null,
          targetQuantity: null,
          estimatedUnitPrice: null,
        });
      } catch {
        rejectedEmpty = true;
      }
      check('slice5: rejects empty HOUSEHOLD_ITEM name', rejectedEmpty);
    } finally {
      await db.delete();
    }
  }

  // 2. 70%+ Smart Recipe Matching & Missing-Only Shopping Add
  {
    const db = await makeDb();
    try {
      const catalog: HouseholdItem[] = [
        {
          id: 'hi-pasta',
          name: 'مكرونة',
          normalizedName: 'مكرونه',
          category: 'بقوليات',
          defaultUnit: 'كيس',
          lowThreshold: 1,
          targetQuantity: 3,
          estimatedUnitPrice: 25,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 'hi-meat',
          name: 'لحمة مفرومة',
          normalizedName: 'لحمه مفرومه',
          category: 'لحوم',
          defaultUnit: 'كيلو',
          lowThreshold: null,
          targetQuantity: null,
          estimatedUnitPrice: null,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ];
      const batches = [
        { householdItemId: 'hi-pasta', name: 'مكرونة', quantity: 2, state: 'available' as const, expiresOn: null },
        { householdItemId: 'hi-meat', name: 'لحمة مفرومة', quantity: 0.5, state: 'available' as const, expiresOn: null },
        { householdItemId: null, name: 'دقيق', quantity: 1, state: 'available' as const, expiresOn: null },
        { householdItemId: null, name: 'سمنة', quantity: 1, state: 'available' as const, expiresOn: null },
        { householdItemId: null, name: 'لبن', quantity: 1, state: 'available' as const, expiresOn: '2026-12-01' },
      ];
      const recipe: Recipe = {
        id: 'rec-bechamel',
        title: 'مكرونة بشاميل',
        mealTypes: ['lunch'],
        ingredients: [
          { name: 'مكرونة قلم', quantity: 'كيس', householdItemId: 'hi-pasta', isEssential: true },
          { name: 'لحمة مفرومة', quantity: 'نصف كيلو', householdItemId: 'hi-meat', isEssential: true },
          { name: 'دقيق', quantity: '3 ملاعق', isEssential: true },
          { name: 'سمنة', quantity: 'ملعقتين', isEssential: true },
          { name: 'لبن', quantity: 'لتر', isEssential: true },
        ],
        steps: [],
        notes: '',
        imageUrl: '',
        videoUrl: '',
        durationMinutes: 45,
        servings: 4,
        isFavorite: true,
        isLight: false,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      };

      const match = evaluateRecipeMatch(recipe, batches, catalog, '2026-12-12');
      const { added } = await addRecipeIngredientsToShopping(recipe, db, '', match.missingIngredients);
      const shopRows = await db.shoppingItems.toArray();
      check(
        'slice5: 70%+ recipe matching excludes expired batches and adds only missing ingredients to shopping',
        match.matchedCount === 4 &&
          match.totalCount === 5 &&
          match.matchPercent === 80 &&
          match.isReady70Plus &&
          !match.isFullMatch &&
          added === 1 &&
          shopRows.length === 1 &&
          shopRows[0].title === 'لبن' &&
          shopRows[0].sourceRecipeId === 'rec-bechamel'
      );
    } finally {
      await db.delete();
    }
  }

  // 3. Spousal Sharing (SHARE_GRANT) & Privacy Guard
  {
    const db = await makeDb();
    try {
      let blockedCount = 0;
      for (const space of ['health', 'worship', 'finance', 'today']) {
        try {
          assertSharePrivacyGuard(space);
        } catch {
          blockedCount++;
        }
        try {
          await createShareInvite(
            { invitedEmail: 'partner@example.com', userSpaceId: space, sectionScope: 'all', permission: 'view' },
            db,
            'owner-1'
          );
        } catch {
          blockedCount++;
        }
      }
      check('slice5: Privacy Guard blocks sharing of health, worship, finance, and today spaces', blockedCount === 8);

      let selfRejected = false;
      try {
        const bad: ShareGrant = {
          id: 'sg-self',
          invitedByUserId: 'u1',
          sharedWithUserId: 'u1',
          invitedEmail: 'u1@example.com',
          userSpaceId: 'home',
          taskId: null,
          projectId: null,
          goalPlanId: null,
          sectionScope: 'shopping',
          permission: 'edit',
          status: 'pending',
          invitedAt: '2026-12-12T10:00:00Z',
          respondedAt: null,
          revokedAt: null,
        };
        validateShareGrantRecord(bad);
      } catch {
        selfRejected = true;
      }

      const grant = await createShareInvite(
        {
          invitedEmail: 'Wife@Example.com',
          partnerDisplayName: 'زوجتي',
          userSpaceId: 'home',
          sectionScope: 'shopping',
          permission: 'view',
        },
        db,
        'husband-1'
      );

      let duplicateBlocked = false;
      try {
        await createShareInvite(
          { invitedEmail: 'wife@example.com', userSpaceId: 'home', sectionScope: 'shopping', permission: 'edit' },
          db,
          'husband-1'
        );
      } catch {
        duplicateBlocked = true;
      }

      const accepted = await respondToShareInvite(grant.id, 'accepted', 'wife-2', db, 'wife-2');
      const upgraded = await updateShareGrantPermission(grant.id, 'edit', db, 'husband-1');
      const revoked = await revokeShareGrant(grant.id, db, 'husband-1');

      const taskShare1 = await createShareInvite(
        { invitedEmail: 'friend@example.com', userSpaceId: null, taskId: 'task-a', sectionScope: 'all', permission: 'edit' },
        db,
        'husband-1'
      );
      const taskShare2 = await createShareInvite(
        { invitedEmail: 'friend@example.com', userSpaceId: null, taskId: 'task-b', sectionScope: 'all', permission: 'view' },
        db,
        'husband-1'
      );

      check(
        'slice5: SHARE_GRANT enforces self-share/duplicate guards, per-task sharing, and full invite->accept->edit->revoke lifecycle',
        selfRejected &&
          duplicateBlocked &&
          grant.invitedEmail === 'wife@example.com' &&
          accepted.status === 'accepted' &&
          accepted.sharedWithUserId === 'wife-2' &&
          upgraded.permission === 'edit' &&
          revoked.status === 'revoked' &&
          Boolean(revoked.revokedAt) &&
          taskShare1.taskId === 'task-a' &&
          taskShare2.taskId === 'task-b'
      );
    } finally {
      await db.delete();
    }
  }

  return results;
}
