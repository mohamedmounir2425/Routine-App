import { db, type PendingSyncItem } from './database';
import { SYNC_ENTITIES, type SyncRow } from './syncEntities';
import { queueMutation } from './syncQueue';
import { CURRENT_WORKSPACE, workspaceStorage } from './workspaceScope';
import { getLocalDateString } from '../utils/dateUtils';
import { deleteLearningPacingPlan } from './learningPacingStore';
import type {
  LearningItem,
  LearningItemStatus,
  LearningItemType,
  LearningLog,
  LearningUnitLabel,
} from '../types/learning';

export const COURSES_IN_TODAY_KEY = 'worship_courses_in_today_v1';

function getCurrentUserId(): string | null {
  if (CURRENT_WORKSPACE.startsWith('user:')) {
    return CURRENT_WORKSPACE.slice(5);
  }
  return null;
}

async function enqueueLearningSync(
  cloudTable: Extract<PendingSyncItem['table'], 'learning_items' | 'learning_logs'>,
  record: object,
  action: 'upsert' | 'delete' = 'upsert'
): Promise<void> {
  const userId = getCurrentUserId();
  if (!userId) return;
  const entity = SYNC_ENTITIES.find((e) => e.cloud === cloudTable);
  if (!entity) return;

  try {
    const payload = action === 'upsert' ? entity.toCloud(userId, record as SyncRow) : null;
    const entityId =
      action === 'upsert' && payload
        ? String(payload.id)
        : String((record as SyncRow).id);

    await queueMutation({
      table: cloudTable,
      entityId,
      action,
      data: payload,
      userId,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn(`Could not queue sync for ${cloudTable}:`, err);
  }
}

export async function getAllLearningItems(): Promise<LearningItem[]> {
  return db.learningItems.toArray();
}

export async function getLearningItemsBySpace(spaceId: string): Promise<LearningItem[]> {
  return db.learningItems.where('spaceId').equals(spaceId).toArray();
}

export async function getLearningItemsByPlan(planId: string): Promise<LearningItem[]> {
  return db.learningItems.where('goalPlanId').equals(planId).toArray();
}

export async function createLearningItem(input: {
  itemType: LearningItemType;
  title: string;
  authorOrTeacher?: string;
  totalUnits: number;
  completedUnits?: number;
  unitLabel: LearningUnitLabel;
  targetDailyUnits?: number;
  spaceId?: string;
  goalPlanId?: string | null;
  status?: LearningItemStatus;
}): Promise<LearningItem> {
  const nowIso = new Date().toISOString();
  const totalUnits = Math.max(1, input.totalUnits);
  const completedUnits = Math.min(totalUnits, Math.max(0, input.completedUnits ?? 0));
  const resolvedSpaceId = input.spaceId ?? 'worship';
  const resolvedStatus: LearningItemStatus =
    completedUnits >= totalUnits ? 'completed' : (input.status ?? 'active');

  const item: LearningItem = {
    id: `learn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    spaceId: resolvedSpaceId,
    goalPlanId: input.goalPlanId ?? null,
    itemType: input.itemType,
    title: input.title.trim(),
    authorOrTeacher: input.authorOrTeacher?.trim() || null,
    totalUnits,
    completedUnits,
    unitLabel: input.unitLabel,
    status: resolvedStatus,
    targetDailyUnits: Math.max(1, input.targetDailyUnits ?? (input.unitLabel === 'page' ? 10 : 1)),
    lastStudiedAt: completedUnits > 0 ? nowIso : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.learningItems.put(item);
  await enqueueLearningSync('learning_items', item, 'upsert');

  if (resolvedSpaceId === 'worship' && item.status === 'active') {
    enableCourseInToday(item.id);
  }

  return item;
}

export async function updateLearningItem(
  id: string,
  patch: Partial<
    Pick<
      LearningItem,
      | 'title'
      | 'authorOrTeacher'
      | 'spaceId'
      | 'goalPlanId'
      | 'status'
      | 'totalUnits'
      | 'unitLabel'
      | 'targetDailyUnits'
    >
  >
): Promise<LearningItem | null> {
  const existing = await db.learningItems.get(id);
  if (!existing) return null;

  const totalUnits = patch.totalUnits !== undefined ? Math.max(1, patch.totalUnits) : existing.totalUnits;
  const completedUnits = Math.min(totalUnits, existing.completedUnits);
  const updated: LearningItem = {
    ...existing,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
    authorOrTeacher:
      patch.authorOrTeacher !== undefined
        ? patch.authorOrTeacher?.trim() || null
        : existing.authorOrTeacher,
    totalUnits,
    completedUnits,
    targetDailyUnits:
      patch.targetDailyUnits !== undefined
        ? Math.max(1, Math.round(patch.targetDailyUnits))
        : existing.targetDailyUnits,
    updatedAt: new Date().toISOString(),
  };

  await db.learningItems.put(updated);
  await enqueueLearningSync('learning_items', updated, 'upsert');
  return updated;
}

export async function setLearningItemStatus(
  id: string,
  status: LearningItemStatus
): Promise<LearningItem | null> {
  return updateLearningItem(id, { status });
}

export async function updateLearningItemDailyPace(
  learningItemId: string,
  targetDailyUnits: number
): Promise<LearningItem | null> {
  return updateLearningItem(learningItemId, { targetDailyUnits });
}

export async function logLearningProgress(input: {
  learningItemId: string;
  unitsCompleted: number;
  reflectionNote?: string;
  logDate?: string;
}): Promise<{ item: LearningItem; log: LearningLog } | null> {
  const existing = await db.learningItems.get(input.learningItemId);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const todayStr = input.logDate ?? getLocalDateString();
  const units = Math.max(1, input.unitsCompleted);
  const nextCompleted = Math.min(existing.totalUnits, existing.completedUnits + units);

  const updatedItem: LearningItem = {
    ...existing,
    completedUnits: nextCompleted,
    status: nextCompleted >= existing.totalUnits ? 'completed' : existing.status,
    lastStudiedAt: nowIso,
    updatedAt: nowIso,
  };

  const log: LearningLog = {
    id: `llog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    learningItemId: existing.id,
    logDate: todayStr,
    unitsCompleted: units,
    reflectionNote: input.reflectionNote?.trim() || null,
    loggedAt: nowIso,
  };

  await db.transaction('rw', [db.learningItems, db.learningLogs], async () => {
    await db.learningItems.put(updatedItem);
    await db.learningLogs.put(log);
  });

  await enqueueLearningSync('learning_items', updatedItem, 'upsert');
  await enqueueLearningSync('learning_logs', log, 'upsert');

  return { item: updatedItem, log };
}

export async function setLearningCompletedUnits(input: {
  learningItemId: string;
  completedUnits: number;
  logDate?: string;
}): Promise<LearningItem | null> {
  const existing = await db.learningItems.get(input.learningItemId);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const todayStr = input.logDate ?? getLocalDateString();
  const clamped = Math.min(existing.totalUnits, Math.max(0, input.completedUnits));
  const delta = clamped - existing.completedUnits;

  const updatedItem: LearningItem = {
    ...existing,
    completedUnits: clamped,
    status: clamped >= existing.totalUnits ? 'completed' : existing.status === 'completed' ? 'active' : existing.status,
    lastStudiedAt: delta > 0 ? nowIso : existing.lastStudiedAt,
    updatedAt: nowIso,
  };

  if (delta > 0) {
    const log: LearningLog = {
      id: `llog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      learningItemId: existing.id,
      logDate: todayStr,
      unitsCompleted: delta,
      reflectionNote: null,
      loggedAt: nowIso,
    };
    await db.transaction('rw', [db.learningItems, db.learningLogs], async () => {
      await db.learningItems.put(updatedItem);
      await db.learningLogs.put(log);
    });
    await enqueueLearningSync('learning_items', updatedItem, 'upsert');
    await enqueueLearningSync('learning_logs', log, 'upsert');
  } else {
    await db.learningItems.put(updatedItem);
    await enqueueLearningSync('learning_items', updatedItem, 'upsert');
  }

  return updatedItem;
}

export async function deleteLearningItem(id: string): Promise<void> {
  const existing = await db.learningItems.get(id);
  if (!existing) return;
  const logs = await db.learningLogs.where('learningItemId').equals(id).toArray();

  await db.transaction('rw', [db.learningItems, db.learningLogs], async () => {
    await db.learningItems.delete(id);
    if (logs.length > 0) {
      await db.learningLogs.bulkDelete(logs.map((l) => l.id));
    }
  });

  await enqueueLearningSync('learning_items', existing, 'delete');
  for (const log of logs) {
    await enqueueLearningSync('learning_logs', log, 'delete');
  }
  deleteLearningPacingPlan(id);
  const pinned = getCoursesShownInToday();
  if (pinned.includes(id)) {
    const next = pinned.filter((courseId) => courseId !== id);
    try {
      workspaceStorage.setItem(COURSES_IN_TODAY_KEY, JSON.stringify(next));
    } catch {
      // ignore storage error
    }
  }
}

export function getCoursesShownInToday(): string[] {
  try {
    const raw = workspaceStorage.getItem(COURSES_IN_TODAY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function enableCourseInToday(courseId: string): string[] {
  const current = new Set(getCoursesShownInToday());
  current.add(courseId);
  const next = Array.from(current);
  try {
    workspaceStorage.setItem(COURSES_IN_TODAY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function toggleCourseShownInToday(courseId: string): string[] {
  const current = new Set(getCoursesShownInToday());
  if (current.has(courseId)) {
    current.delete(courseId);
  } else {
    current.add(courseId);
  }
  const next = Array.from(current);
  try {
    workspaceStorage.setItem(COURSES_IN_TODAY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
