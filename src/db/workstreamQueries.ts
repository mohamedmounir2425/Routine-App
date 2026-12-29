import { db } from './database';
import { Workstream } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  syncSingleWorkstream,
  syncSingleWorkstreamDelete,
  syncSingleWorkFolderDelete,
  syncSingleProject,
  syncSingleTask,
} from './syncEngine';

function syncWorkstreamInBackground(workstream: Workstream): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      if (session?.user) await syncSingleWorkstream(session.user.id, workstream);
    })
    .catch((error) => console.warn('Background workstream sync could not start:', error));
}

export async function getWorkstreams(includeArchived = false): Promise<Workstream[]> {
  try {
    const all = await db.workstreams.toArray();
    const filtered = includeArchived ? all : all.filter((ws) => !ws.isArchived);
    return filtered.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.createdAt.localeCompare(b.createdAt);
    });
  } catch (error) {
    console.error('Failed to get workstreams:', error);
    return [];
  }
}

export async function saveWorkstream(
  workstream: Workstream,
  options?: { localOnly?: boolean }
): Promise<Workstream> {
  const updated: Workstream = {
    ...workstream,
    name: workstream.name.trim(),
    updatedAt: new Date().toISOString(),
  };
  await db.workstreams.put(updated);
  if (!options?.localOnly) {
    syncWorkstreamInBackground(updated);
  }
  return updated;
}

export async function createWorkstream(
  data: Omit<Workstream, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'> & {
    id?: string;
    sortOrder?: number;
  }
): Promise<Workstream> {
  const now = new Date().toISOString();
  const existing = await db.workstreams.toArray();
  const nextOrder =
    typeof data.sortOrder === 'number'
      ? data.sortOrder
      : existing.reduce((max, ws) => Math.max(max, ws.sortOrder ?? 0), 0) + 1000;

  const workstream: Workstream = {
    id: data.id || `ws_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: data.name.trim(),
    description: data.description?.trim() || undefined,
    engagementType: data.engagementType,
    color: data.color || '#7b68ee',
    icon: data.icon,
    defaultPermission: data.defaultPermission,
    isPrivate: data.isPrivate ? true : undefined,
    hourlyRate: typeof data.hourlyRate === 'number' && Number.isFinite(data.hourlyRate) ? data.hourlyRate : undefined,
    currency: data.currency || undefined,
    weeklyTargetHours:
      typeof data.weeklyTargetHours === 'number' && Number.isFinite(data.weeklyTargetHours)
        ? data.weeklyTargetHours
        : undefined,
    sortOrder: nextOrder,
    isArchived: data.isArchived ?? false,
    createdAt: now,
    updatedAt: now,
  };

  return saveWorkstream(workstream);
}

export async function duplicateWorkstream(id: string): Promise<Workstream | null> {
  const existing = await db.workstreams.get(id);
  if (!existing) return null;
  return createWorkstream({
    name: `${existing.name} (نسخة)`,
    description: existing.description,
    engagementType: existing.engagementType,
    color: existing.color,
    icon: existing.icon,
    defaultPermission: existing.defaultPermission,
    isPrivate: existing.isPrivate,
    hourlyRate: existing.hourlyRate,
    currency: existing.currency,
    weeklyTargetHours: existing.weeklyTargetHours,
    isFavorite: false,
    isArchived: false,
  });
}

export async function archiveWorkstream(id: string, isArchived = true): Promise<Workstream | null> {
  const existing = await db.workstreams.get(id);
  if (!existing) return null;
  return saveWorkstream({ ...existing, isArchived });
}

export async function deleteWorkstream(id: string): Promise<void> {
  const affectedFolders = await db.workFolders.where('workstreamId').equals(id).toArray();
  const affectedFolderIds = new Set(affectedFolders.map((f) => f.id));
  const affectedProjects = await db.projects.where('workstreamId').equals(id).toArray();
  const affectedTasks = await db.tasks.where('workstreamId').equals(id).toArray();

  const updatedProjects = affectedProjects.map((project) => ({
    ...project,
    workstreamId: undefined,
    folderId: project.folderId && affectedFolderIds.has(project.folderId) ? null : project.folderId,
  }));
  const now = new Date().toISOString();
  const updatedTasks = affectedTasks.map((task) => ({
    ...task,
    workstreamId: undefined,
    updatedAt: now,
  }));

  await db.transaction('rw', [db.workstreams, db.workFolders, db.projects, db.tasks], async () => {
    await db.workstreams.delete(id);
    if (affectedFolders.length > 0) {
      await db.workFolders.bulkDelete(affectedFolders.map((f) => f.id));
    }
    if (updatedProjects.length > 0) await db.projects.bulkPut(updatedProjects);
    if (updatedTasks.length > 0) await db.tasks.bulkPut(updatedTasks);
  });

  if (isSupabaseConfigured()) {
    void supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!session?.user) return;
        await syncSingleWorkstreamDelete(session.user.id, id);
        for (const folder of affectedFolders) {
          await syncSingleWorkFolderDelete(session.user.id, folder.id);
        }
        for (const project of updatedProjects) {
          await syncSingleProject(session.user.id, project);
        }
        for (const task of updatedTasks) {
          await syncSingleTask(session.user.id, task);
        }
      })
      .catch((error) => console.warn('Background workstream delete sync failed:', error));
  }
}
