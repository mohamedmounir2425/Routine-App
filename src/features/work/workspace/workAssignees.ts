import { workspaceStorage } from '../../../db/workspaceScope';
import type { LifeTask, TaskAssignee } from '../../../types';

export const EXTERNAL_ASSIGNEES_KEY = 'work_external_assignees_v1';

export function makeAssigneeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function loadExternalAssignees(): TaskAssignee[] {
  try {
    const raw = workspaceStorage.getItem(EXTERNAL_ASSIGNEES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is TaskAssignee => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.name.trim()))
      .map((item) => ({
        id: item.id,
        name: item.name.trim(),
        isExternal: true,
      }));
  } catch {
    return [];
  }
}

export function saveExternalAssignees(list: TaskAssignee[]): void {
  try {
    const clean = list
      .filter((item) => item.id && item.name.trim())
      .map((item) => ({ id: item.id, name: item.name.trim(), isExternal: true }));
    workspaceStorage.setItem(EXTERNAL_ASSIGNEES_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota failures
  }
}

export function addExternalAssignee(name: string): TaskAssignee {
  const trimmed = name.trim();
  const existing = loadExternalAssignees();
  const match = existing.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
  if (match) return match;

  const created: TaskAssignee = {
    id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    isExternal: true,
  };
  saveExternalAssignees([...existing, created]);
  return created;
}

export function removeExternalAssignee(id: string): TaskAssignee[] {
  const next = loadExternalAssignees().filter((p) => p.id !== id);
  saveExternalAssignees(next);
  return next;
}

export interface AssigneeLookupEntry {
  id: string;
  label: string;
  initials: string;
  avatarUrl?: string;
  isExternal?: boolean;
}

const HEX_ID_LABEL_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}-.*)?$/i;

/**
 * Detects empty or synthetic raw-ID labels (e.g. `85e018da` or full UUIDs)
 * that should never be displayed to users instead of a real name.
 */
export function isSyntheticUserIdLabel(
  name: string | undefined | null,
  id: string
): boolean {
  const trimmed = name?.trim() ?? '';
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  const idLower = id.trim().toLowerCase();
  if (idLower && lower === idLower) return true;
  if (idLower.length >= 8 && lower === idLower.slice(0, 8)) return true;
  if (HEX_ID_LABEL_RE.test(trimmed)) return true;
  return false;
}

function pickDisplayAssigneeName(
  id: string,
  candidates: Array<string | undefined | null>,
  fallbackLabel: string
): string {
  for (const candidate of candidates) {
    if (candidate && !isSyntheticUserIdLabel(candidate, id)) {
      return candidate.trim();
    }
  }
  return fallbackLabel;
}

/**
 * Resolves all assignees for a task, merging `task.assignees` with legacy
 * `task.assignedUserId` fallback and deduplicating by `id`.
 */
export function resolveTaskAssignees(
  task: Pick<LifeTask, 'assignedUserId' | 'assignees'>,
  lookup?: Map<string, AssigneeLookupEntry>,
  fallbackLabel = 'عضو'
): TaskAssignee[] {
  const result: TaskAssignee[] = [];
  const seen = new Set<string>();

  if (Array.isArray(task.assignees)) {
    for (const a of task.assignees) {
      if (!a?.id || seen.has(a.id)) continue;
      seen.add(a.id);
      const fromLookup = lookup?.get(a.id);
      result.push({
        id: a.id,
        name: pickDisplayAssigneeName(a.id, [fromLookup?.label, a.name], fallbackLabel),
        avatarUrl: fromLookup?.avatarUrl ?? a.avatarUrl,
        isExternal: a.isExternal ?? fromLookup?.isExternal,
      });
    }
  }

  if (task.assignedUserId && !seen.has(task.assignedUserId)) {
    seen.add(task.assignedUserId);
    const fromLookup = lookup?.get(task.assignedUserId);
    result.push({
      id: task.assignedUserId,
      name: pickDisplayAssigneeName(task.assignedUserId, [fromLookup?.label], fallbackLabel),
      avatarUrl: fromLookup?.avatarUrl,
      isExternal: fromLookup?.isExternal,
    });
  }

  return result;
}

/**
 * Builds the task patch for updating assignees while keeping `assignedUserId`
 * synchronized to the first registered (non-external) assignee for RLS/back-compat.
 */
export function buildTaskAssigneePatch(
  nextAssignees: TaskAssignee[]
): Pick<LifeTask, 'assignees' | 'assignedUserId'> {
  const deduped: TaskAssignee[] = [];
  const seen = new Set<string>();
  for (const a of nextAssignees) {
    if (!a?.id || seen.has(a.id)) continue;
    seen.add(a.id);
    deduped.push({
      id: a.id,
      name: a.name.trim(),
      ...(a.avatarUrl ? { avatarUrl: a.avatarUrl } : {}),
      ...(a.isExternal ? { isExternal: true } : {}),
    });
  }

  const firstRegistered = deduped.find((a) => !a.isExternal && !a.id.startsWith('ext_'));
  return {
    assignees: deduped.length > 0 ? deduped : undefined,
    assignedUserId: firstRegistered?.id,
  };
}

/**
 * Checks whether a task matches ANY of the selected assignee IDs.
 * Supports the sentinel `'__unassigned__'`.
 */
export function taskMatchesAssigneeIds(
  task: Pick<LifeTask, 'assignedUserId' | 'assignees'>,
  selectedIds: string[]
): boolean {
  if (selectedIds.length === 0) return true;
  const assignees = resolveTaskAssignees(task);
  if (assignees.length === 0) {
    return selectedIds.includes('__unassigned__');
  }
  return assignees.some((a) => selectedIds.includes(a.id));
}
