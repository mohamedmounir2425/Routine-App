import { db } from './database';
import { createWorkProject, duplicateProject, MAX_DUPLICATE_PROJECT_TASKS } from './projectQueries';
import {
  collectTaskAttachmentPaths,
  reconcileOrphanTaskAttachments,
} from './taskAttachmentStorage';
import {
  subscribeWorkSharingRealtime,
  WORK_SHARING_COLUMNS,
  WORK_SHARING_LIMITS,
} from '../features/work/sharing/workSharingService';
import type { LifeTask } from '../types';

export interface Phase0TestResult {
  name: string;
  passed: boolean;
  details?: string;
}

export async function runWorkPhase0SafetyTests(): Promise<Phase0TestResult[]> {
  const results: Phase0TestResult[] = [];
  const check = (name: string, passed: boolean, details?: string) => {
    results.push({ name, passed, details });
  };

  // 1. Explicit column projections — no wildcard '*'
  const wildcardTables = Object.entries(WORK_SHARING_COLUMNS)
    .filter(([, cols]) => cols.includes('*') || cols.trim().length === 0)
    .map(([tbl]) => tbl);
  check(
    'workSharingService explicit columns exclude wildcard *',
    wildcardTables.length === 0,
    wildcardTables.length ? `Wildcard found in: ${wildcardTables.join(', ')}` : undefined
  );

  // 2. Bounded Free Tier query limits exist
  const positiveLimits = Object.values(WORK_SHARING_LIMITS).every((n) => typeof n === 'number' && n > 0);
  check('workSharingService query limits are positive integers', positiveLimits);

  // 3. Guest/unauthenticated Realtime returns clean no-op
  let fired = false;
  const unsub = subscribeWorkSharingRealtime({
    currentUserId: null,
    ownerIds: ['owner_1'],
    onChange: () => {
      fired = true;
    },
  });
  unsub();
  check('subscribeWorkSharingRealtime returns no-op when unauthenticated', !fired);

  // 4. collectTaskAttachmentPaths deduplicates and ignores blanks
  const collected = collectTaskAttachmentPaths([
    {
      attachments: [
        { id: 'a1', name: '1.png', storagePath: 'u1/t1/a1.webp', mimeType: 'image/webp', sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' },
        { id: 'a2', name: '2.png', storagePath: 'u1/t1/a1.webp', mimeType: 'image/webp', sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' },
        { id: 'a3', name: 'bad.png', storagePath: '   ', mimeType: 'image/webp', sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' },
      ],
    },
    { attachments: undefined },
    {
      attachments: [
        { id: 'a4', name: '3.pdf', storagePath: 'u1/t2/a4.pdf', mimeType: 'application/pdf', sizeBytes: 200, createdAt: '2026-01-01T00:00:00Z' },
      ],
    },
  ]);
  check(
    'collectTaskAttachmentPaths deduplicates and ignores blanks',
    collected.length === 2 && collected[0] === 'u1/t1/a1.webp' && collected[1] === 'u1/t2/a4.pdf',
    `Got: ${JSON.stringify(collected)}`
  );

  // 5. reconcileOrphanTaskAttachments refuses empty active set without opt-in
  const guardResult = await reconcileOrphanTaskAttachments('user_abc', []);
  check(
    'reconcileOrphanTaskAttachments guards empty active set',
    guardResult.skippedReason === 'empty_active_set' &&
      guardResult.deletedCount === 0 &&
      Array.isArray(guardResult.failedFolders) &&
      guardResult.truncated === false,
    JSON.stringify(guardResult)
  );

  // 6. duplicateProject strips attachments, resets focusSessions/isFavorite, and enforces cap
  const projId = `proj_p0_${Date.now()}`;
  const created = await createWorkProject({
    id: projId,
    title: 'Phase 0 Cap Test',
    status: 'in_progress',
    steps: [],
  });
  const totalSeed = 5;
  const seedTasks: LifeTask[] = Array.from({ length: totalSeed }, (_, i) => ({
    id: `task_p0_${Date.now()}_${i}`,
    spaceId: 'work',
    projectId: created.id,
    title: `Task ${i}`,
    priority: 'medium',
    status: 'TODO',
    isCompleted: false,
    isFavorite: true,
    focusSessions: [
      { id: `fs_${i}`, taskId: `task_p0_${i}`, startedAt: '2026-01-01T00:00:00Z', durationMinutes: 15, createdAt: '2026-01-01T00:00:00Z' },
    ],
    actualMinutes: 15,
    attachments: [
      { id: `att_${i}`, name: `f${i}.webp`, storagePath: `u1/t${i}/att_${i}.webp`, mimeType: 'image/webp', sizeBytes: 512, createdAt: '2026-01-01T00:00:00Z' },
    ],
    createdAt: '2026-01-01T00:00:00Z',
  }));
  await db.tasks.bulkPut(seedTasks);

  let truncatedArgs: { total: number; copied: number } | null = null;
  const clonedProject = await duplicateProject(created.id, {
    includeTasks: true,
    maxTasks: 3,
    onTruncated: (total, copied) => {
      truncatedArgs = { total, copied };
    },
  });

  const clonedTasks = clonedProject
    ? await db.tasks.where('projectId').equals(clonedProject.id).toArray()
    : [];

  check(
    'duplicateProject caps tasks and invokes onTruncated',
    MAX_DUPLICATE_PROJECT_TASKS === 50 &&
      clonedTasks.length === 3 &&
      truncatedArgs !== null &&
      (truncatedArgs as { total: number; copied: number }).total === totalSeed &&
      (truncatedArgs as { total: number; copied: number }).copied === 3,
    `cloned=${clonedTasks.length}, truncated=${JSON.stringify(truncatedArgs)}`
  );

  const safeClones = clonedTasks.every(
    (t) =>
      Array.isArray(t.attachments) &&
      t.attachments.length === 0 &&
      Array.isArray(t.focusSessions) &&
      t.focusSessions.length === 0 &&
      t.actualMinutes === 0 &&
      t.isFavorite === false
  );
  check('duplicateProject strips attachments, focusSessions, and isFavorite', safeClones);

  // Clean up test records from in-memory DB
  await db.tasks.where('projectId').equals(created.id).delete();
  await db.projects.delete(created.id);
  if (clonedProject) {
    await db.tasks.where('projectId').equals(clonedProject.id).delete();
    await db.projects.delete(clonedProject.id);
  }

  return results;
}
