import type { LifeTask } from '../../../types';
import { popUndoEntry, pushUndoEntry, type WorkUndoEntry } from './workUndoStack';

export function runWorkUndoStackTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const makeTask = (id: string): LifeTask => ({
    id,
    spaceId: 'work',
    title: `Task ${id}`,
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    createdAt: '2026-12-30',
  });

  let stack: WorkUndoEntry[] = [];
  for (let i = 0; i < 30; i++) {
    stack = pushUndoEntry(stack, {
      kind: 'patch_tasks',
      labelEn: `Edit ${i}`,
      labelAr: `تعديل ${i}`,
      isSharedScope: false,
      previousTasks: [makeTask(`t${i}`)],
    }, 25);
  }
  check('workUndoStack: caps stack at limit (25)', stack.length === 25 && stack[0].labelEn === 'Edit 5');

  const popped = popUndoEntry(stack);
  check('workUndoStack: pops most recent entry (LIFO)', popped.entry?.labelEn === 'Edit 29' && popped.rest.length === 24);

  const emptyPop = popUndoEntry([]);
  check('workUndoStack: empty pop returns null', emptyPop.entry === null && emptyPop.rest.length === 0);

  return results;
}
