import type { LifeTask } from '../../types/tasks';
import {
  computeExecutionQueue,
  countNewlyUnlockedAfterCompleting,
  detectCycleTaskIds,
} from './executionQueue';

function makeTask(overrides: Partial<LifeTask> & { id: string }): LifeTask {
  return {
    spaceId: 'work',
    title: overrides.id,
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    createdAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

export function runExecutionQueueTests(): Array<{ name: string; passed: boolean; error?: string }> {
  const results: Array<{ name: string; passed: boolean; error?: string }> = [];
  const check = (name: string, fn: () => boolean) => {
    try {
      const ok = fn();
      results.push({ name, passed: ok, error: ok ? undefined : 'Assertion returned false' });
    } catch (err) {
      results.push({
        name,
        passed: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // 1. No-dependency tasks land in ready sorted by IN_PROGRESS -> isCritical -> priority -> dueDate -> unblocksCount
  check('executionQueue: ready tasks sorted by IN_PROGRESS, isCritical, priority, dueDate, unblocksCount', () => {
    const tasks: LifeTask[] = [
      // Low priority unscheduled
      makeTask({ id: 't_low', priority: 'low', createdAt: '2026-12-01T01:00:00.000Z' }),
      // High priority later due date (unblocks 0)
      makeTask({ id: 't_high_late', priority: 'high', dueDate: '2026-12-20' }),
      // High priority earlier due date (unblocks 0)
      makeTask({ id: 't_high_early_0', priority: 'high', dueDate: '2026-12-10', createdAt: '2026-12-01T02:00:00.000Z' }),
      // High priority earlier due date (unblocks 1 -> beats t_high_early_0)
      makeTask({ id: 't_high_early_1', priority: 'high', dueDate: '2026-12-10', createdAt: '2026-12-01T03:00:00.000Z' }),
      // Blocked child that gives t_high_early_1 unblocksCount=1 (not critical because no dates)
      makeTask({ id: 't_child', priority: 'low', dependsOnTaskIds: ['t_high_early_1'] }),
      // Critical task (scheduled on longest span: 2026-12-01 -> 2026-12-25)
      makeTask({
        id: 't_critical',
        priority: 'low',
        startDate: '2026-12-01',
        dueDate: '2026-12-25',
      }),
      // In-progress task (low priority, unscheduled -> still first because IN_PROGRESS beats all)
      makeTask({
        id: 't_in_progress',
        priority: 'low',
        status: 'IN_PROGRESS',
      }),
    ];

    const res = computeExecutionQueue(tasks);
    const readyIds = res.ready.map((item) => item.task.id);
    return (
      readyIds.join(',') === 't_in_progress,t_critical,t_high_early_1,t_high_early_0,t_high_late,t_low' &&
      res.ready.find((i) => i.task.id === 't_critical')?.isCritical === true &&
      res.ready.find((i) => i.task.id === 't_high_early_1')?.unblocksCount === 1 &&
      res.upNext.map((i) => i.task.id).join(',') === 't_child' &&
      res.blocked.length === 0
    );
  });

  // 2. Chain A -> B -> C
  check('executionQueue: chain A -> B -> C classifies A ready (unblocksCount 1), B up_next, C blocked', () => {
    const tasks: LifeTask[] = [
      makeTask({ id: 'A', projectId: 'proj_1' }),
      makeTask({ id: 'B', dependsOnTaskIds: ['A'], projectId: 'proj_1' }),
      makeTask({ id: 'C', dependsOnTaskIds: ['B'], projectId: 'proj_1' }),
    ];
    const res = computeExecutionQueue(tasks);
    return (
      res.ready.length === 1 &&
      res.ready[0].task.id === 'A' &&
      res.ready[0].unblocksCount === 1 &&
      res.ready[0].projectId === 'proj_1' &&
      res.upNext.length === 1 &&
      res.upNext[0].task.id === 'B' &&
      res.upNext[0].unblocksCount === 1 &&
      res.upNext[0].blockers.length === 1 &&
      res.upNext[0].blockers[0].id === 'A' &&
      res.blocked.length === 1 &&
      res.blocked[0].task.id === 'C' &&
      res.blocked[0].blockers[0].id === 'B' &&
      res.allActiveCount === 3
    );
  });

  // 3. Completing A promotes B to ready, C to up_next, and countNewlyUnlockedAfterCompleting === 1
  check('executionQueue: completing A promotes B to ready, C to up_next, newly unlocked count is 1', () => {
    const tasks: LifeTask[] = [
      makeTask({ id: 'A' }),
      makeTask({ id: 'B', dependsOnTaskIds: ['A'] }),
      makeTask({ id: 'C', dependsOnTaskIds: ['B'] }),
    ];
    const newlyUnlocked = countNewlyUnlockedAfterCompleting(tasks, 'A');
    const afterTasks = tasks.map((t) =>
      t.id === 'A' ? { ...t, isCompleted: true, status: 'DONE' as const } : t
    );
    const after = computeExecutionQueue(afterTasks);
    return (
      newlyUnlocked === 1 &&
      after.ready.map((i) => i.task.id).join(',') === 'B' &&
      after.upNext.map((i) => i.task.id).join(',') === 'C' &&
      after.blocked.length === 0 &&
      after.allActiveCount === 2
    );
  });

  // 4. Multi-blocker task D (depends on A & B)
  check('executionQueue: multi-blocker task D transitions blocked -> up_next -> ready', () => {
    const initial: LifeTask[] = [
      makeTask({ id: 'A' }),
      makeTask({ id: 'B' }),
      makeTask({ id: 'D', dependsOnTaskIds: ['A', 'B'] }),
    ];
    const r0 = computeExecutionQueue(initial);
    const unlockAfterA = countNewlyUnlockedAfterCompleting(initial, 'A');

    const afterA = initial.map((t) =>
      t.id === 'A' ? { ...t, isCompleted: true, status: 'DONE' as const } : t
    );
    const r1 = computeExecutionQueue(afterA);
    const unlockAfterB = countNewlyUnlockedAfterCompleting(afterA, 'B');

    const afterAB = afterA.map((t) =>
      t.id === 'B' ? { ...t, isCompleted: true, status: 'DONE' as const } : t
    );
    const r2 = computeExecutionQueue(afterAB);

    return (
      r0.blocked.map((i) => i.task.id).join(',') === 'D' &&
      r0.blocked[0].blockers.length === 2 &&
      unlockAfterA === 0 &&
      r1.upNext.map((i) => i.task.id).join(',') === 'D' &&
      r1.upNext[0].blockers.length === 1 &&
      r1.upNext[0].blockers[0].id === 'B' &&
      unlockAfterB === 1 &&
      r2.ready.map((i) => i.task.id).join(',') === 'D' &&
      r2.ready[0].blockers.length === 0
    );
  });

  // 5. Deleted / missing predecessor ID is captured in missingBlockerIds and does NOT block
  check('executionQueue: missing predecessor ID goes to missingBlockerIds and does not block', () => {
    const tasks: LifeTask[] = [
      makeTask({ id: 'T1', dependsOnTaskIds: ['deleted_999', 'deleted_999'] }),
    ];
    const res = computeExecutionQueue(tasks);
    return (
      res.ready.length === 1 &&
      res.ready[0].task.id === 'T1' &&
      res.ready[0].blockers.length === 0 &&
      res.ready[0].missingBlockerIds.join(',') === 'deleted_999' &&
      res.blocked.length === 0
    );
  });

  // 6. Cycles: 2-node, 3-node, self-loop, plus downstream task D depending on A
  check('executionQueue: detects 2-node, 3-node, and self-loop cycles and keeps downstream blocked', () => {
    const twoNode: LifeTask[] = [
      makeTask({ id: 'A2', dependsOnTaskIds: ['B2'] }),
      makeTask({ id: 'B2', dependsOnTaskIds: ['A2'] }),
      makeTask({ id: 'D2', dependsOnTaskIds: ['A2'] }),
    ];
    const r2 = computeExecutionQueue(twoNode);

    const threeNode: LifeTask[] = [
      makeTask({ id: 'A3', dependsOnTaskIds: ['B3'] }),
      makeTask({ id: 'B3', dependsOnTaskIds: ['C3'] }),
      makeTask({ id: 'C3', dependsOnTaskIds: ['A3'] }),
      makeTask({ id: 'D3', dependsOnTaskIds: ['A3'] }),
    ];
    const r3 = computeExecutionQueue(threeNode);

    const selfLoop: LifeTask[] = [
      makeTask({ id: 'S1', dependsOnTaskIds: ['S1'] }),
      makeTask({ id: 'D1', dependsOnTaskIds: ['S1'] }),
    ];
    const rs = computeExecutionQueue(selfLoop);

    const detected3 = detectCycleTaskIds(threeNode);

    return (
      r2.ready.length === 0 &&
      r2.upNext.length === 0 &&
      r2.blocked.find((i) => i.task.id === 'A2')?.hasCycle === true &&
      r2.blocked.find((i) => i.task.id === 'B2')?.hasCycle === true &&
      r2.blocked.find((i) => i.task.id === 'D2')?.hasCycle === false &&
      r2.blocked[0].task.id === 'D2' &&
      detected3.has('A3') &&
      detected3.has('B3') &&
      detected3.has('C3') &&
      !detected3.has('D3') &&
      r3.ready.length === 0 &&
      r3.upNext.length === 0 &&
      r3.blocked.length === 4 &&
      r3.blocked[0].task.id === 'D3' &&
      rs.ready.length === 0 &&
      rs.upNext.length === 0 &&
      rs.blocked.find((i) => i.task.id === 'S1')?.hasCycle === true &&
      rs.blocked.find((i) => i.task.id === 'D1')?.hasCycle === false
    );
  });

  // 7. Archived, completed, and calendar-only (event/reminder) items excluded while completed predecessors satisfy dependencies
  check('executionQueue: excludes archived, completed, event, reminder; completed predecessors satisfy links', () => {
    const tasks: LifeTask[] = [
      makeTask({ id: 'done_pred', status: 'DONE', isCompleted: true }),
      makeTask({ id: 'archived_task', isArchived: true }),
      makeTask({ id: 'cal_event', calendarItemType: 'event' }),
      makeTask({ id: 'cal_reminder', calendarItemType: 'reminder' }),
      makeTask({ id: 'recurring_task', isRecurring: true }),
      makeTask({ id: 'active_after_done', dependsOnTaskIds: ['done_pred'] }),
    ];
    const withRecurring = computeExecutionQueue(tasks);
    const withoutRecurring = computeExecutionQueue(tasks, { includeRecurring: false });

    return (
      withRecurring.allActiveCount === 2 &&
      withRecurring.ready.map((i) => i.task.id).sort().join(',') === 'active_after_done,recurring_task' &&
      withRecurring.ready.find((i) => i.task.id === 'active_after_done')?.blockers.length === 0 &&
      withRecurring.ready.find((i) => i.task.id === 'active_after_done')?.missingBlockerIds.length === 0 &&
      withoutRecurring.allActiveCount === 1 &&
      withoutRecurring.ready.map((i) => i.task.id).join(',') === 'active_after_done'
    );
  });

  // 8. hasAnyDependencies and dependencyLinkedCount
  check('executionQueue: tracks hasAnyDependencies and dependencyLinkedCount accurately', () => {
    const noDeps = computeExecutionQueue([
      makeTask({ id: 'u1' }),
      makeTask({ id: 'u2', dependsOnTaskIds: ['ghost_id'] }),
    ]);

    const withDonePred = computeExecutionQueue([
      makeTask({ id: 'done_1', status: 'DONE', isCompleted: true }),
      makeTask({ id: 'active_1', dependsOnTaskIds: ['done_1'] }),
      makeTask({ id: 'isolated_1' }),
    ]);

    const withActiveLink = computeExecutionQueue([
      makeTask({ id: 'p1' }),
      makeTask({ id: 'c1', dependsOnTaskIds: ['p1'] }),
      makeTask({ id: 'iso' }),
    ]);

    return (
      noDeps.hasAnyDependencies === false &&
      noDeps.dependencyLinkedCount === 0 &&
      withDonePred.hasAnyDependencies === true &&
      withDonePred.dependencyLinkedCount === 1 &&
      withActiveLink.hasAnyDependencies === true &&
      withActiveLink.dependencyLinkedCount === 2
    );
  });

  return results;
}
