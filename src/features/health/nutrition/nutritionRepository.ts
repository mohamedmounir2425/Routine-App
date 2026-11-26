import { db, type RoutineDatabase } from '../../../db/database';
import { CURRENT_WORKSPACE, workspaceGuard } from '../../../db/workspaceScope';
import { SYNC_ENTITIES, entityKey, syncFingerprint } from '../../../db/syncEntities';
import {
  cleanNutritionPlanDraft,
  assertNutritionPlanContent,
  computeNutritionWeeklySummary,
  emptyNutritionPlan,
  type NutritionAdherenceStatus,
  type NutritionDailyLog,
  type NutritionPlan,
  type NutritionPlanDraft,
  type WeightLog,
  type WeightUnit,
} from './nutritionModel';
import { getLocalDateString } from '../../../utils/dateUtils';

function assertCurrent(database: RoutineDatabase) {
  if (database === db && CURRENT_WORKSPACE !== 'guest') {
    workspaceGuard.assertAccount(CURRENT_WORKSPACE.slice(5));
  }
}

async function queueNutritionSync(
  database: RoutineDatabase,
  row: NutritionPlan,
  action: 'upsert' | 'delete',
  owner: string | null
) {
  if (!owner) return;
  const entity = SYNC_ENTITIES.find((item) => item.cloud === 'nutrition_plans');
  if (!entity) return;
  const payload = entity.toCloud(owner, row as unknown as Record<string, unknown>);
  const key = entityKey('nutrition_plans', row.id);
  if (!(await database.syncBaselines.get(key))) {
    await database.syncBaselines.put({
      key,
      table: 'nutrition_plans',
      entityId: row.id,
      localKey: row.id,
      revision: 0,
      deleted: false,
      fingerprint: syncFingerprint(payload),
    });
  }
  await database.pendingSync.where('[userId+table+entityId]').equals([owner, 'nutrition_plans', row.id]).delete();
  await database.pendingSync.add({
    table: 'nutrition_plans',
    entityId: row.id,
    userId: owner,
    action,
    data: action === 'upsert' ? payload : null,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  });
}

const ownerId = () => (CURRENT_WORKSPACE === 'guest' ? null : CURRENT_WORKSPACE.slice(5));

export async function getAllNutritionPlans(database: RoutineDatabase = db): Promise<NutritionPlan[]> {
  const all = await database.nutritionPlans.toArray();
  return all
    .filter((p) => !p.isArchived)
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export async function getActiveNutritionPlan(database: RoutineDatabase = db): Promise<NutritionPlan | null> {
  const all = await database.nutritionPlans.toArray();
  const active = all.find((p) => p.isActive && !p.isArchived);
  return active ?? null;
}

export async function saveNutritionPlan(
  draft: Partial<NutritionPlanDraft> & { name: string },
  original?: NutritionPlan,
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<NutritionPlan> {
  const merged: NutritionPlanDraft = {
    ...emptyNutritionPlan(),
    ...draft,
  };
  const cleaned = cleanNutritionPlanDraft(merged);
  assertNutritionPlanContent(cleaned);
  const now = new Date().toISOString();
  const id = original?.id ?? crypto.randomUUID();
  const row: NutritionPlan = {
    ...cleaned,
    id,
    dailyLogs: cleaned.dailyLogs.map((l) => ({ ...l, planId: id })),
    weightLogs: cleaned.weightLogs.map((w) => ({ ...w, planId: id })),
    createdAt: original?.createdAt ?? now,
    updatedAt: now,
  };

  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    if (original && syncFingerprint(await database.nutritionPlans.get(original.id)) !== syncFingerprint(original)) {
      throw new Error('النظام الغذائي اتعدل أثناء فتحه. افتح أحدث نسخة قبل الحفظ.');
    }

    if (row.isActive) {
      const others = (await database.nutritionPlans.toArray()).filter((p) => p.id !== row.id && p.isActive);
      for (const other of others) {
        const deactivated: NutritionPlan = { ...other, isActive: false, updatedAt: now };
        await database.nutritionPlans.put(deactivated);
        await queueNutritionSync(database, deactivated, 'upsert', owner);
      }
    }

    await database.nutritionPlans.put(row);
    await queueNutritionSync(database, row, 'upsert', owner);
  });

  return row;
}

export async function activateNutritionPlan(
  planId: string,
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<NutritionPlan> {
  const now = new Date().toISOString();
  let activatedPlan: NutritionPlan | null = null;

  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const target = await database.nutritionPlans.get(planId);
    if (!target) throw new Error('النظام الغذائي غير موجود.');

    const all = await database.nutritionPlans.toArray();
    for (const plan of all) {
      if (plan.id === planId) {
        activatedPlan = { ...plan, isActive: true, isArchived: false, updatedAt: now };
        await database.nutritionPlans.put(activatedPlan);
        await queueNutritionSync(database, activatedPlan, 'upsert', owner);
      } else if (plan.isActive) {
        const deactivated: NutritionPlan = { ...plan, isActive: false, updatedAt: now };
        await database.nutritionPlans.put(deactivated);
        await queueNutritionSync(database, deactivated, 'upsert', owner);
      }
    }
  });

  if (!activatedPlan) throw new Error('تعذر تفعيل النظام الغذائي.');
  return activatedPlan;
}

export async function deleteNutritionPlan(
  original: NutritionPlan,
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<void> {
  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    if (syncFingerprint(await database.nutritionPlans.get(original.id)) !== syncFingerprint(original)) {
      throw new Error('النظام الغذائي اتغير قبل الحذف.');
    }
    await queueNutritionSync(database, original, 'delete', owner);
    await database.nutritionPlans.delete(original.id);
  });
}

export async function logNutritionDailyAdherence(
  planId: string,
  status: NutritionAdherenceStatus,
  options?: {
    dateStr?: string;
    note?: string;
  },
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<NutritionDailyLog> {
  const date = options?.dateStr || getLocalDateString();
  const now = new Date().toISOString();
  let savedLog: NutritionDailyLog | null = null;

  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const plan = await database.nutritionPlans.get(planId);
    if (!plan) throw new Error('النظام الغذائي غير موجود.');

    const existingIdx = (plan.dailyLogs || []).findIndex((l) => l.date === date);
    const nextLogs = [...(plan.dailyLogs || [])];
    if (existingIdx >= 0) {
      const existing = nextLogs[existingIdx];
      savedLog = {
        ...existing,
        planId,
        date,
        status,
        note: options?.note !== undefined ? options.note.trim() || undefined : existing.note,
        updatedAt: now,
      };
      nextLogs[existingIdx] = savedLog;
    } else {
      savedLog = {
        id: `nlog-${planId}-${date}`,
        planId,
        date,
        status,
        note: options?.note?.trim() || undefined,
        updatedAt: now,
      };
      nextLogs.push(savedLog);
    }

    nextLogs.sort((a, b) => b.date.localeCompare(a.date));
    const updatedPlan: NutritionPlan = {
      ...plan,
      dailyLogs: nextLogs,
      updatedAt: now,
    };
    await database.nutritionPlans.put(updatedPlan);
    await queueNutritionSync(database, updatedPlan, 'upsert', owner);
  });

  return savedLog!;
}

export async function clearNutritionDailyAdherence(
  planId: string,
  dateStr: string = getLocalDateString(),
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const plan = await database.nutritionPlans.get(planId);
    if (!plan) return;
    const nextLogs = (plan.dailyLogs || []).filter((l) => l.date !== dateStr);
    const updatedPlan: NutritionPlan = {
      ...plan,
      dailyLogs: nextLogs,
      updatedAt: now,
    };
    await database.nutritionPlans.put(updatedPlan);
    await queueNutritionSync(database, updatedPlan, 'upsert', owner);
  });
}

export async function logWeightEntry(
  planId: string,
  entry: {
    id?: string;
    date?: string;
    weight: number;
    unit: WeightUnit;
    note?: string;
  },
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<WeightLog> {
  const weightVal = Number(entry.weight);
  if (!Number.isFinite(weightVal) || weightVal <= 0 || weightVal > 500) {
    throw new Error('يرجى إدخال قيمة وزن صحيحة.');
  }
  const date = entry.date || getLocalDateString();
  const now = new Date().toISOString();
  let savedEntry: WeightLog | null = null;

  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const plan = await database.nutritionPlans.get(planId);
    if (!plan) throw new Error('النظام الغذائي غير موجود.');

    const nextWeights = [...(plan.weightLogs || [])];
    const existingIdx = entry.id
      ? nextWeights.findIndex((w) => w.id === entry.id)
      : nextWeights.findIndex((w) => w.date === date);

    if (existingIdx >= 0) {
      savedEntry = {
        ...nextWeights[existingIdx],
        planId,
        date,
        weight: weightVal,
        unit: entry.unit === 'lb' ? 'lb' : 'kg',
        note: entry.note?.trim() || undefined,
        updatedAt: now,
      };
      nextWeights[existingIdx] = savedEntry;
    } else {
      savedEntry = {
        id: entry.id || `wlog-${planId}-${date}-${Date.now()}`,
        planId,
        date,
        weight: weightVal,
        unit: entry.unit === 'lb' ? 'lb' : 'kg',
        note: entry.note?.trim() || undefined,
        updatedAt: now,
      };
      nextWeights.push(savedEntry);
    }

    nextWeights.sort((a, b) => b.date.localeCompare(a.date));
    const updatedPlan: NutritionPlan = {
      ...plan,
      weightLogs: nextWeights,
      updatedAt: now,
    };
    await database.nutritionPlans.put(updatedPlan);
    await queueNutritionSync(database, updatedPlan, 'upsert', owner);
  });

  return savedEntry!;
}

export async function deleteWeightEntry(
  planId: string,
  entryId: string,
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const plan = await database.nutritionPlans.get(planId);
    if (!plan) return;
    const updatedPlan: NutritionPlan = {
      ...plan,
      weightLogs: (plan.weightLogs || []).filter((w) => w.id !== entryId),
      updatedAt: now,
    };
    await database.nutritionPlans.put(updatedPlan);
    await queueNutritionSync(database, updatedPlan, 'upsert', owner);
  });
}

export async function updateMealItemRecipeLink(
  planId: string,
  slotId: string,
  itemId: string,
  link: { recipeId: string | null; recipeTitleSnapshot?: string },
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<NutritionPlan> {
  const now = new Date().toISOString();
  let updated: NutritionPlan | null = null;

  await database.transaction('rw', [database.nutritionPlans, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const plan = await database.nutritionPlans.get(planId);
    if (!plan) throw new Error('النظام الغذائي غير موجود.');

    const nextMeals = (plan.meals || []).map((slot) => {
      if (slot.id !== slotId) return slot;
      return {
        ...slot,
        items: slot.items.map((item) => {
          if (item.id !== itemId) return item;
          // If unlinking a recipe and the item had no text, preserve the snapshot title as text so the meal is not lost.
          const fallbackText = !link.recipeId && !item.text.trim() && item.recipeTitleSnapshot
            ? item.recipeTitleSnapshot
            : item.text;
          return {
            ...item,
            text: fallbackText,
            recipeId: link.recipeId,
            recipeTitleSnapshot: link.recipeId ? (link.recipeTitleSnapshot || item.recipeTitleSnapshot) : undefined,
          };
        }),
      };
    });

    updated = {
      ...plan,
      meals: nextMeals,
      updatedAt: now,
    };
    await database.nutritionPlans.put(updated);
    await queueNutritionSync(database, updated, 'upsert', owner);
  });

  return updated!;
}

export async function upsertNutritionDailyLog(
  databaseOrPlanId: RoutineDatabase | string = db,
  planIdOrStatus: string | NutritionAdherenceStatus,
  statusOrDate?: NutritionAdherenceStatus | string,
  dateStrParam?: string
): Promise<NutritionDailyLog> {
  let targetDb: RoutineDatabase = db;
  let targetPlanId: string;
  let targetStatus: NutritionAdherenceStatus;
  let targetDate: string = getLocalDateString();

  if (typeof databaseOrPlanId === 'object' && databaseOrPlanId !== null && 'nutritionPlans' in databaseOrPlanId) {
    targetDb = databaseOrPlanId;
    targetPlanId = planIdOrStatus as string;
    targetStatus = statusOrDate as NutritionAdherenceStatus;
    if (dateStrParam) targetDate = dateStrParam;
  } else {
    targetPlanId = databaseOrPlanId as string;
    targetStatus = planIdOrStatus as NutritionAdherenceStatus;
    if (typeof statusOrDate === 'string') targetDate = statusOrDate;
  }

  return logNutritionDailyAdherence(targetPlanId, targetStatus, { dateStr: targetDate }, targetDb);
}

export interface ActiveNutritionDashboardSummary {
  plan: NutritionPlan & { title?: string };
  todayStatus: NutritionAdherenceStatus | 'unrecorded';
  summaryText: string;
  adherence7Days: {
    adhered: number;
    partial: number;
    not_adhered: number;
    unrecorded: number;
    rate: number;
  };
}

export async function getActiveNutritionDashboardSummary(
  database: RoutineDatabase = db,
  dateStr: string = getLocalDateString()
): Promise<ActiveNutritionDashboardSummary | null> {
  const activePlan = await getActiveNutritionPlan(database);
  if (!activePlan) return null;

  const weekly = computeNutritionWeeklySummary(activePlan, dateStr);
  const todayLog = (activePlan.dailyLogs || []).find((l) => l.date === dateStr);
  const mealsCount = (activePlan.meals || []).filter((s) => s.items && s.items.length > 0).length;

  const planTitle = activePlan.name || (activePlan as unknown as Record<string, string>).title || 'النظام الغذائي';
  const summaryText =
    activePlan.displayMode === 'meals'
      ? `${mealsCount} ${mealsCount === 1 ? 'وجبة محددة' : 'وجبات محددة'}`
      : (activePlan.writtenContent || 'نظام غذائي مكتوب').slice(0, 60);

  const planWithTitle: NutritionPlan & { title?: string } = {
    ...activePlan,
    title: planTitle,
  };

  return {
    plan: planWithTitle,
    todayStatus: todayLog ? todayLog.status : 'unrecorded',
    summaryText,
    adherence7Days: {
      adhered: weekly.adheredCount,
      partial: weekly.partialCount,
      not_adhered: weekly.notAdheredCount,
      unrecorded: weekly.unrecordedCount,
      rate: weekly.recordedCount > 0 ? Math.round((weekly.adheredCount / weekly.recordedCount) * 100) : 0,
    },
  };
}

