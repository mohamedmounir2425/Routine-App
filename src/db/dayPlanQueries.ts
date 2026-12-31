import { db } from './database';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { syncSingleDayPlan } from './syncEngine';
import { DayPlan, DayPlanSelectedItem } from '../types';
import { getLocalDateString, parseLocalDate } from '../utils/dateUtils';

export type DayPlanSelectedItemInput =
  | {
      refKey: string;
      sourceType: 'task';
      taskId: string;
      isEssential?: boolean;
    }
  | {
      refKey: string;
      sourceType: 'project_step';
      projectId: string;
      stepId: string;
      isEssential?: boolean;
    }
  | {
      refKey: string;
      sourceType: 'routine_occurrence';
      taskId: string;
      occurrenceDate: string;
      isEssential?: boolean;
    };

export function buildTaskRefKey(taskId: string): string {
  return `task:${taskId}`;
}

export function buildProjectStepRefKey(projectId: string, stepId: string): string {
  return `project_step:${projectId}:${stepId}`;
}

export function buildRoutineOccurrenceRefKey(taskId: string, occurrenceDate: string): string {
  return `routine_occurrence:${taskId}:${occurrenceDate}`;
}

function validateDayPlanDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || getLocalDateString(parseLocalDate(date)) !== date) {
    throw new Error('Invalid day plan date');
  }
}

export function normalizeDayPlan(plan: DayPlan): DayPlan {
  const nowIso = plan.updatedAt || new Date().toISOString();
  const essentialSet = new Set(
    Array.isArray(plan.essentialTaskIds)
      ? plan.essentialTaskIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : []
  );

  const rawItems = Array.isArray(plan.selectedItems) ? [...plan.selectedItems] : [];
  rawItems.sort((a, b) => (Number.isFinite(a.position) ? a.position : 0) - (Number.isFinite(b.position) ? b.position : 0));

  const byRefKey = new Map<string, DayPlanSelectedItem>();
  for (const item of rawItems) {
    if (!item || typeof item.refKey !== 'string' || !item.refKey.trim()) continue;
    const isTaskEssential =
      (item.sourceType === 'task' || item.sourceType === 'routine_occurrence') &&
      (Boolean(item.isEssential) || essentialSet.has(item.taskId));
    if (isTaskEssential && (item.sourceType === 'task' || item.sourceType === 'routine_occurrence')) {
      essentialSet.add(item.taskId);
    }
    const existing = byRefKey.get(item.refKey);
    if (!existing) {
      byRefKey.set(item.refKey, {
        ...item,
        ...(isTaskEssential ? { isEssential: true } : item.isEssential !== undefined ? { isEssential: Boolean(item.isEssential) } : {}),
        addedAt: typeof item.addedAt === 'string' && item.addedAt ? item.addedAt : nowIso,
        position: byRefKey.size,
      });
    } else if (isTaskEssential || item.isEssential) {
      byRefKey.set(item.refKey, { ...existing, isEssential: true });
    }
  }

  for (const taskId of essentialSet) {
    const taskRef = buildTaskRefKey(taskId);
    const routineRef = buildRoutineOccurrenceRefKey(taskId, plan.date);
    if (!byRefKey.has(taskRef) && !byRefKey.has(routineRef)) {
      byRefKey.set(taskRef, {
        refKey: taskRef,
        sourceType: 'task',
        taskId,
        position: byRefKey.size,
        isEssential: true,
        addedAt: nowIso,
      });
    }
  }

  const selectedItems = Array.from(byRefKey.values()).map((item, idx) => ({
    ...item,
    position: idx,
  }));

  return {
    ...plan,
    essentialTaskIds: Array.from(essentialSet),
    selectedItems,
    updatedAt: nowIso,
  };
}

export function isItemSelectedForDay(plan: DayPlan | undefined, refKey: string): boolean {
  if (!plan || !refKey) return false;
  const normalized = normalizeDayPlan(plan);
  return (normalized.selectedItems || []).some((item) => item.refKey === refKey);
}

export async function getDayPlan(date = getLocalDateString()): Promise<DayPlan | undefined> {
  const existing = await db.dayPlans.get(date);
  return existing ? normalizeDayPlan(existing) : undefined;
}

function syncDayPlanInBackground(plan: DayPlan): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      if (session?.user) await syncSingleDayPlan(session.user.id, plan);
    })
    .catch((error) => console.warn('Day plan sync could not start:', error));
}

export async function saveDayPlan(plan: DayPlan): Promise<DayPlan> {
  validateDayPlanDate(plan.date);
  if (
    !Number.isInteger(plan.availableMinutes) ||
    plan.availableMinutes < 0 ||
    plan.availableMinutes > 1440 ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(plan.endTime)
  ) {
    throw new Error('Invalid day plan');
  }

  const existing = plan.selectedItems === undefined ? await db.dayPlans.get(plan.date) : undefined;
  const newEssentials = new Set(plan.essentialTaskIds || []);
  let mergedSelectedItems = plan.selectedItems;

  if (mergedSelectedItems === undefined && existing?.selectedItems) {
    mergedSelectedItems = existing.selectedItems
      .filter((item) => {
        if ((item.sourceType === 'task' || item.sourceType === 'routine_occurrence') && item.isEssential && !newEssentials.has(item.taskId)) {
          return false;
        }
        return true;
      })
      .map((item) => {
        if (item.sourceType === 'task' || item.sourceType === 'routine_occurrence') {
          return { ...item, isEssential: newEssentials.has(item.taskId) };
        }
        return item;
      });
  }

  const normalized = normalizeDayPlan({
    ...plan,
    selectedItems: mergedSelectedItems,
    updatedAt: new Date().toISOString(),
  });

  await db.dayPlans.put(normalized);
  syncDayPlanInBackground(normalized);
  return normalized;
}

export interface DayPlanDefaultOptions {
  availableMinutes?: number;
  endTime?: string;
}

const DEFAULT_DAY_PLAN_AVAILABLE_MINUTES = 120;
const DEFAULT_DAY_PLAN_END_TIME = '22:00';

function resolveDefaultPlanFields(defaults?: DayPlanDefaultOptions): {
  availableMinutes: number;
  endTime: string;
} {
  const rawMinutes = defaults?.availableMinutes;
  const availableMinutes =
    typeof rawMinutes === 'number' && Number.isInteger(rawMinutes) && rawMinutes >= 0 && rawMinutes <= 1440
      ? rawMinutes
      : DEFAULT_DAY_PLAN_AVAILABLE_MINUTES;
  const rawEndTime = defaults?.endTime;
  const endTime =
    typeof rawEndTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawEndTime)
      ? rawEndTime
      : DEFAULT_DAY_PLAN_END_TIME;
  return { availableMinutes, endTime };
}

function validateDayPlanItemInput(date: string, item: DayPlanSelectedItemInput): void {
  if (item.sourceType === 'task' && item.refKey !== buildTaskRefKey(item.taskId)) {
    throw new Error('Invalid task refKey');
  }
  if (item.sourceType === 'project_step' && item.refKey !== buildProjectStepRefKey(item.projectId, item.stepId)) {
    throw new Error('Invalid project_step refKey');
  }
  if (
    item.sourceType === 'routine_occurrence' &&
    (item.occurrenceDate !== date || item.refKey !== buildRoutineOccurrenceRefKey(item.taskId, item.occurrenceDate))
  ) {
    throw new Error('Invalid routine_occurrence refKey');
  }
}

function createEmptyDayPlan(date: string, defaults?: DayPlanDefaultOptions): DayPlan {
  const { availableMinutes, endTime } = resolveDefaultPlanFields(defaults);
  return {
    date,
    availableMinutes,
    endTime,
    essentialTaskIds: [],
    selectedItems: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure helper that reorders only the items whose refKeys appear in `orderedSubsetRefKeys`
 * while keeping every non-subset item anchored at its exact original slot index.
 */
export function computeReorderedSubsetRefKeys(
  currentItems: DayPlanSelectedItem[],
  orderedSubsetRefKeys: string[]
): string[] {
  const sorted = [...currentItems].sort(
    (a, b) => (Number.isFinite(a.position) ? a.position : 0) - (Number.isFinite(b.position) ? b.position : 0)
  );
  const subsetSet = new Set(orderedSubsetRefKeys);
  const presentKeys = new Set(sorted.map((item) => item.refKey));

  const slotIndices: number[] = [];
  const omittedSubsetKeys: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (subsetSet.has(sorted[i].refKey)) {
      slotIndices.push(i);
    }
  }

  const nextSubsetOrder: string[] = [];
  const seen = new Set<string>();
  for (const key of orderedSubsetRefKeys) {
    if (presentKeys.has(key) && !seen.has(key)) {
      nextSubsetOrder.push(key);
      seen.add(key);
    }
  }
  for (const idx of slotIndices) {
    const key = sorted[idx].refKey;
    if (!seen.has(key)) {
      omittedSubsetKeys.push(key);
      seen.add(key);
    }
  }
  const finalSubset = [...nextSubsetOrder, ...omittedSubsetKeys];

  const result = sorted.map((item) => item.refKey);
  for (let i = 0; i < slotIndices.length; i += 1) {
    if (i < finalSubset.length) {
      result[slotIndices[i]] = finalSubset[i];
    }
  }
  return result;
}

export async function addItemToDayPlan(
  date: string,
  item: DayPlanSelectedItemInput,
  defaults?: DayPlanDefaultOptions
): Promise<DayPlan> {
  return addItemsToDayPlan(date, [item], defaults);
}

export async function addItemsToDayPlan(
  date: string,
  items: DayPlanSelectedItemInput[],
  defaults?: DayPlanDefaultOptions
): Promise<DayPlan> {
  validateDayPlanDate(date);
  for (const item of items) {
    validateDayPlanItemInput(date, item);
  }

  const existingRaw = await db.dayPlans.get(date);
  const basePlan: DayPlan = existingRaw
    ? normalizeDayPlan(existingRaw)
    : createEmptyDayPlan(date, defaults);

  if (items.length === 0) {
    return basePlan;
  }

  const nowIso = new Date().toISOString();
  const currentItems = [...(basePlan.selectedItems || [])];
  const essentialTaskIds = new Set(basePlan.essentialTaskIds);

  for (const item of items) {
    const existingIdx = currentItems.findIndex((entry) => entry.refKey === item.refKey);
    if (existingIdx >= 0) {
      if (item.isEssential !== undefined) {
        currentItems[existingIdx] = { ...currentItems[existingIdx], isEssential: item.isEssential };
      }
    } else {
      currentItems.push({
        ...item,
        position: currentItems.length,
        addedAt: nowIso,
      } as DayPlanSelectedItem);
    }

    if (item.isEssential && (item.sourceType === 'task' || item.sourceType === 'routine_occurrence')) {
      essentialTaskIds.add(item.taskId);
    }
  }

  return saveDayPlan({
    ...basePlan,
    essentialTaskIds: Array.from(essentialTaskIds),
    selectedItems: currentItems,
    updatedAt: nowIso,
  });
}

export async function removeItemFromDayPlan(date: string, refKey: string): Promise<DayPlan> {
  return removeItemsFromDayPlan(date, [refKey]);
}

export async function removeItemsFromDayPlan(date: string, refKeys: string[]): Promise<DayPlan> {
  validateDayPlanDate(date);
  const existingRaw = await db.dayPlans.get(date);
  const basePlan: DayPlan = existingRaw
    ? normalizeDayPlan(existingRaw)
    : createEmptyDayPlan(date);

  if (refKeys.length === 0) {
    return basePlan;
  }

  const removeSet = new Set(refKeys);
  const removedTaskIds = new Set<string>();

  for (const entry of basePlan.selectedItems || []) {
    if (!removeSet.has(entry.refKey)) continue;
    if (entry.sourceType === 'task' || entry.sourceType === 'routine_occurrence') {
      removedTaskIds.add(entry.taskId);
    }
  }
  for (const refKey of removeSet) {
    if (refKey.startsWith('task:')) {
      removedTaskIds.add(refKey.slice('task:'.length));
    }
  }

  const remainingItems = (basePlan.selectedItems || [])
    .filter((entry) => !removeSet.has(entry.refKey))
    .map((entry, idx) => ({ ...entry, position: idx }));

  const remainingEssentials = (basePlan.essentialTaskIds || []).filter((id) => !removedTaskIds.has(id));

  return saveDayPlan({
    ...basePlan,
    essentialTaskIds: remainingEssentials,
    selectedItems: remainingItems,
    updatedAt: new Date().toISOString(),
  });
}

export async function toggleItemEssentialInDayPlan(
  date: string,
  refKey: string
): Promise<DayPlan> {
  validateDayPlanDate(date);
  const existingRaw = await db.dayPlans.get(date);
  if (!existingRaw) {
    return createEmptyDayPlan(date);
  }
  const basePlan = normalizeDayPlan(existingRaw);
  const currentItems = [...(basePlan.selectedItems || [])];
  const idx = currentItems.findIndex((entry) => entry.refKey === refKey);
  if (idx < 0) {
    return basePlan;
  }
  const target = currentItems[idx];
  const nextEssential = !target.isEssential;
  currentItems[idx] = { ...target, isEssential: nextEssential };

  const essentialTaskIds = new Set(basePlan.essentialTaskIds || []);
  if (target.sourceType === 'task' || target.sourceType === 'routine_occurrence') {
    if (nextEssential) {
      essentialTaskIds.add(target.taskId);
    } else {
      essentialTaskIds.delete(target.taskId);
    }
  }

  return saveDayPlan({
    ...basePlan,
    essentialTaskIds: Array.from(essentialTaskIds),
    selectedItems: currentItems,
    updatedAt: new Date().toISOString(),
  });
}

export async function reorderDayPlanItems(date: string, orderedRefKeys: string[]): Promise<DayPlan> {
  validateDayPlanDate(date);
  const existingRaw = await db.dayPlans.get(date);
  const basePlan: DayPlan = existingRaw
    ? normalizeDayPlan(existingRaw)
    : createEmptyDayPlan(date);

  const currentItems = [...(basePlan.selectedItems || [])];
  const byKey = new Map(currentItems.map((item) => [item.refKey, item]));
  const reordered: DayPlanSelectedItem[] = [];
  const seen = new Set<string>();

  for (const key of orderedRefKeys) {
    const found = byKey.get(key);
    if (found && !seen.has(key)) {
      reordered.push(found);
      seen.add(key);
    }
  }

  for (const item of currentItems) {
    if (!seen.has(item.refKey)) {
      reordered.push(item);
      seen.add(item.refKey);
    }
  }

  return saveDayPlan({
    ...basePlan,
    selectedItems: reordered.map((item, idx) => ({ ...item, position: idx })),
    updatedAt: new Date().toISOString(),
  });
}

export async function reorderDayPlanSubset(
  date: string,
  orderedSubsetRefKeys: string[]
): Promise<DayPlan> {
  validateDayPlanDate(date);
  const existingRaw = await db.dayPlans.get(date);
  if (!existingRaw) {
    return createEmptyDayPlan(date);
  }
  const normalized = normalizeDayPlan(existingRaw);
  const nextOrder = computeReorderedSubsetRefKeys(normalized.selectedItems || [], orderedSubsetRefKeys);
  return reorderDayPlanItems(date, nextOrder);
}

export async function getPreviousDayPlan(
  beforeDate: string,
  maxLookbackDays = 7
): Promise<DayPlan | undefined> {
  validateDayPlanDate(beforeDate);
  const limit = Math.max(1, Math.floor(maxLookbackDays));
  const baseDate = parseLocalDate(beforeDate);
  for (let offset = 1; offset <= limit; offset += 1) {
    const candidate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - offset);
    const dateStr = getLocalDateString(candidate);
    const raw = await db.dayPlans.get(dateStr);
    if (!raw) continue;
    const normalized = normalizeDayPlan(raw);
    if ((normalized.selectedItems?.length ?? 0) > 0) {
      return normalized;
    }
  }
  return undefined;
}
