import { db } from './database';
import type { WorkFolder } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  syncSingleWorkFolder,
  syncSingleWorkFolderDelete,
  syncSingleProject,
} from './syncEngine';

function syncWorkFolderInBackground(folder: WorkFolder): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth
    .getSession()
    .then(async ({ data: { session } }) => {
      if (session?.user) await syncSingleWorkFolder(session.user.id, folder);
    })
    .catch((error) => console.warn('Background work folder sync could not start:', error));
}

export async function getWorkFolders(includeArchived = false): Promise<WorkFolder[]> {
  try {
    const all = await db.workFolders.toArray();
    const filtered = includeArchived ? all : all.filter((f) => !f.isArchived);
    return filtered.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.createdAt.localeCompare(b.createdAt);
    });
  } catch (error) {
    console.error('Failed to get work folders:', error);
    return [];
  }
}

export async function saveWorkFolder(
  folder: WorkFolder,
  options?: { localOnly?: boolean }
): Promise<WorkFolder> {
  const updated: WorkFolder = {
    ...folder,
    name: folder.name.trim(),
    updatedAt: new Date().toISOString(),
  };
  await db.workFolders.put(updated);
  if (!options?.localOnly) {
    syncWorkFolderInBackground(updated);
  }
  return updated;
}

export async function createWorkFolder(
  data: Omit<WorkFolder, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'> & {
    id?: string;
    sortOrder?: number;
  }
): Promise<WorkFolder> {
  const now = new Date().toISOString();
  const existing = await db.workFolders.where('workstreamId').equals(data.workstreamId).toArray();
  const nextOrder =
    typeof data.sortOrder === 'number'
      ? data.sortOrder
      : existing.reduce((max, f) => Math.max(max, f.sortOrder ?? 0), 0) + 1000;

  const folder: WorkFolder = {
    id: data.id || `fld_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    workstreamId: data.workstreamId,
    name: data.name.trim(),
    description: data.description?.trim() || undefined,
    color: data.color || '#7b68ee',
    icon: data.icon || undefined,
    isFavorite: data.isFavorite ? true : undefined,
    isPrivate: data.isPrivate ? true : undefined,
    isArchived: data.isArchived ? true : undefined,
    sortOrder: nextOrder,
    createdAt: now,
    updatedAt: now,
  };

  return saveWorkFolder(folder);
}

export async function duplicateWorkFolder(id: string): Promise<WorkFolder | null> {
  const existing = await db.workFolders.get(id);
  if (!existing) return null;
  return createWorkFolder({
    workstreamId: existing.workstreamId,
    name: `${existing.name} (Copy)`,
    description: existing.description,
    color: existing.color,
    icon: existing.icon,
    isFavorite: false,
    isPrivate: existing.isPrivate,
    isArchived: false,
  });
}

export async function archiveWorkFolder(id: string, isArchived = true): Promise<WorkFolder | null> {
  const existing = await db.workFolders.get(id);
  if (!existing) return null;
  return saveWorkFolder({ ...existing, isArchived: isArchived ? true : undefined });
}

export async function deleteWorkFolder(id: string): Promise<void> {
  const affectedProjects = await db.projects.where('folderId').equals(id).toArray();
  const updatedProjects = affectedProjects.map((project) => ({
    ...project,
    folderId: null,
  }));

  await db.transaction('rw', [db.workFolders, db.projects], async () => {
    await db.workFolders.delete(id);
    if (updatedProjects.length > 0) await db.projects.bulkPut(updatedProjects);
  });

  if (isSupabaseConfigured()) {
    void supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!session?.user) return;
        await syncSingleWorkFolderDelete(session.user.id, id);
        for (const project of updatedProjects) {
          await syncSingleProject(session.user.id, project);
        }
      })
      .catch((error) => console.warn('Background work folder delete sync failed:', error));
  }
}
