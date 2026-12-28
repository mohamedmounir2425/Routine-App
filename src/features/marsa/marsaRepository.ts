import { db } from '../../db/database';
import { saveTask } from '../../db/taskQueries';
import { addDaysToLocalDate } from '../../utils/dateUtils';
import {
  createEmptyMarsaPreferences,
  type MarsaGoodDayLetter,
  type MarsaMemoryStamp,
  type MarsaPreferences,
  type MarsaRestSession,
  type MarsaVaultContext,
  type MarsaVaultDuration,
  type MarsaVaultItem,
  type MarsaVaultKind,
  type MarsaVaultMood,
} from './marsaModel';

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getOrCreateMarsaPreferences(): Promise<MarsaPreferences> {
  const existing = await db.marsaPreferences.get('default');
  if (existing) return existing;
  const fresh = createEmptyMarsaPreferences();
  await db.marsaPreferences.put(fresh);
  return fresh;
}

export async function updateMarsaPreferences(
  partial: Partial<Omit<MarsaPreferences, 'id'>>
): Promise<MarsaPreferences> {
  const current = await getOrCreateMarsaPreferences();
  const updated: MarsaPreferences = {
    ...current,
    ...partial,
    id: 'default',
    updatedAt: new Date().toISOString(),
  };
  await db.marsaPreferences.put(updated);
  return updated;
}

export async function upsertVaultItem(
  input: Omit<MarsaVaultItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<MarsaVaultItem> {
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.marsaVaultItems.get(input.id) : undefined;
  const item: MarsaVaultItem = {
    ...input,
    id: existing?.id ?? input.id ?? genId('mvlt'),
    title: input.title.trim(),
    note: input.note?.trim() || null,
    link: input.link?.trim() || null,
    memoryStamp: input.memoryStamp ?? existing?.memoryStamp ?? null,
    completedAt: input.completedAt ?? existing?.completedAt ?? null,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.marsaVaultItems.put(item);
  return item;
}

export async function deleteVaultItem(id: string): Promise<void> {
  await db.marsaVaultItems.delete(id);
}

export async function upsertGoodDayLetter(
  input: Omit<MarsaGoodDayLetter, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<MarsaGoodDayLetter> {
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.marsaGoodDayLetters.get(input.id) : undefined;
  const letter: MarsaGoodDayLetter = {
    ...input,
    id: existing?.id ?? input.id ?? genId('mltr'),
    title: input.title?.trim() || null,
    body: input.body.trim(),
    openedAt: input.openedAt ?? existing?.openedAt ?? null,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.marsaGoodDayLetters.put(letter);
  return letter;
}

export async function openGoodDayLetter(id: string): Promise<MarsaGoodDayLetter | null> {
  const existing = await db.marsaGoodDayLetters.get(id);
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const updated: MarsaGoodDayLetter = {
    ...existing,
    isSealed: false,
    openedAt: existing.openedAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.marsaGoodDayLetters.put(updated);
  return updated;
}

export async function resealGoodDayLetter(id: string): Promise<MarsaGoodDayLetter | null> {
  const existing = await db.marsaGoodDayLetters.get(id);
  if (!existing) return null;
  const updated: MarsaGoodDayLetter = {
    ...existing,
    isSealed: true,
    updatedAt: new Date().toISOString(),
  };
  await db.marsaGoodDayLetters.put(updated);
  return updated;
}

export async function deleteGoodDayLetter(id: string): Promise<void> {
  await db.marsaGoodDayLetters.delete(id);
}

export interface CreateRestSessionOptions {
  note?: string | null;
  vaultItemId?: string | null;
  vaultItemTitle?: string | null;
}

export async function createRestSession(
  durationMinutes: number,
  noteOrOptions?: string | null | CreateRestSessionOptions
): Promise<MarsaRestSession> {
  const safeDuration = Math.max(1, Math.round(durationMinutes));
  const now = Date.now();
  const startedAt = new Date(now).toISOString();
  const plannedEndAt = new Date(now + safeDuration * 60_000).toISOString();
  const opts: CreateRestSessionOptions =
    typeof noteOrOptions === 'string' || noteOrOptions === null || noteOrOptions === undefined
      ? { note: noteOrOptions ?? null }
      : noteOrOptions;

  const session: MarsaRestSession = {
    id: genId('mrst'),
    durationMinutes: safeDuration,
    startedAt,
    plannedEndAt,
    endedAt: null,
    status: 'active',
    vaultItemId: opts.vaultItemId ?? null,
    vaultItemTitle: opts.vaultItemTitle ?? null,
    note: opts.note?.trim() || null,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
  await db.marsaRestSessions.put(session);
  return session;
}

export async function getActiveRestSession(): Promise<MarsaRestSession | null> {
  const active = await db.marsaRestSessions.where('status').equals('active').toArray();
  if (active.length === 0) return null;
  active.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return active[0];
}

export async function extendRestSession(
  id: string,
  extraMinutes = 15
): Promise<MarsaRestSession | null> {
  const existing = await db.marsaRestSessions.get(id);
  if (!existing) return null;
  const safeExtra = Math.max(1, Math.round(extraMinutes));
  const baseEndMs = Math.max(Date.now(), Date.parse(existing.plannedEndAt) || Date.now());
  const nextEndIso = new Date(baseEndMs + safeExtra * 60_000).toISOString();
  const updated: MarsaRestSession = {
    ...existing,
    durationMinutes: existing.durationMinutes + safeExtra,
    plannedEndAt: nextEndIso,
    endedAt: null,
    status: 'active',
    updatedAt: new Date().toISOString(),
  };
  await db.marsaRestSessions.put(updated);
  return updated;
}

export async function promoteInboxItemToReady(
  id: string,
  patch: {
    kind: MarsaVaultKind;
    context: MarsaVaultContext;
    mood: MarsaVaultMood;
    duration: MarsaVaultDuration;
    link?: string | null;
    note?: string | null;
  }
): Promise<MarsaVaultItem | null> {
  const existing = await db.marsaVaultItems.get(id);
  if (!existing) return null;
  const updated: MarsaVaultItem = {
    ...existing,
    kind: patch.kind,
    context: patch.context,
    mood: patch.mood,
    duration: patch.duration,
    link: patch.link !== undefined ? patch.link?.trim() || null : existing.link ?? null,
    note: patch.note !== undefined ? patch.note?.trim() || null : existing.note ?? null,
    status: 'ready',
    updatedAt: new Date().toISOString(),
  };
  await db.marsaVaultItems.put(updated);
  return updated;
}

export async function stampVaultItemCompleted(
  id: string,
  stamp: MarsaMemoryStamp
): Promise<MarsaVaultItem | null> {
  const existing = await db.marsaVaultItems.get(id);
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const updated: MarsaVaultItem = {
    ...existing,
    status: 'completed',
    memoryStamp: stamp,
    completedAt: existing.completedAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.marsaVaultItems.put(updated);
  return updated;
}

export async function updateVaultItemStamp(
  id: string,
  stamp: MarsaMemoryStamp
): Promise<MarsaVaultItem | null> {
  const existing = await db.marsaVaultItems.get(id);
  if (!existing) return null;
  const updated: MarsaVaultItem = {
    ...existing,
    memoryStamp: stamp,
    updatedAt: new Date().toISOString(),
  };
  await db.marsaVaultItems.put(updated);
  return updated;
}

export async function returnVaultItemToReady(id: string): Promise<MarsaVaultItem | null> {
  const existing = await db.marsaVaultItems.get(id);
  if (!existing) return null;
  const updated: MarsaVaultItem = {
    ...existing,
    status: 'ready',
    memoryStamp: null,
    completedAt: null,
    updatedAt: new Date().toISOString(),
  };
  await db.marsaVaultItems.put(updated);
  return updated;
}

export async function deferRemainingTodayTasksToTomorrow(
  todayStr: string,
  excludeTaskId?: string | null
): Promise<number> {
  const tomorrowStr = addDaysToLocalDate(todayStr, 1);
  const allTasks = await db.tasks.toArray();
  const toDefer = allTasks.filter(
    (t) =>
      t.id !== excludeTaskId &&
      !t.isCompleted &&
      t.status !== 'DONE' &&
      !t.isRecurring &&
      t.dueDate === todayStr
  );
  for (const task of toDefer) {
    await saveTask({
      ...task,
      dueDate: tomorrowStr,
      updatedAt: new Date().toISOString(),
    });
  }
  await updateMarsaPreferences({ lastConsciousDeferDate: todayStr });
  return toDefer.length;
}

export async function completeRestSession(
  id: string,
  status: 'completed' | 'ended_early' = 'completed'
): Promise<MarsaRestSession | null> {
  const existing = await db.marsaRestSessions.get(id);
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const updated: MarsaRestSession = {
    ...existing,
    status,
    endedAt: nowIso,
    updatedAt: nowIso,
  };
  await db.marsaRestSessions.put(updated);
  return updated;
}
