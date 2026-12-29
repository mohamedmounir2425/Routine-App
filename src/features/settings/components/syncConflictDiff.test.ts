import type { SyncConflict } from '../../../db/database';
import { analyzeSyncConflict } from './syncConflictDiff';

export function runSyncConflictDiffTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // 1. Profile conflict where ONLY theme differs
  const profileConflict: SyncConflict = {
    key: 'profiles:u1',
    table: 'profiles',
    entityId: 'u1',
    local: {
      id: 'u1',
      user_id: 'u1',
      user_name: 'محمد',
      theme: 'dark',
      updated_at: '2026-12-29T22:12:00.000Z',
    },
    remote: {
      id: 'u1',
      user_id: 'u1',
      user_name: 'محمد',
      theme: 'light',
      updated_at: '2026-12-29T22:10:00.000Z',
    },
    remoteRevision: 4,
    remoteDeleted: false,
    detectedAt: '2026-12-29T22:13:00.000Z',
  };
  const profileAnalysis = analyzeSyncConflict(profileConflict);
  check(
    'Profile theme conflict reports only theme in changedFields in Arabic and detects newer local side',
    profileAnalysis.kind === 'edit_vs_edit' &&
      profileAnalysis.changedFields.length === 1 &&
      profileAnalysis.changedFields[0].key === 'theme' &&
      profileAnalysis.changedFields[0].localValue === 'داكن' &&
      profileAnalysis.changedFields[0].remoteValue === 'فاتح' &&
      profileAnalysis.newerSide === 'local'
  );

  // 2. Task conflict where status, subtasks, and tags differ while title/priority match
  const taskConflict: SyncConflict = {
    key: 'life_tasks:t1',
    table: 'life_tasks',
    entityId: 't1',
    local: {
      id: 't1',
      user_id: 'u1',
      client_data_version: 5,
      title: 'مراجعة العرض',
      priority: 'high',
      status: 'IN_PROGRESS',
      tags: ['عمل', 'مهم'],
      subtasks: [
        { id: 's1', title: 'تعديل الشريحة 1', isCompleted: true },
        { id: 's2', title: 'إضافة الأرقام', isCompleted: false },
      ],
      updated_at: '2026-12-29T20:00:00.000Z',
    },
    remote: {
      id: 't1',
      user_id: 'u1',
      client_data_version: 5,
      title: 'مراجعة العرض',
      priority: 'high',
      status: 'DONE',
      tags: ['عمل'],
      subtasks: [{ id: 's1', title: 'تعديل الشريحة 1', isCompleted: true }],
      updated_at: '2026-12-29T21:00:00.000Z',
    },
    remoteRevision: 7,
    remoteDeleted: false,
    detectedAt: '2026-12-29T21:05:00.000Z',
  };
  const taskAnalysis = analyzeSyncConflict(taskConflict);
  const changedKeys = taskAnalysis.changedFields.map((f) => f.key).sort().join(',');
  const unchangedKeys = taskAnalysis.unchangedFields.map((f) => f.key).sort().join(',');
  check(
    'Task conflict separates changed vs unchanged fields and ignores internal keys',
    changedKeys === 'status,subtasks,tags' &&
      unchangedKeys === 'priority,title' &&
      taskAnalysis.newerSide === 'remote' &&
      taskAnalysis.changedFields.some((f) => f.key === 'subtasks' && f.localValue.includes('2 مهام فرعية (1 مكتملة)')) &&
      taskAnalysis.changedFields.some((f) => f.key === 'tags' && f.localValue.includes('#عمل'))
  );

  // 3. Local edit vs remote deleted conflict
  const deleteConflict: SyncConflict = {
    key: 'life_tasks:t2',
    table: 'life_tasks',
    entityId: 't2',
    local: {
      id: 't2',
      title: 'مهمة محذوفة على اللاب',
      status: 'DONE',
      priority: 'medium',
      updated_at: '2026-12-29T19:00:00.000Z',
    },
    remote: null,
    remoteRevision: 9,
    remoteDeleted: true,
    detectedAt: '2026-12-29T19:30:00.000Z',
  };
  const deleteAnalysis = analyzeSyncConflict(deleteConflict);
  check(
    'Remote-deleted conflict identifies kind, Arabic summary, and local preview fields',
    deleteAnalysis.kind === 'local_edit_vs_remote_deleted' &&
      deleteAnalysis.summaryAr.includes('حُذف هذا العنصر من السحابة') &&
      deleteAnalysis.previewFields.some((f) => f.key === 'status' && f.value === 'مكتملة')
  );

  // 4. Normalized empty values produce zero false diffs
  const normalizedConflict: SyncConflict = {
    key: 'life_tasks:t3',
    table: 'life_tasks',
    entityId: 't3',
    local: {
      id: 't3',
      title: 'متطابقة',
      tags: [],
      description: '',
    },
    remote: {
      id: 't3',
      title: 'متطابقة',
      tags: undefined,
      description: null,
    },
    remoteRevision: 2,
    remoteDeleted: false,
    detectedAt: '2026-12-29T19:30:00.000Z',
  };
  const normalizedAnalysis = analyzeSyncConflict(normalizedConflict);
  check(
    'Normalized empty values (undefined, null, empty array/string) produce zero false diffs',
    normalizedAnalysis.changedFields.length === 0 &&
      normalizedAnalysis.unchangedFields.length === 1 &&
      normalizedAnalysis.unchangedFields[0].key === 'title'
  );

  // 5. Empty objects vs null produce zero false diffs, and free-text 'active' is NOT translated
  const edgeConflict: SyncConflict = {
    key: 'life_tasks:t4',
    table: 'life_tasks',
    entityId: 't4',
    local: {
      id: 't4',
      title: 'active',
      waiting_context: {},
      status: 'IN_PROGRESS',
    },
    remote: {
      id: 't4',
      title: 'DONE',
      waiting_context: null,
      status: 'IN_PROGRESS',
    },
    remoteRevision: 3,
    remoteDeleted: false,
    detectedAt: '2026-12-29T19:35:00.000Z',
  };
  const edgeAnalysis = analyzeSyncConflict(edgeConflict);
  check(
    'Empty object equals null and free-text titles are not rewritten by enum words',
    edgeAnalysis.changedFields.length === 1 &&
      edgeAnalysis.changedFields[0].key === 'title' &&
      edgeAnalysis.changedFields[0].localValue === 'active' &&
      edgeAnalysis.changedFields[0].remoteValue === 'DONE'
  );

  return results;
}
