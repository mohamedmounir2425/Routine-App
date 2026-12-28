import { db } from '../../db/database';
import {
  createEmptyMarsaPreferences,
  type MarsaGoodDayLetter,
  type MarsaPreferences,
  type MarsaRestSession,
  type MarsaVaultItem,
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

export async function createRestSession(
  durationMinutes: number,
  note?: string | null
): Promise<MarsaRestSession> {
  const safeDuration = Math.max(1, Math.round(durationMinutes));
  const now = Date.now();
  const startedAt = new Date(now).toISOString();
  const plannedEndAt = new Date(now + safeDuration * 60_000).toISOString();
  const session: MarsaRestSession = {
    id: genId('mrst'),
    durationMinutes: safeDuration,
    startedAt,
    plannedEndAt,
    endedAt: null,
    status: 'active',
    note: note?.trim() || null,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
  await db.marsaRestSessions.put(session);
  return session;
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
