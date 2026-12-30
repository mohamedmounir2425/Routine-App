import type { LifeTask } from '../../../types';

export type WorkUndoEntry =
  | {
      kind: 'patch_tasks';
      labelEn: string;
      labelAr: string;
      isSharedScope: boolean;
      ownerUserId?: string | null;
      previousTasks: LifeTask[];
      statusOverrideRollback?: Array<{ taskId: string; prevStatusId: string | undefined }>;
    }
  | {
      kind: 'delete_tasks';
      labelEn: string;
      labelAr: string;
      isSharedScope: boolean;
      ownerUserId?: string | null;
      deletedTasks: LifeTask[];
    }
  | {
      kind: 'create_tasks';
      labelEn: string;
      labelAr: string;
      isSharedScope: boolean;
      ownerUserId?: string | null;
      createdTaskIds: string[];
    };

export const MAX_WORK_UNDO_ENTRIES = 25;

export function pushUndoEntry(
  stack: WorkUndoEntry[],
  entry: WorkUndoEntry,
  limit = MAX_WORK_UNDO_ENTRIES
): WorkUndoEntry[] {
  const next = [...stack, entry];
  if (next.length > limit) {
    return next.slice(next.length - limit);
  }
  return next;
}

export function popUndoEntry(
  stack: WorkUndoEntry[]
): { entry: WorkUndoEntry | null; rest: WorkUndoEntry[] } {
  if (stack.length === 0) return { entry: null, rest: [] };
  return {
    entry: stack[stack.length - 1],
    rest: stack.slice(0, -1),
  };
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}
