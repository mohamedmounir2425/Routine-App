import { db } from './database';
import { HomeProject, LifeTask, ProjectStep } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { syncSingleProject, syncSingleProjectDelete, syncSingleTask } from './syncEngine';
import { collectTaskAttachmentPaths, removeTaskAttachmentFiles } from './taskAttachmentStorage';

export const MAX_DUPLICATE_PROJECT_TASKS = 50;
const DUPLICATE_SYNC_CHUNK_SIZE = 5;

/**
 * Helper to deterministically compute the next action and status of a project based on its steps.
 */
export function advanceToNextAction(project: HomeProject): HomeProject {
  const steps = [...(project.steps || [])].sort((a, b) => a.order - b.order);
  const nextIncomplete = steps.find((s) => !s.isCompleted);

  if (nextIncomplete) {
    return {
      ...project,
      steps,
      nextActionId: nextIncomplete.id,
      nextActionTitle: nextIncomplete.title,
      status: project.status === 'completed' ? 'in_progress' : project.status,
    };
  }

  // All steps completed or no steps
  if (steps.length > 0 && steps.every((s) => s.isCompleted)) {
    return {
      ...project,
      steps,
      nextActionId: undefined,
      nextActionTitle: undefined,
      status: 'completed',
      completedAt: project.completedAt || new Date().toISOString(),
    };
  }

  return {
    ...project,
    steps,
    nextActionId: undefined,
    nextActionTitle: undefined,
  };
}

/**
 * Create a new home project with embedded steps.
 */
export async function createProject(
  projectData: Omit<HomeProject, 'id' | 'createdAt'> & { id?: string }
): Promise<HomeProject> {
  const id = projectData.id || `proj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const createdAt = new Date().toISOString();

  let project: HomeProject = {
    ...projectData,
    id,
    spaceId: projectData.spaceId || 'home',
    status: projectData.status || 'in_progress',
    steps: projectData.steps || [],
    createdAt,
  };

  project = advanceToNextAction(project);

  try {
    await db.projects.put(project);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleProject(session.user.id, project);
        }
      });
    }

    return project;
  } catch (error) {
    console.error('Failed to create project:', error);
    return project;
  }
}

/**
 * Update an existing project.
 */
export async function updateProject(id: string, partial: Partial<HomeProject>): Promise<HomeProject | null> {
  try {
    const existing = await db.projects.get(id);
    if (!existing) return null;

    let updated: HomeProject = {
      ...existing,
      ...partial,
      id,
    };

    if (partial.steps) {
      updated = advanceToNextAction(updated);
    }

    await db.projects.put(updated);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleProject(session.user.id, updated);
        }
      });
    }

    return updated;
  } catch (error) {
    console.error('Failed to update project:', error);
    return null;
  }
}

/**
 * Delete a project and optionally its linked tasks.
 */
export async function deleteProject(id: string): Promise<void> {
  try {
    const linkedTasks = await db.tasks.where('projectId').equals(id).toArray();
    const attachmentPaths = collectTaskAttachmentPaths(linkedTasks);
    await db.projects.delete(id);
    await db.tasks.where('projectId').equals(id).delete();
    if (attachmentPaths.length > 0) {
      void removeTaskAttachmentFiles(attachmentPaths);
    }

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleProjectDelete(session.user.id, id);
        }
      });
    }
  } catch (error) {
    console.error('Failed to delete project:', error);
  }
}

/**
 * Get projects, optionally filtered by space ('home' | 'work').
 * Legacy records without spaceId are treated as 'home'.
 */
export async function getProjects(spaceId?: 'home' | 'work', includeArchived = false): Promise<HomeProject[]> {
  try {
    const all = await db.projects.orderBy('createdAt').reverse().toArray();
    return all.filter((p) => {
      if (!includeArchived && p.isArchived) return false;
      if (spaceId) {
        const pSpace = p.spaceId || 'home';
        return pSpace === spaceId;
      }
      return true;
    });
  } catch (error) {
    console.error('Failed to get projects:', error);
    return [];
  }
}

export async function archiveProject(id: string, isArchived = true): Promise<HomeProject | null> {
  return updateProject(id, { isArchived });
}

export async function duplicateProject(
  id: string,
  options?: {
    includeTasks?: boolean;
    maxTasks?: number;
    onTruncated?: (total: number, copied: number) => void;
  }
): Promise<HomeProject | null> {
  try {
    const existing = await db.projects.get(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const freshSteps: ProjectStep[] = (existing.steps || []).map((s, idx) => ({
      ...s,
      id: `step_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      isCompleted: false,
      completedAt: undefined,
    }));

    const cloned = await createProject({
      spaceId: existing.spaceId,
      title: `${existing.title} (نسخة)`,
      description: existing.description,
      status: existing.status === 'completed' ? 'in_progress' : existing.status,
      steps: freshSteps,
      targetDate: existing.targetDate,
      reviewDate: existing.reviewDate,
      householdId: existing.householdId,
      visibility: existing.visibility,
      workstreamId: existing.workstreamId,
      folderId: existing.folderId ?? null,
      startDate: existing.startDate,
      color: existing.color,
      icon: existing.icon,
      hourlyRate: existing.hourlyRate,
      isFavorite: false,
      isArchived: false,
      repositoryUrl: existing.repositoryUrl,
      devUrl: existing.devUrl,
      apiUrl: existing.apiUrl,
      branch: existing.branch,
      runCommand: existing.runCommand,
      requiresVpn: existing.requiresVpn,
      setupNotes: existing.setupNotes,
    });

    if (options?.includeTasks) {
      const linkedTasks = await db.tasks.where('projectId').equals(id).toArray();
      const sortedLinked = [...linkedTasks].sort((a, b) => {
        const orderDiff = (a.boardOrder ?? 0) - (b.boardOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return a.createdAt.localeCompare(b.createdAt);
      });
      const cap = Math.max(1, options.maxTasks ?? MAX_DUPLICATE_PROJECT_TASKS);
      if (sortedLinked.length > cap) {
        options.onTruncated?.(sortedLinked.length, cap);
      }
      const sourceTasks = sortedLinked.slice(0, cap);
      const clonedTasks: LifeTask[] = sourceTasks.map((task, idx) => {
        const status = task.status ?? (task.isCompleted ? 'DONE' : 'TODO');
        return {
          ...task,
          id: `task_work_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`,
          projectId: cloned.id,
          sourceId: cloned.id,
          status,
          isCompleted: status === 'DONE',
          // Never share storagePath references across duplicated tasks
          attachments: [],
          focusSessions: [],
          actualMinutes: 0,
          isFavorite: false,
          createdAt: now,
          updatedAt: now,
        };
      });

      if (clonedTasks.length > 0) {
        await db.tasks.bulkPut(clonedTasks);

        if (isSupabaseConfigured()) {
          void supabase.auth
            .getSession()
            .then(async ({ data: { session } }) => {
              const userId = session?.user?.id;
              if (!userId) return;
              for (let i = 0; i < clonedTasks.length; i += DUPLICATE_SYNC_CHUNK_SIZE) {
                const chunk = clonedTasks.slice(i, i + DUPLICATE_SYNC_CHUNK_SIZE);
                const settled = await Promise.allSettled(chunk.map((t) => syncSingleTask(userId, t)));
                for (const res of settled) {
                  if (res.status === 'rejected') {
                    console.warn('Background duplicate task sync failed:', res.reason);
                  }
                }
              }
            })
            .catch((error) => console.warn('Background duplicate project task sync failed:', error));
        }
      }
    }

    return cloned;
  } catch (error) {
    console.error('Failed to duplicate project:', error);
    return null;
  }
}

/**
 * Get only active (non-completed) projects, optionally filtered by space ('home' | 'work').
 * Legacy records without spaceId are treated as 'home'.
 */
export async function getActiveProjects(spaceId?: 'home' | 'work'): Promise<HomeProject[]> {
  try {
    const all = await db.projects.toArray();
    return all.filter((p) => {
      if (p.isArchived || p.status === 'completed') return false;
      if (spaceId) {
        const pSpace = p.spaceId || 'home';
        return pSpace === spaceId;
      }
      return true;
    });
  } catch (error) {
    console.error('Failed to get active projects:', error);
    return [];
  }
}

/**
 * Convenience queries for Work projects
 */
export async function getWorkProjects(includeArchived = false): Promise<HomeProject[]> {
  return getProjects('work', includeArchived);
}

export async function getActiveWorkProjects(): Promise<HomeProject[]> {
  return getActiveProjects('work');
}

export async function createWorkProject(
  projectData: Omit<HomeProject, 'id' | 'createdAt' | 'spaceId'> & { id?: string }
): Promise<HomeProject> {
  return createProject({ ...projectData, spaceId: 'work' });
}

/**
 * Convenience queries for Home projects
 */
export async function getHomeProjects(): Promise<HomeProject[]> {
  return getProjects('home');
}

export async function getActiveHomeProjects(): Promise<HomeProject[]> {
  return getActiveProjects('home');
}

export async function createHomeProject(
  projectData: Omit<HomeProject, 'id' | 'createdAt' | 'spaceId'> & { id?: string }
): Promise<HomeProject> {
  return createProject({ ...projectData, spaceId: 'home' });
}

/**
 * Complete a single step in a home project and deterministically advance to the next step.
 */
export async function completeProjectStep(projectId: string, stepId: string): Promise<HomeProject | null> {
  try {
    const project = await db.projects.get(projectId);
    if (!project) return null;

    const updatedSteps: ProjectStep[] = (project.steps || []).map((step) => {
      if (step.id === stepId) {
        return {
          ...step,
          isCompleted: true,
          completedAt: new Date().toISOString(),
        };
      }
      return step;
    });

    const updated = advanceToNextAction({
      ...project,
      steps: updatedSteps,
    });

    await db.projects.put(updated);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          syncSingleProject(session.user.id, updated);
        }
      });
    }

    return updated;
  } catch (error) {
    console.error('Failed to complete project step:', error);
    return null;
  }
}
